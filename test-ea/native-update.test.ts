// What the native Linux and Windows apps are offered from a GitHub release (EA.update uses offerFrom).
import assert from "node:assert/strict";
import { test } from "node:test";
import { offerFrom, type Release, type UpdatePlatform } from "../src/state/update.ts";

const names = ["elabs-411.0.0-win-x64.zip", "elabs-411.0.0-linux-x86_64.AppImage", "elabs-411.0.0-mac-x64.zip", "elabs-411-mac-native.zip", "elabs-411-windows-x64-native.zip", "elabs-411-x86_64-native.AppImage", "elabs-411-debug.apk"];
const release: Release = { tag_name: "411", html_url: "https://example.test/411", assets: names.map((name) => ({ name, browser_download_url: `https://example.test/${name}`, size: 1 })) };
const got = (platform: UpdatePlatform, version = "410") => offerFrom(release, { platform, version, arch: "x64" })?.name ?? null;

test("each app is offered its own build", () => {
  assert.equal(got("linux-native"), "elabs-411-x86_64-native.AppImage");
  assert.equal(got("win-native"), "elabs-411-windows-x64-native.zip");
  assert.equal(got("linux"), "elabs-411.0.0-linux-x86_64.AppImage");
  assert.equal(got("win"), "elabs-411.0.0-win-x64.zip");
  assert.equal(got("mac"), "elabs-411.0.0-mac-x64.zip");
});

test("nothing is offered to the latest version or a newer one", () => {
  assert.equal(got("linux-native", "411"), null);
  assert.equal(got("win-native", "420"), null);
});
