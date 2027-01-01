import SwiftUI
import AVFoundation
import CoreText

/// The film's timing and words, in the app's language (EA.intro in mac/core).
struct IntroInfo: Decodable {
    struct Line: Decodable { let from: Double; let to: Double; let text: String }
    let version: String
    let seam: Double
    let lines: [Line]
    let skip: String
    let sound: String
    let play: String
    let rtl: Bool
}

/// The intro film (public/intro, src/state/intro.ts) over the window, with its words drawn on the film.
/// `updated`: the rename plays first, then the film from the seam. `done(false)`: it couldn't play.
struct IntroView: View {
    let info: IntroInfo
    let updated: Bool
    var shown: () -> Void = {}
    let done: (Bool) -> Void
    @State private var player = IntroPlayer()

    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            Color(red: 13 / 255, green: 0, blue: 31 / 255)
            ZStack {
                IntroLayer(player: player.av)
                IntroCaptions(info: info, time: player.time, on: !player.renaming && !player.held)
            }
            .aspectRatio(4 / 5, contentMode: .fit)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .environment(\.layoutDirection, .leftToRight)
            HStack(spacing: 8) {
                if player.held {
                    Button(info.play) { player.play() }
                } else {
                    Toggle(isOn: Binding(get: { !player.muted }, set: { player.setMuted(!$0) })) {
                        Label(info.sound, systemImage: player.muted ? "speaker.slash.fill" : "speaker.wave.2.fill").labelStyle(.iconOnly)
                    }
                    .toggleStyle(.button)
                    .help(info.sound)
                }
                Button(info.skip) { done(true) }.keyboardShortcut(.cancelAction)
            }
            .controlSize(.large)
            .padding(16)
            .environment(\.layoutDirection, info.rtl ? .rightToLeft : .leftToRight)
        }
        .contentShape(Rectangle())
        .environment(\.colorScheme, .dark)
        .onAppear {
            shown()
            player.start(info: info, updated: updated, done: done)
        }
        .onDisappear { player.stop() }
    }
}

@Observable @MainActor
final class IntroPlayer {
    let av = AVPlayer()
    var time = 0.0
    var renaming = false
    var held = false
    var muted = false
    private var seam = 2.2
    private var handedOver = false
    private var ticks: Any?
    private var observers: [NSObjectProtocol] = []
    private var status: NSKeyValueObservation?
    private var done: (Bool) -> Void = { _ in }

    private static func url(_ name: String) -> URL { Engine.findResources().appendingPathComponent("intro").appendingPathComponent(name) }

    func start(info: IntroInfo, updated: Bool, done: @escaping (Bool) -> Void) {
        self.done = done
        seam = info.seam
        // no motion was asked for: a still, until Play
        held = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        // the rename film plays on the website, not in the app
        renaming = false
        _ = updated
        load("trailer.mp4", from: held ? seam : 0)
        ticks = av.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 60), queue: .main) { [weak self] at in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.time = at.seconds
                // the film's sound comes up over the handover from the rename
                self.av.volume = self.handedOver ? Float(min(max((at.seconds - self.seam) / 0.26, 0), 1)) : 1
            }
        }
        if !held { av.play() }
    }

    private func load(_ name: String, from: Double) {
        let item = AVPlayerItem(url: Self.url(name))
        observers.forEach { NotificationCenter.default.removeObserver($0) }
        observers = [
            NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.ended() }
            }
        ]
        status = item.observe(\.status) { [weak self] item, _ in
            guard item.status == .failed else { return }
            Task { @MainActor in self?.done(false) }
        }
        av.replaceCurrentItem(with: item)
        if from > 0 { av.seek(to: CMTime(seconds: from, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) }
    }

    private func ended() {
        guard renaming else { done(true); return }
        renaming = false
        handedOver = true
        av.volume = 0
        time = seam
        load("trailer.mp4", from: seam)
        av.play()
    }

    func play() {
        held = false
        av.seek(to: .zero)
        av.play()
    }

    func setMuted(_ on: Bool) {
        muted = on
        av.isMuted = on
    }

    func stop() {
        av.pause()
        if let ticks { av.removeTimeObserver(ticks) }
        ticks = nil
        observers.forEach { NotificationCenter.default.removeObserver($0) }
        observers = []
        status = nil
        av.replaceCurrentItem(with: nil)
    }
}

/// The picture alone: no system transport controls.
private struct IntroLayer: NSViewRepresentable {
    let player: AVPlayer
    func makeNSView(context: Context) -> NSView {
        let view = NSView()
        let layer = AVPlayerLayer(player: player)
        layer.videoGravity = .resizeAspect
        view.layer = layer
        view.wantsLayer = true
        return view
    }
    func updateNSView(_ view: NSView, context: Context) {}
}

/// The words, on the app's own headline plate, drawn in 1920 × 1080 (this film has none: INTRO_LINES).
private struct IntroCaptions: View {
    let info: IntroInfo
    let time: Double
    let on: Bool

    private static let registered: Void = {
        let url = Engine.findResources().appendingPathComponent("intro/Oswald-Bold.ttf")
        CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
    }()

    var body: some View {
        _ = Self.registered
        return Canvas { context, size in
            guard on else { return }
            context.scaleBy(x: size.width / 1920, y: size.height / 1080)
            for line in info.lines { plate(context, line) }
        }
        .allowsHitTesting(false)
    }

    private func plate(_ context: GraphicsContext, _ line: IntroInfo.Line) {
        let k = min(max((time - line.from) / 0.55, 0), 1)
        let into = k >= 1 ? 1 : 1 - pow(2, -10 * k)
        let out = pow(min(max((time - line.to) / 0.35, 0), 1), 3)
        guard time >= line.from, out <= 0.94 else { return }
        var context = context
        let ink = Color(red: 27 / 255, green: 0, blue: 53 / 255)
        let text = context.resolve(Text(line.text.uppercased()).font(.custom("Oswald-Bold", fixedSize: 82)).foregroundStyle(ink))
        let measured = text.measure(in: CGSize(width: 4000, height: 400))
        let slant = 34.0, height = 118.0, top = 1080.0 - 184 - height, width = measured.width + 138
        let x = info.rtl ? 1920 - 110 - width - out * 60 + (1 - into) * 40 : 110 + out * 60 - (1 - into) * 40
        let left = out * width, right = into * width
        var shape = Path()
        shape.move(to: CGPoint(x: x + left + slant, y: top))
        shape.addLine(to: CGPoint(x: x + right, y: top))
        shape.addLine(to: CGPoint(x: x + right - slant, y: top + height))
        shape.addLine(to: CGPoint(x: x + left, y: top + height))
        shape.closeSubpath()
        context.clip(to: shape)
        context.fill(shape, with: .color(.white))
        let rise = 1 - min(max((time - line.from - 0.1) / 0.4, 0), 1)
        context.draw(text, at: CGPoint(x: x + 64, y: top + height / 2 + rise * rise * rise * 96), anchor: .leading)
        let colours = Gradient(colors: [Color(red: 47 / 255, green: 70 / 255, blue: 1), Color(red: 154 / 255, green: 42 / 255, blue: 212 / 255), Color(red: 225 / 255, green: 6 / 255, blue: 0)])
        context.fill(Path(CGRect(x: x, y: top + height - 10, width: width, height: 10)),
                     with: .linearGradient(colours, startPoint: CGPoint(x: x, y: 0), endPoint: CGPoint(x: x + width, y: 0)))
    }
}
