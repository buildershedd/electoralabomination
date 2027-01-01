import SwiftUI
import UniformTypeIdentifiers

/// The main window: settings in the sidebar, the map in the middle, the results in the inspector.
struct ContentView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openWindow) private var openWindow
    @State private var showInspector = true
    @State private var editingParty: String?
    @State private var showTickets = false
    @State private var showIssues = false
    @State private var zoom: CGFloat = 1
    @State private var dropTarget = false
    @State private var showSetup = false

    var body: some View {
        arranged
        .inspector(isPresented: $showInspector) {
            Group {
                if model.hidden { Text(model.t("mys.hiddenBody")).foregroundStyle(.secondary).padding() } else { ResultsInspector() }
            }
            .inspectorColumnWidth(min: 300, ideal: 360, max: 520)
        }
        .toolbar { toolbar }
        .titlebarBlur()
        .sheet(item: Binding(get: { editingParty.map { EditingID(id: $0) } }, set: { editingParty = $0?.id })) { e in
            PartyEditor(partyId: e.id).environment(model)
        }
        .sheet(isPresented: $showTickets) { TicketEditor().environment(model) }
        .sheet(isPresented: $showIssues) { IssuesEditor().environment(model) }
        .sheet(isPresented: $showSetup) { SetupAssistant().environment(model) }
        .sheet(isPresented: Binding(get: { model.whatsNew }, set: { if !$0 { model.closeWhatsNew() } })) { WhatsNewSheet().environment(model) }
        .sheet(item: Binding(get: { model.updateOffer }, set: { model.updateOffer = $0 })) { o in UpdateSheet(offer: o).environment(model) }
        .onChange(of: model.setupRequest) { _, _ in showSetup = true }
        // back on the world map, framed on the region again
        .onChange(of: model.selected) { _, id in if id == nil { zoom = 1 } }
        .alert(model.fileMessage ?? "", isPresented: Binding(get: { model.fileMessage != nil }, set: { if !$0 { model.fileMessage = nil } })) {
            Button("OK", role: .cancel) {}
        }
        .dropDestination(for: URL.self) { urls, _ in
            guard let url = urls.first(where: { $0.pathExtension.lowercased() == "elabs" }) else { return false }
            model.open(url)
            return true
        } isTargeted: { dropTarget = $0 }
        .overlay { if dropTarget { RoundedRectangle(cornerRadius: 12).strokeBorder(Color.accentColor, lineWidth: 3).padding(4).allowsHitTesting(false) } }
        // the intro film, over the whole window
        .overlay { if let intro = model.intro { IntroView(info: intro, updated: model.introUpdated, shown: model.introShown) { model.closeIntro(shown: $0) }.ignoresSafeArea() } }
        .toolbarVisibility(model.intro == nil ? .automatic : .hidden, for: .windowToolbar)
    }

    private var sidebar: some View {
        SettingsSidebar(editingParty: $editingParty, showTickets: $showTickets, showIssues: $showIssues)
    }

    private var mapArea: some View {
        ZStack {
            if model.hidden {
                MysteryVeil()
            } else if detailOpen {
                // an opened state or Expanded place: its counties, districts and precincts on the detailed map
                MapView(zoom: $zoom).padding()
            } else {
                WorldMapView(zoom: $zoom).padding()
            }
        }
        .overlay(alignment: .bottomLeading) { legend.padding() }
        .navigationTitle(model.fileURL?.deletingPathExtension().lastPathComponent ?? model.t("app.title"))
        .navigationSubtitle(model.hidden ? "" : model.results.headline)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// The window in the chosen layout, arranged as the Linux app's are (native/linux/src/gtk.c, arrange).
    @ViewBuilder private var arranged: some View {
        switch model.layout {
        case "ribbon":
            VStack(spacing: 0) {
                RibbonSettings(editingParty: $editingParty, showTickets: $showTickets, showIssues: $showIssues)
                Divider()
                mapArea
            }
        case "classic":
            VStack(spacing: 0) {
                ClassicSettings(editingParty: $editingParty, showTickets: $showTickets, showIssues: $showIssues)
                Divider()
                mapArea
            }
        case "ballot":
            HStack(spacing: 0) {
                mapArea
                Divider()
                sidebar.frame(width: 340)
            }
        case "command":
            VStack(spacing: 0) {
                mapArea
                Divider()
                HStack(alignment: .top, spacing: 0) {
                    WeeklyCard(face: 22).frame(width: 190).padding([.leading, .vertical], 10)
                    CommandLine()
                }
            }
        default:
            NavigationSplitView {
                sidebar.navigationSplitViewColumnWidth(min: 300, ideal: 340, max: 460)
            } detail: {
                if model.layout == "neo" {
                    VStack(spacing: 0) {
                        PartyTiles()
                        mapArea
                    }
                } else {
                    mapArea
                }
            }
        }
    }

    /// a US state is open, or a place on the Expanded map: the detailed (county, district and precinct) map shows it
    private var detailOpen: Bool {
        guard let sel = model.selected, let geo = model.geometry else { return false }
        if geo.statePaths[sel] != nil { return true }
        // a place with real constituencies keeps the world map, which draws them (the detailed map can't)
        return (model.settings?.expanded ?? false) && geo.expandedPaths[sel] != nil && !model.seatRuns.contains { $0.place == sel }
    }

    @ToolbarContentBuilder private var toolbar: some ToolbarContent {
        ToolbarItemGroup(placement: .navigation) {
            Button { showSetup = true } label: { Label(model.t("wiz.open"), systemImage: "wand.and.stars") }
                .help(model.t("wiz.open"))
            Button { model.undo() } label: { Label(model.t("foot.undo"), systemImage: "arrow.uturn.backward") }
                .disabled(!(model.state?.canUndo ?? false))
                .help(model.t("foot.undo"))
        }
        ToolbarItem(placement: .principal) {
            if detailOpen {
                HStack(spacing: 8) {
                    // back to the world map
                    Button { model.select(nil) } label: { Label(model.t(model.mapView == "flat" ? "view.flat" : "view.globe"), systemImage: model.mapView == "flat" ? "map" : "globe.americas") }
                        .help(model.t("view.label"))
                    Picker(model.t("mac.mapLayer"), selection: Binding(get: { model.layer }, set: { model.setLayer($0) })) {
                        Text(model.t("map.states")).tag(MapLayer.states)
                        Text(model.t("map.counties")).tag(MapLayer.counties)
                        Text(model.t("map.districts")).tag(MapLayer.districts)
                        Text(model.t("gm.precincts")).tag(MapLayer.precincts)
                    }
                    .pickerStyle(.segmented)
                    .help(model.t("mac.mapLayer"))
                }
            } else {
                Picker(model.t("view.label"), selection: Binding(get: { model.mapView }, set: { model.mapView = $0 })) {
                    Text(model.t("view.flat")).tag("flat")
                    Text(model.t("view.globe")).tag("globe")
                }
                .pickerStyle(.segmented)
                .help(model.t("view.label"))
            }
        }
        ToolbarItem(placement: .principal) {
            Menu {
                Toggle(model.t("view.otherLand"), isOn: Binding(get: { model.showOtherLand }, set: { model.showOtherLand = $0 }))
                if !model.seatRuns.isEmpty { Toggle(model.t("map.districts"), isOn: Binding(get: { model.showSeats }, set: { model.showSeats = $0 })) }
                Divider()
                Toggle(model.t("map.cities"), isOn: Binding(get: { model.showCities }, set: { model.showCities = $0 }))
                Toggle(model.t("map.towns"), isOn: Binding(get: { model.showTowns }, set: { model.showTowns = $0 }))
                Toggle(model.t("map.roads"), isOn: Binding(get: { model.showRoads }, set: { model.showRoads = $0 }))
            } label: {
                Label(model.t("map.cities"), systemImage: model.showCities || model.showTowns || model.showRoads ? "mappin.and.ellipse.circle.fill" : "mappin.and.ellipse.circle")
            }
            .help("\(model.t("view.otherLand")), \(model.t("map.cities")), \(model.t("map.towns")), \(model.t("map.roads"))")
        }
        ToolbarItemGroup(placement: .primaryAction) {
            if model.busy { ProgressView().controlSize(.small) }
            ControlGroup {
                Button { zoom = max(1, zoom / 1.5) } label: { Label(model.t("mac.zoomOut"), systemImage: "minus.magnifyingglass") }
                Button { zoom = 1 } label: { Label(model.t("mac.zoomFit"), systemImage: "arrow.up.left.and.down.right.magnifyingglass") }
                Button { zoom = min(40, zoom * 1.5) } label: { Label(model.t("mac.zoomIn"), systemImage: "plus.magnifyingglass") }
            }
            // election night, the infobox and the borders editor in one menu, so the toolbar fits
            Menu {
                Button { openWindow(id: "night") } label: { Label(model.t("mac.night"), systemImage: "moon.stars") }
                Button { openWindow(id: "infobox") } label: { Label(model.t("ib.button"), systemImage: "list.bullet.rectangle") }
                Button { openWindow(id: "borders") } label: { Label(model.t("bd.button"), systemImage: "map") }
            } label: {
                Label(model.t("mac.night"), systemImage: "ellipsis.circle")
            }
            ShareLink(item: model.shareCode()) { Label(model.t("mac.share"), systemImage: "square.and.arrow.up") }
                .help(model.t("mac.share"))
            Button { showInspector.toggle() } label: { Label(model.t("mac.results"), systemImage: "sidebar.trailing") }
                .help(model.t("mac.results"))
        }
    }

    @ViewBuilder private var legend: some View {
        if !model.hidden, model.ready {
            HStack(spacing: 10) {
                ForEach(model.results.parties.filter { $0.seats > 0 }.prefix(6)) { p in
                    HStack(spacing: 4) {
                        RoundedRectangle(cornerRadius: 2).fill(RGB(hex: p.color).color).frame(width: 10, height: 10)
                        Text("\(p.short) \(model.fmt(p.seats))").monospacedDigit()
                    }
                }
            }
            .font(.callout)
            .padding(.horizontal, 10).padding(.vertical, 6)
            .glassCapsule()
        }
    }
}

private struct EditingID: Identifiable { let id: String }

struct MysteryVeil: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openWindow) private var openWindow
    var body: some View {
        ContentUnavailableView {
            Label(model.t("mys.hiddenTitle"), systemImage: "questionmark.square.dashed")
        } description: {
            Text(model.t("mys.hiddenBody"))
        } actions: {
            Button(model.t("mac.night")) { openWindow(id: "night") }.glassButton(prominent: true)
            Button(model.t("mys.show")) { model.revealedVersion = model.version }.glassButton()
        }
    }
}
