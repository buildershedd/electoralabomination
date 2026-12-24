import SwiftUI

/// Election night: the count from 6 PM to the last call, played back or scrubbed. The map fills in as
/// places are called; the chamber and the seat table follow the count.
struct NightWindow: View {
    @Environment(AppModel.self) private var model
    @State private var info: NightInfo?
    @State private var frame: NightFrame?
    @State private var t: Double = 0
    @State private var playing = false
    @State private var speed: Double = 4
    @State private var seed = Int.random(in: 1...999_999)
    @State private var miss: Double = 0
    @State private var timer: Timer?
    @State private var pending = false

    var body: some View {
        HSplitView {
            VStack(spacing: 0) {
                ZStack(alignment: .topLeading) {
                    Group {
                        if model.usMap { MapView(override: frame?.results, interactive: false) }
                        else { WorldMapView(override: frame?.results, seats: frame?.seats, interactive: false) }
                    }
                    .padding()
                    if let f = frame {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(f.clock).font(.system(size: 34, weight: .semibold, design: .rounded)).monospacedDigit()
                            Text(model.t("mac.counted", ["p": model.pct(f.share * 100, 0)])).foregroundStyle(.secondary)
                        }
                        .padding(14)
                        .glassPanel()
                        .padding()
                    }
                }
                Divider()
                HStack(spacing: 12) {
                    Button { playing ? pause() : play() } label: { Image(systemName: playing ? "pause.fill" : "play.fill").frame(width: 18) }
                        .keyboardShortcut(.space, modifiers: [])
                        .glassButton(prominent: true)
                        .help(model.t(playing ? "mac.pause" : "mac.play"))
                    Slider(value: Binding(get: { t }, set: { t = $0; load() }), in: 0...(info?.end ?? 480))
                    Picker(model.t("mac.speed"), selection: $speed) {
                        Text("1×").tag(1.0); Text("4×").tag(4.0); Text("15×").tag(15.0); Text("60×").tag(60.0)
                    }
                    .fixedSize()
                }
                .padding()
                HStack {
                    LabeledContent(model.t("mac.pollMiss")) {
                        Slider(value: $miss, in: -10...10, step: 0.5) { EmptyView() } onEditingChanged: { if !$0 { rebuild() } }
                            .frame(width: 180)
                        Text(model.signed(miss, 1)).monospacedDigit().frame(width: 44)
                    }
                    Spacer()
                    Button(model.t("mac.newNight")) { seed = Int.random(in: 1...999_999); rebuild() }.glassButton()
                }
                .padding([.horizontal, .bottom])
            }
            .frame(minWidth: 560)
            VStack(spacing: 0) {
                if let f = frame { ResultsInspector(results: f.results, showPlace: false, live: f.won ? nil : (f.clock, model.t("mac.counted", ["p": model.pct(f.share * 100, 0)]))).frame(maxHeight: 420) }
                Divider()
                List {
                    Section(model.t("mac.contests")) {
                        ForEach(contests) { c in
                            HStack {
                                statusDot(c)
                                Text(c.name)
                                Spacer()
                                if c.lead >= 0, let p = frame?.results.parties, c.lead < p.count {
                                    Text("\(p[c.lead].short) +\(model.pct(c.margin * 100, 1))").monospacedDigit().foregroundStyle(.secondary)
                                    if let v = c.votes, v > 0 { Text("+\(model.fmt(Int((c.margin * v).rounded())))").monospacedDigit().font(.caption).foregroundStyle(.tertiary) }
                                }
                                Text(model.pct(c.r * 100, 0)).monospacedDigit().frame(width: 44, alignment: .trailing).foregroundStyle(.tertiary)
                            }
                            .font(.callout)
                        }
                    }
                }
            }
            .frame(minWidth: 320, idealWidth: 360)
        }
        .frame(minWidth: 900, minHeight: 600)
        .onAppear(perform: rebuild)
        .onDisappear(perform: pause)
        .navigationTitle(model.t("mac.night"))
    }

    private var contests: [NightContest] {
        let order = ["called": 0, "close": 1, "early": 2, "open": 3]
        return (frame?.contests ?? []).sorted { (order[$0.status] ?? 4, $1.callAt ?? 1e9) < (order[$1.status] ?? 4, $0.callAt ?? 1e9) }
    }
    @ViewBuilder private func statusDot(_ c: NightContest) -> some View {
        let col: Color = c.status == "called" ? (c.lead >= 0 && frame != nil && c.lead < frame!.results.parties.count ? RGB(hex: frame!.results.parties[c.lead].color).color : .gray) : c.status == "close" ? .orange : c.status == "early" ? .yellow : .gray.opacity(0.4)
        Image(systemName: c.status == "called" ? "checkmark.circle.fill" : "circle.fill").foregroundStyle(col).help(model.t("mac.status.\(c.status)"))
    }

    private func rebuild() {
        info = model.nightBuild(seed: seed, miss: miss)
        load()
    }
    private func load() {
        guard !pending else { return }
        pending = true
        model.nightAt(t) { f in
            pending = false
            frame = f
        }
    }
    private func play() {
        if t >= (info?.end ?? 480) { t = 0 }
        playing = true
        timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { _ in
            Task { @MainActor in
                t = min(info?.end ?? 480, t + speed * 0.25)
                load()
                if t >= (info?.end ?? 480) {
                    pause()
                    model.revealedVersion = model.version
                }
            }
        }
    }
    private func pause() {
        playing = false
        timer?.invalidate()
        timer = nil
    }
}

