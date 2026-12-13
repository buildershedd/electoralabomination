import SwiftUI

// The borders editor window (the web app's Edit borders): States mode moves counties or single
// precincts between states, makes new states, deletes or merges old ones; Districts mode draws a
// state's districts by hand with live figures, balances them, or draws them automatically (fair, or
// for one side). The edit lives in the engine (mac/core/borders-editor.ts); this window draws it.

// ── what the engine sends ───────────────────────────────────────────────────────
struct BDStateRow: Codable, Identifiable, Hashable {
    var id: String; var name: String; var short: String; var color: String; var added: Bool; var dc: Bool; var relabeled: Bool?
    var seats: String; var people: String; var pieces: String
}
struct BDRef: Codable, Identifiable, Hashable { var id: String; var name: String }
struct BDDrawable: Codable, Identifiable, Hashable { var id: String; var label: String }
struct BDStat: Codable, Identifiable, Hashable {
    var d: Int; var name: String; var color: String; var lean: String; var people: String; var dev: String; var devBad: Bool; var compact: String; var warn: String
    var id: Int { d }
}
struct BDDistricts: Codable {
    var drawable: [BDDrawable]; var dState: String; var n: Int; var dActive: Int; var stale: Bool; var hasHand: Bool; var loading: Bool
    var worst: String; var worstBad: Bool; var gmSide: Int; var gmPct: Double; var left: String; var right: String
    var strength: String; var autoNote: String; var carried: String; var stats: [BDStat]
}
struct BDModel: Codable {
    var note: String?
    var mode: String; var tool: String; var bucketBy: String; var bucketCounty: Bool; var active: String
    var activeName: String; var activeColor: String?
    var canUndo: Bool; var canRedo: Bool; var dirty: Bool; var hasBorders: Bool; var canAdd: Bool
    var unassigned: Double; var unassignedText: String; var unassignedWarn: String
    var sea: Bool?; var seaText: String?
    var states: [BDStateRow]; var deleted: [BDRef]; var districts: BDDistricts?
}
struct BDLabel: Codable, Hashable { var text: String; var x: Double; var y: Double }
struct BDSplit: Codable, Hashable { var home: String; var k: Int; var ci: Int; var color: String }
struct BDMap: Codable {
    var mode: String; var key: String; var lines: [[Double]]; var labels: [BDLabel]
    var fills: [String]?; var split: [BDSplit]?; var owners: [String?]?; var active: String?; var dimOthers: Bool?
    var dState: String?; var dActive: Int?; var unitsKey: String?; var assign: [Int]?; var colors: [String]?; var counties: [Int]?
}
struct BDUnitsData: Codable { var key: String; var n: Int; var county: [Int]; var polys: [[[[Double]]]] }
struct BDPrecinct: Codable { var k: Int; var ci: Int; var polys: [[[Double]]] }
struct BDPrecinctsData: Codable { var home: String; var units: [BDPrecinct] }
struct BDTip: Codable { var title: String; var lines: [String] }

/// A real state's precinct shapes, by county.
final class BDPrecinctPaths: @unchecked Sendable {
    struct P { let k: Int; let path: CGPath; let box: CGRect }
    let byCounty: [Int: [P]]
    let byKey: [Int: CGPath]
    init(_ d: BDPrecinctsData) {
        var m: [Int: [P]] = [:]
        var b: [Int: CGPath] = [:]
        for u in d.units {
            let p = MapGeometry.polys(u.polys)
            m[u.ci, default: []].append(P(k: u.k, path: p, box: p.boundingBoxOfPath))
            b[u.k] = p
        }
        byCounty = m
        byKey = b
    }
}

/// The drawn state's units (districts mode).
final class BDUnitPaths: @unchecked Sendable {
    let key: String
    let paths: [CGPath]
    let boxes: [CGRect]
    let county: [Int]
    init(_ d: BDUnitsData) {
        key = d.key
        paths = d.polys.map { MapGeometry.polys($0) }
        boxes = paths.map { $0.boundingBoxOfPath }
        county = d.county
    }
}

// ── the window's state ─────────────────────────────────────────────────────────
@Observable @MainActor
final class BordersController {
    let app: AppModel
    var model: BDModel?
    var map: BDMap?
    var lines: CGPath = CGMutablePath()
    private var linesKey = ""
    var units: BDUnitPaths?
    var precincts: [String: BDPrecinctPaths] = [:]
    private var loadingHomes: Set<String> = []
    /// what the pointer is over (changes only when that does, so the map isn't redrawn on every move)
    var hover: (ci: Int, k: Int, unit: Int)?
    /// where the tip sits
    var tipAt: CGPoint = .zero
    var tip: BDTip?
    var zoom: CGFloat = 1
    var pan: CGSize = .zero
    var busy = false
    var countyNames: [String] = []
    var flash: Int?
    var open = false

    init(app: AppModel) { self.app = app }

    private var eng: Engine { app.engine }

    func start(dark: Bool) {
        eng.queue.sync { _ = eng.call("bdOpen", dark) }
        open = true
        zoom = 1; pan = .zero
        precincts = [:]
        units = nil
        reload()
        let names = eng.queue.sync { eng.decode([String].self, "bdCountyNames") } ?? []
        countyNames = names
    }
    func stop() {
        guard open else { return }
        open = false
        eng.queue.sync { _ = eng.call("bdClose") }
    }

