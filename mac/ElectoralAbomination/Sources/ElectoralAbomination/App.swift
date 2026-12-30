import SwiftUI
import AppKit
import UniformTypeIdentifiers

@main
struct ElectoralAbominationApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @State private var model = AppModel.shared

    var body: some Scene {
        Window(model.t("app.title"), id: "main") {
            ContentView()
                .environment(model)
                .environment(\.layoutDirection, model.rtl ? .rightToLeft : .leftToRight)
                .frame(minWidth: 980, minHeight: 620)
        }
        .defaultSize(width: 1380, height: 860)
        .commands { AppCommands(model: model) }

        Window(model.t("mac.night"), id: "night") {
            NightWindow().environment(model)
        }
        .defaultSize(width: 1200, height: 760)

        Window(model.t("ib.dialog"), id: "infobox") {
            InfoboxWindow().environment(model)
        }
        .defaultSize(width: 500, height: 900)
        .windowResizability(.contentMinSize)

        Window(model.t("bd.title"), id: "borders") {
            BordersWindow().environment(model)
        }
        .defaultSize(width: 1300, height: 860)

        Window(model.t("co.title"), id: "coalition") {
            PageWindow(root: "coalition").environment(model)
                .environment(\.layoutDirection, model.rtl ? .rightToLeft : .leftToRight)
        }
        .defaultSize(width: 520, height: 760)

        Window(model.t("sim.button"), id: "simulate") {
            PageWindow(root: "simulate").environment(model)
                .environment(\.layoutDirection, model.rtl ? .rightToLeft : .leftToRight)
        }
        .defaultSize(width: 520, height: 760)

        Settings {
            PreferencesView().environment(model)
        }
    }
}

/// Opens .elabs files handed over by Finder (double-click, drag onto the Dock icon, Open Recent).
final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        rebrand()
    }
    func application(_ application: NSApplication, open urls: [URL]) {
        guard let url = urls.first else { return }
        Task { @MainActor in AppModel.shared.open(url) }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    /// An update lands in the old bundle's name and keeps the old Dock icon. The first
    /// launch of a version renames that bundle to elabs.app and asks Launch Services again.
    private func rebrand() {
        let ver = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        if UserDefaults.standard.string(forKey: "elabs-brand") == ver { return }
        let fm = FileManager.default
        var live = Bundle.main.bundleURL
        if live.pathExtension == "app", live.lastPathComponent != "elabs.app" {
            let dest = live.deletingLastPathComponent().appendingPathComponent("elabs.app")
            if !fm.fileExists(atPath: dest.path) {
                try? fm.moveItem(at: live, to: dest)
                if fm.fileExists(atPath: dest.path) { live = dest }
            }
        }
        if live.pathExtension == "app" {
            try? fm.setAttributes([.modificationDate: Date()], ofItemAtPath: live.path)
            let ls = "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
            if fm.fileExists(atPath: ls) {
                let p = Process()
                p.executableURL = URL(fileURLWithPath: ls)
                p.arguments = ["-f", live.path]
                p.standardOutput = FileHandle.nullDevice
                p.standardError = FileHandle.nullDevice
                try? p.run()
            }
            let icns = live.appendingPathComponent("Contents/Resources/AppIcon.icns")
            if let img = NSImage(contentsOf: icns) { NSApp.applicationIconImage = img }
        }
        if !ver.isEmpty { UserDefaults.standard.set(ver, forKey: "elabs-brand") }
    }
}

