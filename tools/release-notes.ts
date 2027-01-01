// The text of a GitHub release, from the app's own What's new (src/i18n/en.ts).
//   node --experimental-strip-types tools/release-notes.ts
import { en } from "../src/i18n/en.ts";
import { RELEASE_FIXES, RELEASE_VERSION } from "../src/state/release.ts";

const list = (s: string) => s.split("\n").map((l) => `- ${l}`).join("\n");
console.log(`## New
${list(en["rel.notes"])}
${RELEASE_FIXES ? `
## Fixed
${list(en["rel.fixed"])}
- ${en["rel.fixedMac"]}
` : ""}${RELEASE_VERSION === "421" ? `
The native apps are unchanged from 420 apart from the version number.
` : ""}
## Files
- \`elabs-${RELEASE_VERSION}.0.0-linux-x86_64.AppImage\`, \`-win-x64.zip\`, \`-mac-x64.zip\`: the desktop app (Linux, Windows, Intel Mac)
- \`elabs-${RELEASE_VERSION}-x86_64-native.AppImage\`, \`-windows-x64-native.zip\`, \`-mac-native.zip\`: the native apps
${Number(process.env.APKS) ? `- \`elabs-${RELEASE_VERSION}-debug.apk\`, \`-native-debug.apk\`: the Android apps (the two install side by side)
` : ""}
The Mac files aren't notarised: right-click the app and choose Open the first time. Windows has no installer.${Number(process.env.APKS) ? "" : " There is no Android file in this release."}
Weekly Elections needs the internet.`);