    /// Re-read the panel and the map (the map alone while a stroke is under way).
    func reload(mapOnly: Bool = false) {
        if !mapOnly { model = eng.queue.sync { eng.decode(BDModel.self, "bdModel") } }
        map = eng.queue.sync { eng.decode(BDMap.self, "bdMap") }
        if let m = map, m.key + m.mode != linesKey {
            linesKey = m.key + m.mode
            lines = MapGeometry.lines(m.lines)
        }
        if model?.mode == "districts", let m = map, units?.key != m.unitsKey {
            let u = eng.queue.sync { eng.decode(BDUnitsData?.self, "bdUnits") } ?? nil
            let fresh = units?.key.split(separator: "|").first != u?.key.split(separator: "|").first
            units = u.map { BDUnitPaths($0) }
            // fit the state being drawn when it changes
            if fresh, let us = units, let g = app.geometry {
                let box = us.boxes.reduce(CGRect.null) { $0.union($1) }
                if !box.isNull { focus(box, g, fill: 0.85) }
            }
        }
        if let split = map?.split { for h in Set(split.map(\.home)) { loadPrecincts(h) } }
    }

    var canUndo: Bool { model?.canUndo ?? false }
    var canRedo: Bool { model?.canRedo ?? false }
    func undo() { act("undo") }
    func redo() { act("redo") }

    func set(_ v: [String: Any]) {
        if v["mode"] != nil { hover = nil; tip = nil; units = nil }
        eng.queue.sync { _ = eng.call("bdSet", Engine.json(v)) }
        reload()
    }
    func act(_ type: String, _ extra: [String: Any] = [:], slow: Bool = false) {
        var a = extra
        a["type"] = type
        let json = Engine.json(a)
        if slow {
            busy = true
            let e = eng
            e.queue.async {
                _ = e.call("bdDo", json)
                DispatchQueue.main.async { self.busy = false; self.reload() }
            }
        } else {
            eng.queue.sync { _ = eng.call("bdDo", json) }
            reload()
        }
    }

    func loadPrecincts(_ home: String) {
        guard !home.isEmpty, precincts[home] == nil, !loadingHomes.contains(home) else { return }
        loadingHomes.insert(home)
        let e = eng
        e.queue.async {
            let d = e.decode(BDPrecinctsData?.self, "bdPrecincts", home) ?? nil
            let p = d.map { BDPrecinctPaths($0) }
            DispatchQueue.main.async {
                self.loadingHomes.remove(home)
                if let p { self.precincts[home] = p }
            }
        }
    }
    /// the real state a county belongs to (its precincts' home)
    func homeOf(_ ci: Int) -> String {
        guard let g = app.geometry, ci >= 0, ci < g.countyState.count else { return "" }
        return g.fipsToId[g.countyState[ci]] ?? ""
    }

    // ── hit testing (map units) ──
    func county(at p: CGPoint, _ geo: MapGeometry) -> Int {
        for (i, path) in geo.countyPaths.enumerated() where path.boundingBoxOfPath.contains(p) {
            if path.contains(p, using: .evenOdd) { return i }
        }
        return -1
    }
    func precinct(at p: CGPoint, county ci: Int) -> Int {
        guard ci >= 0 else { return -1 }
        let h = homeOf(ci)
        guard let pp = precincts[h] else { loadPrecincts(h); return -1 }
        let list = pp.byCounty[ci] ?? []
        for u in list where u.box.contains(p) && u.path.contains(p, using: .evenOdd) { return u.k }
        return -1
    }
    func unit(at p: CGPoint) -> Int {
        guard let u = units else { return -1 }
        for i in u.paths.indices where u.boxes[i].contains(p) {
            if u.paths[i].contains(p, using: .evenOdd) { return i }
        }
        return -1
    }
    /// county, precinct and unit under a point, as the current tool needs them
    func target(_ p: CGPoint, _ geo: MapGeometry) -> (ci: Int, k: Int, unit: Int) {
        guard let m = model else { return (-1, -1, -1) }
        if m.mode == "districts" { return (-1, -1, unit(at: p)) }
        let ci = county(at: p, geo)
        let splitHere = map?.split?.contains { $0.ci == ci } ?? false
        let wantK = m.tool == "precinct" || (m.tool == "bucket" && m.bucketBy == "precincts") || splitHere
        return (ci, wantK ? precinct(at: p, county: ci) : -1, -1)
    }

    func updateTip(_ t: (ci: Int, k: Int, unit: Int), at: CGPoint) {
        if t.ci < 0 && t.unit < 0 { hover = nil; tip = nil; return }
        tipAt = at
        if let h = hover, h.ci == t.ci, h.k == t.k, h.unit == t.unit { return }
        hover = (t.ci, t.k, t.unit)
        tip = eng.queue.sync { eng.decode(BDTip?.self, "bdTip", t.ci, t.k, t.unit) } ?? nil
    }

    // ── strokes and clicks ──
    func begin() { eng.queue.sync { _ = eng.call("bdBegin") } }
    func paint(_ t: (ci: Int, k: Int, unit: Int)) {
        let changed = eng.queue.sync { eng.call("bdPaint", t.ci, t.k, t.unit) } == "true"
        if changed { reload(mapOnly: true) }
    }
    func end() {
        eng.queue.sync { _ = eng.call("bdEnd") }
        reload()
    }
    func click(_ t: (ci: Int, k: Int, unit: Int), at w: CGPoint) {
        eng.queue.sync { _ = eng.call("bdClick", t.ci, t.k, t.unit, Double(w.x), Double(w.y)) }
        reload()
    }

