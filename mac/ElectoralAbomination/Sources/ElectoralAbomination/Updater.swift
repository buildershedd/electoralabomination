import SwiftUI
import AppKit

// Updates from GitHub releases, for the native Mac app (the web-based apps use src/state/update.ts,
// with the same rules). At launch the app asks GitHub for the latest release; if it is newer than
// this version and has a native Mac file (electoral-abomination-<version>-mac-native.zip, or .dmg),
// the user is asked whether to update. Updating downloads the file, unpacks the new app, and a small
// shell script swaps it in once this app has quit, clears the download quarantine and opens it.
// Where the app can't replace itself (a folder it can't write to), the release page opens instead.

struct UpdateOffer: Identifiable, Equatable {
    let version: String
    let current: String
    let url: URL
    let name: String
    let page: URL
    var id: String { version }
}

@MainActor
enum Updater {
    static let api = URL(string: "https://api.github.com/repos/buildershedd/electoralabomination/releases/latest")!

    private struct Release: Decodable {
        struct Asset: Decodable { let name: String; let browser_download_url: String }
        let tag_name: String
        let html_url: String
        let draft: Bool?
        let prerelease: Bool?
        let assets: [Asset]
    }

    static var currentVersion: String { Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0" }

    /// "v3.3.1", "3.2.2_3" → [3, 3, 1, 0], [3, 2, 2, 3]
    static func parse(_ v: String) -> [Int]? {
        var s = v.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("v") { s.removeFirst() }
        let parts = s.split(whereSeparator: { $0 == "." || $0 == "_" || $0 == "-" }).map { Int($0.prefix { $0.isNumber }) }
        guard parts.count >= 2, let a = parts[0], let b = parts[1] else { return nil }
        return [a, b, parts.count > 2 ? (parts[2] ?? 0) : 0, parts.count > 3 ? (parts[3] ?? 0) : 0]
    }
    static func newer(_ a: String, than b: String) -> Bool {
        guard let x = parse(a), let y = parse(b) else { return false }
        for i in 0..<4 where x[i] != y[i] { return x[i] > y[i] }
        return false
    }

    /// The offer, when GitHub has a newer release with a native Mac file; nil otherwise (or offline).
    static func check() async -> UpdateOffer? {
        var req = URLRequest(url: api)
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.timeoutInterval = 15
        guard let (data, resp) = try? await URLSession.shared.data(for: req), (resp as? HTTPURLResponse)?.statusCode == 200,
              let rel = try? JSONDecoder().decode(Release.self, from: data),
              rel.draft != true, rel.prerelease != true, newer(rel.tag_name, than: currentVersion) else { return nil }
        let asset = rel.assets.first { $0.name.lowercased().hasSuffix("-mac-native.zip") } ?? rel.assets.first { $0.name.lowercased().hasSuffix("-mac-native.dmg") }
        guard let a = asset, let url = URL(string: a.browser_download_url), let page = URL(string: rel.html_url) else { return nil }
        var v = rel.tag_name
        if v.hasPrefix("v") { v.removeFirst() }
        return UpdateOffer(version: v, current: currentVersion, url: url, name: a.name, page: page)
    }

    /// this app's bundle, if the folder it sits in can be written to
    static var replaceable: URL? {
        let bundle = Bundle.main.bundleURL
        guard bundle.pathExtension == "app", FileManager.default.isWritableFile(atPath: bundle.deletingLastPathComponent().path) else { return nil }
        return bundle
    }

    enum Failure: Error { case download, unpack, noApp }

    /// Download, unpack and hand over to the swap script, then quit. Returns false when the app can't
    /// replace itself (the caller opens the release page).
    static func install(_ offer: UpdateOffer, progress: @escaping @Sendable (Double) -> Void) async throws -> Bool {
        guard let bundle = replaceable else { return false }
        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent("ea-update-\(UUID().uuidString)", isDirectory: true)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let file = dir.appendingPathComponent(offer.name)
        try await download(offer.url, to: file, progress: progress)
        let out = dir.appendingPathComponent("unpacked", isDirectory: true)
        try fm.createDirectory(at: out, withIntermediateDirectories: true)
        if offer.name.lowercased().hasSuffix(".dmg") {
            let mnt = dir.appendingPathComponent("mnt", isDirectory: true)
            try run("/usr/bin/hdiutil", ["attach", "-nobrowse", "-readonly", "-mountpoint", mnt.path, file.path])
            defer { _ = try? run("/usr/bin/hdiutil", ["detach", mnt.path, "-force"]) }
            guard let app = try fm.contentsOfDirectory(at: mnt, includingPropertiesForKeys: nil).first(where: { $0.pathExtension == "app" }) else { throw Failure.noApp }
            try run("/usr/bin/ditto", [app.path, out.appendingPathComponent(app.lastPathComponent).path])
        } else {
            try run("/usr/bin/ditto", ["-x", "-k", file.path, out.path])
        }
        guard let fresh = findApp(in: out) else { throw Failure.noApp }
        let script = dir.appendingPathComponent("swap.sh")
        let pid = ProcessInfo.processInfo.processIdentifier
        let q = { (p: String) in "'" + p.replacingOccurrences(of: "'", with: "'\\''") + "'" }
        let body = """
        #!/bin/sh
        while kill -0 \(pid) 2>/dev/null; do sleep 0.3; done
        rm -rf \(q(bundle.path))
        /usr/bin/ditto \(q(fresh.path)) \(q(bundle.path))
        /usr/bin/xattr -dr com.apple.quarantine \(q(bundle.path)) 2>/dev/null
        /usr/bin/open \(q(bundle.path))
        rm -rf \(q(dir.path))
        """
        try body.write(to: script, atomically: true, encoding: .utf8)
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = [script.path]
        try p.run()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { NSApp.terminate(nil) }
        return true
    }

    private static func findApp(in dir: URL) -> URL? {
        guard let e = FileManager.default.enumerator(at: dir, includingPropertiesForKeys: nil) else { return nil }
        for case let u as URL in e where u.pathExtension == "app" { return u }
        return nil
    }

    @discardableResult
    private static func run(_ tool: String, _ args: [String]) throws -> Int32 {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: tool)
        p.arguments = args
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        try p.run()
        p.waitUntilExit()
        if p.terminationStatus != 0 { throw Failure.unpack }
        return p.terminationStatus
    }

