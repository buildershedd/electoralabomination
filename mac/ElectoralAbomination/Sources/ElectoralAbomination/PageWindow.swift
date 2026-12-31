import SwiftUI
import UniformTypeIdentifiers

// ── the shared screens (mac/core/pages.ts) ───────────────────────────────────────
// Coalition talks and Simulate come from the engine as plain lists of controls, the same ones the
// Linux app draws. This draws them with the system's controls and sends back what was pressed; the
// rules stay in the engine.

/// A string, number or flag, as the engine sends a control's value and arguments.
enum PageValue: Codable, Hashable {
    case text(String), number(Double), flag(Bool)

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let b = try? c.decode(Bool.self) { self = .flag(b) }
        else if let n = try? c.decode(Double.self) { self = .number(n) }
        else { self = .text(try c.decode(String.self)) }
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .text(let s): try c.encode(s)
        case .number(let n): try c.encode(n)
        case .flag(let b): try c.encode(b)
        }
    }
    var raw: Any {
        switch self {
        case .text(let s): return s
        case .number(let n): return n
        case .flag(let b): return b
        }
    }
    var string: String { if case .text(let s) = self { return s }; return "" }
    var double: Double { if case .number(let n) = self { return n }; return 0 }
    var bool: Bool { if case .flag(let b) = self { return b }; return false }
}

struct PageOption: Decodable, Hashable { let value: String; let label: String }

struct PageItem: Decodable {
    let kind: String
    var text: String?
    var strong: Bool?
    var label: String?
    var values: [String]?
    var color: String?
    var pic: Pic?
    var open: String?
    var action: String?
    var args: [String: PageValue]?
    var value: PageValue?
    var min: Double?
    var max: Double?
    var step: Double?
    var display: String?
    var options: [PageOption]?
    var disabled: Bool?
}

struct EnginePage: Decodable {
    let id: String
    let title: String
    var back: String?
    let items: [PageItem]
    /// send ui.tick again this many milliseconds later
    var tick: Int?
}

private struct PageReply: Decodable { var open: String? }

struct PageWindow: View {
    /// the page the window opens on
    let root: String

    @Environment(AppModel.self) private var model
    @State private var current: String
    @State private var page: EnginePage?
    /// counts the replies, so a page that asks to be asked again is, even when nothing on it changed
    @State private var loads = 0

    init(root: String) {
        self.root = root
        _current = State(initialValue: root)
    }

    var body: some View {
        Form {
            if let page {
                ForEach(Array(page.items.enumerated()), id: \.offset) { _, item in row(item) }
            }
        }
        .formStyle(.grouped)
        .navigationTitle(page?.title ?? "")
        .toolbar {
            if let back = page?.back {
                ToolbarItem(placement: .navigation) {
                    Button { go(back) } label: { Label(model.t("wiz.back"), systemImage: "chevron.backward") }
                }
            }
        }
        .frame(minWidth: 420, minHeight: 360)
        .onAppear { load() }
        // the scenario changed under the page
        .onChange(of: model.version) { if page?.tick == nil { load(refresh: false) } }
        // while a page is still working (Simulate's runs), ask again
        .task(id: tickKey) {
            guard let ms = page?.tick else { return }
            try? await Task.sleep(for: .milliseconds(ms))
            if !Task.isCancelled { load() }
        }
        // puts back the scenario's own result after Simulate's average
        .onDisappear { close() }
    }

    /// changes with every reply that asks to be asked again
    private var tickKey: String { page?.tick == nil ? "" : String(loads) }