    func find(_ text: String, _ geo: MapGeometry) {
        let q = text.trimmingCharacters(in: .whitespaces).lowercased()
        guard !q.isEmpty, let i = countyNames.firstIndex(where: { $0.lowercased() == q }) ?? countyNames.firstIndex(where: { $0.lowercased().hasPrefix(q) }) else { return }
        focus(geo.countyPaths[i].boundingBoxOfPath, geo, fill: 0.25)
        flash = i
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) { if self.flash == i { self.flash = nil } }
    }
    /// zoom so a box (map units) fills about `fill` of the map
    var canvasSize: CGSize = CGSize(width: 800, height: 500)
    func focus(_ b: CGRect, _ geo: MapGeometry, fill: CGFloat) {
        let w = geo.frame
        let k = min(40, max(1, fill * min(w.width / max(1, b.width), w.height / max(1, b.height))))
        let base = BordersController.fit(canvasSize, geo)
        zoom = k
        // the box's centre at the canvas centre
        let cx = b.midX * base.a * k, cy = b.midY * base.a * k
        let ox = base.tx * k, oy = base.ty * k
        pan = CGSize(width: canvasSize.width / 2 - cx - ox, height: canvasSize.height / 2 - cy - oy)
    }
    static func fit(_ size: CGSize, _ geo: MapGeometry) -> CGAffineTransform {
        let world = geo.frame.insetBy(dx: -4, dy: -4)
        let s = min(size.width / world.width, size.height / world.height)
        return CGAffineTransform(a: s, b: 0, c: 0, d: s, tx: (size.width - world.width * s) / 2 - world.minX * s, ty: (size.height - world.height * s) / 2 - world.minY * s)
    }
    func transform(_ size: CGSize, _ geo: MapGeometry) -> CGAffineTransform {
        let f = BordersController.fit(size, geo)
        return CGAffineTransform(a: f.a * zoom, b: 0, c: 0, d: f.a * zoom, tx: f.tx * zoom + pan.width, ty: f.ty * zoom + pan.height)
    }
    func zoomBy(_ f: CGFloat, at pt: CGPoint) {
        let k = min(400, max(1, zoom * f))
        let r = k / zoom
        // keep the point under the cursor where it is
        let f0 = BordersController.fit(canvasSize, app.geometry!)
        let ox = f0.tx * zoom + pan.width, oy = f0.ty * zoom + pan.height
        let nx = pt.x - (pt.x - ox) * r, ny = pt.y - (pt.y - oy) * r
        zoom = k
        pan = k == 1 ? .zero : CGSize(width: nx - f0.tx * k, height: ny - f0.ty * k)
    }
}