    private static func download(_ url: URL, to file: URL, progress: @escaping @Sendable (Double) -> Void) async throws {
        let (bytes, resp) = try await URLSession.shared.bytes(from: url)
        guard (resp as? HTTPURLResponse)?.statusCode == 200 else { throw Failure.download }
        let total = Double(resp.expectedContentLength)
        FileManager.default.createFile(atPath: file.path, contents: nil)
        let h = try FileHandle(forWritingTo: file)
        defer { try? h.close() }
        var buf = Data()
        buf.reserveCapacity(1 << 20)
        var got = 0.0
        var last = -1
        for try await b in bytes {
            buf.append(b)
            if buf.count >= 1 << 20 {
                try h.write(contentsOf: buf)
                got += Double(buf.count)
                buf.removeAll(keepingCapacity: true)
                let pct = total > 0 ? Int(got / total * 100) : 0
                if pct != last { last = pct; progress(Double(pct)) }
            }
        }
        if !buf.isEmpty { try h.write(contentsOf: buf) }
        progress(100)
    }
}

/// The prompt: update now, or stay on this version.
struct UpdateSheet: View {
    @Environment(AppModel.self) private var model
    let offer: UpdateOffer
    @State private var phase = "ask"
    @State private var pct = 0.0

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: 56, height: 56)
                VStack(alignment: .leading, spacing: 4) {
                    Text(model.t("up.title")).font(.title2.weight(.semibold))
                    Text(model.t("up.body", ["new": offer.version, "cur": offer.current])).foregroundStyle(.secondary)
                }
            }
            switch phase {
            case "loading":
                ProgressView(value: pct, total: 100) { Text(model.t("up.downloading", ["pct": "\(Int(pct))%"])) }
            case "installing":
                ProgressView { Text(model.t("up.installing")) }
            case "failed":
                Text(model.t("up.failed")).foregroundStyle(.orange)
            default:
                EmptyView()
            }
            HStack {
                Spacer()
                Button(model.t("up.later")) { model.updateOffer = nil }
                    .keyboardShortcut(.cancelAction)
                    .disabled(phase == "installing")
                if phase == "failed" {
                    Button(model.t("up.page")) { NSWorkspace.shared.open(offer.page); model.updateOffer = nil }
                        .keyboardShortcut(.defaultAction)
                } else {
                    Button(model.t("up.update")) { start() }
                        .keyboardShortcut(.defaultAction)
                        .disabled(phase != "ask")
                }
            }
        }
        .padding(20)
        .frame(width: 440)
    }

    private func start() {
        phase = "loading"
        let o = offer
        Task {
            do {
                let ok = try await Updater.install(o) { p in
                    Task { @MainActor in
                        pct = p
                        if p >= 100 { phase = "installing" }
                    }
                }
                if !ok {
                    NSWorkspace.shared.open(o.page)
                    model.updateOffer = nil
                }
            } catch {
                phase = "failed"
            }
        }
    }
}
