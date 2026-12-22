import SwiftUI
import CoreGraphics

/// The map's shapes as Core Graphics paths, built once from the engine's geometry (Albers USA units).
final class MapGeometry: @unchecked Sendable {
    let frame: CGRect
    /// the Expanded map's extent (the 50 states plus the Expanded places and their boxes)
    let world: CGRect
    let countyPaths: [CGPath]
    let countyState: [String]
    /// entity id → its shape (the 50 states and DC, from their counties)
    let statePaths: [String: CGPath]
    /// the same, with Alaska moved into its box (the Expanded map)
    let statePathsExpanded: [String: CGPath]
    let countyPathsExpanded: [CGPath]
    let expandedPaths: [String: CGPath]
    let boxes: [(rect: CGRect, label: String)]
    let stateLines: CGPath
    let stateLinesExpanded: CGPath
    let countyLines: CGPath
    let nation: CGPath
    let nationExpanded: CGPath
    let fipsToId: [String: String]
    let akTransform: CGAffineTransform
    let hiTransform: CGAffineTransform
    /// Alaska's outline, moved into its box (the Expanded map draws it apart from the other lines)
    let akOutlineExpanded: CGPath
    /// Hawaii's outline, moved out from under Mexico
    let hiOutlineExpanded: CGPath
    /// all the land, for clipping roads (the simplified runs cut corners over bays and lakes)
    let land: CGPath
    let landExpanded: CGPath

    init(_ g: Geometry) {
        frame = CGRect(x: g.frame[0], y: g.frame[1], width: g.frame[2] - g.frame[0], height: g.frame[3] - g.frame[1])
        fipsToId = g.fipsToId
        akTransform = g.akMove.map { CGAffineTransform(a: $0.k, b: 0, c: 0, d: $0.k, tx: $0.tx, ty: $0.ty) } ?? .identity
        hiTransform = g.hiMove.map { CGAffineTransform(a: $0.k, b: 0, c: 0, d: $0.k, tx: $0.tx, ty: $0.ty) } ?? .identity
        var paths: [CGPath] = []
        var pathsX: [CGPath] = []
        var states: [String] = []
        var byState: [String: CGMutablePath] = [:]
        var byStateX: [String: CGMutablePath] = [:]
        // CGMutablePath is a class: a dictionary's default value is only stored when assigned
        func into(_ d: inout [String: CGMutablePath], _ k: String) -> CGMutablePath {
            if let p = d[k] { return p }
            let p = CGMutablePath(); d[k] = p; return p
        }
        for c in g.counties {
            let p = MapGeometry.polys(c.polys)
            paths.append(p)
            states.append(c.state)
            let id = g.fipsToId[c.state] ?? c.state
            into(&byState, id).addPath(p)
            if c.state == "02" || c.state == "15" {
                var t = c.state == "02" ? akTransform : hiTransform
                let moved = p.copy(using: &t) ?? p
                pathsX.append(moved)
                into(&byStateX, id).addPath(moved)
            } else {
                pathsX.append(p)
                into(&byStateX, id).addPath(p)
            }
        }
        countyPaths = paths
        countyPathsExpanded = pathsX
        countyState = states
        statePaths = byState
        statePathsExpanded = byStateX
        var exp: [String: CGPath] = [:]
        var w = frame
        for pl in g.expanded {
            let p = CGMutablePath()
            for r in pl.rings where r.count >= 4 {
                p.move(to: CGPoint(x: r[0], y: r[1]))
                var i = 2
                while i + 1 < r.count { p.addLine(to: CGPoint(x: r[i], y: r[i + 1])); i += 2 }
                p.closeSubpath()
            }
            exp[pl.id] = p
            w = w.union(p.boundingBoxOfPath)
        }
        expandedPaths = exp
        let l = CGMutablePath(), lx = CGMutablePath()
        for p in paths { l.addPath(p) }
        for p in pathsX { lx.addPath(p) }
        for p in exp.values { lx.addPath(p) }
        land = l
        landExpanded = lx
        boxes = g.boxes.map { (CGRect(x: $0.rect[0], y: $0.rect[1], width: $0.rect[2] - $0.rect[0], height: $0.rect[3] - $0.rect[1]), $0.label) }
        for b in boxes { w = w.union(b.rect) }
        world = w.insetBy(dx: -6, dy: -6)
        stateLines = MapGeometry.lines(g.stateLines)
        countyLines = MapGeometry.lines(g.countyLines)
        nation = MapGeometry.lines(g.nation)
        let ak = MapGeometry.lines(g.akLines)
        var t = akTransform
        let hi = MapGeometry.lines(g.hiLines ?? [])
        var ht = hiTransform
        let sx = CGMutablePath()
        sx.addPath(MapGeometry.lines(g.stateLinesNoAK))
        sx.addPath(ak, transform: t)
        sx.addPath(hi, transform: ht)
        akOutlineExpanded = ak.copy(using: &t) ?? ak
        hiOutlineExpanded = hi.copy(using: &ht) ?? hi
        stateLinesExpanded = sx
        let nx = CGMutablePath()
        nx.addPath(MapGeometry.lines(g.nationNoAK))
        nx.addPath(ak.copy(using: &t) ?? ak)
        nx.addPath(hi.copy(using: &ht) ?? hi)
        nationExpanded = nx
    }