// ── the window ─────────────────────────────────────────────────────────────────
struct BordersWindow: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    @Environment(\.dismissWindow) private var dismissWindow
    @State private var bd: BordersController?

    var body: some View {
        Group {
            if let bd, let m = bd.model, let geo = model.geometry {
                HSplitView {
                    BordersSidebar(bd: bd, m: m, geo: geo)
                        .frame(minWidth: 280, idealWidth: 320, maxWidth: 420)
                    BordersCanvas(bd: bd, m: m, geo: geo)
                        .frame(minWidth: 420)
                }
                .toolbar { toolbar(bd, m) }
                .safeAreaInset(edge: .bottom) { footer(bd, m) }
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .frame(minWidth: 900, minHeight: 600)
        .navigationTitle(model.t("bd.title"))
        .onAppear {
            let c = BordersController(app: model)
            c.start(dark: scheme == .dark)
            bd = c
            model.editorUndo = c
        }
        .onDisappear { bd?.stop(); bd = nil; model.editorUndo = nil }
        .onChange(of: scheme) { _, s in bd?.set(["dark": s == .dark]) }
    }

    private func toolLabel(_ id: String, _ m: BDModel) -> String {
        switch id {
        case "paint": return model.t(m.mode == "states" ? "bd.paint" : "bd.paintDistrict")
        case "precinct": return model.t("bd.precincts")
        case "fill": return model.t("bd.fill")
        case "bucket": return model.t("bd.bucket")
        case "pick": return model.t(m.mode == "states" ? "bd.pick" : "bd.pickDistrict")
        default: return model.t("bd.pan")
        }
    }
    private static let icons = ["paint": "paintbrush.pointed", "precinct": "square.grid.3x3.middle.filled", "fill": "square.on.square.dashed", "bucket": "drop.halffull", "pick": "eyedropper", "pan": "hand.raised"]
    private static let keys: [String: KeyEquivalent] = ["paint": "b", "precinct": "p", "fill": "f", "bucket": "g", "pick": "i", "pan": "h"]

    @ToolbarContentBuilder private func toolbar(_ bd: BordersController, _ m: BDModel) -> some ToolbarContent {
        ToolbarItem(placement: .navigation) {
            Picker(model.t("bd.title"), selection: Binding(get: { m.mode }, set: { bd.set(["mode": $0]); if $0 == "states" { bd.zoom = 1; bd.pan = .zero } })) {
                Text(model.t("bd.modeStates")).tag("states")
                Text(model.t("bd.modeDistricts")).tag("districts")
            }
            .pickerStyle(.segmented)
        }
        ToolbarItem(placement: .principal) {
            let tools = m.mode == "states" ? ["paint", "precinct", "fill", "bucket", "pick", "pan"] : ["paint", "bucket", "pick", "pan"]
            ControlGroup {
                ForEach(tools, id: \.self) { id in
                    Toggle(isOn: Binding(get: { m.tool == id }, set: { if $0 { bd.set(["tool": id]) } })) {
                        Label(toolLabel(id, m), systemImage: BordersWindow.icons[id] ?? "circle")
                    }
                    .help("\(toolLabel(id, m)) (\(String(BordersWindow.keys[id]!.character).uppercased()))")
                    .keyboardShortcut(BordersWindow.keys[id]!, modifiers: [])
                }
            }
        }
        if m.tool == "bucket" {
            ToolbarItem(placement: .principal) {
                if m.mode == "states" {
                    Picker(model.t("bd.bucketScope"), selection: Binding(get: { m.bucketBy }, set: { bd.set(["bucketBy": $0]) })) {
                        Text(model.t("bd.bucketCounties")).tag("counties")
                        Text(model.t("bd.bucketPrecincts")).tag("precincts")
                    }
                    .pickerStyle(.segmented)
                } else {
                    Picker(model.t("bd.bucketScope"), selection: Binding(get: { m.bucketCounty }, set: { bd.set(["bucketCounty": $0]) })) {
                        Text(model.t("bd.bucketPiece")).tag(false)
                        Text(model.t("bd.bucketCounty")).tag(true)
                    }
                    .pickerStyle(.segmented)
                }
            }
        }
        ToolbarItemGroup(placement: .primaryAction) {
            Button { bd.act("undo") } label: { Label(model.t("bd.undo"), systemImage: "arrow.uturn.backward") }
                .disabled(!m.canUndo)
            Button { bd.act("redo") } label: { Label(model.t("bd.redo"), systemImage: "arrow.uturn.forward") }
                .disabled(!m.canRedo)
        }
    }

    private func footer(_ bd: BordersController, _ m: BDModel) -> some View {
        HStack {
            Button(model.t("bd.reset")) { bd.act("reset") }.disabled(!m.hasBorders)
            Spacer()
            if bd.busy { ProgressView().controlSize(.small) }
            Button(model.t("bd.cancel")) { dismissWindow(id: "borders") }.keyboardShortcut(.cancelAction)
            Button(model.t("bd.apply")) {
                bd.act("apply")
                model.refresh()
                dismissWindow(id: "borders")
            }
            .keyboardShortcut(.defaultAction)
            .disabled(!m.dirty)
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .background(.bar)
    }
}

/// a state colour toned for a dark page, as the web editor does
func bdPaint(_ hex: String, dark: Bool) -> Color {
    let c = RGB(hex: hex)
    guard dark else { return c.color }
    let bg = (r: 0.12, g: 0.12, b: 0.13)
    return Color(red: c.r * 0.78 + bg.r * 0.22, green: c.g * 0.78 + bg.g * 0.22, blue: c.b * 0.78 + bg.b * 0.22)
}

// ── side panel ─────────────────────────────────────────────────────────────────
struct BordersSidebar: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    let bd: BordersController
    let m: BDModel
    let geo: MapGeometry
    @State private var findText = ""
    @State private var merging: String?
    @State private var mergeTo = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                if m.mode == "states" { states } else { districts }
            }
            .padding(12)
        }
        .background(.background.secondary)
    }

    private var dark: Bool { scheme == .dark }

    private func swatch(_ hex: String?) -> some View {
        Group {
            if let hex { RoundedRectangle(cornerRadius: 3).fill(bdPaint(hex, dark: dark)) }
            else { RoundedRectangle(cornerRadius: 3).fill(Color.gray.opacity(0.35)).overlay(Image(systemName: "line.diagonal").font(.caption2).foregroundStyle(.secondary)) }
        }
        .frame(width: 16, height: 16)
        .overlay(RoundedRectangle(cornerRadius: 3).strokeBorder(.separator))
    }

    @ViewBuilder private var states: some View {
        Text(model.t(m.tool == "bucket" ? "bd.bucketHelp" : m.tool == "precinct" ? "bd.pHelp" : "bd.help")).font(.callout).foregroundStyle(.secondary)
        if let n = m.note, !n.isEmpty { Label(n, systemImage: "exclamationmark.triangle").foregroundStyle(.orange).font(.callout) }
        HStack { swatch(m.activeColor); Text(model.t("bd.painting", ["name": m.activeName])).font(.callout.weight(.semibold)) }
        HStack {
            Text(model.t("bd.find"))
            TextField("…", text: $findText).textFieldStyle(.roundedBorder).onSubmit { bd.find(findText, geo) }
        }
        Button { bd.act("newState") } label: { Label(model.t("bd.newState"), systemImage: "plus") }
            .disabled(!m.canAdd)
            .glassButton()
        VStack(spacing: 2) {
            row(id: "", name: model.t("bd.noState"), color: nil, right: m.unassignedText, meta: [], warn: "")
            // land in no state drawn as water, with the coast along the states' edges
            Toggle(m.seaText ?? "", isOn: Binding(get: { m.sea ?? false }, set: { _ in bd.act("sea") }))
                .toggleStyle(.checkbox).font(.caption).foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading).padding(.leading, 24)
            ForEach(m.states) { r in
                row(id: r.id, name: r.name, color: r.color, right: r.seats, meta: [r.people], warn: r.pieces)
                if m.active == r.id { activeExtras(r) }
            }
        }
        if !m.deleted.isEmpty {
            Text(model.t("bd.deleted")).font(.headline).padding(.top, 6)
            ForEach(m.deleted) { d in
                HStack { Text(d.name); Spacer(); Button(model.t("bd.restore")) { bd.act("restore", ["id": d.id]) } }
            }
        }
        if m.unassigned > 0 {
            Label(m.unassignedWarn, systemImage: "exclamationmark.triangle").foregroundStyle(.orange).font(.callout)
            Button(model.t("bd.fillEmpty")) { bd.act("fillEmpty") }
        }
    }

    private func row(id: String, name: String, color: String?, right: String, meta: [String], warn: String) -> some View {
        Button { bd.set(["active": id]) } label: {
            VStack(alignment: .leading, spacing: 2) {
                HStack {
                    swatch(color)
                    Text(name).fontWeight(m.active == id ? .semibold : .regular)
                    Spacer()
                    Text(right).foregroundStyle(.secondary).monospacedDigit()
                }
                if !meta.isEmpty || !warn.isEmpty {
                    HStack(spacing: 8) {
                        ForEach(meta, id: \.self) { Text($0) }
                        if !warn.isEmpty { Label(warn, systemImage: "exclamationmark.triangle").foregroundStyle(.orange) }
                    }
                    .font(.caption).foregroundStyle(.secondary).padding(.leading, 24)
                }
            }
            .padding(.vertical, 4).padding(.horizontal, 6)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(m.active == id ? Color.accentColor.opacity(0.18) : .clear, in: RoundedRectangle(cornerRadius: 6))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private func activeExtras(_ r: BDStateRow) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            RenameFields(bd: bd, row: r)
            if !r.added && r.relabeled == true {
                Button(model.t("bd.ownLabel")) { bd.act("ownLabel", ["id": r.id]) }
            }
            if merging == r.id {
                Picker(model.t("bd.mergeInto"), selection: $mergeTo) {
                    Text(model.t("bd.noState")).tag("")
                    ForEach(m.states.filter { $0.id != r.id }) { x in Text(x.name).tag(x.id) }
                }
                HStack {
                    Button(model.t("bd.delete"), role: .destructive) { bd.act("delete", ["id": r.id, "into": mergeTo]); merging = nil }
                    Button(model.t("bd.cancel")) { merging = nil }
                }
            } else {
                Button(model.t("bd.delete") + "…") { merging = r.id; mergeTo = "" }
            }
        }
        .padding(.leading, 30).padding(.bottom, 6)
    }

    @ViewBuilder private var districts: some View {
        Text(model.t(m.tool == "bucket" ? "bd.dBucketHelp" : "bd.dHelp")).font(.callout).foregroundStyle(.secondary)
        if let n = m.note, !n.isEmpty { Label(n, systemImage: "exclamationmark.triangle").foregroundStyle(.orange).font(.callout) }
        if let d = m.districts {
            Picker(model.t("bd.dState"), selection: Binding(get: { d.dState }, set: { bd.set(["dState": $0]) })) {
                ForEach(d.drawable) { x in Text(x.label).tag(x.id) }
            }
            if d.drawable.isEmpty { Text(model.t("bd.noDistricts")).foregroundStyle(.orange) }
            if d.loading { Text(model.t("bd.loading")).foregroundStyle(.secondary) }
            if d.stale { Label(model.t("bd.stale"), systemImage: "exclamationmark.triangle").foregroundStyle(.orange) }
            if !d.stats.isEmpty {
                Text(d.worst).font(.callout.weight(.semibold)).foregroundStyle(d.worstBad ? .orange : .primary)
                HStack {
                    Button(model.t("bd.balance")) { bd.act("balance", slow: true) }.disabled(bd.busy)
                    Button(model.t("bd.auto")) { bd.act("auto") }.disabled(!d.hasHand)
                }
                GroupBox(model.t("bd.autoTitle")) {
                    VStack(alignment: .leading, spacing: 6) {
                        Picker(model.t("bd.autoParty"), selection: Binding(get: { d.gmSide }, set: { bd.set(["gmSide": $0]) })) {
                            Text(d.left).tag(1)
                            Text(d.right).tag(-1)
                        }
                        Text(d.strength)
                        Slider(value: Binding(get: { d.gmPct }, set: { bd.set(["gmPct": ($0 / 5).rounded() * 5]) }), in: 0...100, step: 5)
                        Text(d.autoNote).font(.caption).foregroundStyle(.secondary)
                        Button(model.t("bd.autoDraw")) { bd.act("autoDraw", slow: true) }.disabled(bd.busy).glassButton(prominent: true)
                        if !d.carried.isEmpty { Text(d.carried).font(.caption).foregroundStyle(.secondary) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                VStack(spacing: 2) {
                    ForEach(d.stats) { st in
                        Button { bd.set(["dActive": st.d]) } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                HStack {
                                    RoundedRectangle(cornerRadius: 3).fill(RGB(hex: st.color).color).frame(width: 16, height: 16)
                                    Text(st.name).fontWeight(d.dActive == st.d ? .semibold : .regular)
                                    Spacer()
                                    Text(st.lean).foregroundStyle(.secondary)
                                }
                                HStack(spacing: 8) {
                                    Text(st.people)
                                    Text(st.dev).foregroundStyle(st.devBad ? .orange : .secondary)
                                    Text(st.compact)
                                    if !st.warn.isEmpty { Label(st.warn, systemImage: "exclamationmark.triangle").foregroundStyle(.orange) }
                                }
                                .font(.caption).foregroundStyle(.secondary).padding(.leading, 24)
                            }
                            .padding(.vertical, 4).padding(.horizontal, 6)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(d.dActive == st.d ? Color.accentColor.opacity(0.18) : .clear, in: RoundedRectangle(cornerRadius: 6))
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }
}

/// A state's name, abbreviation and colour (new states and real ones alike).
private struct RenameFields: View {
    @Environment(AppModel.self) private var model
    let bd: BordersController
    let row: BDStateRow
    @State private var name = ""
    @State private var short = ""
    @State private var color = Color.gray

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            TextField(model.t("bd.name"), text: $name).textFieldStyle(.roundedBorder)
                .onSubmit { save() }
            HStack {
                TextField(model.t("bd.short"), text: $short).textFieldStyle(.roundedBorder).frame(width: 70)
                    .onSubmit { save() }
                ColorPicker(model.t("bd.color"), selection: $color, supportsOpacity: false)
                    .onChange(of: color) { _, c in
                        let hex = c.hexString
                        if hex.lowercased() != row.color.lowercased() { bd.act("color", ["id": row.id, "color": hex]) }
                    }
            }
        }
        .onAppear { name = row.name; short = row.short; color = RGB(hex: row.color).color }
        .onChange(of: row.id) { _, _ in name = row.name; short = row.short; color = RGB(hex: row.color).color }
        .onChange(of: row.name) { _, v in name = v }
        .onChange(of: row.short) { _, v in short = v }
        .onDisappear { save() }
    }
    private func save() {
        if name != row.name || short != row.short { bd.act("rename", ["id": row.id, "name": name, "short": short]) }
    }
}

// ── the map ────────────────────────────────────────────────────────────────────
struct BordersCanvas: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    let bd: BordersController
    let m: BDModel
    let geo: MapGeometry
    @State private var stroke: StrokeKind?
    @State private var lastDrag: CGPoint?
    /// a pan under way: the drawn map slides by this much and is drawn again where it lands
    @State private var slide: CGSize = .zero
    @State private var settle: DispatchWorkItem?
    enum StrokeKind { case pan, paint, click }

    var body: some View {
        GeometryReader { proxy in
            let size = proxy.size
            ZStack {
                BDMapLayer(key: drawKey, bd: bd, m: m, geo: geo, dark: scheme == .dark)
                    .equatable()
                    .offset(slide)
                BDMouse(
                    down: { button, pt, mods in down(button, pt, mods, size) },
                    dragged: { pt in dragged(pt, size) },
                    up: { _ in up() },
                    hover: { pt in hovered(pt, size) },
                    scroll: { dx, dy, precise, pt, mods in scrolled(dx, dy, precise, pt, mods) },
                    magnify: { f, pt in landSlide(); bd.zoomBy(1 + f, at: pt) }
                )
            }
                .clipped()
                .onAppear { bd.canvasSize = size }
                .onChange(of: size) { _, s in bd.canvasSize = s }
                .overlay(alignment: .topTrailing) { zoomButtons(size).padding(10) }
                .overlay(alignment: .topLeading) { tipView(size) }
        }
        .background(Color(nsColor: .textBackgroundColor))
    }

    /// everything the drawing reads, so the map is drawn again when any of it changes (and only then)
    private var drawKey: String {
        "\(bd.map?.key ?? "")|\(bd.map?.mode ?? "")|\(bd.map?.assign?.hashValue ?? 0)|\(bd.map?.fills?.hashValue ?? 0)|\(bd.map?.split?.hashValue ?? 0)|\(bd.map?.dActive ?? -1)|\(m.active)|\(m.tool)|\(m.bucketBy)|\(bd.zoom)|\(bd.pan.width),\(bd.pan.height)|\(bd.hover?.ci ?? -9),\(bd.hover?.k ?? -9),\(bd.hover?.unit ?? -9)|\(bd.precincts.count)|\(bd.units?.key ?? "")|\(bd.flash ?? -1)|\(bd.lines.boundingBoxOfPath.debugDescription)|\(scheme == .dark)"
    }

    private func world(_ pt: CGPoint, _ size: CGSize) -> CGPoint { pt.applying(bd.transform(size, geo).inverted()) }

    /// button: 0 left, 1 right, 2 other
    private func down(_ button: Int, _ pt: CGPoint, _ mods: NSEvent.ModifierFlags, _ size: CGSize) {
        landSlide()
        if stroke == .paint { bd.end() }
        let panning = button != 0 || m.tool == "pan" || mods.contains(.option) || mods.contains(.command)
        if panning {
            stroke = .pan
            lastDrag = pt
            bd.hover = nil; bd.tip = nil
            NSCursor.closedHand.push()
            return
        }
        let w = world(pt, size)
        let target = bd.target(w, geo)
        if ["pick", "bucket", "fill"].contains(m.tool) {
            stroke = .click
            bd.click(target, at: w)
            return
        }
        stroke = .paint
        bd.begin()
        bd.paint(target)
    }
    private func dragged(_ pt: CGPoint, _ size: CGSize) {
        switch stroke {
        case .pan:
            if let l = lastDrag { slide = CGSize(width: slide.width + pt.x - l.x, height: slide.height + pt.y - l.y) }
            lastDrag = pt
        case .paint:
            let target = bd.target(world(pt, size), geo)
            bd.paint(target)
            bd.updateTip(target, at: pt)
        default: break
        }
    }
    private func up() {
        if stroke == .paint { bd.end() }
        if stroke == .pan { NSCursor.pop(); landSlide() }
        stroke = nil
        lastDrag = nil
    }
    private func hovered(_ pt: CGPoint?, _ size: CGSize) {
        guard stroke == nil else { return }
        guard let pt else { bd.hover = nil; bd.tip = nil; return }
        bd.updateTip(bd.target(world(pt, size), geo), at: pt)
    }
    /// two fingers on a trackpad pan; a mouse wheel (or ⌘ with either) zooms
    private func scrolled(_ dx: CGFloat, _ dy: CGFloat, _ precise: Bool, _ pt: CGPoint, _ mods: NSEvent.ModifierFlags) {
        if precise && !mods.contains(.command) {
            slide = CGSize(width: slide.width + dx, height: slide.height + dy)
            bd.hover = nil; bd.tip = nil
            settle?.cancel()
            let w = DispatchWorkItem { landSlide() }
            settle = w
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.18, execute: w)
        } else {
            landSlide()
            bd.zoomBy(exp(dy * (precise ? 0.01 : 0.08)), at: pt)
        }
    }
    /// the slid picture becomes the view
    private func landSlide() {
        settle?.cancel()
        settle = nil
        guard slide != .zero else { return }
        bd.pan = CGSize(width: bd.pan.width + slide.width, height: bd.pan.height + slide.height)
        slide = .zero
    }

    private func zoomButtons(_ size: CGSize) -> some View {
        VStack(spacing: 6) {
            Button { bd.zoomBy(1.5, at: CGPoint(x: size.width / 2, y: size.height / 2)) } label: { Image(systemName: "plus") }.help(model.t("bd.zoomIn"))
            Button { bd.zoomBy(1 / 1.5, at: CGPoint(x: size.width / 2, y: size.height / 2)) } label: { Image(systemName: "minus") }.help(model.t("bd.zoomOut"))
            Button { slide = .zero; bd.zoom = 1; bd.pan = .zero } label: { Image(systemName: "arrow.up.left.and.arrow.down.right") }.help(model.t("bd.fit"))
        }
        .buttonStyle(.bordered)
        .controlSize(.small)
    }

    @ViewBuilder private func tipView(_ size: CGSize) -> some View {
        if bd.hover != nil, let tip = bd.tip {
            VStack(alignment: .leading, spacing: 2) {
                Text(tip.title).font(.headline)
                ForEach(tip.lines, id: \.self) { Text($0).font(.callout) }
            }
            .padding(8)
            .glassPanel(cornerRadius: 8)
            .offset(x: min(bd.tipAt.x + 14, size.width - 220), y: min(bd.tipAt.y + 14, size.height - 80))
            .allowsHitTesting(false)
        }
    }
}

/// The drawn map. Equal keys mean the same picture, so a pan (which only slides it) never redraws it.
struct BDMapLayer: View, Equatable {
    let key: String
    let bd: BordersController
    let m: BDModel
    let geo: MapGeometry
    let dark: Bool
    static func == (a: BDMapLayer, b: BDMapLayer) -> Bool { a.key == b.key }

    var body: some View {
        Canvas(opaque: false, rendersAsynchronously: false) { ctx, sz in draw(ctx, sz) }
    }

    private func draw(_ ctx: GraphicsContext, _ size: CGSize) {
        guard let map = bd.map else { return }
        let t = bd.transform(size, geo)
        let s = t.a
        func path(_ p: CGPath) -> Path { Path(p).applying(t) }
        let ink: Color = dark ? .white : .black
        let halo: Color = dark ? Color(white: 0.12) : .white
        let seam = Color.gray.opacity(dark ? 0.7 : 0.6)
        let none = Color.gray.opacity(dark ? 0.28 : 0.3)
        let view = CGRect(origin: .zero, size: size).applying(t.inverted())

        if map.mode == "districts" {
            let mine = Set(map.counties ?? [])
            for (ci, p) in geo.countyPaths.enumerated() where !mine.contains(ci) || bd.units == nil {
                ctx.fill(path(p), with: .color(Color.gray.opacity(dark ? 0.22 : 0.18)))
            }
            if let u = bd.units, let assign = map.assign, let colors = map.colors, assign.count == u.paths.count {
                for i in u.paths.indices {
                    let d = assign[i]
                    guard d >= 0, d < colors.count else { continue }
                    var c = ctx
                    c.opacity = d == map.dActive ? 1 : 0.62
                    c.fill(path(u.paths[i]), with: .color(RGB(hex: colors[d]).color))
                }
                for p in u.paths where p.boundingBoxOfPath.intersects(view) { ctx.stroke(path(p), with: .color(seam), lineWidth: 0.5) }
                if let h = bd.hover, h.unit >= 0, h.unit < u.paths.count { ctx.stroke(path(u.paths[h.unit]), with: .color(ink), lineWidth: 2) }
            }
            ctx.stroke(path(bd.lines), with: .color(ink), lineWidth: 1.2)
            labels(ctx, map.labels, t, size: 13, ink: ink, halo: halo)
            return
        }

        let fills = map.fills ?? []
        let split = Dictionary(grouping: map.split ?? [], by: \.ci)
        // whole counties first; counties split between states go on top precinct by precinct, so a whole
        // county's slightly different outline never spills over a line drawn with precincts
        var byPrecinct: [(ci: Int, parts: [BDSplit], pp: BDPrecinctPaths)] = []
        for (ci, p) in geo.countyPaths.enumerated() {
            if let parts = split[ci], let home = parts.first?.home, let pp = bd.precincts[home] {
                byPrecinct.append((ci, parts, pp))
                continue
            }
            let hex = ci < fills.count ? fills[ci] : ""
            var c = ctx
            if map.dimOthers == true, let owners = map.owners, ci < owners.count, let o = owners[ci], o != map.active { c.opacity = 0.72 }
            c.fill(path(p), with: .color(hex.isEmpty ? none : bdPaint(hex, dark: dark)))
        }
        ctx.stroke(path(geo.countyLines), with: .color(seam), lineWidth: 0.6)
        for (ci, parts, pp) in byPrecinct {
            for part in parts {
                let pth = path(pp.byKey[part.k] ?? geo.countyPaths[ci])
                let col: Color = part.color.isEmpty ? none : bdPaint(part.color, dark: dark)
                ctx.stroke(pth, with: .color(col), style: StrokeStyle(lineWidth: 1.2, lineJoin: .round))
                ctx.fill(pth, with: .color(col))
            }
        }
        // precinct lines while the precinct brush (or precinct bucket) is out and the map is zoomed in
        let precinctTool = m.tool == "precinct" || (m.tool == "bucket" && m.bucketBy == "precincts")
        if precinctTool && bd.zoom >= 3 {
            var shown = 0
            for (ci, p) in geo.countyPaths.enumerated() where p.boundingBoxOfPath.intersects(view) {
                shown += 1
                if shown > 500 { break }
                let h = bd.homeOf(ci)
                guard let pp = bd.precincts[h] else { bd.loadPrecincts(h); continue }
                for u in pp.byCounty[ci] ?? [] { ctx.stroke(path(u.path), with: .color(seam.opacity(0.8)), lineWidth: 0.35) }
            }
        }
        ctx.stroke(path(bd.lines), with: .color(ink), lineWidth: 1.6)
        if let h = bd.hover, h.ci >= 0, h.ci < geo.countyPaths.count {
            var p = geo.countyPaths[h.ci]
            if h.k >= 0, let pp = bd.precincts[bd.homeOf(h.ci)], let pk = pp.byKey[h.k] { p = pk }
            ctx.stroke(path(p), with: .color(ink), lineWidth: 2.5)
        }
        if let f = bd.flash, f < geo.countyPaths.count { ctx.stroke(path(geo.countyPaths[f]), with: .color(.red), lineWidth: 3) }
        _ = s
        labels(ctx, map.labels, t, size: 12, ink: ink, halo: halo)
    }

    private func labels(_ ctx: GraphicsContext, _ list: [BDLabel], _ t: CGAffineTransform, size: CGFloat, ink: Color, halo: Color) {
        var layer = ctx
        layer.addFilter(.shadow(color: halo, radius: 0.8))
        layer.addFilter(.shadow(color: halo, radius: 1.5))
        for l in list {
            layer.draw(Text(l.text).font(.system(size: size, weight: .bold)).foregroundStyle(ink), at: CGPoint(x: l.x, y: l.y).applying(t))
        }
    }
}


// ── mouse and trackpad over the editor map ─────────────────────────────────────
/// Left button: the tool (or a pan with ⌥/⌘); right or middle button: pan, also in the middle of painting;
/// two-finger scroll: pan; mouse wheel or ⌘-scroll: zoom; pinch: zoom. Top-left origin, like SwiftUI.
struct BDMouse: NSViewRepresentable {
    var down: (Int, CGPoint, NSEvent.ModifierFlags) -> Void
    var dragged: (CGPoint) -> Void
    var up: (CGPoint) -> Void
    var hover: (CGPoint?) -> Void
    var scroll: (CGFloat, CGFloat, Bool, CGPoint, NSEvent.ModifierFlags) -> Void
    var magnify: (CGFloat, CGPoint) -> Void

    func makeNSView(context: Context) -> MouseView { let v = MouseView(); v.owner = self; return v }
    func updateNSView(_ v: MouseView, context: Context) { v.owner = self }

    final class MouseView: NSView {
        var owner: BDMouse?
        private var held = 0
        override var isFlipped: Bool { true }
        override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
        override func updateTrackingAreas() {
            super.updateTrackingAreas()
            trackingAreas.forEach(removeTrackingArea)
            addTrackingArea(NSTrackingArea(rect: bounds, options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect], owner: self))
        }
        private func at(_ e: NSEvent) -> CGPoint { convert(e.locationInWindow, from: nil) }
        private func press(_ b: Int, _ e: NSEvent) { held += 1; owner?.down(b, at(e), e.modifierFlags) }
        private func release(_ e: NSEvent) { held = max(0, held - 1); if held == 0 { owner?.up(at(e)) } else { owner?.down(1, at(e), e.modifierFlags) } }
        override func mouseDown(with e: NSEvent) { press(0, e) }
        override func rightMouseDown(with e: NSEvent) { press(1, e) }
        override func otherMouseDown(with e: NSEvent) { press(2, e) }
        override func mouseDragged(with e: NSEvent) { owner?.dragged(at(e)) }
        override func rightMouseDragged(with e: NSEvent) { owner?.dragged(at(e)) }
        override func otherMouseDragged(with e: NSEvent) { owner?.dragged(at(e)) }
        override func mouseUp(with e: NSEvent) { release(e) }
        override func rightMouseUp(with e: NSEvent) { release(e) }
        override func otherMouseUp(with e: NSEvent) { release(e) }
        override func mouseMoved(with e: NSEvent) { owner?.hover(at(e)) }
        override func mouseExited(with e: NSEvent) { owner?.hover(nil) }
        override func menu(for event: NSEvent) -> NSMenu? { nil }
        override func scrollWheel(with e: NSEvent) {
            owner?.scroll(e.scrollingDeltaX, e.scrollingDeltaY, e.hasPreciseScrollingDeltas, at(e), e.modifierFlags)
        }
        override func magnify(with e: NSEvent) { owner?.magnify(e.magnification, at(e)) }
    }
}
