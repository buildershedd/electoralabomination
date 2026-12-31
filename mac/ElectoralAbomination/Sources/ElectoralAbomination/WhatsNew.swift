import SwiftUI
// (of the new things, the first two are in this app; the daily challenge and the feed aren't yet)

/// What's new in this version: shown once, the first time the app opens on it, and from the app's menu.
/// The lists are the web app's (rel.* in src/i18n), which every version of the app shares.
struct WhatsNewSheet: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 14) {
                Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: 64, height: 64)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 4) {
                    Text(model.t("rel.title")).font(.title.weight(.semibold))
                    Text(model.t("rel.version", ["version": Updater.currentVersion])).foregroundStyle(.secondary)
                }
            }
            // the last fix is this app's own
            list("rel.fixes", (lines("rel.fixed") + lines("rel.fixedMac")).reversed(), icon: "checkmark.circle.fill", tint: .green)
            VStack(alignment: .leading, spacing: 10) {
                list("rel.themes", Array(lines("rel.notes").prefix(2)), icon: "paintpalette.fill", tint: .purple)
                Text(model.t("mac.themesNote"))
                    .font(.callout).foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            HStack {
                Spacer()
                Button(model.t("rel.ok")) { model.closeWhatsNew() }
                    .keyboardShortcut(.defaultAction)
            }
        }
        .padding(24)
        .frame(width: 520)
    }

    private func lines(_ key: String) -> [String] {
        model.t(key).split(separator: "\n").map(String.init)
    }

    private func list(_ head: String, _ items: [String], icon: String, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(model.t(head)).font(.headline)
            ForEach(items, id: \.self) { item in
                HStack(alignment: .firstTextBaseline, spacing: 9) {
                    Image(systemName: icon).foregroundStyle(tint).accessibilityHidden(true)
                    Text(item).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }
}