    static func polys(_ polys: [[[Double]]]) -> CGPath {
        let p = CGMutablePath()
        for poly in polys {
            for r in poly where r.count >= 6 {
                p.move(to: CGPoint(x: r[0], y: r[1]))
                var i = 2
                while i + 1 < r.count { p.addLine(to: CGPoint(x: r[i], y: r[i + 1])); i += 2 }
                p.closeSubpath()
            }
        }
        return p
    }
    static func lines(_ ls: [[Double]]) -> CGPath {
        let p = CGMutablePath()
        for l in ls where l.count >= 4 {
            p.move(to: CGPoint(x: l[0], y: l[1]))
            var i = 2
            while i + 1 < l.count { p.addLine(to: CGPoint(x: l[i], y: l[i + 1])); i += 2 }
        }
        return p
    }

    /// The place under a point in map units (`override`: the states of an edited map).
    func hit(_ pt: CGPoint, expanded: Bool, override: [String: CGPath]? = nil) -> String? {
        let states = override ?? (expanded ? statePathsExpanded : statePaths)
        for (id, p) in states where p.boundingBoxOfPath.contains(pt) && p.contains(pt, using: .evenOdd) { return id }
        if expanded {
            for (id, p) in expandedPaths where p.boundingBoxOfPath.insetBy(dx: -3, dy: -3).contains(pt) {
                if p.contains(pt, using: .evenOdd) || p.boundingBoxOfPath.width < 8 { return id }
            }
        }
        return nil
    }
}

extension CGPath {
    /// This path moved and scaled into a Canvas. Core Graphics does it: SwiftUI's `Path.applying` goes back
    /// over a path for every point it adds, which took seconds for one path of many counties.
    func placed(_ t: CGAffineTransform) -> Path {
        var t = t
        return Path(copy(using: &t) ?? self)
    }
}

/// The districts layer's shapes: per place, each district's pieces as one path, with its winner and margin,
/// and the lines between the districts (the pieces are counties: their outlines would be county lines).
final class DistrictPaths: @unchecked Sendable {
    struct District { let path: CGPath; let winner: Int; let margin: Double }
    let byPlace: [String: [District]]
    let lines: [String: CGPath]
    /// places whose pieces leave hairline gaps between them
    let loose: Set<String>
    init(_ list: [PlaceDistricts]) {
        var out: [String: [District]] = [:]
        var ln: [String: CGPath] = [:]
        for pl in list {
            let edges = CGMutablePath()
            for run in pl.lines where run.count >= 4 {
                edges.move(to: CGPoint(x: run[0], y: run[1]))
                for i in stride(from: 2, to: run.count - 1, by: 2) { edges.addLine(to: CGPoint(x: run[i], y: run[i + 1])) }
            }
            ln[pl.place] = edges
            var merged: [Int: CGMutablePath] = [:]
            for piece in pl.pieces {
                let p = merged[piece.d] ?? CGMutablePath()
                p.addPath(MapGeometry.polys(piece.polys))
                merged[piece.d] = p
            }
            out[pl.place] = merged.sorted { $0.key < $1.key }.map { d, p in
                let r = d < pl.results.count ? pl.results[d] : [-1, 0]
                return District(path: p, winner: Int(r[0]), margin: r.count > 1 ? r[1] : 0)
            }
        }
        byPlace = out
        lines = ln
        loose = Set(list.filter { $0.loose }.map { $0.place })
    }
}

