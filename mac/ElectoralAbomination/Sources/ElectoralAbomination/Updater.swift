import SwiftUI
import AppKit

// Updates from GitHub releases, for the native Mac app (the web-based apps use src/state/update.ts,
// with the same rules). At launch the app asks GitHub for the latest release; if it is newer than
// this version and has a native Mac file (elabs-<version>-mac-native.zip, or .dmg),
// the user is asked whether to update. Updating downloads the file, takes the new app out of the DMG
// (or zip), and a small shell script puts it in Applications once this app has quit (replacing the copy
// there), clears the download quarantine and opens it.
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

    /// "v3.3.1", "3.2.2_3", "411.1" → [3, 3, 1, 0], [3, 2, 2, 3], [411, 1, 0, 0]
    static func parse(_ v: String) -> [Int]? {
        var s = v.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("v") { s.removeFirst() }
        let parts = s.split(whereSeparator: { $0 == "." || $0 == "_" || $0 == "-" }).map { Int($0.prefix { $0.isNumber }) }
        guard let a = parts.first ?? nil else { return nil }
        return [a, parts.count > 1 ? (parts[1] ?? 0) : 0, parts.count > 2 ? (parts[2] ?? 0) : 0, parts.count > 3 ? (parts[3] ?? 0) : 0]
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

    /// is the app at this path another copy of this one?
    private static func ours(_ app: URL) -> Bool { Bundle(url: app)?.bundleIdentifier == Bundle.main.bundleIdentifier }

    /// The native app's bundle. Not elabs.app: that is the Electron app's name.
    private static let bundleName = "elabs native.app"

    /// Where the new app goes: "elabs native.app" in /Applications, else beside this copy. An older copy
    /// named elabs.app is removed after the new one is in place. Another app under the name is left
    /// alone: this one then stays where it is, under its own name.
    static var replaceable: URL? {
        let fm = FileManager.default
        let bundle = Bundle.main.bundleURL
        let apps = URL(fileURLWithPath: "/Applications", isDirectory: true)
        let there = apps.appendingPathComponent(bundleName)
        if fm.isWritableFile(atPath: apps.path) && (!fm.fileExists(atPath: there.path) || (ours(there) && fm.isWritableFile(atPath: there.path))) { return there }
        guard bundle.pathExtension == "app", fm.isWritableFile(atPath: bundle.deletingLastPathComponent().path) else { return nil }
        let renamed = bundle.deletingLastPathComponent().appendingPathComponent(bundleName)
        return !fm.fileExists(atPath: renamed.path) || ours(renamed) ? renamed : bundle
    }

    enum Failure: Error { case download, unpack, noApp }

    /// Download, unpack and hand over to the swap script, then quit. Returns false when the app can't
    /// replace itself (the caller opens the release page). The slow parts run off the main thread.
    static func install(_ offer: UpdateOffer, progress: @escaping @Sendable (Double) -> Void) async throws -> Bool {
        guard let dest = replaceable else { return false }
        let old = Bundle.main.bundleURL
        let pid = ProcessInfo.processInfo.processIdentifier
        try await Task.detached(priority: .userInitiated) {
            try await prepare(offer, dest: dest, old: old, pid: pid, progress: progress)
        }.value
        quit()
        return true
    }

    /// Quit so the swap can happen: close any sheet first (a sheet can hold up quitting), ask AppKit,
    /// and if it still hasn't quit a moment later, leave anyway (nothing is unsaved: settings save as they change).
    static func quit() {
        for w in NSApp.windows { for sheet in w.sheets { w.endSheet(sheet) } }
        NSApp.terminate(nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { exit(0) }
    }

    nonisolated private static func prepare(_ offer: UpdateOffer, dest: URL, old: URL, pid: Int32, progress: @escaping @Sendable (Double) -> Void) async throws {
        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent("ea-update-\(UUID().uuidString)", isDirectory: true)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let file = dir.appendingPathComponent(offer.name)
        try await download(offer.url, to: file, progress: progress)
        let out = dir.appendingPathComponent("unpacked", isDirectory: true)
        try fm.createDirectory(at: out, withIntermediateDirectories: true)
        if offer.name.lowercased().hasSuffix(".dmg") {
            let mnt = dir.appendingPathComponent("mnt", isDirectory: true)
            try fm.createDirectory(at: mnt, withIntermediateDirectories: true)
            try run("/usr/bin/hdiutil", ["attach", "-nobrowse", "-readonly", "-noverify", "-noautoopen", "-mountpoint", mnt.path, file.path], input: "Y\n", timeout: 120)
            defer { _ = try? run("/usr/bin/hdiutil", ["detach", mnt.path, "-force"], timeout: 60) }
            guard let app = try fm.contentsOfDirectory(at: mnt, includingPropertiesForKeys: nil).first(where: { $0.pathExtension == "app" }) else { throw Failure.noApp }
            try run("/usr/bin/ditto", [app.path, out.appendingPathComponent(app.lastPathComponent).path], timeout: 300)
        } else {
            try run("/usr/bin/ditto", ["-x", "-k", file.path, out.path], timeout: 300)
        }
        try? fm.removeItem(at: file)
        guard let fresh = findApp(in: out) else { throw Failure.noApp }
        let script = dir.appendingPathComponent("swap.sh")
        let q = { (p: String) in "'" + p.replacingOccurrences(of: "'", with: "'\\''") + "'" }
        let next = dest.path + ".new", aside = dest.path + ".old"
        let dropOld = old.standardizedFileURL.path != dest.standardizedFileURL.path
        // wait (at most a minute) for this app to quit, then put the new one in place. Every step that
        // fails leaves the app that was there, and this one is removed only once the new one is in.
        let body = """
        #!/bin/sh
        n=0
        while kill -0 \(pid) 2>/dev/null && [ $n -lt 200 ]; do sleep 0.3; n=$((n+1)); done
        kill -9 \(pid) 2>/dev/null
        give_up() { rm -rf \(q(next)); /usr/bin/open \(q(old.path)); exit 1; }
        rm -rf \(q(next)) \(q(aside))
        /usr/bin/ditto \(q(fresh.path)) \(q(next)) || give_up
        if [ -e \(q(dest.path)) ]; then mv \(q(dest.path)) \(q(aside)) || give_up; fi
        mv \(q(next)) \(q(dest.path)) || { [ -e \(q(aside)) ] && mv \(q(aside)) \(q(dest.path)); give_up; }
        rm -rf \(q(aside))
        \(dropOld ? "rm -rf \(q(old.path))" : "")
        /usr/bin/xattr -dr com.apple.quarantine \(q(dest.path)) 2>/dev/null
        /usr/bin/touch \(q(dest.path))
        /usr/bin/open \(q(dest.path))
        rm -rf \(q(dir.path))
        """
        try body.write(to: script, atomically: true, encoding: .utf8)
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = [script.path]
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        try p.run()
    }

    nonisolated private static func findApp(in dir: URL) -> URL? {
        guard let e = FileManager.default.enumerator(at: dir, includingPropertiesForKeys: nil) else { return nil }
        for case let u as URL in e where u.pathExtension == "app" { return u }
        return nil
    }

    /// run a tool, feeding it `input`; give up (and stop it) after `timeout` seconds
    nonisolated private static func run(_ tool: String, _ args: [String], input: String? = nil, timeout: TimeInterval) throws {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: tool)
        p.arguments = args
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        let pipe = Pipe()
        p.standardInput = pipe
        let done = DispatchSemaphore(value: 0)
        p.terminationHandler = { _ in done.signal() }
        try p.run()
        if let input { pipe.fileHandleForWriting.write(Data(input.utf8)) }
        try? pipe.fileHandleForWriting.close()
        if done.wait(timeout: .now() + timeout) == .timedOut {
            p.terminate()
            throw Failure.unpack
        }
        if p.terminationStatus != 0 { throw Failure.unpack }
    }

    /// a plain download to a file (fast), with its progress
    nonisolated private static func download(_ url: URL, to file: URL, progress: @escaping @Sendable (Double) -> Void) async throws {
        var req = URLRequest(url: url)
        req.timeoutInterval = 60
        let box = ObservationBox()
        let tmp: URL = try await withCheckedThrowingContinuation { (cont: CheckedContinuation<URL, Error>) in
            let task = URLSession.shared.downloadTask(with: req) { loc, resp, err in
                box.watch = nil
                guard let loc, err == nil, (resp as? HTTPURLResponse)?.statusCode == 200 else { cont.resume(throwing: Failure.download); return }
                // the file at `loc` is removed when this returns: move it first
                let keep = file.deletingLastPathComponent().appendingPathComponent("download.part")
                try? FileManager.default.removeItem(at: keep)
                do { try FileManager.default.moveItem(at: loc, to: keep); cont.resume(returning: keep) } catch { cont.resume(throwing: Failure.download) }
            }
            var last = -1
            box.watch = task.progress.observe(\.fractionCompleted) { pr, _ in
                let pct = Int(pr.fractionCompleted * 100)
                if pct != last { last = pct; progress(Double(min(99, pct))) }
            }
            task.resume()
        }
        try? FileManager.default.removeItem(at: file)
        try FileManager.default.moveItem(at: tmp, to: file)
        progress(100)
    }
    private final class ObservationBox: @unchecked Sendable { var watch: NSKeyValueObservation? }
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
