import SwiftUI
import Observation
import UniformTypeIdentifiers

enum MapLayer: String, CaseIterable, Identifiable {
    case states, counties, districts, precincts
    var id: String { rawValue }
}

/// Everything the windows show, kept in step with the engine. Engine calls run on the engine's queue;
/// the answers land here on the main actor.
@Observable @MainActor
final class AppModel {
    static let shared = AppModel()

    let engine = Engine()
    var ready = false
    var busy = false
    var results = Results.empty
    var ballot: [BallotSection] = []
    var state: EngineState?
    var parties = PartiesModel.empty
    var tickets = TicketsModel.empty
    var issues = IssuesModel.empty
    var detail: PlaceDetail?
    var geometry: MapGeometry?
    var layer: MapLayer = .states
    /// 3.6 maps: the world map drawn flat or as a globe (WorldMap.swift); "flat" or "globe"
    /// how the window is arranged (LAYOUT_IDS in mac/core/pages.ts)
    var layout = UserDefaults.standard.string(forKey: "layout") ?? "theme" { didSet { UserDefaults.standard.set(layout, forKey: "layout") } }
    var mapView = UserDefaults.standard.string(forKey: "mapView") == "flat" ? "flat" : "globe" { didSet { UserDefaults.standard.set(mapView, forKey: "mapView") } }
    /// the land off the map, drawn faint (on at first)
    var showOtherLand = UserDefaults.standard.object(forKey: "otherLand") as? Bool ?? true { didSet { UserDefaults.standard.set(showOtherLand, forKey: "otherLand") } }
    /// 3.8: the real constituencies on the world map (on at first)
    var showSeats = UserDefaults.standard.object(forKey: "seats") as? Bool ?? true { didSet { UserDefaults.standard.set(showSeats, forKey: "seats") } }
    /// the places that have them in this run, with their results; and each place's outlines, loaded once
    var seatRuns: [SeatRun] = []
    var seatShapes: [String: SeatShapes] = [:]
    /// the places on the map → the place whose result colours each (itself, or its state or country)
    var mapPlaces: [String: String] = [:]
    /// an edited US map: each holder's land (whole counties and split counties' precincts), drawn on
    /// the world map in place of the states it covers (nil when the map isn't edited)
    var holders: WorldShapes? = nil
    var holderStates: Set<String> = []
    @ObservationIgnored private var holderJSON = ""
    /// the world's land, from data/w/geo.json (loaded once)
    let world: WorldShapes? = WorldShapes.load(Engine.findResources().appendingPathComponent("data/w/geo.json"))
    /// county index → (winner, margin), for the counties layer; recomputed lazily
    var countyColors: [Double] = []
    /// the parts of split counties: winner and margin pairs, in the border overlay's pieces' order
    var pieceColors: [Double] = []
    /// edited borders in force (nil: the real map)
    var borders: BorderOverlay?
    var districts: DistrictPaths?
    /// the open state's precincts (the precincts layer): their shapes, once per state, and colours per run
    var precinctPaths: (place: String, paths: [CGPath])?
    var precinctColors: [Double] = []
    /// cities, towns and roads over the map (off at first, as in the web app); loaded when first shown
    var showCities = UserDefaults.standard.bool(forKey: "showCities") { didSet { UserDefaults.standard.set(showCities, forKey: "showCities"); loadOverlay() } }
    var showTowns = UserDefaults.standard.bool(forKey: "showTowns") { didSet { UserDefaults.standard.set(showTowns, forKey: "showTowns"); loadOverlay() } }
    var showRoads = UserDefaults.standard.bool(forKey: "showRoads") { didSet { UserDefaults.standard.set(showRoads, forKey: "showRoads"); loadOverlay() } }
    /// the overlay for the map as drawn (the Expanded map moves Alaska's places), and the language it was named in
    var overlay: MapOverlayPaths?
    /// the borders editor while it is open (the Edit menu's Undo and Redo act on it)
    var editorUndo: BordersController?
    /// a newer release on GitHub with a native Mac file (checked at launch; nil: none, or not checked)
    var updateOffer: UpdateOffer?
    /// what's new in this version is on screen (WhatsNew.swift)
    var whatsNew = false
    /// the intro film while it is on screen (IntroView.swift)
    var intro: IntroInfo?
    /// the app had been used before this run, so the rename plays ahead of the film
    var introUpdated = false
    /// bumped by the menu command to open the Set up assistant
    var setupRequest = 0
    private var overlayKey = ""
    var langs: [LangInfo] = []
    var lang: String = "en"
    /// Chinese in Pinyin, Chinese numerals, Latin inscription spelling and Roman numerals. Kept with the language.
    var pinyin = false
    var zhNum = false
    var inscription = true
    var roman = true
    var rtl = false
    /// candidate pictures and party symbols chosen by the user (key "party:pres|vp|sym" → image bytes)
    var pictures: [String: Data] = [:]
    var fileURL: URL?
    /// Mystery: a presidential result stays hidden until election night has been watched to the end
    var mystery = UserDefaults.standard.bool(forKey: "mystery") { didSet { UserDefaults.standard.set(mystery, forKey: "mystery") } }
    var revealedVersion = -1
    var hidden: Bool { mystery && isPresident && revealedVersion != version }
    var fileMessage: String?
    var version = 0
    /// Weekly Elections where the settings are (WeeklyCard.swift)
    var weeklyCard: WeeklyCardData?
    var weeklyMap: WeeklyMap?

