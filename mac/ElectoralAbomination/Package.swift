// swift-tools-version:6.0
// Electoral Abomination for macOS: a native SwiftUI app. The election engine is the web app's own
// code, run in Apple's JavaScriptCore (no web view, no Electron). Build the .app with ./build.sh.
import PackageDescription

let package = Package(
    name: "ElectoralAbomination",
    defaultLocalization: "en",
    platforms: [.macOS(.v15)],
    targets: [
        .executableTarget(
            name: "ElectoralAbomination",
            path: "Sources/ElectoralAbomination",
            swiftSettings: [.swiftLanguageMode(.v5)]
        )
    ]
)