// ── colours ───────────────────────────────────────────────────────────────────
struct RGB: Hashable {
    var r: Double, g: Double, b: Double
    init(r: Double, g: Double, b: Double) { self.r = r; self.g = g; self.b = b }
    init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        let v = UInt32(s.prefix(6), radix: 16) ?? 0x888888
        r = Double((v >> 16) & 255) / 255; g = Double((v >> 8) & 255) / 255; b = Double(v & 255) / 255
    }
    func mix(_ o: RGB, _ t: Double) -> RGB {
        // t = 1: this colour; t = 0: the other
        RGB(r: o.r + (r - o.r) * t, g: o.g + (g - o.g) * t, b: o.b + (b - o.b) * t)
    }
    var color: Color { Color(red: r, green: g, blue: b) }
    var cg: CGColor { CGColor(red: r, green: g, blue: b, alpha: 1) }
    var luminance: Double { 0.2126 * r + 0.7152 * g + 0.0722 * b }
}

struct Palette {
    let dark: Bool
    var tile: RGB { dark ? RGB(r: 0.25, g: 0.25, b: 0.27) : RGB(r: 0.88, g: 0.89, b: 0.91) }
    var line: Color { dark ? Color(white: 0.12) : .white }
    func party(_ p: PartyResult) -> RGB { RGB(hex: dark ? (p.colorDark ?? p.color) : p.color) }
    func partyColor(_ hex: String, _ darkHex: String? = nil) -> Color { RGB(hex: dark ? (darkHex ?? hex) : hex).color }
    /// a place: the winner's colour, deeper for a bigger share of its seats (web: entityFill)
    func entity(_ e: EntityResult?, _ parties: [PartyResult]) -> [RGB] {
        guard let e, e.total > 0, e.live != "open" else { return [tile] }
        if e.plurality < 0 {
            let cols = e.tied.compactMap { $0 < parties.count ? party(parties[$0]) : nil }
            return cols.isEmpty ? [RGB(r: 0.6, g: 0.6, b: 0.6)] : cols
        }
        guard e.plurality < parties.count else { return [tile] }
        let share = Double(e.seats[e.plurality]) / Double(e.total)
        return [party(parties[e.plurality]).mix(tile, 0.38 + 0.62 * Swift.min(1, Swift.max(0, (share - 0.5) / 0.5)))]
    }
    /// a county or district: the winner's colour, deeper for a wider margin (web: marginShade)
    func margin(_ winner: Int, _ margin: Double, _ parties: [PartyResult]) -> RGB {
        guard winner >= 0, winner < parties.count else { return tile }
        return party(parties[winner]).mix(tile, 0.3 + 0.7 * Swift.min(1, margin / 0.35))
    }
}

/// Edited borders (made in the web app's borders editor, carried in share codes and .elabs files):
/// which state holds each county, each state's shape and the state lines that follow.
final class BorderOverlay: @unchecked Sendable {
    let key: String
    let owners: [String?]
    let statePaths: [String: CGPath]
    let statePathsExpanded: [String: CGPath]
    let lines: CGPath
    let linesExpanded: CGPath
    /// counties split between states by moved precincts: each state's part
    let pieces: [(ci: Int, state: String, path: CGPath)]
    /// with land in no state drawn as water: the coast round the land that is in a state
    let coast: CGPath?
    let coastExpanded: CGPath?

    init(_ v: BorderView, _ geo: MapGeometry) {
        key = v.key
        owners = v.owners
        pieces = (v.pieces ?? []).map { ($0.ci, $0.state, MapGeometry.polys($0.polys)) }
        var by: [String: CGMutablePath] = [:]
        var byX: [String: CGMutablePath] = [:]
        func into(_ d: inout [String: CGMutablePath], _ k: String) -> CGMutablePath {
            if let p = d[k] { return p }
            let p = CGMutablePath(); d[k] = p; return p
        }
        for (i, o) in v.owners.enumerated() where i < geo.countyPaths.count {
            guard let id = o else { continue }
            into(&by, id).addPath(geo.countyPaths[i])
            into(&byX, id).addPath(geo.countyPathsExpanded[i])
        }
        statePaths = by
        statePathsExpanded = byX
        lines = MapGeometry.lines(v.lines)
        let lx = CGMutablePath()
        lx.addPath(MapGeometry.lines(v.linesNoAK))
        lx.addPath(geo.akOutlineExpanded)
        lx.addPath(geo.hiOutlineExpanded)
        linesExpanded = lx
        if let c = v.coast, let cx = v.coastNoAK {
            coast = MapGeometry.lines(c)
            let x = CGMutablePath()
            x.addPath(MapGeometry.lines(cx))
            x.addPath(geo.akOutlineExpanded)
            x.addPath(geo.hiOutlineExpanded)
            coastExpanded = x
        } else {
            coast = nil
            coastExpanded = nil
        }
    }
}
