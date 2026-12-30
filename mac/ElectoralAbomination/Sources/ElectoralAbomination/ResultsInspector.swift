import SwiftUI

/// The results beside the map: the headline, the chamber, every party's seats and votes, the closest
/// races, and the open place in detail.
struct ResultsInspector: View {
    @Environment(AppModel.self) private var model
    var results: Results? = nil
    var showPlace = true
    /// election night: no change column, and the headline replaced while nothing is counted
    var live: (headline: String, sub: String)? = nil

    var body: some View {
        let r = results ?? model.results
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 10) {
                    if live == nil, let won = r.winner { Portrait(pic: won, size: 56) }
                    VStack(alignment: .leading, spacing: 4) {
                        Text(live?.headline ?? r.headline).font(.title2.weight(.semibold)).fixedSize(horizontal: false, vertical: true)
                        Text(live?.sub ?? r.sub).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                    }
                }
                Hemicycle(results: r).frame(height: 150)
                SeatTable(results: r, showChange: live == nil)
                if showPlace, let d = model.detail { PlaceView(detail: d, parties: r.parties) }
                if !r.closest.isEmpty { ClosestRaces(results: r) }
                if results == nil, r.chamberId == "house", r.totalSeats > 0 { CoalitionView(results: r) }
            }
            .padding()
        }
    }
}