    // a cache filled while views draw: not observed (a change to an observed property during a view update crashes SwiftUI)
    @ObservationIgnored private var strings: [String: String] = [:]
    private var countyVersion = -1
    /// the runs `districts` is right for: everywhere, and in the opened place
    private var districtVersion = -1
    private var openVersion = -1

    init() {
        // read before this run keeps anything of its own
        let used = UserDefaults.standard.string(forKey: AppModel.seenKey) != nil || UserDefaults.standard.string(forKey: "lang") != nil
            || UserDefaults.standard.dictionaryRepresentation().keys.contains { $0.hasPrefix("store.") }
        var saved = UserDefaults.standard.string(forKey: "lang") ?? AppModel.systemLang()
        var pin = UserDefaults.standard.bool(forKey: "pinyin")
        if saved == "py" {
            saved = "zh"
            pin = true
            UserDefaults.standard.set("zh", forKey: "lang")
            UserDefaults.standard.set(true, forKey: "pinyin")
        }
        lang = saved
        pinyin = pin
        zhNum = UserDefaults.standard.bool(forKey: "zhNum")
        inscription = UserDefaults.standard.object(forKey: "inscription") == nil ? true : UserDefaults.standard.bool(forKey: "inscription")
        roman = UserDefaults.standard.object(forKey: "roman") == nil ? true : UserDefaults.standard.bool(forKey: "roman")
        loadPictures()
        let eng = engine
        let script = Engine.json(["pinyin": pinyin, "zhNumerals": zhNum, "inscription": inscription, "roman": roman])
        eng.queue.async {
            _ = eng.call("init", saved, script)
            let langs = eng.decode([LangInfo].self, "langs") ?? []
            let geo = eng.decode(Geometry.self, "geometry")
            let paths = geo.map { MapGeometry($0) }
            let intro = eng.decode(IntroInfo.self, "intro")
            DispatchQueue.main.async {
                self.langs = langs
                self.rtl = langs.first { $0.id == saved }?.rtl ?? false
                self.geometry = paths
                self.ready = true
                self.refresh()
                // the intro film first where it hasn't been seen; what's new and the update check wait for it
                if let intro, UserDefaults.standard.string(forKey: AppModel.introKey) != intro.version {
                    self.introUpdated = used
                    self.introFirst = true
                    self.intro = intro
                } else { self.afterIntro() }
            }
        }
    }

