import SwiftUI

/// The scenario settings, in a grouped form like System Settings. The engine describes the rules
/// controls (ballot sections); parties, tickets and issues have their own sections and editors.
struct SettingsSidebar: View {
    @Environment(AppModel.self) private var model
    @Binding var editingParty: String?
    @Binding var showTickets: Bool
    @Binding var showIssues: Bool

    var body: some View {
        Form {
            Section { WeeklyCard() }
            ForEach(model.ballot) { sec in
                Section {
                    Text(sec.title).font(.headline)
                    if let note = sec.note { Text(note).font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
                    ForEach(Array(sec.controls.enumerated()), id: \.offset) { _, c in ControlView(control: c) }
                    if sec.id == "issues", model.settings?.advanced == true {
                        Button(model.t("mac.editIssues")) { showIssues = true }.glassButton()
                    }
                } header: {
                    Text(sec.caption)
                }
            }
            PartiesSection(editingParty: $editingParty)
            if model.isPresident {
                Section {
                    Text(model.t("tk.q")).font(.headline)
                    ForEach(model.tickets.parties) { p in
                        Button { showTickets = true } label: {
                            HStack {
                                Circle().fill(RGB(hex: p.color).color).frame(width: 10, height: 10)
                                VStack(alignment: .leading) {
                                    Text(p.ticket.pres.name.isEmpty ? model.t("tk.unnamed", ["party": p.name]) : p.ticket.pres.name)
                                    if !p.ticket.vp.name.isEmpty { Text(p.ticket.vp.name).font(.caption).foregroundStyle(.secondary) }
                                }
                                Spacer()
                                Image(systemName: "chevron.right").foregroundStyle(.tertiary)
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    Button(model.t("mac.editTickets")) { showTickets = true }.glassButton()
                } header: { Text(model.t("tab.tickets")) }
            }
        }
        .formStyle(.grouped)
        // let the sidebar's translucent material (the desktop blurred behind it) show through
        .scrollContentBackground(.hidden)
        .clipUnderTitlebar()
        .disabled(!model.ready)
    }
}

/// One engine-described control, drawn with the native control for its kind.
struct ControlView: View {
    @Environment(AppModel.self) private var model
    let control: Control
    @State private var sliding: Double? = nil

    var body: some View {
        switch control.kind {
        case "choice":
            Picker(selection: Binding(get: { control.stringValue ?? "" }, set: { send($0) })) {
                ForEach(control.options ?? []) { o in
                    VStack(alignment: .leading, spacing: 1) {
                        Text(o.label)
                        if let d = o.desc, !d.isEmpty { Text(d).font(.caption).foregroundStyle(.secondary) }
                    }
                    .tag(o.value)
                }
            } label: { EmptyView() }
            .pickerStyle(.radioGroup)
            .labelsHidden()
        case "menu":
            Picker(control.label ?? "", selection: Binding(get: { control.stringValue ?? "" }, set: { send($0) })) {
                ForEach(control.options ?? []) { o in Text(o.label).tag(o.value) }
            }
        case "segmented":
            Picker(control.label ?? "", selection: Binding(get: { control.stringValue ?? "" }, set: { send($0) })) {
                ForEach(control.options ?? []) { o in Text(o.label).tag(o.value) }
            }
            .pickerStyle(.segmented)
        case "toggle":
            Toggle(isOn: Binding(get: { control.boolValue ?? false }, set: { send($0) })) {
                Text(control.label ?? "")
                if let d = control.desc { Text(d) }
            }
        case "slider":
            LabeledContent {
                HStack {
                    Slider(value: Binding(get: { sliding ?? control.numberValue ?? 0 }, set: { v in sliding = v; send(v) }),
                           in: (control.min ?? 0)...(control.max ?? 1), step: control.step ?? 0.1,
                           onEditingChanged: { editing in if !editing { sliding = nil } })
                    Text(control.display ?? "").monospacedDigit().frame(minWidth: 44, alignment: .trailing)
                }
            } label: { Text(control.label ?? "") }
        case "note":
            Text(control.text ?? "").font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
        default:
            EmptyView()
        }
    }

    private func send(_ v: Any) {
        guard let a = control.action else { return }
        switch a {
        case "size": model.act(a, Int(v as? String ?? "") ?? 435)
        case "advanced": model.act(a, (v as? String ?? "") == "1")
        default: model.act(a, v)
        }
    }
}

/// The parties: on the ballot, major status, national swing, and an editor for each.
struct PartiesSection: View {
    @Environment(AppModel.self) private var model
    @Binding var editingParty: String?

    var body: some View {
        Section {
            Text(model.t("parties.q")).font(.headline)
            Picker(model.t("tpl.label"), selection: Binding(get: { model.parties.template }, set: { model.act("template", $0) })) {
                ForEach(model.parties.templates) { tpl in Text(tpl.label).tag(tpl.id) }
            }
            ForEach(model.parties.parties) { p in PartyRowView(p: p, edit: { editingParty = p.id }) }
            Button {
                model.addParty { id in editingParty = id }
            } label: { Label(model.t("parties.add"), systemImage: "plus") }
            .glassButton()
        } header: { Text(model.t("tab.parties")) }
    }
}

struct PartyRowView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    let p: PartyRow
    let edit: () -> Void
    @State private var swing: Double? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                PartyMark(id: p.id, color: Palette(dark: scheme == .dark).partyColor(p.color, p.colorDark), height: 16, maxWidth: 56)
                VStack(alignment: .leading, spacing: 0) {
                    Text(p.name).fontWeight(.medium)
                    if p.onBallot {
                        Text("\(model.pct(p.vote, 1)) · \(model.t("mac.seatsN", ["n": model.fmt(p.seats)]))").font(.caption).foregroundStyle(.secondary).monospacedDigit()
                    }
                }
                Spacer()
                Button(model.t("parties.edit"), action: edit).controlSize(.small).glassButton()
            }
            HStack {
                Toggle(model.t("mac.onBallot"), isOn: Binding(get: { p.onBallot }, set: { _ in model.act("ballot", nil, ["party": p.id]) }))
                Toggle(model.t("parties.major"), isOn: Binding(get: { p.major }, set: { _ in model.act("major", nil, ["party": p.id]) }))
            }
            .toggleStyle(.checkbox)
            .font(.callout)
            if p.onBallot {
                HStack {
                    Text(model.t("mac.swing")).font(.callout)
                    Slider(value: Binding(get: { swing ?? p.swing }, set: { v in swing = v; model.act("swing", v, ["party": p.id]) }), in: -50...50, step: 0.5,
                           onEditingChanged: { if !$0 { swing = nil } })
                    Text(model.signed(swing ?? p.swing, 1)).monospacedDigit().font(.callout).frame(minWidth: 72, alignment: .trailing)
                }
            }
        }
        .padding(.vertical, 2)
        .opacity(p.onBallot ? 1 : 0.6)
    }
}
