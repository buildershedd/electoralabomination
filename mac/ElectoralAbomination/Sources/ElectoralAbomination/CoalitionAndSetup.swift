import SwiftUI

// ── coalition builder (the web app's, for the House) ─────────────────────────────
/// Pick parties from the result to see whether they reach a majority, how far apart they sit,
/// and the smallest coalitions that would win.
struct CoalitionView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    let results: Results
    @State private var picked: [String] = []

    private struct Minimal: Hashable { let set: [Int]; let seats: Int }

    /// parties with seats, left to right
    private var seated: [Int] { results.order.filter { $0 < results.parties.count && results.parties[$0].seats > 0 } }
    private func pos(_ j: Int) -> Vec3? { model.parties.parties.first { $0.id == results.parties[j].id }?.pos }

    /// every coalition that wins and would lose its majority without any one member (the biggest 14 parties)
    private var minimal: [Minimal] {
        let all = seated
        let pool = all.count > 14 ? Array(all.sorted { results.parties[$0].seats > results.parties[$1].seats }.prefix(14)) : all
        var out: [(set: [Int], seats: Int, spread: Double, connected: Bool)] = []
        let n = pool.count
        guard n > 0 else { return [] }
        for mask in 1..<(1 << n) {
            var set: [Int] = []
            var seats = 0
            for i in 0..<n where mask & (1 << i) != 0 { set.append(pool[i]); seats += results.parties[pool[i]].seats }
            guard seats >= results.majority else { continue }
            if set.contains(where: { seats - results.parties[$0].seats >= results.majority }) { continue }
            let xs = set.compactMap { pos($0)?.x }
            let idx = set.compactMap { all.firstIndex(of: $0) }.sorted()
            out.append((set.sorted { (all.firstIndex(of: $0) ?? 0) < (all.firstIndex(of: $1) ?? 0) }, seats, (xs.max() ?? 0) - (xs.min() ?? 0), (idx.last ?? 0) - (idx.first ?? 0) == idx.count - 1))
        }
        out.sort { a, b in
            if a.set.count != b.set.count { return a.set.count < b.set.count }
            if a.seats != b.seats { return a.seats < b.seats }
            if a.connected != b.connected { return a.connected }
            return a.spread < b.spread
        }
        return out.prefix(6).map { Minimal(set: $0.set, seats: $0.seats) }
    }

    var body: some View {
        let pal = Palette(dark: scheme == .dark)
        let order = seated
        let sel = order.filter { picked.contains(results.parties[$0].id) }
        let seats = sel.reduce(0) { $0 + results.parties[$1].seats }
        let total = max(1, results.totalSeats)
        let spare = seats - results.majority
        VStack(alignment: .leading, spacing: 8) {
            Text(model.t("co.title")).font(.headline)
            Text(model.t("co.note", ["m": results.majority, "n": results.totalSeats])).font(.callout).foregroundStyle(.secondary)
            FlowChips(items: order.map { results.parties[$0] }) { p in
                let on = picked.contains(p.id)
                Button {
                    if on { picked.removeAll { $0 == p.id } } else { picked.append(p.id) }
                } label: {
                    HStack(spacing: 4) {
                        Circle().fill(pal.party(p).color).frame(width: 9, height: 9)
                        Text(p.short)
                        Text(model.fmt(p.seats)).fontWeight(.semibold).monospacedDigit()
                    }
                }
                .buttonStyle(.bordered)
                .tint(on ? .accentColor : nil)
                .background(on ? Color.accentColor.opacity(0.2) : .clear, in: Capsule())
            }
            // the coalition's seats against the majority line
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    RoundedRectangle(cornerRadius: 4).fill(Color.gray.opacity(0.2))
                    HStack(spacing: 0) {
                        ForEach(sel, id: \.self) { j in
                            Rectangle().fill(pal.party(results.parties[j]).color).frame(width: g.size.width * CGFloat(results.parties[j].seats) / CGFloat(total))
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 4))
                    Rectangle().fill(Color.primary).frame(width: 2).offset(x: g.size.width * CGFloat(results.majority) / CGFloat(total) - 1)
                }
            }
            .frame(height: 14)
            if sel.isEmpty {
                Text(model.t("co.empty")).font(.callout)
            } else {
                (Text(model.t("co.seats", ["n": seats])).bold() + Text(": " + (spare >= 0 ? model.t("co.enough", ["x": spare]) : model.t("co.short", ["x": -spare]))))
                    .font(.callout)
                    .foregroundStyle(spare >= 0 ? Color.green : Color.orange)
            }
            if sel.count > 1 {
                let range = { (k: Int) -> Double in let xs = sel.compactMap { pos($0)?[k] }; return (xs.max() ?? 0) - (xs.min() ?? 0) }
                let idx = sel.compactMap { order.firstIndex(of: $0) }
                let connected = (idx.max() ?? 0) - (idx.min() ?? 0) == sel.count - 1
                Text(model.t("co.spread", ["e": String(format: "%.1f", range(0)), "c": String(format: "%.1f", range(2))]) + " " + model.t(connected ? "co.connected" : "co.gap"))
                    .font(.caption).foregroundStyle(.secondary)
            }
            if !sel.isEmpty { Button(model.t("co.clear")) { picked = [] }.controlSize(.small) }
            let sugg = minimal
            if let first = sugg.first, first.set.count > 1 {
                Text(model.t("co.suggest")).font(.subheadline.weight(.semibold)).padding(.top, 4)
                ForEach(sugg, id: \.self) { c in
                    Button { picked = c.set.map { results.parties[$0].id } } label: {
                        HStack {
                            HStack(spacing: 2) { ForEach(c.set, id: \.self) { j in Circle().fill(pal.party(results.parties[j]).color).frame(width: 8, height: 8) } }
                            Text(c.set.map { results.parties[$0].short }.joined(separator: " + "))
                            Spacer()
                            Text(model.fmt(c.seats)).fontWeight(.semibold).monospacedDigit()
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            } else if let first = sugg.first, first.set.count == 1 {
                Text(model.t("co.single", ["party": results.parties[first.set[0]].name])).font(.caption).foregroundStyle(.secondary)
            }
        }
        .onChange(of: results.parties.map(\.id)) { _, ids in picked = picked.filter { ids.contains($0) } }
    }
}