    @ViewBuilder private func row(_ item: PageItem) -> some View {
        switch item.kind {
        case "head":
            Text(item.text ?? "").font(.headline)
        case "note":
            Text(item.text ?? "").fontWeight(item.strong == true ? .semibold : .regular)
                .fixedSize(horizontal: false, vertical: true)
        case "row":
            LabeledContent { Text((item.values ?? []).joined(separator: "  ")).monospacedDigit() } label: { named(item) }
        case "button":
            Button(item.label ?? "") {
                if let action = item.action { send(action, item) } else if let open = item.open { go(open) }
            }
            .disabled(item.disabled == true)
        case "toggle":
            Toggle(isOn: Binding(get: { item.value?.bool ?? false }, set: { send(item.action, item, .flag($0)) })) { named(item) }
        case "slider":
            LabeledContent(item.label ?? "") {
                HStack {
                    Slider(value: Binding(get: { item.value?.double ?? 0 }, set: { send(item.action, item, .number($0)) }),
                           in: (item.min ?? 0)...Swift.max(item.max ?? 1, (item.min ?? 0) + 1), step: item.step ?? 1)
                        .labelsHidden()
                    Text(item.display ?? "").monospacedDigit()
                }
            }
        case "menu":
            Picker(item.label ?? "", selection: Binding(get: { item.value?.string ?? "" }, set: { send(item.action, item, .text($0)) })) {
                ForEach(item.options ?? [], id: \.value) { Text($0.label).tag($0.value) }
            }
        case "image":
            Button(item.label ?? "") {
                let panel = NSOpenPanel()
                panel.allowedContentTypes = [.image]
                if panel.runModal() == .OK, let url = panel.url, let picked = squareJPEG(url) { send(item.action, item, .text(picked)) }
            }
        case "picture":
            if let pic = item.pic { Portrait(pic: pic, size: 72) }
        case "text":
            PageText(label: item.label ?? "", value: item.value?.string ?? "") { send(item.action, item, .text($0)) }
        default:
            EmptyView()
        }
    }

    @ViewBuilder private func named(_ item: PageItem) -> some View {
        HStack(spacing: 6) {
            if let pic = item.pic { Portrait(pic: pic, size: 24) }
            else if let c = item.color { Circle().fill(RGB(hex: c).color).frame(width: 9, height: 9) }
            Text(item.label ?? "")
        }
    }

    private func go(_ id: String) {
        // an empty name is "back to the scenario": nothing left to show here
        guard !id.isEmpty else { close(); dismiss(); return }
        current = id
        load()
    }

    @Environment(\.dismiss) private var dismiss

    private func load(refresh: Bool = true) {
        let engine = model.engine
        let id = current
        engine.queue.async {
            let next = engine.decode(EnginePage.self, "page", id)
            DispatchQueue.main.async {
                guard id == current else { return }
                page = next
                loads += 1
                // the pages can change what the main window shows
                if refresh { model.refresh() }
            }
        }
    }

    private func send(_ action: String?, _ item: PageItem, _ value: PageValue? = nil) {
        guard let action else { return }
        var a: [String: Any] = (item.args ?? [:]).mapValues { $0.raw }
        a["type"] = action
        a["value"] = value?.raw ?? NSNull()
        let json = Engine.json(a)
        let engine = model.engine
        engine.queue.async {
            let out = engine.call("pageAct", json)
            let reply = try? JSONDecoder().decode(PageReply.self, from: Data(out.utf8))
            DispatchQueue.main.async {
                if let open = reply?.open { current = open }
                load()
            }
        }
    }

    private func close() {
        let engine = model.engine
        engine.queue.async {
            // no page by this name: the engine drops whatever the last one was showing
            engine.call("page", "none")
            DispatchQueue.main.async { model.refresh() }
        }
    }
}

/// A typed field of an engine page: sent on Return and on leaving it, not at every letter.
private struct PageText: View {
    let label: String
    let value: String
    let commit: (String) -> Void
    @State private var typed = ""
    @FocusState private var focused: Bool

    var body: some View {
        TextField(label, text: $typed)
            .focused($focused)
            .onSubmit { commit(typed) }
            .onChange(of: focused) { _, on in if !on && typed != value { commit(typed) } }
            .onChange(of: value, initial: true) { _, v in if !focused { typed = v } }
    }
}

/// A candidate's picture as the server takes it: cut square from the middle, 256 across, on white.
private func squareJPEG(_ url: URL) -> String? {
    guard let image = NSImage(contentsOf: url), let whole = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return nil }
    let side = Swift.min(whole.width, whole.height)
    guard let middle = whole.cropping(to: CGRect(x: (whole.width - side) / 2, y: (whole.height - side) / 2, width: side, height: side)),
          let ctx = CGContext(data: nil, width: 256, height: 256, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { return nil }
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: 256, height: 256))
    ctx.interpolationQuality = .high
    ctx.draw(middle, in: CGRect(x: 0, y: 0, width: 256, height: 256))
    guard let out = ctx.makeImage(), let data = NSBitmapImageRep(cgImage: out).representation(using: .jpeg, properties: [.compressionFactor: 0.85]) else { return nil }
    return "data:image/jpeg;base64," + data.base64EncodedString()
}
