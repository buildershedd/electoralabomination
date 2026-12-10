import SwiftUI

// Cities, towns and roads over the results map (the web app's map overlay, from reference.json):
// roads muted and thin when the map is small, cased like a map's roads when zoomed in; places as
// dots sized by importance, named wherever the name hits no other name or dot.

struct OverlayMark: Codable, Hashable { var x: Double; var y: Double; var tier: Int; var rank: Int; var name: String }
struct OverlayData: Codable { var roads: [[[Double]]]; var cities: [OverlayMark]; var towns: [OverlayMark] }

final class MapOverlayPaths: @unchecked Sendable {
    /// trunk, major, minor
    let roads: [CGPath]
    let cities: [OverlayMark]
    let towns: [OverlayMark]
    init(_ d: OverlayData) {
        roads = d.roads.map { runs in
            let p = CGMutablePath()
            for r in runs where r.count >= 4 {
                let n = r.count / 2
                p.move(to: CGPoint(x: r[0], y: r[1]))
                if n == 2 { p.addLine(to: CGPoint(x: r[2], y: r[3])); continue }
                // a smooth curve through the midpoints, each vertex the control point
                for i in 1..<(n - 1) {
                    let c = CGPoint(x: r[2 * i], y: r[2 * i + 1])
                    let nx = CGPoint(x: r[2 * i + 2], y: r[2 * i + 3])
                    p.addQuadCurve(to: CGPoint(x: (c.x + nx.x) / 2, y: (c.y + nx.y) / 2), control: c)
                }
                p.addLine(to: CGPoint(x: r[2 * n - 2], y: r[2 * n - 1]))
            }
            return p
        }
        cities = d.cities
        towns = d.towns
    }
}

enum OverlayDraw {
    /// road widths in screen points; the minor classes come in as the map grows (points per map unit)
    private static let road: [(base: CGFloat, from: CGFloat, full: CGFloat)] = [(0.8, 0, 0), (0.55, 1.0, 1.4), (0.42, 2.0, 2.6)]
    /// when each tier shows its dot and its name, its dot radius, weight and size
    private static let place: [(dot: CGFloat, label: CGFloat, r: CGFloat, weight: Font.Weight, size: CGFloat)] = [
        (0, 0.32, 3.6, .semibold, 13), (0.55, 0.85, 2.9, .medium, 12), (0.95, 1.4, 2.4, .regular, 11), (1.7, 2.6, 1.8, .regular, 10.5),
    ]

    static func roads(_ ctx: GraphicsContext, _ ov: MapOverlayPaths, _ t: CGAffineTransform, land: CGPath, dark: Bool) {
        let s = t.a
        guard s > 0 else { return }
        var c = ctx
        c.clip(to: Path(land).applying(t))
        let grow = pow(min(6, max(1, s / 0.8)), 0.55)
        let cased = s >= 1.5
        let ink: Color = dark ? .white : .black
        let halo: Color = dark ? Color(white: 0.1) : .white
        let core = dark ? ink.opacity(0.62) : halo.opacity(0.95)
        let edge = dark ? halo.opacity(0.75) : ink.opacity(0.3)
        let thin = ink.opacity(dark ? 0.42 : 0.36)
        for cls in [2, 1, 0] where cls < ov.roads.count {
            let r = road[cls]
            if s < r.from { continue }
            let fade = r.full > r.from ? min(1, (s - r.from) / (r.full - r.from)) : 1
            let w = r.base * grow
            let p = Path(ov.roads[cls]).applying(t)
            var l = c
            l.opacity = fade
            let style = StrokeStyle(lineWidth: w, lineCap: .round, lineJoin: .round)
            if cased && cls < 2 {
                l.stroke(p, with: .color(edge), style: StrokeStyle(lineWidth: w + 1.6, lineCap: .round, lineJoin: .round))
                l.stroke(p, with: .color(core), style: style)
            } else {
                l.stroke(p, with: .color(cased ? ink.opacity(dark ? 0.5 : 0.42) : thin), style: style)
            }
        }
    }

    static func places(_ ctx: GraphicsContext, _ ov: MapOverlayPaths, cities: Bool, towns: Bool, _ t: CGAffineTransform, size: CGSize, dark: Bool) {
        let s = t.a
        guard s > 0 else { return }
        let view = CGRect(origin: .zero, size: size)
        var marks: [(m: OverlayMark, p: CGPoint)] = []
        for m in (cities ? ov.cities : []) + (towns ? ov.towns : []) {
            guard m.tier < place.count, s >= place[m.tier].dot else { continue }
            let p = CGPoint(x: m.x, y: m.y).applying(t)
            if view.insetBy(dx: -6, dy: -6).contains(p) { marks.append((m, p)) }
        }
        guard !marks.isEmpty else { return }
        marks.sort { $0.m.tier != $1.m.tier ? $0.m.tier < $1.m.tier : $0.m.rank < $1.m.rank }
        let ink: Color = dark ? .white : .black
        let halo: Color = dark ? Color(white: 0.1) : .white
        let k = min(1.15, max(0.8, 0.7 + 0.3 * (s / 0.8)))
        var boxes: [CGRect] = marks.map { let r = place[$0.m.tier].r * k + 1.5; return CGRect(x: $0.p.x - r, y: $0.p.y - r, width: 2 * r, height: 2 * r) }
        for (m, p) in marks {
            let r = place[m.tier].r * k
            ctx.fill(Path(ellipseIn: CGRect(x: p.x - r - 1.3, y: p.y - r - 1.3, width: 2 * (r + 1.3), height: 2 * (r + 1.3))), with: .color(halo))
            ctx.fill(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r)), with: .color(ink))
            if m.tier == 0 { ctx.fill(Path(ellipseIn: CGRect(x: p.x - r / 2, y: p.y - r / 2, width: r, height: r)), with: .color(halo)) }
        }
        // names, with a halo, right / left / above / below the dot, wherever they fit
        var layer = ctx
        layer.addFilter(.shadow(color: halo, radius: 0.8))
        layer.addFilter(.shadow(color: halo, radius: 1.4))
        for (m, p) in marks {
            let tp = place[m.tier]
            guard s >= tp.label, !m.name.isEmpty else { continue }
            let text = layer.resolve(Text(m.name).font(.system(size: tp.size, weight: tp.weight)).foregroundStyle(ink))
            let sz = text.measure(in: CGSize(width: 400, height: 40))
            let gx = tp.r * k + 3.5, gy = tp.r * k + 2
            let tries: [(CGPoint, UnitPoint)] = [
                (CGPoint(x: p.x + gx, y: p.y), .leading), (CGPoint(x: p.x - gx, y: p.y), .trailing),
                (CGPoint(x: p.x, y: p.y - gy), .bottom), (CGPoint(x: p.x, y: p.y + gy), .top),
            ]
            for (at, anchor) in tries {
                let box = CGRect(x: at.x - anchor.x * sz.width, y: at.y - anchor.y * sz.height, width: sz.width, height: sz.height).insetBy(dx: -2, dy: -2)
                guard view.insetBy(dx: 2, dy: 2).contains(box), !boxes.contains(where: { $0.intersects(box) }) else { continue }
                boxes.append(box)
                layer.draw(text, at: at, anchor: anchor)
                break
            }
        }
    }
}