/// Chips that wrap onto as many lines as they need.
struct FlowChips<Item: Identifiable, Content: View>: View {
    let items: [Item]
    @ViewBuilder let content: (Item) -> Content
    var body: some View {
        FlowLayout(spacing: 6) { ForEach(items) { content($0) } }
    }
}
struct FlowLayout: Layout {
    var spacing: CGFloat = 6
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 320
        var x: CGFloat = 0, y: CGFloat = 0, line: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x > 0 && x + sz.width > w { x = 0; y += line + spacing; line = 0 }
            x += sz.width + spacing
            line = max(line, sz.height)
        }
        return CGSize(width: w, height: y + line)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, line: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x > bounds.minX && x + sz.width > bounds.maxX { x = bounds.minX; y += line + spacing; line = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(sz))
            x += sz.width + spacing
            line = max(line, sz.height)
        }
    }
}

// ── Set up (the web app's setup wizard, as a Mac assistant sheet) ────────────────
/// Walks through the scenario one question at a time: chamber, decade, system, size, places,
/// starting point, parties. Changes show on the map behind the sheet as they are made; Cancel puts
/// everything back as it was.
struct SetupAssistant: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var step = 0
    @State private var saved: String?
    @State private var editingParty: String?

    /// welcome, the engine's ballot sections in the web wizard's order, parties, review
    private var pages: [String] {
        let order = ["chamber", "decade", "system", "size", "places", "baseline", "issues"]
        let have = Set(model.ballot.map(\.id))
        return ["welcome"] + order.filter { have.contains($0) } + ["parties", "review"]
    }
    private static let heads: [String: (String, String)] = [
        "chamber": ("wiz.chamberHead", "wiz.chamberSub"), "decade": ("wiz.decadeHead", "wiz.decadeSub"), "system": ("wiz.systemHead", "wiz.systemSub"),
        "size": ("wiz.sizeHead", "wiz.sizeSub"), "places": ("wiz.placesHead", "wiz.placesSub"), "baseline": ("wiz.baseHead", "wiz.baseSub"),
        "parties": ("wiz.partiesHead", "wiz.partiesSub"), "review": ("wiz.reviewHead", "wiz.reviewBody"),
    ]

    var body: some View {
        let ps = pages
        let page = ps[min(step, ps.count - 1)]
        HStack(spacing: 0) {
            // the installer's step list
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(ps.enumerated()), id: \.offset) { i, p in
                    HStack(spacing: 8) {
                        Image(systemName: i < step ? "checkmark.circle.fill" : i == step ? "circle.inset.filled" : "circle")
                            .foregroundStyle(i <= step ? Color.accentColor : .secondary)
                        Text(stepName(p)).fontWeight(i == step ? .semibold : .regular).foregroundStyle(i == step ? .primary : .secondary)
                    }
                }
                Spacer()
            }
            .padding(20)
            .frame(width: 200, alignment: .leading)
            .background(.background.secondary)
            Divider()
            VStack(alignment: .leading, spacing: 0) {
                ScrollView { content(page).padding(24).frame(maxWidth: .infinity, alignment: .leading) }
                Divider()
                HStack {
                    Button(model.t("wiz.cancel")) { cancel() }.keyboardShortcut(.cancelAction)
                    Spacer()
                    if step > 0 { Text(model.t("wiz.step", ["n": step, "m": ps.count - 1])).foregroundStyle(.secondary).font(.callout) }
                    Button(model.t("wiz.back")) { step -= 1 }.disabled(step == 0)
                    if step < ps.count - 1 {
                        Button(model.t("wiz.next")) { step += 1 }.keyboardShortcut(.defaultAction)
                    } else {
                        Button(model.t("wiz.finish")) { dismiss() }.keyboardShortcut(.defaultAction)
                    }
                }
                .padding(14)
            }
        }
        .frame(width: 760, height: 560)
        .onAppear { saved = model.engine.queue.sync { model.engine.call("scenario") } }
        .sheet(item: Binding(get: { editingParty.map { SetupEditing(id: $0) } }, set: { editingParty = $0?.id })) { e in
            PartyEditor(partyId: e.id).environment(model)
        }
    }

    private func stepName(_ p: String) -> String {
        switch p {
        case "welcome": return model.t("wiz.stepIntro")
        case "review": return model.t("wiz.stepReview")
        default: return model.ballot.first { $0.id == p }?.caption ?? model.t("tab.\(p)")
        }
    }

    @ViewBuilder private func content(_ page: String) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if page == "welcome" {
                Image(systemName: "checklist").font(.system(size: 44)).foregroundStyle(Color.accentColor)
                Text(model.t("wiz.welcomeHead")).font(.largeTitle.weight(.semibold))
                Text(model.t("wiz.welcomeBody")).font(.title3).foregroundStyle(.secondary)
            } else if page == "parties" {
                head(page)
                Form { PartiesSection(editingParty: $editingParty) }.formStyle(.grouped).frame(minHeight: 340)
            } else if page == "review" {
                head(page)
                GroupBox {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(model.results.headline).font(.headline)
                        Text(model.results.sub).foregroundStyle(.secondary)
                        Divider()
                        ForEach(model.ballot) { sec in
                            HStack(alignment: .top) {
                                Text(sec.caption).foregroundStyle(.secondary).frame(width: 140, alignment: .leading)
                                Text(summary(sec))
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                Text(model.t("wiz.more")).font(.callout).foregroundStyle(.secondary)
            } else if let sec = model.ballot.first(where: { $0.id == page }) {
                head(page, fallback: sec.title)
                Form {
                    if let note = sec.note { Text(note).font(.callout).foregroundStyle(.secondary) }
                    ForEach(Array(sec.controls.enumerated()), id: \.offset) { _, c in ControlView(control: c) }
                }
                .formStyle(.grouped)
            }
        }
    }

    @ViewBuilder private func head(_ page: String, fallback: String = "") -> some View {
        let h = SetupAssistant.heads[page]
        Text(h.map { model.t($0.0) } ?? fallback).font(.title.weight(.semibold))
        if let sub = h?.1 { Text(model.t(sub)).foregroundStyle(.secondary) }
    }

    /// a section's current answer: the chosen option of its first choice or menu
    private func summary(_ sec: BallotSection) -> String {
        for c in sec.controls {
            if let opts = c.options, let v = c.stringValue, let o = opts.first(where: { $0.value == v }) { return o.label }
            if c.kind == "toggle", let on = c.boolValue { return on ? (c.label ?? "") : "—" }
        }
        return "—"
    }

    private func cancel() {
        if let s = saved, s != "null" {
            let e = model.engine
            _ = e.queue.sync { e.call("loadScenario", s) }
            model.refresh()
        }
        dismiss()
    }
}
private struct SetupEditing: Identifiable { let id: String }