    static let seenKey = "releaseSeen"
    static let introKey = "introSeen"
    /// the film at launch, with what's new waiting behind it
    var introFirst = false
    /// shown: noted at once, so quitting halfway doesn't bring it back every time
    func introShown() {
        if let version = intro?.version { UserDefaults.standard.set(version, forKey: AppModel.introKey) }
    }
    /// what's new first, the first time this version opens; the update check waits until it is closed
    private func afterIntro() {
        if UserDefaults.standard.string(forKey: AppModel.seenKey) != Updater.currentVersion { whatsNew = true } else { checkForUpdate() }
    }
    /// Preferences' "Watch the intro"
    func watchIntro() {
        let eng = engine
        eng.queue.async {
            let intro = eng.decode(IntroInfo.self, "intro")
            DispatchQueue.main.async {
                self.introUpdated = false
                self.intro = intro
            }
        }
    }
    /// shown: false where it couldn't play, so it is tried again next time
    func closeIntro(shown: Bool) {
        guard let version = intro?.version else { return }
        let first = introFirst
        introFirst = false
        if shown { UserDefaults.standard.set(version, forKey: AppModel.introKey) }
        intro = nil
        // replayed from Preferences, there is nothing waiting behind it
        if first { afterIntro() }
    }
    func closeWhatsNew() {
        whatsNew = false
        let first = UserDefaults.standard.string(forKey: AppModel.seenKey) != Updater.currentVersion
        UserDefaults.standard.set(Updater.currentVersion, forKey: AppModel.seenKey)
        if first { checkForUpdate() }
    }
    private func checkForUpdate() {
        Task { @MainActor in self.updateOffer = await Updater.check() }
    }

    static func systemLang() -> String {
        let supported = ["en", "es", "de", "fr", "it", "ru", "he", "la", "oe", "ko", "ja", "tl", "haw", "zh", "pt", "nl", "sco", "chr", "jam", "gul", "aave"]
        for l in Locale.preferredLanguages {
            let code = String(l.prefix(while: { $0 != "-" && $0 != "_" })).lowercased()
            if code == "iw" { return "he" }
            if supported.contains(code) { return code }
        }
        return "en"
    }

    // ── translations ──────────────────────────────────────────────────────────
    /// The engine's catalog string for a key, in the app's language.
    func t(_ key: String, _ vars: [String: Any] = [:]) -> String {
        if vars.isEmpty, let s = strings[key] { return s }
        let eng = engine
        let v = vars.isEmpty ? "" : Engine.json(vars)
        let s = eng.queue.sync { eng.call("t", key, v) }
        if vars.isEmpty { strings[key] = s }
        return s
    }
    func setLang(_ id: String) {
        lang = id
        rtl = langs.first { $0.id == id }?.rtl ?? false
        UserDefaults.standard.set(id, forKey: "lang")
        strings = [:]
        let eng = engine
        eng.queue.async {
            _ = eng.call("setLang", id)
            DispatchQueue.main.async { self.refresh() }
        }
    }
    func setPinyin(_ on: Bool) { applyScript(\.pinyin, on, "pinyin") }
    func setZhNum(_ on: Bool) { applyScript(\.zhNum, on, "zhNum") }
    func setInscription(_ on: Bool) { applyScript(\.inscription, on, "inscription") }
    func setRoman(_ on: Bool) { applyScript(\.roman, on, "roman") }
    private func applyScript(_ keyPath: ReferenceWritableKeyPath<AppModel, Bool>, _ on: Bool, _ store: String) {
        self[keyPath: keyPath] = on
        UserDefaults.standard.set(on, forKey: store)
        strings = [:]
        let script = Engine.json(["pinyin": pinyin, "zhNumerals": zhNum, "inscription": inscription, "roman": roman])
        let eng = engine
        eng.queue.async {
            _ = eng.call("setScript", script)
            DispatchQueue.main.async { self.refresh() }
        }
    }
    // numbers in the app's language (Latin and Chinese numerals come from the engine)
    private static let locales = ["en": "en-US", "es": "es-US", "de": "de-DE", "fr": "fr-FR", "it": "it-IT", "ru": "ru-RU", "he": "he-IL", "ko": "ko-KR", "ja": "ja-JP", "tl": "fil-PH", "haw": "haw-US", "oe": "en-US"]
    var locale: Locale { Locale(identifier: AppModel.locales[lang] ?? "en-US") }
    func fmt(_ n: Double) -> String {
        if (lang == "la" && roman) || (lang == "zh" && zhNum) { return engine.queue.sync { engine.call("fmt", n) } }
        return n.rounded().formatted(.number.precision(.fractionLength(0)).locale(locale))
    }
    func fmt(_ n: Int) -> String { fmt(Double(n)) }
    func pct(_ n: Double, _ d: Int = 1) -> String {
        if (lang == "la" && roman) || (lang == "zh" && zhNum) { return engine.queue.sync { engine.call("pct", n, d) } }
        return (n / 100).formatted(.percent.precision(.fractionLength(d)).locale(locale))
    }
    func signed(_ n: Double, _ d: Int = 1) -> String {
        if (lang == "la" && roman) || (lang == "zh" && zhNum) { return engine.queue.sync { engine.call("signed", n, d) } }
        let r = (n * pow(10, Double(d))).rounded() / pow(10, Double(d))
        if r == 0 { return "±0" }
        return (r > 0 ? "+" : "−") + abs(r).formatted(.number.precision(.fractionLength(d)).locale(locale))
    }