/// An encyclopedia-style election infobox made from the current results, with its wikitext.
struct InfoboxWindow: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    @State private var title = ""
    @State private var box: InfoboxModel?
    @State private var copied = false

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                TextField(model.t("ib.titleLabel"), text: $title).textFieldStyle(.roundedBorder)
                    .onSubmit { reload() }
                Button(copied ? model.t("ib.copied") : model.t("ib.copy")) {
                    reload()
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(box?.wikitext ?? "", forType: .string)
                    copied = true
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) { copied = false }
                }
                .glassButton()
            }
            .padding()
            Text(model.t("ib.note")).font(.callout).foregroundStyle(.secondary).padding(.horizontal).frame(maxWidth: .infinity, alignment: .leading)
            ScrollView {
                if let b = box { infobox(b).padding() }
            }
        }
        .frame(minWidth: 460, minHeight: 640)
        .onAppear(perform: reload)
        .onChange(of: model.version) { _, _ in reload() }
        .navigationTitle(model.t("ib.dialog"))
    }

    private func reload() {
        box = model.infobox(title: title)
        if title.isEmpty, let b = box { title = b.title }
    }

    private func infobox(_ b: InfoboxModel) -> some View {
        let n = b.cols.count
        return VStack(spacing: 6) {
            Text(b.title).font(.title3.weight(.bold)).multilineTextAlignment(.center)
            VStack(spacing: 4) {
                HStack {
                    Text("← \(b.prev)").foregroundStyle(.link)
                    Spacer()
                    Text(b.date).fontWeight(.semibold)
                    Spacer()
                    Text("\(b.next) →").foregroundStyle(.link)
                }
                Divider()
                Text(b.seatsLine)
                Text(b.neededLine)
                if !b.turnout.isEmpty { Text("\(model.t("ib.turnout")): \(b.turnout)").padding(.top, 2) }
                Divider()
                Grid(horizontalSpacing: 6, verticalSpacing: 3) {
                    GridRow {
                        Color.clear.frame(width: 1, height: 1)
                        ForEach(0..<n, id: \.self) { i in
                            VStack(spacing: 0) {
                                symbol(b, i)
                                Rectangle().fill(RGB(hex: b.cols[i].color).color).frame(height: 6)
                            }
                        }
                    }
                    ForEach(Array(b.rows.enumerated()), id: \.offset) { _, r in
                        GridRow {
                            Text(r.label).fontWeight(.semibold).gridColumnAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                            ForEach(0..<n, id: \.self) { i in
                                Text(i < r.cells.count ? r.cells[i] : "").fontWeight(r.bold == true ? .semibold : .regular)
                                    .foregroundStyle(r.link == true ? AnyShapeStyle(.link) : AnyShapeStyle(.primary))
                                    .multilineTextAlignment(.center)
                            }
                        }
                    }
                }
                Divider()
                if model.usMap { MapView(interactive: false).frame(height: 220) }
                else { WorldMapView(interactive: false).frame(height: 300) }
                Text(model.t("ib.mapCap")).font(.caption).multilineTextAlignment(.center)
                Divider()
                HStack(alignment: .top) {
                    VStack(alignment: .leading) {
                        Text(model.t(b.pres ? "ib.beforePres" : "ib.before")).fontWeight(.semibold)
                        Text(b.beforeName).foregroundStyle(.link)
                        Text(b.beforeParty).foregroundStyle(.link)
                    }
                    Spacer()
                    VStack(alignment: .trailing) {
                        Text(model.t(b.pres ? "ib.afterPres" : "ib.after")).fontWeight(.semibold)
                        Text(b.winner.isEmpty ? model.t("ib.none") : b.winner).foregroundStyle(.link)
                        Text(b.winnerParty).foregroundStyle(.link)
                    }
                }
            }
            .font(.callout)
            .padding(8)
            .background(scheme == .dark ? Color(white: 0.16) : Color(red: 0.973, green: 0.976, blue: 0.98))
            .overlay(Rectangle().strokeBorder(Color(red: 0.635, green: 0.663, blue: 0.694)))
        }
        .frame(width: 380)
    }

    @ViewBuilder private func symbol(_ b: InfoboxModel, _ i: Int) -> some View {
        let party = model.results.parties.first { $0.name == b.cols[i].party }
        let key = b.pres ? "\(party?.id ?? ""):pres" : "\(party?.id ?? ""):sym"
        if let d = model.pictures[key], let img = NSImage(data: d) {
            Image(nsImage: img).resizable().scaledToFill().frame(height: 110).clipped()
        } else {
            ZStack {
                Rectangle().fill(.quaternary)
                Text(b.cols[i].legend).font(.headline).foregroundStyle(RGB(hex: b.cols[i].color).color)
            }
            .frame(height: 110)
        }
    }
}
