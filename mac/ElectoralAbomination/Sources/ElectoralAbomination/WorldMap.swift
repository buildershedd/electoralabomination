import SwiftUI

/// The world's land as longitude and latitude (radians), from data/w/geo.json: the same shapes the
/// web app's flat and globe maps draw. Each place keeps its rings and a cap round its middle (for
/// leaving out what's on the far side of the globe).
final class WorldShapes: @unchecked Sendable {
    struct Place {
        let id: String
        /// rings of (λ, φ) in radians
        let rings: [[SIMD2<Double>]]
        /// the middle, as a unit vector, and the angle from it that holds the whole place
        let mid: SIMD3<Double>
        let radius: Double
        let lonBox: (Double, Double)
    }
    let places: [Place]

    init(places: [Place]) { self.places = places }

    static func load(_ url: URL) -> WorldShapes? {
        guard let data = try? Data(contentsOf: url),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let feats = obj["features"] as? [[String: Any]] else { return nil }
        var out: [Place] = []
        out.reserveCapacity(feats.count)
        let d = Double.pi / 180
        for f in feats {
            guard let props = f["properties"] as? [String: Any], let id = props["abbr"] as? String,
                  let g = f["geometry"] as? [String: Any], let type = g["type"] as? String else { continue }
            var polys: [[[ [Double] ]]] = []
            if type == "Polygon", let c = g["coordinates"] as? [[[Double]]] { polys = [c] }
            else if type == "MultiPolygon", let c = g["coordinates"] as? [[[[Double]]]] { polys = c }
            var rings: [[SIMD2<Double>]] = []
            for poly in polys {
                // outer rings only: the outline (holes were closed when the file was made)
                guard let ring = poly.first, ring.count >= 4 else { continue }
                // longitudes unwrapped along the ring, so one crossing the date line stays whole
                var r: [SIMD2<Double>] = []
                r.reserveCapacity(ring.count)
                var prev: Double? = nil
                for p in ring where p.count >= 2 {
                    var lon = p[0] * d
                    if let q = prev {
                        while lon - q > .pi { lon -= 2 * .pi }
                        while lon - q < -.pi { lon += 2 * .pi }
                    }
                    prev = lon
                    r.append(SIMD2(lon, max(-1.55, min(1.55, p[1] * d))))
                }
                rings.append(r)
            }
            guard !rings.isEmpty else { continue }
            var sum = SIMD3<Double>(0, 0, 0)
            var lo = Double.infinity, hi = -Double.infinity
            for r in rings { for p in r { sum += unit(p); lo = min(lo, p.x); hi = max(hi, p.x) } }
            let len = (sum * sum).sum().squareRoot()
            let mid = len > 1e-9 ? sum / len : SIMD3(1, 0, 0)
            var rad = 0.0
            for r in rings { for p in r { rad = max(rad, acos(max(-1, min(1, (unit(p) * mid).sum())))) } }
            out.append(Place(id: id, rings: rings, mid: mid, radius: rad, lonBox: (lo, hi)))
        }
        return WorldShapes(places: out)
    }

    /// An edited US map's holders, from the engine's holderShapes(): {states, holders: [[id, polygons]]}
    /// in degrees. Also the states they replace.
    static func holders(_ json: String) -> (WorldShapes, Set<String>)? {
        guard let data = json.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let hs = obj["holders"] as? [[Any]] else { return nil }
        let states = Set(obj["states"] as? [String] ?? [])
        let d = Double.pi / 180
        var out: [Place] = []
        for h in hs {
            guard h.count == 2, let id = h[0] as? String, let polys = h[1] as? [[[Double]]] else { continue }
            let rings: [[SIMD2<Double>]] = polys.compactMap { ring in
                ring.count >= 4 ? ring.compactMap { $0.count >= 2 ? SIMD2($0[0] * d, $0[1] * d) : nil } : nil
            }
            guard !rings.isEmpty else { continue }
            var sum = SIMD3<Double>(0, 0, 0)
            var lo = Double.infinity, hi = -Double.infinity
            for r in rings { for p in r { sum += unit(p); lo = min(lo, p.x); hi = max(hi, p.x) } }
            let len = (sum * sum).sum().squareRoot()
            let mid = len > 1e-9 ? sum / len : SIMD3(1, 0, 0)
            var rad = 0.0
            for r in rings { for p in r { rad = max(rad, acos(max(-1, min(1, (unit(p) * mid).sum())))) } }
            out.append(Place(id: id, rings: rings, mid: mid, radius: rad, lonBox: (lo, hi)))
        }
        return (WorldShapes(places: out), states)
    }