    // ── actions ───────────────────────────────────────────────────────────────
    /// Send a settings action to the engine ({type, value, …}), then refresh everything.
    func act(_ type: String, _ value: Any? = nil, _ extra: [String: Any] = [:]) {
        var a = extra
        a["type"] = type
        if let value { a["value"] = value } else { a["value"] = NSNull() }
        let json = Engine.json(a)
        let eng = engine
        busy = true
        eng.queue.async {
            _ = eng.call("act", json)
            DispatchQueue.main.async { self.refresh() }
        }
    }
    func addParty(_ done: @escaping (String) -> Void) {
        let eng = engine
        eng.queue.async {
            let out = eng.call("act", Engine.json(["type": "addParty"]))
            let id = (try? JSONSerialization.jsonObject(with: Data(out.utf8)) as? [String: Any])?["id"] as? String ?? ""
            DispatchQueue.main.async {
                self.refresh()
                done(id)
            }
        }
    }
    func select(_ id: String?) { act("select", id ?? "") }
    func undo() { act("undo") }
    func resetAll() {
        pictures = [:]
        savePictures()
        act("reset")
    }
    func resimulate() { act("resimulate") }

    /// Reads Weekly Elections' card from the engine; how many milliseconds to wait before reading it again.
    func lookAtWeekly() async -> Int {
        let eng = engine, haveMap = weeklyMap != nil
        let (card, map): (WeeklyCardData?, WeeklyMap?) = await withCheckedContinuation { done in
            eng.queue.async {
                let map = haveMap ? nil : eng.decode(WeeklyMap.self, "startPicture", "weekly", WeeklyMap.wide, WeeklyMap.high)
                done.resume(returning: (eng.decode(WeeklyCardData.self, "weeklyCard"), map))
            }
        }
        if let map { weeklyMap = map }
        if let card { weeklyCard = card }
        return card?.tick ?? 60_000
    }

