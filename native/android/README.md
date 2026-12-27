# The native Android app

Kotlin and Compose around the web's own engine (`mac/core`), which runs in a WebView that is never shown.

```bash
sh native/android/build-resources.sh
```

```bash
ANDROID_HOME=/path/to/sdk gradle -p native/android assembleDebug
```

The APK is `app/build/outputs/apk/native/elabs-<version>-debug-native.apk`. It has its own id (`app.electoralabomination.nativeapp`),
so it installs beside the released app.

**There so far:** the start screen's maps, results (headline, seat bar, parties, a map to pinch and tap, closest
races), the ballot's questions with undo and reset, Preferences (theme, language), and the intro film
(`Intro.kt`; not yet seen running). Themes are the web's colours
and kind of typeface, from `src/theme/builtin.ts`.

**Not yet:** layouts, parties and tickets, voters and issues, Make your own, coalition talks, Simulate, election
night, the infobox, the borders editor, files and share links.

**Checked:** it builds, and its engine calls answer when run on a computer. The screens were looked at in a software
emulator with recorded engine answers, because that emulator's WebView crashes even on a blank page. **It has not yet
run with the real engine on a phone.**
