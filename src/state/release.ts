// The version this build is, and whether its notes have already been dismissed.
// Bump RELEASE_VERSION with the release. The site and the apps (they are this page) show the
// notes once, the first time they open on a version the viewer has not dismissed.

export const RELEASE_VERSION = "421";
/** whether this release fixed anything: if not, rel.fixed and rel.fixedMac (the last release's) aren't shown */
export const RELEASE_FIXES = false;
export const RELEASE_SEEN_KEY = "ea-release-seen";

/** true when the stored mark isn't this version (missing counts: this is the first time) */
export function releaseUnseen(seen: string | null, version = RELEASE_VERSION): boolean {
  return seen !== version;
}
