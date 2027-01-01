import SwiftUI

/// The pieces of the layouts that aren't the sidebar: the settings across the top (Ribbon, Classic),
/// the party tiles (Neo) and the command line (Command).

/// one heading's controls, stacked
private struct SectionControls: View {
    @Environment(AppModel.self) private var model
    let section: BallotSection
    @Binding var showIssues: Bool

    var body: some View {
        ForEach(Array(section.controls.enumerated()), id: \.offset) { _, c in ControlView(control: c) }
        if section.id == "issues", model.settings?.advanced == true {
            Button(model.t("mac.editIssues")) { showIssues = true }.glassButton()
        }
    }
}

/// every party, side by side, then the buttons to add one and to edit the tickets
private struct PartyStrip: View {
    @Environment(AppModel.self) private var model
    @Binding var editingParty: String?
    @Binding var showTickets: Bool

    var body: some View {
        ForEach(model.parties.parties) { p in PartyRowView(p: p, edit: { editingParty = p.id }).frame(width: 270) }
        VStack(alignment: .leading, spacing: 8) {
            Button {
                model.addParty { id in editingParty = id }
            } label: { Label(model.t("parties.add"), systemImage: "plus") }
            .glassButton()
            if model.isPresident { Button(model.t("mac.editTickets")) { showTickets = true }.glassButton() }
        }
    }
}

/// Ribbon: a tab for each heading, its controls laid across.
struct RibbonSettings: View {
    @Environment(AppModel.self) private var model
    @Binding var editingParty: String?
    @Binding var showTickets: Bool
    @Binding var showIssues: Bool
    @State private var tab = ""

    var body: some View {
        let shown = model.ballot.first { $0.id == tab } ?? (tab == "parties" ? nil : model.ballot.first)
        HStack(alignment: .top, spacing: 16) {
            WeeklyCard(face: 22).frame(width: 190)
            VStack(alignment: .leading, spacing: 8) {
                Picker("", selection: Binding(get: { shown?.id ?? "parties" }, set: { tab = $0 })) {
                    ForEach(model.ballot) { s in Text(s.caption).tag(s.id) }
                    Text(model.t("tab.parties")).tag("parties")
                }
                .pickerStyle(.segmented)
                .labelsHidden()
                .fixedSize()
                ScrollView([.horizontal, .vertical]) {
                    HStack(alignment: .top, spacing: 20) {
                        if let s = shown {
                            ForEach(Array(s.controls.enumerated()), id: \.offset) { _, c in ControlView(control: c).frame(width: 230, alignment: .leading) }
                            if s.id == "issues", model.settings?.advanced == true {
                                Button(model.t("mac.editIssues")) { showIssues = true }.glassButton()
                            }
                        } else {
                            PartyStrip(editingParty: $editingParty, showTickets: $showTickets)
                        }
                    }
                    .padding(.bottom, 8)
                }
                .frame(height: 170)
            }
        }
        .padding(.horizontal, 12).padding(.top, 8)
        .disabled(!model.ready)
    }
}

/// Classic: every heading in a column of its own, side by side.
struct ClassicSettings: View {
    @Environment(AppModel.self) private var model
    @Binding var editingParty: String?
    @Binding var showTickets: Bool
    @Binding var showIssues: Bool

    var body: some View {
        ScrollView([.horizontal, .vertical]) {
            HStack(alignment: .top, spacing: 20) {
                WeeklyCard(face: 28).frame(width: 230)
                ForEach(model.ballot) { s in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(s.caption).font(.headline)
                        SectionControls(section: s, showIssues: $showIssues)
                    }
                    .frame(width: 230, alignment: .leading)
                }
                PartyStrip(editingParty: $editingParty, showTickets: $showTickets)
            }
            .padding(12)
        }
        .frame(height: 260)
        .disabled(!model.ready)
    }
}

/// Neo: the parties with seats, as tiles across the top.
struct PartyTiles: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        if !model.hidden {
            HStack(spacing: 10) {
                ForEach(model.results.parties.filter { $0.onBallot && $0.seats > 0 }.prefix(8)) { p in
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            PartyMark(id: p.id, color: Palette(dark: scheme == .dark).partyColor(p.color, p.colorDark))
                            Text(p.short).lineLimit(1)
                            Spacer(minLength: 0)
                            Text(model.pct(p.vote, 1)).monospacedDigit().foregroundStyle(.secondary)
                        }
                        Text(model.fmt(p.seats)).font(.title.weight(.semibold)).monospacedDigit()
                    }
                    .padding(10)
                    .frame(maxWidth: .infinity)
                    .background(.quaternary, in: RoundedRectangle(cornerRadius: 10))
                }
            }
            .padding(.horizontal, 12).padding(.top, 8)
        }
    }
}

/// Command: the web app's commands, typed under the map, with what they answered.
struct CommandLine: View {
    @Environment(AppModel.self) private var model
    @State private var log = ""
    @State private var text = ""
    @State private var opened: Opened? = nil

    private struct Opened: Identifiable { let id: String }
    private struct Reply: Decodable { var open: String? }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ScrollView {
                Text(log).font(.system(.callout, design: .monospaced)).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
            }
            .defaultScrollAnchor(.bottom)
            .frame(height: 110)
            TextField(model.t("cli.prompt"), text: $text)
                .font(.system(.body, design: .monospaced))
                .textFieldStyle(.roundedBorder)
                .onSubmit(send)
        }
        .padding(10)
        .disabled(!model.ready)
        .onAppear { read(sending: nil) }
        .sheet(item: $opened) { o in
            VStack(spacing: 0) {
                PageWindow(root: o.id).environment(model)
                HStack {
                    Spacer()
                    Button("OK") { opened = nil }.keyboardShortcut(.cancelAction)
                }
                .padding(10)
            }
            .frame(minWidth: 520, minHeight: 600)
        }
    }

    private func send() {
        let line = text.trimmingCharacters(in: .whitespaces)
        guard !line.isEmpty else { return }
        text = ""
        read(sending: line)
    }

    private func read(sending line: String?) {
        let engine = model.engine
        let json = line.map { Engine.json(["type": "ui.command", "value": $0]) }
        engine.queue.async {
            let reply = json.flatMap { try? JSONDecoder().decode(Reply.self, from: Data(engine.call("pageAct", $0).utf8)) }
            let page = engine.decode(EnginePage.self, "page", "command")
            DispatchQueue.main.async {
                log = page?.items.first?.text ?? ""
                if let o = reply?.open { opened = Opened(id: o) }
                if line != nil { model.refresh() }
            }
        }
    }
}
