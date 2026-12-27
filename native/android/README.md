# The native Android app

Not an app yet. So far this folder only builds what the app will carry:

```bash
sh native/android/build-resources.sh
```

It writes `build/assets`: the web's engine as one script (`core.js`), the built-in themes (`themes.json`) and the map data.

The plan (`docs/dev/plan-4.0.md`, stage 5) is Kotlin and Compose. Building that needs the Android SDK (platform and
build tools), which is downloaded from `dl.google.com`.