/// The chamber as a half circle of seats, parties in left-to-right order, the majority line at the top.
struct Hemicycle: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(AppModel.self) private var model
    let results: Results

    var body: some View {
        Canvas { ctx, size in
            let total = max(results.totalSeats, 1)
            let pal = Palette(dark: scheme == .dark)
            // seat colours in ideological order
            var colors: [Color] = []
            for j in results.order where j < results.parties.count {
                let c = pal.party(results.parties[j]).color
                colors.append(contentsOf: Array(repeating: c, count: max(0, results.parties[j].seats)))
            }
            let shown = results.totalSeats
            let outer = min(size.width / 2, size.height) - 2
            let center = CGPoint(x: size.width / 2, y: size.height - 2)
            if shown > 800 || shown == 0 {
                // too many seats for dots: a band of arcs
                let inner = outer * 0.5
                var start = 0.0
                for j in results.order where j < results.parties.count && results.parties[j].seats > 0 {
                    let frac = Double(results.parties[j].seats) / Double(total)
                    var p = Path()
                    p.addArc(center: center, radius: (outer + inner) / 2, startAngle: .radians(.pi + start * .pi), endAngle: .radians(.pi + (start + frac) * .pi), clockwise: false)
                    ctx.stroke(p, with: .color(pal.party(results.parties[j]).color), lineWidth: outer - inner)
                    start += frac
                }
            } else {
                // rows of seats, as in a real chamber
                let rows = max(1, Int((Double(shown) / 18).squareRoot().rounded(.up)) + 1)
                let inner = outer * 0.38
                var radii: [Double] = []
                var counts: [Int] = []
                let lengths = (0..<rows).map { inner + (outer - inner) * Double($0) / Double(max(rows - 1, 1)) }
                let sum = lengths.reduce(0, +)
                var left = shown
                for (i, r) in lengths.enumerated() {
                    let n = i == rows - 1 ? left : Int((Double(shown) * r / sum).rounded())
                    counts.append(max(0, min(n, left))); radii.append(r); left -= counts.last!
                }
                var seats: [(angle: Double, r: Double)] = []
                for (i, n) in counts.enumerated() where n > 0 {
                    for k in 0..<n { seats.append((Double.pi * (1 - (Double(k) + 0.5) / Double(n)), radii[i])) }
                }
                seats.sort { $0.angle > $1.angle }
                let dot = min(14, max(2.2, (outer - inner) / Double(rows) * 0.8))
                for (i, s) in seats.enumerated() {
                    let pt = CGPoint(x: center.x + cos(s.angle) * s.r, y: center.y - sin(s.angle) * s.r)
                    let c = i < colors.count ? colors[i] : pal.tile.color
                    ctx.fill(Path(ellipseIn: CGRect(x: pt.x - dot / 2, y: pt.y - dot / 2, width: dot, height: dot)), with: .color(c))
                }
            }
            var line = Path()
            line.move(to: CGPoint(x: center.x, y: center.y - outer - 1))
            line.addLine(to: CGPoint(x: center.x, y: center.y - outer * 0.3))
            ctx.stroke(line, with: .color(.primary.opacity(0.35)), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
        }
        .overlay(alignment: .bottom) {
            VStack(spacing: 0) {
                Text(model.fmt(results.totalSeats)).font(.title3.weight(.semibold)).monospacedDigit()
                Text(model.t("mac.majorityN", ["n": model.fmt(results.majority)])).font(.caption).foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(results.chamber)
        .accessibilityValue(results.headline)
    }
}

struct SeatTable: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    let results: Results
    var showChange = true

    /// the actual votes counted, once the precinct count is in
    private var hasVotes: Bool { results.parties.contains { $0.votes != nil } }

    var body: some View {
        let rows = results.parties.filter { $0.onBallot || $0.seats > 0 }.sorted { $0.seats != $1.seats ? $0.seats > $1.seats : $0.vote > $1.vote }
        Grid(alignment: .trailing, horizontalSpacing: 10, verticalSpacing: 6) {
            GridRow {
                Text(model.t("mac.party")).gridColumnAlignment(.leading)
                Text(model.t("mac.seats"))
                if showChange { Text("±") }
                if hasVotes { Text(model.t("tally.votes")) }
                Text(model.t("mac.vote"))
            }
            .font(.caption.weight(.semibold)).foregroundStyle(.secondary)
            Divider().gridCellUnsizedAxes(.horizontal)
            ForEach(rows) { p in
                GridRow {
                    HStack(spacing: 6) {
                        if results.chamberId == "president", let pic = p.pic { Portrait(pic: pic) }
                        else { PartyMark(id: p.id, color: Palette(dark: scheme == .dark).party(p).color, height: 12, maxWidth: 40) }
                        Text(p.name).lineLimit(1).truncationMode(.tail)
                    }
                    .gridColumnAlignment(.leading)
                    Text(model.fmt(p.seats)).fontWeight(p.seats >= results.majority ? .bold : .regular)
                    if showChange { Text(p.change == 0 ? "–" : model.signed(Double(p.change), 0)).foregroundStyle(p.change > 0 ? .green : p.change < 0 ? .red : .secondary) }
                    if hasVotes { Text(p.votes.map { model.fmt(Int($0.rounded())) } ?? "–") }
                    Text(model.pct(p.vote, 1))
                }
                .monospacedDigit()
            }
        }
        .padding(10)
        .background(.background.secondary, in: RoundedRectangle(cornerRadius: 8))
    }
}

struct ClosestRaces: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    let results: Results

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(model.t("sp.closest")).font(.headline)
            ForEach(results.closest) { c in
                Button { model.select(c.place) } label: {
                    HStack {
                        if c.winner >= 0, c.winner < results.parties.count {
                            RoundedRectangle(cornerRadius: 2).fill(Palette(dark: scheme == .dark).party(results.parties[c.winner]).color).frame(width: 10, height: 10)
                        }
                        VStack(alignment: .leading, spacing: 0) {
                            Text(c.name)
                            if !c.label.isEmpty { Text(c.label).font(.caption).foregroundStyle(.secondary) }
                        }
                        Spacer()
                        if c.winner >= 0, c.winner < results.parties.count {
                            VStack(alignment: .trailing, spacing: 0) {
                                Text("\(results.parties[c.winner].short) +\(model.pct(c.margin * 100, 1))").monospacedDigit().font(.callout)
                                if let v = c.votes { Text("+\(model.fmt(Int(v.rounded())))").monospacedDigit().font(.caption).foregroundStyle(.secondary) }
                            }
                        }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                Divider()
            }
        }
    }
}

