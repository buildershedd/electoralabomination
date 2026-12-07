import SwiftUI

/// A party's mark: the picture the user chose, otherwise the bundled one-colour symbol filled with
/// the party colour, otherwise a plain swatch.
struct PartyMark: View {
    @Environment(AppModel.self) private var model
    let id: String
    let color: Color
    var height: CGFloat = 14
    var maxWidth: CGFloat = 48

    var body: some View {
        if let d = model.pictures["\(id):sym"], let img = NSImage(data: d) {
            fitted(img, template: false)
        } else if let img = PartyMark.logo(id) {
            fitted(img, template: true)
        } else {
            RoundedRectangle(cornerRadius: 2).fill(color).frame(width: height, height: height)
        }
    }

    @ViewBuilder private func fitted(_ img: NSImage, template: Bool) -> some View {
        let aspect = img.size.height > 0 ? img.size.width / img.size.height : 1
        let w = min(maxWidth, max(height, (height * aspect).rounded()))
        Image(nsImage: img)
            .resizable()
            .renderingMode(template ? .template : .original)
            .foregroundStyle(color)
            .frame(width: w, height: height)
    }

    static func logo(_ id: String) -> NSImage? {
        let url = Engine.findResources().appendingPathComponent("logos/\(id).png")
        guard FileManager.default.fileExists(atPath: url.path) else { return nil }
        return NSImage(contentsOf: url)
    }
}
