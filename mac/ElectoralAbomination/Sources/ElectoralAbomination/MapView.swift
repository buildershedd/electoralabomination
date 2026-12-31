import SwiftUI

/// The results map: states, counties or districts, drawn with Core Graphics paths in a Canvas.
/// Pinch or scroll with ⌘ to zoom, drag to pan, click a place to open it, hover for its result.
struct MapView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    /// for election night: results to draw instead of the model's (nil = the model's own)
    var override: Results? = nil
    var interactive = true
    @Binding var zoom: CGFloat
    @State private var pan: CGSize = .zero
    @State private var dragStart: CGSize? = nil
    @State private var pinchStart: CGFloat? = nil
    @State private var hover: (id: String, at: CGPoint)? = nil
    @State private var viewSize: CGSize = .zero

    init(override: Results? = nil, interactive: Bool = true, zoom: Binding<CGFloat> = .constant(1)) {
        self.override = override
        self.interactive = interactive
        self._zoom = zoom
    }

    private var results: Results { override ?? model.results }
    private var expanded: Bool { model.settings?.expanded ?? false }

    private func transform(_ size: CGSize, _ geo: MapGeometry) -> CGAffineTransform {
        let world = expanded ? geo.world : geo.frame.insetBy(dx: -4, dy: -4)
        let s = min(size.width / world.width, size.height / world.height) * zoom
        let tx = (size.width - world.width * s) / 2 - world.minX * s + pan.width
        let ty = (size.height - world.height * s) / 2 - world.minY * s + pan.height
        return CGAffineTransform(a: s, b: 0, c: 0, d: s, tx: tx, ty: ty)
    }

    var body: some View {
        GeometryReader { proxy in
            if let geo = model.geometry {
                // read everything the drawing uses here, so the view redraws when any of it changes
                let snap = Snapshot(results: results, layer: override == nil ? model.layer : .states, counties: model.countyColors,
                                    districts: model.districts, selected: override == nil ? model.selected : nil, hover: hover?.id,
                                    expanded: expanded, zoom: zoom, pan: pan, dark: scheme == .dark, version: model.version, borders: model.borders,
                                    overlay: model.overlay, cities: model.showCities, towns: model.showTowns, roads: model.showRoads,
                                    precincts: override == nil && model.layer == .precincts ? model.precinctPaths : nil, precinctColors: model.precinctColors,
                                    pieceColors: model.pieceColors)
                Canvas(opaque: false, rendersAsynchronously: false) { ctx, size in
                    draw(ctx, size, geo, snap)
                }
                .contentShape(Rectangle())
                .gesture(interactive ? drag : nil)
                .simultaneousGesture(interactive ? magnify : nil)
                .onTapGesture(coordinateSpace: .local) { pt in
                    guard interactive else { return }
                    let m = pt.applying(transform(proxy.size, geo).inverted())
                    let id = geo.hit(m, expanded: expanded, override: model.borders.map { expanded ? $0.statePathsExpanded : $0.statePaths })
                    model.select(id == model.selected ? nil : id)
                }
                .onContinuousHover { phase in
                    switch phase {
                    case .active(let pt):
                        let m = pt.applying(transform(proxy.size, geo).inverted())
                        if let id = geo.hit(m, expanded: expanded, override: model.borders.map { expanded ? $0.statePathsExpanded : $0.statePaths }) { hover = (id, pt) } else { hover = nil }
                    case .ended: hover = nil
                    }
                }
                .overlay(alignment: .topLeading) { tooltip(proxy.size) }
                .onAppear {
                    viewSize = proxy.size
                    // opened from the world map: fly straight to the open place
                    if interactive, override == nil, model.selected != nil { DispatchQueue.main.async { fly(to: model.selected) } }
                }
                .onChange(of: proxy.size) { _, sz in viewSize = sz }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(model.t("map.region"))
                .accessibilityValue(results.headline)
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .onChange(of: zoom) { _, z in if z <= 1.001 { pan = .zero } }
        // opening a place (on the map or from the results) flies to it; closing it goes back to the whole map
        .onChange(of: model.selected) { _, id in
            guard interactive, override == nil else { return }
            fly(to: id)
        }
    }

    /// a place's outer outline (its shape is all its counties, whose inner edges shouldn't be stroked)
    @MainActor private static var outlines: [ObjectIdentifier: CGPath] = [:]
    @MainActor static func outline(_ p: CGPath) -> CGPath {
        let k = ObjectIdentifier(p)
        if let o = outlines[k] { return o }
        let o = p.normalized(using: .winding)
        if outlines.count > 200 { outlines.removeAll() }
        outlines[k] = o
        return o
    }

    /// zoom and pan so a place fills most of the map
    private func fly(to id: String?) {
        guard let geo = model.geometry, viewSize.width > 0 else { return }
        let states = model.borders.map { expanded ? $0.statePathsExpanded : $0.statePaths } ?? (expanded ? geo.statePathsExpanded : geo.statePaths)
        guard let id, let p = states[id] ?? geo.expandedPaths[id] else {
            withAnimation(.easeInOut(duration: 0.45)) { zoom = 1; pan = .zero }
            return
        }
        let box = p.boundingBoxOfPath.insetBy(dx: -2, dy: -2)
        let world = expanded ? geo.world : geo.frame.insetBy(dx: -4, dy: -4)
        let base = min(viewSize.width / world.width, viewSize.height / world.height)
        let k = min(40, max(1, 0.8 * min(viewSize.width / (box.width * base), viewSize.height / (box.height * base))))
        let s = base * k
        let tx0 = (viewSize.width - world.width * s) / 2 - world.minX * s
        let ty0 = (viewSize.height - world.height * s) / 2 - world.minY * s
        withAnimation(.easeInOut(duration: 0.45)) {
            zoom = k
            pan = CGSize(width: viewSize.width / 2 - box.midX * s - tx0, height: viewSize.height / 2 - box.midY * s - ty0)
        }
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 4)
            .onChanged { v in
                let start = dragStart ?? pan
                if dragStart == nil { dragStart = pan }
                pan = CGSize(width: start.width + v.translation.width, height: start.height + v.translation.height)
            }
            .onEnded { _ in dragStart = nil }
    }
    private var magnify: some Gesture {
        MagnifyGesture()
            .onChanged { v in
                let start = pinchStart ?? zoom
                if pinchStart == nil { pinchStart = zoom }
                zoom = min(40, max(1, start * v.magnification))
            }
            .onEnded { _ in pinchStart = nil }
    }

    struct Snapshot {
        let results: Results
        let layer: MapLayer
        let counties: [Double]
        let districts: DistrictPaths?
        let selected: String?
        let hover: String?
        let expanded: Bool
        let zoom: CGFloat
        let pan: CGSize
        let dark: Bool
        let version: Int
        let borders: BorderOverlay?
        let overlay: MapOverlayPaths?
        let cities: Bool
        let towns: Bool
        let roads: Bool
        let precincts: (place: String, paths: [CGPath])?
        let precinctColors: [Double]
        let pieceColors: [Double]
    }

    private func draw(_ ctx: GraphicsContext, _ size: CGSize, _ geo: MapGeometry, _ snap: Snapshot) {
        let pal = Palette(dark: snap.dark)
        let expanded = snap.expanded
        let t = transform(size, geo)
        let results = snap.results
        let parties = results.parties
        let byId = Dictionary(results.entities.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let ov = snap.borders
        let states = ov.map { expanded ? $0.statePathsExpanded : $0.statePaths } ?? (expanded ? geo.statePathsExpanded : geo.statePaths)
        let s = t.a
        func path(_ p: CGPath) -> Path { p.placed(t) }
        func fill(_ p: CGPath, _ cols: [RGB]) {
            if cols.count == 1 { ctx.fill(path(p), with: .color(cols[0].color)); return }
            // a tie: stripes of the tied parties' colours
            ctx.fill(path(p), with: .color(cols[0].color))
            var c = ctx
            c.clip(to: path(p))
            let box = path(p).boundingRect
            let band: CGFloat = 4
            var x = box.minX - box.height
            var i = 0
            while x < box.maxX {
                var stripe = Path()
                stripe.move(to: CGPoint(x: x, y: box.maxY)); stripe.addLine(to: CGPoint(x: x + band, y: box.maxY))
                stripe.addLine(to: CGPoint(x: x + band + box.height, y: box.minY)); stripe.addLine(to: CGPoint(x: x + box.height, y: box.minY))
                c.fill(stripe, with: .color(cols[i % cols.count].color))
                x += band; i += 1
            }
        }

        // the boxes the Expanded map puts far-off places in
        if expanded {
            for b in geo.boxes {
                let r = CGRect(x: b.rect.minX, y: b.rect.minY, width: b.rect.width, height: b.rect.height).applying(t)
                ctx.stroke(Path(roundedRect: r, cornerRadius: 4), with: .color(.secondary.opacity(0.5)), lineWidth: 0.8)
                ctx.draw(Text(b.label).font(.caption2).foregroundStyle(.secondary), at: CGPoint(x: r.minX + 6, y: r.minY + 4), anchor: .topLeading)
            }
        }

        // the Expanded map's own places, under the districts and precincts of whichever one is open
        if expanded {
            for (id, p) in geo.expandedPaths {
                let cols = pal.entity(byId[id], parties)
                fill(p, cols)
                if p.boundingBoxOfPath.width * s < 4 { ctx.stroke(path(p), with: .color(cols[0].color), lineWidth: 2) }
                ctx.stroke(path(p), with: .color(pal.line), lineWidth: 0.6)
            }
        }
        // district lines, in ink so they stand out from the palest and the deepest fills, wider as the map
        // is zoomed in. They're the lines between districts alone (the engine works them out): a district is
        // drawn as its counties, whose outlines would put every county line on the map as well.
        let ink: Color = snap.dark ? .white : .black
        let districtInk = ink.opacity(snap.dark ? 0.8 : 0.7)
        let districtWidth = min(2, max(0.8, 0.55 * s + 0.25))
        func placed(_ id: String, _ p: CGPath) -> CGPath {
            guard id == "AK" && expanded else { return p }
            var tt = geo.akTransform
            return p.copy(using: &tt) ?? p
        }
        /// a place's districts, by result; its lines go on `edges`
        func districts(_ id: String, _ dp: DistrictPaths, _ edges: CGMutablePath) {
            for d in dp.byPlace[id] ?? [] {
                let p = path(placed(id, d.path)), color = pal.margin(d.winner, d.margin, parties).color
                // an edited state's precincts: a hairline of the district's own colour closes the gaps between them
                if dp.loose.contains(id) { ctx.stroke(p, with: .color(color), lineWidth: 1) }
                ctx.fill(p, with: .color(color))
            }
            if let l = dp.lines[id] { edges.addPath(placed(id, l)) }
        }
        func strokeDistricts(_ edges: CGPath, _ width: CGFloat) {
            ctx.stroke(path(edges), with: .color(districtInk), style: StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round))
        }

        let layer = snap.layer
        let counties = expanded ? geo.countyPathsExpanded : geo.countyPaths
        switch layer {
        case .counties where snap.counties.count == counties.count * 2:
            for (i, p) in counties.enumerated() {
                // water: a county in no state isn't drawn
                if let ov, ov.coast != nil, i < ov.owners.count, ov.owners[i] == nil { continue }
                let w = Int(snap.counties[i * 2])
                if w >= 0 { ctx.fill(path(p), with: .color(pal.margin(w, snap.counties[i * 2 + 1], parties).color)) }
                else if let id = ov.map({ i < $0.owners.count ? $0.owners[i] : nil }) ?? geo.fipsToId[geo.countyState[i]] { fill(p, pal.entity(byId[id], parties)) }
            }
            // a county split between states: each state's part, with its own result
            if let ov, ov.pieces.count * 2 == snap.pieceColors.count {
                for (i, pc) in ov.pieces.enumerated() where !(expanded && geo.countyState[pc.ci] == "02") {
                    let w = Int(snap.pieceColors[i * 2])
                    if pc.state.isEmpty { var c = ctx; c.blendMode = .clear; c.fill(path(pc.path), with: .color(.black)); continue }
                    ctx.fill(path(pc.path), with: .color(w >= 0 ? pal.margin(w, snap.pieceColors[i * 2 + 1], parties).color : pal.tile.color))
                }
            }
            ctx.stroke(path(geo.countyLines), with: .color(pal.line.opacity(0.55)), lineWidth: max(0.25, 0.35 * s / 2))
        case .districts where snap.districts != nil && !(snap.districts!.byPlace.isEmpty):
            let dp = snap.districts!
            let edges = CGMutablePath()
            for (id, p) in states {
                if dp.byPlace[id] != nil { districts(id, dp, edges) } else { fill(p, pal.entity(byId[id], parties)) }
            }
            strokeDistricts(edges, districtWidth)
        default:
            for (id, p) in states { fill(p, pal.entity(byId[id], parties)) }
            // a county split between states: each state's part in that state's colour
            for pc in ov?.pieces ?? [] where !(expanded && geo.countyState[pc.ci] == "02") {
                // the part in no state is bare, like a county in none
                if pc.state.isEmpty { var c = ctx; c.blendMode = .clear; c.fill(path(pc.path), with: .color(.black)) } else { fill(pc.path, pal.entity(byId[pc.state], parties)) }
            }
            // an opened state shows its districts
            if layer == .states, let sel = snap.selected, states[sel] != nil, let dp = snap.districts, dp.byPlace[sel] != nil {
                let edges = CGMutablePath()
                districts(sel, dp, edges)
                strokeDistricts(edges, max(1.2, districtWidth))
            }
        }
        // the open state's precincts, coloured by their winner and margin. The state lines go under them and
        // the state is outlined by a halo round its precincts: with precincts moved between states, its
        // county outline (and the lines between states) no longer follow its edge.
        let openPrecincts: (place: String, paths: [CGPath])? = {
            guard let pp = snap.precincts, snap.selected == pp.place, snap.precinctColors.count == pp.paths.count * 2, !(expanded && pp.place == "AK") else { return nil }
            return pp
        }()
        if let pp = openPrecincts {
            ctx.stroke(path(ov.map { expanded ? $0.linesExpanded : $0.lines } ?? (expanded ? geo.stateLinesExpanded : geo.stateLines)), with: .color(pal.line), lineWidth: max(0.6, 0.9 * s / 2))
            for p in pp.paths { ctx.stroke(path(p), with: .color(.accentColor), lineWidth: 4.6) }
            var cols: [Color] = []
            cols.reserveCapacity(pp.paths.count)
            for i in pp.paths.indices {
                let w = Int(snap.precinctColors[i * 2])
                cols.append(w >= 0 ? pal.margin(w, snap.precinctColors[i * 2 + 1], parties).color : pal.tile.color)
            }
            // a stroke in each precinct's own colour closes the hairline gaps between simplified shapes
            for (i, p) in pp.paths.enumerated() { ctx.stroke(path(p), with: .color(cols[i]), lineWidth: 1.2) }
            for (i, p) in pp.paths.enumerated() {
                ctx.fill(path(p), with: .color(cols[i]))
                if s > 3 { ctx.stroke(path(p), with: .color(pal.line.opacity(0.35)), lineWidth: 0.25) }
            }
        }
        if snap.roads, let o = snap.overlay { OverlayDraw.roads(ctx, o, t, land: expanded ? geo.landExpanded : geo.land, dark: snap.dark) }
        if openPrecincts == nil {
            // among districts, the states' lines are ink too, and wider, so they still read as the states'
            let byDistrict = layer == .districts && !(snap.districts?.byPlace.isEmpty ?? true)
            ctx.stroke(path(ov.map { expanded ? $0.linesExpanded : $0.lines } ?? (expanded ? geo.stateLinesExpanded : geo.stateLines)), with: .color(byDistrict ? ink : pal.line), lineWidth: byDistrict ? districtWidth + 1 : max(0.6, 0.9 * s / 2))
        }
        ctx.stroke(path((expanded ? ov?.coastExpanded : ov?.coast) ?? (expanded ? geo.nationExpanded : geo.nation)), with: .color(.secondary.opacity(0.6)), lineWidth: 0.6)

        // the open place, and the one under the pointer
        if openPrecincts == nil, let sel = snap.selected, let p = states[sel] ?? geo.expandedPaths[sel] {
            ctx.stroke(path(MapView.outline(p)), with: .color(.accentColor), lineWidth: 2.5)
        }
        if let h = snap.hover, let p = states[h] ?? geo.expandedPaths[h] {
            ctx.stroke(path(MapView.outline(p)), with: .color(.primary.opacity(0.7)), lineWidth: 1.4)
        }

        let showPlaces = (snap.cities || snap.towns) && snap.overlay != nil
        if showPlaces, let o = snap.overlay { OverlayDraw.places(ctx, o, cities: snap.cities, towns: snap.towns, t, size: size, dark: snap.dark) }

        // electoral votes or seats on each state, when they fit (not under the place names)
        if s > 0.6 && !showPlaces {
            for (id, p) in states {
                guard let e = byId[id], e.total > 0 else { continue }
                let box = p.boundingBoxOfPath.applying(t)
                guard box.width > 22, box.height > 16 else { continue }
                let fillCol = pal.entity(e, parties)[0]
                let ink: Color = fillCol.luminance > 0.55 ? .black.opacity(0.75) : .white
                ctx.draw(Text("\(e.total)").font(.system(size: min(13, max(9, box.width / 5)), weight: .semibold)).foregroundStyle(ink), at: CGPoint(x: box.midX, y: box.midY))
            }
        }
    }

    @ViewBuilder private func tooltip(_ size: CGSize) -> some View {
        if let h = hover, let e = results.entities.first(where: { $0.id == h.id }) {
            let parties = results.parties
            VStack(alignment: .leading, spacing: 3) {
                Text(e.name).font(.headline)
                ForEach(Array(e.shares.enumerated().sorted { $0.element > $1.element }.prefix(3)), id: \.offset) { j, v in
                    if j < parties.count && v > 0 {
                        HStack(spacing: 6) {
                            Circle().fill(Palette(dark: scheme == .dark).party(parties[j]).color).frame(width: 8, height: 8)
                            Text(parties[j].short).frame(minWidth: 40, alignment: .leading)
                            Text(model.pct(v, 1)).monospacedDigit()
                            if e.seats.indices.contains(j), e.seats[j] > 0 { Text("· \(e.seats[j])").foregroundStyle(.secondary).monospacedDigit() }
                        }
                        .font(.callout)
                    }
                }
            }
            .padding(8)
            .glassPanel(cornerRadius: 8)
            .shadow(radius: 4, y: 2)
            .offset(x: min(h.at.x + 14, size.width - 200), y: min(h.at.y + 14, size.height - 110))
            .allowsHitTesting(false)
        }
    }
}