struct PlaceView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    let detail: PlaceDetail
    let parties: [PartyResult]

    /// a district's name, number and three leading parties' votes
    private func districtHelp(_ d: DistrictRow) -> String {
        var lines: [String] = []
        if let name = d.name { lines.append(name) }
        lines.append(model.t("sp.districtOf", ["n": d.n, "m": detail.districts.count]))
        if let v = d.votes {
            let standing: [Int] = v.indices.filter { v[$0] > 0 && $0 < parties.count }
            let top = standing.sorted { v[$0] > v[$1] }.prefix(3)
            let words: [String] = top.map { j -> String in "\(parties[j].short) \(model.fmt(Int(v[j].rounded())))" }
            lines.append(words.joined(separator: " · "))
        }
        return lines.joined(separator: "\n")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(detail.name).font(.title3.weight(.semibold))
                Spacer()
                Button { model.select(nil) } label: { Image(systemName: "xmark.circle.fill") }
                    .buttonStyle(.plain).foregroundStyle(.secondary).help(model.t("mac.close"))
            }
            Text(model.t("mac.popN", ["n": model.fmt(detail.pop)])).font(.caption).foregroundStyle(.secondary)
            let order = detail.shares.indices.filter { $0 < parties.count && detail.shares[$0] > 0.05 }.sorted { detail.shares[$0] > detail.shares[$1] }
            ForEach(order, id: \.self) { j in
                HStack(spacing: 6) {
                    RoundedRectangle(cornerRadius: 2).fill(Palette(dark: scheme == .dark).party(parties[j]).color).frame(width: 10, height: 10)
                    Text(parties[j].name).lineLimit(1)
                    Spacer()
                    if detail.seats.indices.contains(j), detail.seats[j] > 0 { Text(model.t("mac.seatsN", ["n": model.fmt(detail.seats[j])])).foregroundStyle(.secondary) }
                    if let c = detail.counted, c.indices.contains(j) { Text(model.fmt(Int(c[j].rounded()))).foregroundStyle(.secondary) }
                    Text(model.pct(detail.shares[j], 1)).frame(minWidth: 54, alignment: .trailing)
                    if let ch = detail.change, ch.indices.contains(j) {
                        Text(model.signed(ch[j], 1)).foregroundStyle(ch[j] > 0 ? .green : ch[j] < 0 ? .red : .secondary).frame(minWidth: 44, alignment: .trailing)
                    }
                }
                .monospacedDigit().font(.callout)
                ProgressView(value: min(1, detail.shares[j] / 100)).tint(Palette(dark: scheme == .dark).party(parties[j]).color)
            }
            if let basis = detail.drawerBasis, detail.drawer != nil { Text(basis).font(.caption).foregroundStyle(.secondary) }
            if detail.districts.count > 1 {
                DisclosureGroup(model.t("mac.districtsN", ["n": model.fmt(detail.districts.count)])) {
                    // constituencies go by their names, so they need wider tiles
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: detail.districts[0].name == nil ? 64 : 132), spacing: 6)], spacing: 6) {
                        ForEach(detail.districts) { d in
                            let col = Palette(dark: scheme == .dark).margin(d.winner, d.margin, parties)
                            VStack(spacing: 1) {
                                Text(d.name ?? "\(d.n)").font(.caption.weight(.bold)).lineLimit(1)
                                if d.winner >= 0, d.winner < parties.count { Text("\(parties[d.winner].short) +\(model.pct(d.margin * 100, 0))").font(.caption2) }
                            }
                            .foregroundStyle(col.luminance > 0.55 ? Color.black : Color.white)
                            .frame(maxWidth: .infinity, minHeight: 34)
                            .background(col.color, in: RoundedRectangle(cornerRadius: 5))
                            .help(districtHelp(d))
                        }
                    }
                    .padding(.top, 4)
                }
            }
            if !detail.exitPoll.isEmpty { ExitPollView(dims: detail.exitPoll, parties: parties) }
        }
        .padding(10)
        .background(.background.secondary, in: RoundedRectangle(cornerRadius: 8))
    }
}

struct ExitPollView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    let dims: [PollDim]
    let parties: [PartyResult]
    @State private var dim = "race"

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(model.t("ex.title")).font(.headline)
            Picker("", selection: $dim) { ForEach(dims) { d in Text(d.label).tag(d.id) } }.pickerStyle(.segmented).labelsHidden()
            if let d = dims.first(where: { $0.id == dim }) ?? dims.first {
                ForEach(d.rows) { r in
                    HStack(spacing: 8) {
                        Text(r.label).font(.caption).frame(width: 96, alignment: .leading).lineLimit(1)
                        GeometryReader { g in
                            HStack(spacing: 0) {
                                ForEach(Array(r.shares.enumerated()), id: \.offset) { j, v in
                                    if j < parties.count, v > 0 { Rectangle().fill(Palette(dark: scheme == .dark).party(parties[j]).color).frame(width: g.size.width * v / 100) }
                                }
                            }
                        }
                        .frame(height: 10)
                        .clipShape(RoundedRectangle(cornerRadius: 2))
                    }
                }
            }
        }
    }
}
