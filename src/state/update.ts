// Updates for the apps (Electron desktop, Android): on start the app asks GitHub for the latest
// release; if it is newer than the running version and has a file for this exact platform, the
// app offers to update. The website never checks. The native Mac app does the same in Swift
// (mac/ElectoralAbomination/Sources/ElectoralAbomination/Updater.swift), with the same rules.
//
// Release files are named elabs-<version>-<platform>.<ext> (see docs/dev/apps.md):
//   Windows   -win-x64.zip          macOS (Electron)  -mac-x64.zip / -mac-arm64.zip
//   Linux     -linux-x86_64.AppImage                  Android           -debug.apk (or any .apk)
//   Mac (native) -mac-native.zip (or .dmg)
//   Windows (native) -windows-x64-native.zip   Linux (native) -x86_64-native.AppImage
// The native Linux and Windows apps ask through the engine (mac/core/core.ts, EA.update).

export const RELEASES_API = "https://api.github.com/repos/buildershedd/electoralabomination/releases/latest";

export type UpdatePlatform = "win" | "mac" | "linux" | "android" | "win-native" | "linux-native";

export interface HostInfo {
  version: string;
  platform: UpdatePlatform;
  arch?: string;
}

export interface UpdateOffer {
  version: string;
  current: string;
  url: string;
  name: string;
  size: number;
  page: string;
}

interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}
export interface Release {
  tag_name: string;
  html_url: string;
  draft?: boolean;
  prerelease?: boolean;
  assets: ReleaseAsset[];
}

/** "v3.3.1", "3.2.2_3", "411.1" → [3, 3, 1, 0], [3, 2, 2, 3], [411, 1, 0, 0]; releases after 3.8.1_3 are numbered
 *  400, 401, 410, 411.1. Null when it isn't a version. */
export function parseVersion(v: string): number[] | null {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[_.-](\d+))?/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0), Number(m[4] ?? 0)] : null;
}

/** true when `a` is a later version than `b` */
export function newer(a: string, b: string): boolean {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return false;
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

/** The release file for a platform, or null if the release has none for it. */
export function assetFor(assets: ReleaseAsset[], host: HostInfo): ReleaseAsset | null {
  const by = (re: RegExp) => assets.find((a) => re.test(a.name)) ?? null;
  switch (host.platform) {
    case "win":
      return by(/-win-x64\.zip$/i);
    case "linux":
      return by(/-linux-x86_64\.AppImage$/i);
    case "android":
      // not the native app's (-native.apk): another app, with an id of its own
      return assets.find((a) => /\.apk$/i.test(a.name) && !/-native\.apk$/i.test(a.name)) ?? null;
    case "win-native":
      return by(/-windows-x64-native\.zip$/i);
    case "linux-native":
      return by(/-x86_64-native\.AppImage$/i);
    case "mac":
      // the Electron Mac app (the native app has its own updater); prefer this Mac's own architecture
      return (host.arch === "arm64" ? by(/-mac-arm64\.zip$/i) : null) ?? by(/-mac-x64\.zip$/i);
  }
}

/** Ask GitHub for the latest release; an offer when it is newer and has a file for this platform. */
export async function checkForUpdate(host: HostInfo, fetchFn: typeof fetch = fetch): Promise<UpdateOffer | null> {
  const r = await fetchFn(RELEASES_API, { headers: { Accept: "application/vnd.github+json" } });
  if (!r.ok) return null;
  return offerFrom((await r.json()) as Release, host);
}

/** The offer a release makes to this app, if it makes one. */
export function offerFrom(rel: Release, host: HostInfo): UpdateOffer | null {
  if (rel.draft || rel.prerelease || !newer(rel.tag_name, host.version)) return null;
  const a = assetFor(rel.assets ?? [], host);
  if (!a) return null;
  return { version: rel.tag_name.replace(/^v/, ""), current: host.version, url: a.browser_download_url, name: a.name, size: a.size, page: rel.html_url };
}