    static func unit(_ p: SIMD2<Double>) -> SIMD3<Double> {
        SIMD3(cos(p.y) * cos(p.x), cos(p.y) * sin(p.x), sin(p.y))
    }
}

/// A place's real constituencies (Britain, Germany, Japan and South Korea), from the engine's seatLand():
/// each one's rings and the lines between them. They run a little out over the sea and the next place, so
/// they're drawn clipped to the place's own land.
final class SeatShapes: @unchecked Sendable {
    struct Seat {
        let rings: [[SIMD2<Double>]]
        /// west, south, east and north, in radians
        let box: SIMD4<Double>
    }
    let seats: [Seat]
    let lines: [[SIMD2<Double>]]

    init(_ json: String) {
        let obj = json.data(using: .utf8).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? nil
        let d = Double.pi / 180
        func run(_ v: [Double]) -> [SIMD2<Double>] { stride(from: 0, to: v.count - 1, by: 2).map { SIMD2(v[$0] * d, v[$0 + 1] * d) } }
        seats = (obj?["seats"] as? [[[Double]]] ?? []).map { rings in
            let rs = rings.map(run)
            var b = SIMD4(Double.infinity, Double.infinity, -Double.infinity, -Double.infinity)
            for r in rs { for p in r { b = SIMD4(min(b.x, p.x), min(b.y, p.y), max(b.z, p.x), max(b.w, p.y)) } }
            return Seat(rings: rs, box: b)
        }
        lines = (obj?["lines"] as? [[Double]] ?? []).map(run)
    }
}

/// The view: where the map is looking (its middle, in radians) and how close.
struct WorldView: Equatable {
    var lon: Double = -1.7
    var lat: Double = 0.65
    /// how much of the world fits: 1 is the region framed
    var fit: Double = 1
}

