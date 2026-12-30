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

/// A face in a circle, or a party's one-colour symbol in white on its colour. A picture the user chose
/// for that person, or for the party, comes first.
struct Portrait: View {
    @Environment(AppModel.self) private var model
    let pic: Pic
    var size: CGFloat = 20

    var body: some View {
        let chosen = model.pictures["\(pic.party):\(pic.role)"].flatMap { NSImage(data: $0) }
        let symbol = model.pictures["\(pic.party):sym"].flatMap { NSImage(data: $0) }
        let face = chosen ?? (pic.face ? bundled : nil)
        ZStack {
            RGB(hex: pic.color).color
            if let face {
                // a little high: the face is
                Image(nsImage: face).resizable().scaledToFill().frame(width: size, height: size, alignment: .top)
            } else if let img = symbol ?? bundled {
                Image(nsImage: img).resizable().renderingMode(.template).scaledToFit().foregroundStyle(.white).padding(size * 0.14)
            } else {
                Text(pic.text).font(.system(size: max(8, size * 0.3), weight: .bold)).foregroundStyle(.white)
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
    }

    private var bundled: NSImage? {
        if pic.src.hasPrefix("data:") {
            guard let comma = pic.src.firstIndex(of: ","), let d = Data(base64Encoded: String(pic.src[pic.src.index(after: comma)...])) else { return nil }
            return NSImage(data: d)
        }
        guard !pic.src.isEmpty, !pic.src.contains("..") else { return nil }
        return NSImage(contentsOf: Engine.findResources().appendingPathComponent(pic.src))
    }
}
