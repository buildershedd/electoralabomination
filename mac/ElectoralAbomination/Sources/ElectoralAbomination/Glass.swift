import SwiftUI

// Liquid Glass on macOS 26 and later; the system's blurred materials before that.
extension View {
    @ViewBuilder func glassPanel(cornerRadius: CGFloat = 10) -> some View {
        if #available(macOS 26, *) {
            self.glassEffect(.regular, in: RoundedRectangle(cornerRadius: cornerRadius))
        } else {
            self.background(.regularMaterial, in: RoundedRectangle(cornerRadius: cornerRadius))
        }
    }
    @ViewBuilder func glassCapsule() -> some View {
        if #available(macOS 26, *) {
            self.glassEffect(.regular, in: Capsule())
        } else {
            self.background(.regularMaterial, in: Capsule())
        }
    }
    /// Before Liquid Glass, give the title bar a blurred material so content scrolling under it
    /// (the sidebar's settings) stays readable; macOS 26 draws its own scroll-edge effect.
    @ViewBuilder func titlebarBlur() -> some View {
        if #available(macOS 26, *) {
            self
        } else {
            self.toolbarBackgroundVisibility(.visible, for: .windowToolbar)
        }
    }
}
