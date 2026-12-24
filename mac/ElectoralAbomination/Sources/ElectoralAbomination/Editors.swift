import SwiftUI
import UniformTypeIdentifiers

/// A party's name, colour, symbol and place on the three axes.
struct PartyEditor: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let partyId: String
    @State private var name = ""
    @State private var short = ""
    @State private var color = Color.gray
    @State private var axes: [Double] = [0, 0, 0]
    @State private var confirmDelete = false

    private var party: PartyRow? { model.parties.parties.first { $0.id == partyId } }

    var body: some View {
        VStack(spacing: 0) {
            Form {
                if let p = party {
                    Section {
                        TextField(model.t("ed.name"), text: $name)
                            .onChange(of: name) { _, v in if v != p.name { model.act("party", ["name": v, "plural": NSNull()], ["party": p.id]) } }
                        TextField(model.t("ed.short"), text: $short)
                            .onChange(of: short) { _, v in if v != p.short { model.act("party", ["short": String(v.prefix(8))], ["party": p.id]) } }
                        LabeledContent(model.t("ed.colour")) {
                            HStack(spacing: 6) {
                                ForEach(([p.color] + model.parties.colors.filter { $0 != p.color }).prefix(9), id: \.self) { c in
                                    Button { model.act("party", ["color": c, "colorDark": NSNull()], ["party": p.id]) } label: {
                                        Circle().fill(RGB(hex: c).color).frame(width: 18, height: 18)
                                            .overlay(Circle().strokeBorder(p.color == c ? Color.primary : .clear, lineWidth: 2))
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel(model.t("ed.colourN", ["c": c]))
                                }
                                ColorPicker("", selection: $color, supportsOpacity: false).labelsHidden()
                                    .onChange(of: color) { _, c in
                                        let hex = c.hexString
                                        if hex != p.color.lowercased() { model.act("party", ["color": hex, "colorDark": NSNull()], ["party": p.id]) }
                                    }
                            }
                        }
                        PictureWell(key: "\(p.id):sym", label: model.t("ed.symbol"), note: model.t("mac.symbolNote"))
                    }
                    Section {
                        if model.parties.advanced {
                            Text(model.t("ed.advNote")).foregroundStyle(.secondary)
                        } else {
                            ForEach(0..<3, id: \.self) { k in
                                let a = model.parties.axes.indices.contains(k) ? model.parties.axes[k] : Axis(name: "", lo: "", hi: "")
                                VStack(alignment: .leading, spacing: 2) {
                                    LabeledContent(a.name) { Text(model.signed(axes[k], 2)).monospacedDigit() }
                                    Slider(value: Binding(get: { axes[k] }, set: { v in axes[k] = v; model.act("axis", v, ["party": p.id, "k": k]) }), in: -3...3, step: 0.25) {
                                        EmptyView()
                                    } minimumValueLabel: { Text(a.lo).font(.caption) } maximumValueLabel: { Text(a.hi).font(.caption) }
                                }
                            }
                            Text(model.t("ed.note")).font(.callout).foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .formStyle(.grouped)
            Divider()
            HStack {
                if party?.custom == true {
                    Button(model.t("ed.delete"), role: .destructive) { confirmDelete = true }
                }
                Spacer()
                Button(model.t("ed.done")) { dismiss() }.keyboardShortcut(.defaultAction).glassButton(prominent: true)
            }
            .padding()
        }
        .frame(width: 460, height: 560)
        .onAppear(perform: load)
        .confirmationDialog(model.t("mac.deleteQ", ["party": party?.name ?? ""]), isPresented: $confirmDelete) {
            Button(model.t("ed.delete"), role: .destructive) {
                model.act("deleteParty", nil, ["party": partyId])
                dismiss()
            }
        }
    }

    private func load() {
        guard let p = party else { return }
        name = p.name; short = p.short; color = RGB(hex: p.color).color
        axes = [p.pos.x, p.pos.y, p.pos.z]
    }
}

/// A picture the user chose (a candidate's portrait or a party symbol): drop one in or choose a file.
struct PictureWell: View {
    @Environment(AppModel.self) private var model
    let key: String
    let label: String
    var note: String? = nil

    var body: some View {
        LabeledContent(label) {
            HStack {
                Group {
                    if let d = model.pictures[key], let img = NSImage(data: d) {
                        Image(nsImage: img).resizable().scaledToFill()
                    } else {
                        Image(systemName: "photo").foregroundStyle(.tertiary)
                    }
                }
                .frame(width: 44, height: 44)
                .clipShape(RoundedRectangle(cornerRadius: 6))
                .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(.separator))
                .dropDestination(for: Data.self) { items, _ in
                    guard let d = items.first, let small = shrink(d) else { return false }
                    model.setPicture(key, small)
                    return true
                }
                Button(model.t("mac.choose")) {
                    let panel = NSOpenPanel()
                    panel.allowedContentTypes = [.image]
                    if panel.runModal() == .OK, let url = panel.url, let d = try? Data(contentsOf: url), let small = shrink(d) { model.setPicture(key, small) }
                }
                if model.pictures[key] != nil {
                    Button(model.t("mac.remove")) { model.setPicture(key, nil) }
                }
            }
        }
        if let note { Text(note).font(.caption).foregroundStyle(.secondary) }
    }

    /// pictures are kept small (as the web app does), as PNG
    private func shrink(_ d: Data, max side: CGFloat = 280) -> Data? {
        guard let img = NSImage(data: d), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return nil }
        let k = min(1, side / CGFloat(Swift.max(cg.width, cg.height)))
        let w = Int(CGFloat(cg.width) * k), h = Int(CGFloat(cg.height) * k)
        guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        ctx.interpolationQuality = .high
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
        guard let out = ctx.makeImage() else { return nil }
        return NSBitmapImageRep(cgImage: out).representation(using: .png, properties: [:])
    }
}

/// Each party's presidential ticket: names, home states, how far each candidate sits from the party,
/// and (in Advanced mode) who the candidates are.
struct TicketEditor: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var partyId: String = ""

    var body: some View {
        NavigationSplitView {
            List(model.tickets.parties, selection: Binding(get: { partyId }, set: { partyId = $0 ?? partyId })) { p in
                HStack {
                    Circle().fill(RGB(hex: p.color).color).frame(width: 10, height: 10)
                    VStack(alignment: .leading) {
                        Text(p.name)
                        Text(p.ticket.pres.name.isEmpty ? "—" : p.ticket.pres.name).font(.caption).foregroundStyle(.secondary)
                    }
                }
                .tag(p.id)
            }
            .navigationSplitViewColumnWidth(200)
        } detail: {
            if let p = model.tickets.parties.first(where: { $0.id == partyId }) {
                TicketForm(party: p).id(p.id)
            } else {
                Text(model.tickets.note ?? "").foregroundStyle(.secondary).padding()
            }
        }
        .frame(width: 760, height: 620)
        .toolbar { ToolbarItem(placement: .confirmationAction) { Button(model.t("ed.done")) { dismiss() } } }
        .onAppear { if partyId.isEmpty { partyId = model.tickets.parties.first?.id ?? "" } }
    }
}

private struct TicketForm: View {
    @Environment(AppModel.self) private var model
    let party: TicketParty
    @State private var ticket: Ticket

    init(party: TicketParty) {
        self.party = party
        _ticket = State(initialValue: party.ticket)
    }

    var body: some View {
        Form {
            CandidateSection(title: model.t("tk.pres"), placeholder: model.t("tk.presPh"), pictureKey: "\(party.id):pres", c: Binding(get: { ticket.pres }, set: { ticket.pres = $0 }), traitsOpen: true, commit: commit)
            CandidateSection(title: model.t("tk.vp"), placeholder: model.t("tk.vpPh"), pictureKey: "\(party.id):vp", c: Binding(get: { ticket.vp }, set: { ticket.vp = $0 }), commit: commit)
            if let p = model.tickets.preset { Section { Text(p).font(.callout).foregroundStyle(.secondary) } }
            Section { Text(model.tickets.note ?? "").font(.callout).foregroundStyle(.secondary) }
        }
        .formStyle(.grouped)
    }

    private func commit(_ field: String) {
        guard let data = try? JSONEncoder().encode(ticket), let obj = try? JSONSerialization.jsonObject(with: data) else { return }
        model.act("ticket", obj, ["party": party.id, "field": field])
        // a name from a past election brings that candidate's sliders with it
        if field.hasSuffix(":name"), let now = model.tickets.parties.first(where: { $0.id == party.id }) { ticket = now.ticket }
    }
}

private struct CandidateSection: View {
    @Environment(AppModel.self) private var model
    let title: String
    let placeholder: String
    let pictureKey: String
    @Binding var c: Candidate
    /// what the candidate brings, open from the start (the one at the top of the ticket)
    @State var traitsOpen = false
    let commit: (String) -> Void

    var body: some View {
        Section(title) {
            TextField(model.t("ed.name"), text: Binding(get: { c.name }, set: { c.name = String($0.prefix(60)); commit("\(title):name") }), prompt: Text(placeholder))
            Picker(model.t("tk.home"), selection: Binding(get: { c.home ?? "" }, set: { c.home = $0.isEmpty ? nil : $0; commit("\(title):home") })) {
                Text(model.t("tk.noHome")).tag("")
                ForEach(model.tickets.places) { p in Text(p.name).tag(p.id) }
            }
            PictureWell(key: pictureKey, label: model.t("mac.picture"))
            DisclosureGroup(model.t("tk.traits"), isExpanded: $traitsOpen) {
                ForEach(model.tickets.traits ?? []) { tr in
                    let v = c.traits?[tr.id] ?? 50
                    VStack(alignment: .leading, spacing: 0) {
                        LabeledContent(tr.name) { Text(String(Int(v))).monospacedDigit() }
                        Slider(value: Binding(get: { v }, set: { nv in
                            var m = c.traits ?? [:]
                            m[tr.id] = nv.rounded()
                            c.traits = m
                            commit("\(title):t:\(tr.id)")
                        }), in: 0...100)
                        Text(tr.desc).font(.caption2).foregroundStyle(.secondary)
                    }
                }
                if let a = model.tickets.age {
                    let v = c.years ?? 55
                    VStack(alignment: .leading, spacing: 0) {
                        LabeledContent(a.name) { Text(String(Int(v))).monospacedDigit() }
                        Slider(value: Binding(get: { v }, set: { nv in
                            c.years = nv.rounded()
                            commit("\(title):years")
                        }), in: a.min...a.max)
                        Text(a.desc).font(.caption2).foregroundStyle(.secondary)
                    }
                }
            }
            if model.tickets.advanced {
                DisclosureGroup(model.t("tk.idiv")) {
                    ForEach(model.tickets.issues) { iss in
                        let v = c.idiv?[iss.id] ?? 0
                        VStack(alignment: .leading, spacing: 0) {
                            LabeledContent(iss.name) { Text(model.signed(v, 2)).monospacedDigit() }
                            Slider(value: Binding(get: { v }, set: { nv in
                                var m = c.idiv ?? [:]
                                m[iss.id] = (nv * 20).rounded() / 20
                                c.idiv = m
                                commit("\(title):idiv:\(iss.id)")
                            }), in: -model.tickets.maxIdiv...model.tickets.maxIdiv) { EmptyView() }
                            minimumValueLabel: { Text(iss.lo).font(.caption2) } maximumValueLabel: { Text(iss.hi).font(.caption2) }
                        }
                    }
                }
                DisclosureGroup(model.t("tk.who")) {
                    identity("race", model.t("ex.dim.race"), Binding(get: { c.race ?? "" }, set: { c.race = $0.isEmpty ? nil : $0; commit("\(title):race") }))
                    identity("sex", model.t("tk.sex"), Binding(get: { c.sex ?? "" }, set: { c.sex = $0.isEmpty ? nil : $0; commit("\(title):sex") }))
                }
            } else {
                DisclosureGroup(model.t("tk.div")) {
                    ForEach(0..<3, id: \.self) { k in
                        let a = model.parties.axes.indices.contains(k) ? model.parties.axes[k] : Axis(name: "", lo: "", hi: "")
                        VStack(alignment: .leading, spacing: 0) {
                            LabeledContent(a.name) { Text(model.signed(c.div[k], 2)).monospacedDigit() }
                            Slider(value: Binding(get: { c.div[k] }, set: { nv in c.div[k] = (nv * 20).rounded() / 20; commit("\(title):div\(k)") }), in: -model.tickets.maxDiv...model.tickets.maxDiv) { EmptyView() }
                            minimumValueLabel: { Text(a.lo).font(.caption2) } maximumValueLabel: { Text(a.hi).font(.caption2) }
                        }
                    }
                }
            }
        }
    }

    private func identity(_ k: String, _ label: String, _ sel: Binding<String>) -> some View {
        Picker(label, selection: sel) {
            Text(model.t("tk.unset")).tag("")
            ForEach(model.tickets.identity[k] ?? []) { o in Text(o.label).tag(o.value) }
        }
    }
}

/// Advanced mode: how much each issue matters, and where each party stands on it.
struct IssuesEditor: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var partyId = ""
    @State private var dragging: [String: Double] = [:]

    var body: some View {
        VStack(spacing: 0) {
            HSplitView {
                Form {
                    Section {
                        Text(model.t("iss.weightNote")).font(.callout).foregroundStyle(.secondary)
                        ForEach(model.issues.issues) { iss in
                            let key = "w:\(iss.id)"
                            let v = dragging[key] ?? iss.weight ?? 1
                            VStack(alignment: .leading, spacing: 0) {
                                LabeledContent(iss.name) { Text("×" + String(format: "%.1f", v)).monospacedDigit() }
                                Slider(value: Binding(get: { v }, set: { nv in dragging[key] = nv; model.act("issueWeight", nv, ["issue": iss.id]) }), in: 0...3, step: 0.1, onEditingChanged: { if !$0 { dragging[key] = nil } })
                            }
                        }
                    } header: { Text(model.t("iss.weightQ")) }
                    if model.issues.advanced, let base = model.issues.base, !base.isEmpty {
                        Section {
                            Text(model.t("iss.turnNote")).font(.callout).foregroundStyle(.secondary)
                            ForEach(base) { row in
                                let key = "bt:\(row.id)"
                                let v = dragging[key] ?? row.value
                                VStack(alignment: .leading, spacing: 0) {
                                    LabeledContent(row.name) { Text("×" + String(format: "%.1f", v)).monospacedDigit() }
                                    Slider(value: Binding(get: { v }, set: { nv in dragging[key] = nv; model.act("baseTurnout", nv, ["party": row.id]) }), in: 0...2, step: 0.1, onEditingChanged: { if !$0 { dragging[key] = nil } })
                                }
                            }
                        } header: { Text(model.t("iss.turnBase")) }
                        if let groups = model.issues.groups {
                            ForEach(groups) { dim in
                                Section {
                                    ForEach(dim.rows) { row in
                                        let key = "gt:\(row.id)"
                                        let v = dragging[key] ?? row.value
                                        VStack(alignment: .leading, spacing: 0) {
                                            LabeledContent(row.name) { Text("×" + String(format: "%.1f", v)).monospacedDigit() }
                                            Slider(value: Binding(get: { v }, set: { nv in dragging[key] = nv; model.act("groupTurnout", nv, ["cat": row.id]) }), in: 0...2, step: 0.1, onEditingChanged: { if !$0 { dragging[key] = nil } })
                                        }
                                    }
                                } header: { Text(dim.name) }
                            }
                        }
                        Button(model.t("iss.turnReset")) { model.act("resetTurnout") }
                    }
                }
                .formStyle(.grouped)
                .frame(minWidth: 300)
                Form {
                    Section {
                        Picker(model.t("iss.party"), selection: $partyId) {
                            ForEach(model.issues.parties) { p in Text(p.name).tag(p.id) }
                        }
                        if let p = model.issues.parties.first(where: { $0.id == partyId }) {
                            ForEach(Array(model.issues.issues.enumerated()), id: \.element.id) { k, iss in
                                let key = "s:\(p.id):\(iss.id)"
                                let v = dragging[key] ?? (p.stances.indices.contains(k) ? p.stances[k] : 0)
                                VStack(alignment: .leading, spacing: 0) {
                                    LabeledContent(iss.name) { Text(model.signed(v, 1)).monospacedDigit() }
                                    Slider(value: Binding(get: { v }, set: { nv in dragging[key] = nv; model.act("stance", nv, ["party": p.id, "issue": iss.id]) }), in: -3...3, step: 0.1) {
                                        EmptyView()
                                    } minimumValueLabel: { Text(iss.lo).font(.caption2) } maximumValueLabel: { Text(iss.hi).font(.caption2) } onEditingChanged: { if !$0 { dragging[key] = nil } }
                                }
                            }
                            if p.custom { Button(model.t("iss.reset")) { model.act("resetStances", nil, ["party": p.id]) } }
                        }
                    } header: { Text(model.t("iss.stanceQ")) }
                }
                .formStyle(.grouped)
                .frame(minWidth: 340)
            }
            Divider()
            HStack { Spacer(); Button(model.t("ed.done")) { dismiss() }.keyboardShortcut(.defaultAction).glassButton(prominent: true) }.padding()
        }
        .frame(width: 780, height: 640)
        .onAppear { if partyId.isEmpty { partyId = model.issues.parties.first?.id ?? "" } }
    }
}

extension Color {
    /// "#rrggbb" for a colour picked in the system colour panel
    var hexString: String {
        let ns = NSColor(self).usingColorSpace(.sRGB) ?? .gray
        return String(format: "#%02x%02x%02x", Int(round(ns.redComponent * 255)), Int(round(ns.greenComponent * 255)), Int(round(ns.blueComponent * 255)))
    }
}