/// The world map, flat (Mercator) or as a globe (orthographic), with the results on the places of the
/// map and the rest of the world's land faint, as the web app's flat and globe views draw it.
/// Drag to move (turn the globe), pinch or use the zoom buttons, click a place to open it.
struct WorldMapView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    /// for election night: results to draw instead of the model's, and the constituencies called so far
    var override: Results? = nil
    var seatOverride: [SeatRun]? = nil
    var interactive = true
    @Binding var zoom: CGFloat
    @State private var view = WorldView()
    @State private var dragFrom: WorldView? = nil
    @State private var pinchStart: CGFloat? = nil
    @State private var hover: (id: String, seat: Int?, at: CGPoint)? = nil
    @State private var framedFor = ""
    @State private var picker = PickBox()

    /// the last frame's shapes, for finding the place under the pointer
    final class PickBox {
        var shapes: [(id: String, path: Path)] = []
        /// the constituencies drawn, by place
        var seats: [String: [(i: Int, path: Path)]] = [:]
        func hit(_ p: CGPoint) -> String? {
            for s in shapes.reversed() where s.path.contains(p, eoFill: false) { return s.id }
            return nil
        }
        /// the place under a point, and which of its constituencies
        func find(_ p: CGPoint) -> (id: String, seat: Int?)? {
            hit(p).map { id in (id, seats[id]?.first { $0.path.contains(p, eoFill: true) }?.i) }
        }
    }

    init(override: Results? = nil, seats: [SeatRun]? = nil, interactive: Bool = true, zoom: Binding<CGFloat> = .constant(1)) {
        self.override = override
        self.seatOverride = seats
        self.interactive = interactive
        self._zoom = zoom
    }

    private var globe: Bool { model.mapView != "flat" }
    private var results: Results { override ?? model.results }
    private var seatRuns: [SeatRun] { !model.showSeats ? [] : override == nil ? model.seatRuns : (seatOverride ?? []) }

    var body: some View {
        GeometryReader { proxy in
            if let world = model.world {
                let snap = Snap(results: results, places: model.mapPlaces, holders: model.holders, holderStates: model.holderStates, view: view, zoom: zoom, globe: globe,
                                other: model.showOtherLand, dark: scheme == .dark, selected: interactive ? model.selected : nil, hover: hover?.id, hoverSeat: hover?.seat,
                                seats: seatRuns, seatShapes: model.seatShapes, version: model.version)
                Canvas(opaque: false, rendersAsynchronously: false) { ctx, size in
                    draw(ctx, size, world, snap)
                }
                .contentShape(Rectangle())
                .gesture(drag(proxy.size))
                .simultaneousGesture(magnify)
                .onTapGesture(coordinateSpace: .local) { pt in
                    guard let owner = picker.hit(pt) else { return }
                    model.select(owner == model.selected ? nil : owner)
                }
                .onContinuousHover { phase in
                    switch phase {
                    case .active(let pt): hover = picker.find(pt).map { ($0.id, $0.seat, pt) }
                    case .ended: hover = nil
                    }
                }
                .overlay(alignment: .topLeading) { tooltip(proxy.size) }
                .allowsHitTesting(interactive)
                .onAppear { frame(world); focus(world) }
                // an opened place fills the view; closing it goes back to the whole map
                .onChange(of: model.selected) { _, id in
                    guard interactive else { return }
                    if id == nil { framedFor = ""; frame(world) } else { focus(world) }
                }
                .onChange(of: model.mapPlaces) { a, b in
                    // another map starts at its own full view
                    if a.keys != b.keys { zoom = 1 }
                    frame(world)
                    focus(world)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(model.t("map.region"))
                .accessibilityValue(results.headline)
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .onChange(of: zoom) { _, z in if z <= 1.001, let w = model.world { framedFor = ""; frame(w); focus(w) } }
    }

    struct Snap {
        let results: Results
        let places: [String: String]
        let holders: WorldShapes?
        let holderStates: Set<String>
        let view: WorldView
        let zoom: CGFloat
        let globe: Bool
        let other: Bool
        let dark: Bool
        let selected: String?
        let hover: String?
        let hoverSeat: Int?
        let seats: [SeatRun]
        let seatShapes: [String: SeatShapes]
        let version: Int
    }

    /// Frame the map's places: look at their middle, close enough that they fill the view.
    private func frame(_ world: WorldShapes) {
        let key = model.mapPlaces.keys.sorted().joined(separator: ",")
        guard key != framedFor else { return }
        framedFor = key
        let on = world.places.filter { model.mapPlaces[$0.id] != nil }
        guard !on.isEmpty else { view = WorldView(lon: 0, lat: 0.35, fit: 3); return }
        // the middle of the places, by the median of their middles (an overseas place far off doesn't pull it)
        let lons = on.map { atan2($0.mid.y, $0.mid.x) }.sorted()
        let lats = on.map { asin(max(-1, min(1, $0.mid.z))) }.sorted()
        let lon = lons[lons.count / 2], lat = lats[lats.count / 2]
        let c = WorldShapes.unit(SIMD2(lon, lat))
        // one place alone: all of it
        if on.count == 1 {
            view = WorldView(lon: lon, lat: lat, fit: max(1, min(14, 0.94 / max(0.02, on[0].radius))))
            return
        }
        // how far the places reach from there (the near 90% of them)
        let reach = on.map { acos(max(-1, min(1, ($0.mid * c).sum()))) + $0.radius * 0.5 }.sorted()
        let r = reach[min(reach.count - 1, Int(Double(reach.count) * 0.9))]
        view = WorldView(lon: lon, lat: lat, fit: max(1, min(14, 1.2 / max(0.06, r))))
    }

    /// Frame the open place: its largest piece, and whatever of it lies near (not what's across an ocean).
    private func focus(_ world: WorldShapes) {
        guard interactive, let sel = model.selected else { return }
        let of = (world.places + (model.holders?.places ?? [])).filter { $0.id == sel || model.mapPlaces[$0.id] == sel }
        guard let main = of.max(by: { $0.radius < $1.radius }) else { return }
        func away(_ p: WorldShapes.Place) -> Double { acos(max(-1, min(1, (p.mid * main.mid).sum()))) }
        let reach = of.filter { away($0) < 0.6 }.map { away($0) + $0.radius }.max() ?? main.radius
        view = WorldView(lon: atan2(main.mid.y, main.mid.x), lat: asin(max(-1, min(1, main.mid.z))), fit: max(1, min(14, 0.8 / max(0.02, reach))))
    }

    /// pixels a radian: the globe's radius, or the flat map's scale
    private func scale(_ size: CGSize, _ v: WorldView) -> Double {
        let base = Double(min(size.width, size.height)) / 2 - 8
        return base * v.fit * Double(zoom) * (globe ? 1 : 0.62)
    }

    private func drag(_ size: CGSize) -> some Gesture {
        DragGesture(minimumDistance: 3)
            .onChanged { g in
                let from = dragFrom ?? view
                if dragFrom == nil { dragFrom = view }
                let k = scale(size, from)
                var v = from
                v.lon = from.lon - Double(g.translation.width) / k
                // round the world: the middle stays within one turn (the flat map draws a copy either side)
                while v.lon > .pi { v.lon -= 2 * .pi }
                while v.lon < -.pi { v.lon += 2 * .pi }
                if globe {
                    v.lat = max(-1.5, min(1.5, from.lat + Double(g.translation.height) / k))
                } else {
                    // Mercator: move the middle by the drag's height in the projected plane
                    let y = mercY(from.lat) + Double(g.translation.height) / k
                    v.lat = max(-1.35, min(1.35, 2 * atan(exp(y)) - .pi / 2))
                }
                view = v
            }
            .onEnded { _ in dragFrom = nil }
    }
    private var magnify: some Gesture {
        MagnifyGesture()
            .onChanged { g in
                let start = pinchStart ?? zoom
                if pinchStart == nil { pinchStart = zoom }
                zoom = min(60, max(0.3, start * g.magnification))
            }
            .onEnded { _ in pinchStart = nil }
    }

    private func mercY(_ lat: Double) -> Double { log(tan(.pi / 4 + max(-1.5, min(1.5, lat)) / 2)) }

    private func draw(_ ctx: GraphicsContext, _ size: CGSize, _ world: WorldShapes, _ snap: Snap) {
        let pal = Palette(dark: snap.dark)
        let v = snap.view
        let k = scale(size, v)
        let cx = Double(size.width) / 2, cy = Double(size.height) / 2
        let parties = snap.results.parties
        let byId = Dictionary(snap.results.entities.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let sea = snap.dark ? Color(red: 0.06, green: 0.15, blue: 0.23) : Color(red: 0.80, green: 0.88, blue: 0.94)
        let ink = snap.dark ? Color(white: 0.85) : Color.black

        // the projection
        let sinC = sin(v.lat), cosC = cos(v.lat)
        let center = WorldShapes.unit(SIMD2(v.lon, v.lat))
        func globePt(_ p: SIMD2<Double>) -> CGPoint {
            let dl = p.x - v.lon
            let cp = cos(p.y)
            var x = cp * sin(dl)
            var y = cosC * sin(p.y) - sinC * cp * cos(dl)
            let cosc = sinC * sin(p.y) + cosC * cp * cos(dl)
            // the far side: pushed out to the rim, so a shape over the edge closes along it
            if cosc < 0 {
                let l = (x * x + y * y).squareRoot()
                if l > 1e-9 { x /= l; y /= l }
            }
            return CGPoint(x: cx + k * x, y: cy - k * y)
        }
        let my0 = mercY(v.lat)
        func flatPt(_ p: SIMD2<Double>, _ shift: Double) -> CGPoint {
            CGPoint(x: cx + k * (p.x + shift - v.lon), y: cy - k * (mercY(p.y) - my0))
        }

        // the sea, and the graticule every 15°
        if snap.globe {
            ctx.fill(Path(ellipseIn: CGRect(x: cx - k, y: cy - k, width: 2 * k, height: 2 * k)), with: .color(sea))
        } else {
            ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(sea))
        }
        var grat = Path()
        let step = Double.pi / 12
        for i in -11...12 {
            let lon = Double(i) * step
            var first = true
            for j in 0...72 {
                let lat = -1.48 + Double(j) * 2.96 / 72
                let p = SIMD2(lon, lat)
                if snap.globe && (WorldShapes.unit(p) * center).sum() < 0 { first = true; continue }
                let q = snap.globe ? globePt(p) : flatPt(p, (v.lon - lon > .pi ? 2 * .pi : v.lon - lon < -.pi ? -2 * .pi : 0))
                if first { grat.move(to: q); first = false } else { grat.addLine(to: q) }
            }
        }
        for i in -5...5 {
            let lat = Double(i) * step
            var first = true
            for j in 0...144 {
                let lon = v.lon - .pi + Double(j) * 2 * .pi / 144
                let p = SIMD2(lon, lat)
                if snap.globe && (WorldShapes.unit(p) * center).sum() < 0 { first = true; continue }
                let q = snap.globe ? globePt(p) : flatPt(p, 0)
                if first { grat.move(to: q); first = false } else { grat.addLine(to: q) }
            }
        }
        ctx.stroke(grat, with: .color((snap.dark ? Color.white : Color(red: 0, green: 0.16, blue: 0.31)).opacity(0.08)), lineWidth: 0.6)

        // each place's shape in this view (left out: the far side of the globe, and what's off the map
        // when the other land is hidden)
        let visibleCap = snap.globe ? Double.pi / 2 + 0.02 : 0
        var shapes: [(id: String, owner: String, path: Path, on: Bool, seams: Bool)] = []
        shapes.reserveCapacity(world.places.count)
        let minX = -k * 0.2, maxX = Double(size.width) + k * 0.2
        // an edited US map: the holders' land in place of the states
        let hold = snap.holders != nil ? snap.holderStates : []
        let list: [(WorldShapes.Place, Bool)] = world.places.map { ($0, false) } + (snap.holders?.places.map { ($0, true) } ?? [])
        for (pl, isHolder) in list {
            if !isHolder && hold.contains(pl.id) { continue }
            let on = isHolder || snap.places[pl.id] != nil
            let owner = isHolder ? pl.id : (snap.places[pl.id] ?? pl.id)
            if !on && !snap.other { continue }
            var path = Path()
            if snap.globe {
                if acos(max(-1, min(1, (pl.mid * center).sum()))) - pl.radius > visibleCap { continue }
                for r in pl.rings {
                    // a ring entirely behind the globe adds nothing
                    if !r.contains(where: { (WorldShapes.unit($0) * center).sum() >= 0 }) { continue }
                    for (i, p) in r.enumerated() { if i == 0 { path.move(to: globePt(p)) } else { path.addLine(to: globePt(p)) } }
                    path.closeSubpath()
                }
            } else {
                // the place, and its copies a world to either side (the map repeats across the date line)
                for shift in [-2 * Double.pi, 0, 2 * Double.pi] {
                    let x0 = cx + k * (pl.lonBox.0 + shift - v.lon), x1 = cx + k * (pl.lonBox.1 + shift - v.lon)
                    if x1 < minX || x0 > maxX { continue }
                    for r in pl.rings {
                        for (i, p) in r.enumerated() { if i == 0 { path.move(to: flatPt(p, shift)) } else { path.addLine(to: flatPt(p, shift)) } }
                        path.closeSubpath()
                    }
                }
            }
            if path.isEmpty { continue }
            shapes.append((pl.id, owner, path, on, isHolder))
        }

        // the coasts: every shape's outline in ink, then the land over it, so only the half out over
        // the water shows
        let coastW = max(1.0, min(2.4, 0.5 * k.squareRoot() / 6))
        var land = Path()
        for s in shapes { land.addPath(s.path) }
        ctx.stroke(land, with: .color(ink.opacity(0.85)), style: StrokeStyle(lineWidth: coastW, lineJoin: .miter))
        // the land off the map, faint
        var other = Path()
        for s in shapes where !s.on { other.addPath(s.path) }
        ctx.fill(other, with: .color(pal.tile.color))
        // the places on the map, by result
        var groups: [String: Path] = [:]
        var count: [String: Int] = [:]
        var seams: [String: Path] = [:]
        for s in shapes where s.on {
            groups[s.owner, default: Path()].addPath(s.path)
            count[s.owner, default: 0] += 1
            if s.seams { seams[s.owner, default: Path()].addPath(s.path) }
        }
        // each holder filled as one shape: filled piece by piece, the antialiased edges between its
        // states or counties let the coast's ink show through as lines
        for (o, g) in groups {
            let cols = pal.entity(byId[o], parties)
            ctx.fill(g, with: .color(cols[0].color))
            // an edited holder's counties and precincts: a hairline of its own colour as well
            if let sp = seams[o] { ctx.stroke(sp, with: .color(cols[0].color), lineWidth: 0.9) }
        }
        // the real constituencies, each by its winner and margin, clipped to their place's land
        var seatPaths: [String: [(i: Int, path: Path)]] = [:]
        let window = CGRect(origin: .zero, size: size)
        let ppd = k * .pi / 180
        for run in snap.seats {
            guard let g = groups[run.place], let sh = snap.seatShapes[run.place], sh.seats.count * 2 == run.results.count else { continue }
            var drawn: [(i: Int, path: Path)] = []
            var byColour: [RGB: Path] = [:]
            var lines = Path()
            for shift in snap.globe ? [0] : [-2 * Double.pi, 0, 2 * Double.pi] {
                func pt(_ p: SIMD2<Double>) -> CGPoint { snap.globe ? globePt(p) : flatPt(p, shift) }
                for (i, s) in sh.seats.enumerated() {
                    // left out: what's outside the window
                    let c = [SIMD2(s.box.x, s.box.y), SIMD2(s.box.z, s.box.y), SIMD2(s.box.z, s.box.w), SIMD2(s.box.x, s.box.w)].map(pt)
                    let xs = c.map(\.x), ys = c.map(\.y)
                    let r = CGRect(x: xs.min()!, y: ys.min()!, width: xs.max()! - xs.min()!, height: ys.max()! - ys.min()!)
                    if !r.insetBy(dx: -2 - r.width * 0.2, dy: -2 - r.height * 0.2).intersects(window) { continue }
                    var path = Path()
                    for ring in s.rings { path.addLines(ring.map(pt)); path.closeSubpath() }
                    drawn.append((i, path))
                    let w = Int(run.results[2 * i])
                    byColour[w < 0 ? pal.tile : pal.margin(w, run.results[2 * i + 1], parties), default: Path()].addPath(path)
                }
                if !drawn.isEmpty { for l in sh.lines { lines.addLines(l.map(pt)) } }
            }
            guard !drawn.isEmpty else { continue }
            ctx.drawLayer { c in
                c.clip(to: g)
                for (col, p) in byColour { c.fill(p, with: .color(col.color), style: FillStyle(eoFill: true)) }
                // the lines between them come in as the map gets closer: from far off they'd be all there was to see
                let seen = min(1, (ppd - 5) / 25)
                if seen > 0 { c.stroke(lines, with: .color(pal.line.opacity(0.85 * seen)), lineWidth: max(0.35, min(0.9, 0.1 * ppd.squareRoot()))) }
                if snap.hover == run.place, let i = snap.hoverSeat, let s = drawn.first(where: { $0.i == i }) {
                    c.stroke(s.path, with: .color(.primary.opacity(0.85)), lineWidth: 1.6)
                }
            }
            seatPaths[run.place] = drawn
        }

        // the lines between the places on the map, only where the holder changes: each holder's
        // outline stroked outside itself (so lines inside one holder, between the states or
        // countries a world government or an edited map joins, don't show)
        let lw = max(0.45, min(1.3, 0.12 * (k / 40).squareRoot() * 3))
        // a holder of one shape has no inside lines: those are stroked together, at full width. An edited
        // holder is one shape too, but of many counties side by side, so it has them.
        func joined(_ o: String) -> Bool { (count[o] ?? 0) > 1 || seams[o] != nil }
        func around(_ g: Path, _ color: Color, _ w: CGFloat) {
            ctx.drawLayer { c in
                c.clip(to: g, options: .inverse)
                c.stroke(g, with: .color(color), lineWidth: 2 * w)
            }
        }
        var single = Path()
        for (o, g) in groups where !joined(o) { single.addPath(g) }
        ctx.stroke(single, with: .color(pal.line.opacity(0.9)), lineWidth: lw)
        for (o, g) in groups where joined(o) { around(g, pal.line.opacity(0.9), lw) }

        // the open place and the one under the pointer (every shape of its holder)
        func outline(_ owner: String, _ color: Color, _ w: CGFloat) {
            guard let p = groups[owner] else { return }
            if joined(owner) { around(p, color, w) } else { ctx.stroke(p, with: .color(color), lineWidth: w) }
        }
        if let sel = snap.selected { outline(sel, .accentColor, 2.5) }
        if let h = snap.hover { outline(h, .primary.opacity(0.75), 1.4) }

        // seats or electoral votes on each holder, where they fit
        var boxes: [String: CGRect] = [:]
        for s in shapes where s.on {
            let owner = s.owner
            let b = s.path.boundingRect
            if let o = boxes[owner], o.width * o.height >= b.width * b.height { continue }
            boxes[owner] = b
        }
        for (owner, box) in boxes where seatPaths[owner] == nil {
            guard let e = byId[owner], e.total > 0, box.width > 22, box.height > 16 else { continue }
            let fillCol = pal.entity(e, parties)[0]
            let tint: Color = fillCol.luminance > 0.55 ? .black.opacity(0.75) : .white
            ctx.draw(Text("\(e.total)").font(.system(size: min(13, max(9, box.width / 5)), weight: .semibold)).foregroundStyle(tint), at: CGPoint(x: box.midX, y: box.midY))
        }

        // keep the shapes for the pointer (the land off the map can't be picked)
        picker.seats = seatPaths
        picker.shapes = shapes.filter { $0.on }.map { ($0.owner, $0.path) }
    }

    @ViewBuilder private func tooltip(_ size: CGSize) -> some View {
        if let h = hover, let e = results.entities.first(where: { $0.id == h.id }) {
            let parties = results.parties
            // a constituency: its name and its own vote (shares of 1; a place's are of 100)
            let run = h.seat.flatMap { i in seatRuns.first { $0.place == h.id && $0.shares.indices.contains(i) && $0.names.indices.contains(i) } }
            let shares = run.map { $0.shares[h.seat!].map { $0 * 100 } } ?? e.shares
            VStack(alignment: .leading, spacing: 3) {
                Text(run.map { $0.names[h.seat!] } ?? e.name).font(.headline)
                if run != nil { Text(e.name).font(.caption).foregroundStyle(.secondary) }
                ForEach(Array(shares.enumerated().sorted { $0.element > $1.element }.prefix(3)), id: \.offset) { j, v in
                    if j < parties.count && v > 0 {
                        HStack(spacing: 6) {
                            Circle().fill(Palette(dark: scheme == .dark).party(parties[j]).color).frame(width: 8, height: 8)
                            Text(parties[j].short).frame(minWidth: 40, alignment: .leading)
                            Text(model.pct(v, 1)).monospacedDigit()
                            if run == nil, e.seats.indices.contains(j), e.seats[j] > 0 { Text("· \(e.seats[j])").foregroundStyle(.secondary).monospacedDigit() }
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