struct AppCommands: Commands {
    let model: AppModel
    var body: some Commands {
        CommandGroup(after: .appInfo) {
            Button(model.t("rel.title")) { model.whatsNew = true }
        }
        CommandGroup(replacing: .newItem) {
            Button(model.t("mac.new")) { model.resetAll(); model.fileURL = nil }.keyboardShortcut("n")
            Button(model.t("mac.openDots")) { FilePanels.open(model) }.keyboardShortcut("o")
        }
        CommandGroup(replacing: .saveItem) {
            Button(model.t("mac.save")) { FilePanels.save(model, as: false) }.keyboardShortcut("s")
            Button(model.t("mac.saveAs")) { FilePanels.save(model, as: true) }.keyboardShortcut("s", modifiers: [.command, .shift])
            Divider()
            Button(model.t("mac.copyCode")) {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(model.shareCode(), forType: .string)
            }
            .keyboardShortcut("c", modifiers: [.command, .option])
            Button(model.t("mac.pasteCode")) {
                if let s = NSPasteboard.general.string(forType: .string), !model.loadCode(s) { model.fileMessage = model.t("mac.badCode") }
            }
            .keyboardShortcut("v", modifiers: [.command, .option])
        }
        CommandGroup(replacing: .undoRedo) {
            // while the borders editor is open, Undo and Redo act on the edit
            if let ed = model.editorUndo {
                Button(model.t("bd.undo")) { ed.undo() }.keyboardShortcut("z").disabled(!ed.canUndo)
                Button(model.t("bd.redo")) { ed.redo() }.keyboardShortcut("z", modifiers: [.command, .shift]).disabled(!ed.canRedo)
            } else {
                Button(model.t("foot.undo")) { model.undo() }.keyboardShortcut("z").disabled(!(model.state?.canUndo ?? false))
            }
        }
        CommandMenu(model.t("mac.simulation")) {
            Button(model.t("wiz.open") + "…") { model.setupRequest += 1 }.keyboardShortcut("u", modifiers: [.command, .shift])
            Button(model.t("mac.resimulate")) { model.resimulate() }.keyboardShortcut("r")
            Button(model.t("foot.reset")) { model.resetAll() }.keyboardShortcut(.delete, modifiers: [.command, .shift])
            Divider()
            OpenWindowItem(title: model.t("sim.button"), id: "simulate").keyboardShortcut("m", modifiers: [.command, .shift])
            OpenWindowItem(title: model.t("co.title"), id: "coalition").disabled(model.state?.settings.chamber != "house")
            Divider()
            OpenWindowItem(title: model.t("mac.nightDots"), id: "night").keyboardShortcut("e", modifiers: [.command, .shift])
            OpenWindowItem(title: model.t("mac.infoboxDots"), id: "infobox").keyboardShortcut("i", modifiers: [.command, .shift])
            OpenWindowItem(title: model.t("bd.button") + "…", id: "borders").keyboardShortcut("b", modifiers: [.command, .shift])
        }
        CommandGroup(after: .toolbar) {
            Picker(model.t("mac.mapLayer"), selection: Binding(get: { model.layer }, set: { model.setLayer($0) })) {
                Text(model.t("map.states")).tag(MapLayer.states).keyboardShortcut("1")
                Text(model.t("map.counties")).tag(MapLayer.counties).keyboardShortcut("2")
                Text(model.t("map.districts")).tag(MapLayer.districts).keyboardShortcut("3")
                Text(model.t("gm.precincts")).tag(MapLayer.precincts).keyboardShortcut("4")
            }
            Toggle(model.t("map.districts"), isOn: Binding(get: { model.showSeats }, set: { model.showSeats = $0 })).disabled(model.seatRuns.isEmpty)
            Toggle(model.t("map.cities"), isOn: Binding(get: { model.showCities }, set: { model.showCities = $0 }))
            Toggle(model.t("map.towns"), isOn: Binding(get: { model.showTowns }, set: { model.showTowns = $0 }))
            Toggle(model.t("map.roads"), isOn: Binding(get: { model.showRoads }, set: { model.showRoads = $0 }))
            Divider()
            Toggle(model.t("mys.label"), isOn: Binding(get: { model.mystery }, set: { model.mystery = $0 }))
            Divider()
        }
    }
}

@MainActor
enum FilePanels {
    static func open(_ model: AppModel) {
        let p = NSOpenPanel()
        p.allowedContentTypes = [.elabs]
        p.allowsMultipleSelection = false
        if p.runModal() == .OK, let url = p.url { model.open(url) }
    }
    static func save(_ model: AppModel, as saveAs: Bool) {
        if !saveAs, let url = model.fileURL { model.save(to: url); return }
        let p = NSSavePanel()
        p.allowedContentTypes = [.elabs]
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd HHmm"
        p.nameFieldStringValue = "elabs \(f.string(from: Date())).elabs"
        if p.runModal() == .OK, let url = p.url { model.save(to: url) }
    }
}

/// Settings (⌘,): the app's language.
struct PreferencesView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Form {
            Picker(model.t("mac.language"), selection: Binding(get: { model.lang }, set: { model.setLang($0) })) {
                ForEach(model.langs) { l in Text(l.name).tag(l.id) }
            }
            if model.lang == "zh" {
                Toggle(model.t("disp.pinyin"), isOn: Binding(get: { model.pinyin }, set: { model.setPinyin($0) }))
                Toggle(model.t("disp.zhNum"), isOn: Binding(get: { model.zhNum }, set: { model.setZhNum($0) }))
            }
            if model.lang == "la" {
                Toggle(model.t("disp.latinSpell"), isOn: Binding(get: { model.inscription }, set: { model.setInscription($0) }))
                Toggle(model.t("disp.romanNum"), isOn: Binding(get: { model.roman }, set: { model.setRoman($0) }))
            }
            Text(model.t("mac.languageNote")).font(.callout).foregroundStyle(.secondary)
            Button(model.t("intro.watch")) { model.watchIntro() }.disabled(model.intro != nil)
        }
        .formStyle(.grouped)
        .frame(width: 420)
        .padding()
    }
}

/// A menu item that opens one of the app's windows (openWindow only works from inside a view).
struct OpenWindowItem: View {
    let title: String
    let id: String
    @Environment(\.openWindow) private var openWindow
    var body: some View { Button(title) { openWindow(id: id) } }
}