    /// Re-read the run and every model from the engine.
    func refresh() {
        let eng = engine
        let wantCounties = layer == .counties
        let wantDistricts = layer == .districts
        let layer0 = layer
        let havePrecincts = precinctPaths?.place
        let oldBorderKey = borders?.key
        let geo = geometry
        let oldHolders = holderJSON
        let haveSeats = Set(seatShapes.keys)
        busy = true
        eng.queue.async {
            let st = eng.decode(EngineState.self, "state")
            let r = eng.decode(Results.self, "results") ?? .empty
            let b = eng.decode([BallotSection].self, "ballot") ?? []
            let p = eng.decode(PartiesModel.self, "parties") ?? .empty
            let tk = eng.decode(TicketsModel.self, "tickets") ?? .empty
            let iss = eng.decode(IssuesModel.self, "issues") ?? .empty
            let d = st?.selected.flatMap { eng.decode(PlaceDetail.self, "place", $0) }
            let mp = eng.decode([[String]].self, "mapPlaces") ?? []
            let hj = eng.call("holderShapes")
            let hs: (WorldShapes, Set<String>)?? = hj == oldHolders ? .none : .some(WorldShapes.holders(hj))
            let seats = eng.decode([SeatRun].self, "seatResults") ?? []
            var newSeats: [String: SeatShapes] = [:]
            for s in seats where !haveSeats.contains(s.place) { newSeats[s.place] = SeatShapes(eng.call("seatLand", s.place)) }
            let cc = wantCounties ? (eng.decode([Double].self, "countyColors") ?? []) : nil
            let pc = wantCounties ? (eng.decode([Double].self, "pieceColors") ?? []) : nil
            var dp = wantDistricts ? eng.decode([PlaceDistricts]?.self, "districts").map { DistrictPaths($0 ?? []) } : nil
            // an opened place shows its own districts on the States layer (the others' aren't worked out for
            // that), and where there are too many to draw them all (a very large chamber)
            if (wantDistricts || layer0 == .states), let sel = st?.selected, dp?.byPlace[sel] == nil,
               let one = eng.decode([PlaceDistricts]?.self, "placeDistricts", sel) ?? nil, !one.isEmpty {
                dp = DistrictPaths(one)
            }
            // the selection may have changed in this very refresh: read it from the new state
            let pPlace = layer0 == .precincts ? st?.selected : nil
            var pShapes: (place: String, paths: [CGPath])?? = nil
            var pCols: [Double]? = nil
            if let id = pPlace {
                if id != havePrecincts {
                    let polys = eng.decode(PrecinctShapes?.self, "precinctShapes", id) ?? nil
                    pShapes = .some(polys.map { (id, $0.polys.map { MapGeometry.polys($0) }) })
                }
                pCols = (eng.decode([Double]?.self, "precinctColors", id) ?? nil) ?? []
            }
            // the edited borders, rebuilt only when the edit changes
            let bkey = eng.call("borderKey")
            var newBorders: BorderOverlay?? = nil
            if bkey != (oldBorderKey ?? "") {
                if bkey.isEmpty { newBorders = .some(nil) }
                else if let geo, let v = eng.decode(BorderView?.self, "borderView") ?? nil { newBorders = .some(BorderOverlay(v, geo)) }
            }
            DispatchQueue.main.async {
                if let nb = newBorders { self.borders = nb }
                self.state = st
                self.results = r
                self.ballot = b
                self.parties = p
                self.tickets = tk
                self.issues = iss
                self.detail = d
                let places = Dictionary(mp.compactMap { $0.count == 2 ? ($0[0], $0[1]) : nil }, uniquingKeysWith: { a, _ in a })
                if places != self.mapPlaces { self.mapPlaces = places }
                if case .some(let h) = hs {
                    self.holderJSON = hj
                    self.holders = h?.0
                    self.holderStates = h?.1 ?? []
                }
                self.seatShapes.merge(newSeats) { _, b in b }
                self.seatRuns = seats
                self.version += 1
                if let cc { self.countyColors = cc; self.countyVersion = self.version }
                if let pc { self.pieceColors = pc }
                // (on the States layer a place with none now, as in a statewide race, mustn't keep its old ones)
                if wantDistricts || layer0 == .states { self.districts = dp; self.openVersion = self.version }
                if wantDistricts { self.districtVersion = self.version }
                if let ps = pShapes { self.precinctPaths = ps }
                if let pc = pCols { self.precinctColors = pc }
                self.busy = false
                self.loadOverlay()
            }
        }
    }

