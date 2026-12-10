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

extension View {
    /// Buttons in Liquid Glass on macOS 26+, the standard bordered style before.
    @ViewBuilder func glassButton(prominent: Bool = false) -> some View {
        if #available(macOS 26, *) {
            if prominent { self.buttonStyle(.glassProminent) } else { self.buttonStyle(.glass) }
        } else {
            if prominent { self.buttonStyle(.borderedProminent) } else { self.buttonStyle(.bordered) }
        }
    }
    /// macOS 15: keep a scroll view's content from drawing up under the title bar and window buttons.
    @ViewBuilder func clipUnderTitlebar() -> some View {
        if #available(macOS 26, *) { self } else { self.clipped() }
    }
}

extension View {
    /// The desktop shows blurred through the main window's background (the Mac counterpart of the
    /// desktop app's see-through Aero and Glass windows). Settings → See-through window turns it off.
    @ViewBuilder func seeThroughWindow(_ on: Bool) -> some View {
        if on { self.containerBackground(.ultraThinMaterial, for: .window) } else { self }
    }
}
