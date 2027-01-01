import SwiftUI

/// Weekly Elections where the settings are (this app has no start screen): the US in the logo's colours with who
/// is standing, and the phase the week is in. The engine says all of it (mac/core/weekly-page.ts, weeklyCard).
struct WeeklyCardData: Decodable {
    var title: String
    var phase: String
    var faces: [Pic]
    var names: [String]
    /// look again this many milliseconds from now
    var tick: Int
}

/// startPicture("weekly", …): outlines as [x, y, x, y, …], and a colour for each of `places`
struct WeeklyMap: Decodable {
    var places: [[Double]]
    var rest: [[Double]]
    var colors: [String]?
    /// the size it is asked for, and drawn to fit from
    static let wide = 520, high = 290
}

struct WeeklyCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openWindow) private var openWindow
    var face: CGFloat = 30

    var body: some View {
        Button { openWindow(id: "weekly") } label: {
            VStack(alignment: .leading, spacing: 3) {
                ZStack(alignment: .bottom) {
                    map
                    if let card = model.weeklyCard, !card.faces.isEmpty {
                        HStack(spacing: 3) {
                            // white, then the party's colour, round the face: it stands on a map
                            ForEach(card.faces, id: \.self) { f in
                                Portrait(pic: f, size: face)
                                    .padding(2).background(RGB(hex: f.color).color, in: Circle())
                                    .padding(1.5).background(.white, in: Circle())
                            }
                        }
                        .padding(.bottom, 5)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(card.names.joined(separator: ", "))
                    }
                }
                .background(Color.primary.opacity(0.06))
                .clipShape(RoundedRectangle(cornerRadius: 9))
                Text(model.weeklyCard?.title ?? model.t("wk.title")).font(.headline)
                if let phase = model.weeklyCard?.phase, !phase.isEmpty {
                    Text(phase).font(.callout).foregroundStyle(.tint)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        // asks again as the engine says to (soon while an answer is on its way, then once a minute)
        .task(id: "\(model.ready) \(model.lang)") {
            guard model.ready else { return }
            while !Task.isCancelled {
                let wait = await model.lookAtWeekly()
                try? await Task.sleep(for: .milliseconds(wait))
            }
        }
    }

    private var map: some View {
        let drawn = model.weeklyMap
        return Canvas { context, size in
            guard let drawn else { return }
            context.scaleBy(x: size.width / CGFloat(WeeklyMap.wide), y: size.width / CGFloat(WeeklyMap.wide))
            func path(_ ring: [Double]) -> Path {
                var p = Path()
                for i in stride(from: 0, to: ring.count - 1, by: 2) {
                    let at = CGPoint(x: ring[i], y: ring[i + 1])
                    if i == 0 { p.move(to: at) } else { p.addLine(to: at) }
                }
                p.closeSubpath()
                return p
            }
            for ring in drawn.rest { context.fill(path(ring), with: .color(Color.primary.opacity(0.1))) }
            for (i, ring) in drawn.places.enumerated() {
                let colors = drawn.colors ?? []
                context.fill(path(ring), with: .color(i < colors.count ? RGB(hex: colors[i]).color : Color.gray))
            }
        }
        .aspectRatio(CGFloat(WeeklyMap.wide) / CGFloat(WeeklyMap.high), contentMode: .fit)
    }
}