    /// Load the cities, towns and roads when any is shown (again when the map or the language changes).
    func loadOverlay() {
        guard ready, showCities || showTowns || showRoads else { return }
        let expanded = settings?.expanded ?? false
        let key = "\(expanded)|\(lang)|\(pinyin)|\(inscription)"
        guard key != overlayKey else { return }
        overlayKey = key
        let eng = engine
        eng.queue.async {
            let d = eng.decode(OverlayData?.self, "overlay", expanded) ?? nil
            let paths = d.map { MapOverlayPaths($0) }
            DispatchQueue.main.async { if self.overlayKey == key { self.overlay = paths } }
        }
    }

    /// The map layer changed: load what it needs.
    func setLayer(_ l: MapLayer) {
        layer = l
        if (l == .counties && countyVersion != version) || (l == .districts && districtVersion != version) || (l == .states && selected != nil && openVersion != version) || l == .precincts { refresh() }
    }

    var selected: String? { state?.selected }
    var settings: SettingsSnapshot? { state?.settings }
    /// the United States alone is on the map (the election night and infobox windows draw it on the detailed map)
    var usMap: Bool { (settings?.region ?? "usa") == "usa" }
    var isPresident: Bool { settings?.chamber == "president" }

    // ── share codes ───────────────────────────────────────────────────────────
    func shareCode() -> String { engine.queue.sync { engine.call("shareCode") } }
    func loadCode(_ code: String) -> Bool {
        let ok = engine.queue.sync { engine.call("loadCode", code) } == "true"
        if ok { refresh() }
        return ok
    }

    // ── pictures ──────────────────────────────────────────────────────────────
    private var picturesURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Electoral Abomination", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("pictures.plist")
    }
    private func loadPictures() {
        if let d = try? Data(contentsOf: picturesURL), let p = try? PropertyListDecoder().decode([String: Data].self, from: d) { pictures = p }
    }
    func savePictures() {
        if let d = try? PropertyListEncoder().encode(pictures) { try? d.write(to: picturesURL) }
    }
    func setPicture(_ key: String, _ data: Data?) {
        pictures[key] = data
        savePictures()
    }

    // ── scenario files (.elabs) ───────────────────────────────────────────────
    func scenarioBytes() -> Data {
        let packed = engine.queue.sync { engine.call("scenario") }
        let settings = (try? JSONSerialization.jsonObject(with: Data(packed.utf8))) as? [String: Any] ?? [:]
        return Elabs.encode(settings: settings, pictures: pictures)
    }
    func save(to url: URL) {
        do {
            try scenarioBytes().write(to: url, options: .atomic)
            fileURL = url
            NSDocumentController.shared.noteNewRecentDocumentURL(url)
        } catch {
            fileMessage = t("file.saveFail")
        }
    }
    func open(_ url: URL) {
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url) else { fileMessage = t("file.broken"); return }
        switch Elabs.decode(data) {
        case .failure(let e):
            fileMessage = t(e == .newer ? "file.newer" : e == .notElabs ? "file.notElabs" : "file.broken")
        case .success(let sc):
            let json = Engine.json(sc.settings)
            let loaded = engine.queue.sync { engine.call("loadScenario", json) } == "true"
            guard loaded else { fileMessage = t("file.broken"); return }
            pictures = sc.pictures
            savePictures()
            fileURL = url
            NSDocumentController.shared.noteNewRecentDocumentURL(url)
            refresh()
        }
    }

    // ── election night and infobox ────────────────────────────────────────────
    func nightBuild(seed: Int, miss: Double) -> NightInfo? {
        engine.queue.sync { engine.decode(NightInfo.self, "nightBuild", seed, miss) }
    }
    func nightAt(_ t: Double, _ done: @escaping (NightFrame?) -> Void) {
        let eng = engine
        eng.queue.async {
            let f = eng.decode(NightFrame.self, "nightAt", t)
            DispatchQueue.main.async { done(f) }
        }
    }
    func infobox(title: String) -> InfoboxModel? {
        engine.queue.sync { engine.decode(InfoboxModel.self, "infobox", title) }
    }
}

extension UTType {
    static let elabs = UTType(exportedAs: "com.buildershedd.electoral-abomination.scenario", conformingTo: .data)
}
