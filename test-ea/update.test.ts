import { test } from "node:test";
import assert from "node:assert/strict";
import { assetFor, newer, parseVersion } from "../src/state/update.ts";
import { RELEASE_VERSION, releaseUnseen } from "../src/state/release.ts";

test("versions compare by number, with the _N build suffix last", () => {
  assert.deepEqual(parseVersion("v3.3.1"), [3, 3, 1, 0]);
  assert.deepEqual(parseVersion("3.2.2_3"), [3, 2, 2, 3]);
  // the numbering from V4 on
  assert.deepEqual(parseVersion("400"), [400, 0, 0, 0]);
  assert.deepEqual(parseVersion("411.1"), [411, 1, 0, 0]);
  assert.ok(newer("401", "400.0.0") && newer("411.1", "410") && newer("400.0", "3.8.1_3"));
  assert.ok(!newer("400", "400.0.0"));
  assert.ok(newer("401", "400.1.2"));
  assert.ok(!newer("401", "401.0.0"));
  assert.ok(newer("v3.3.2", "3.3.1"));
  assert.ok(newer("v3.10.0", "3.9.9"));
  assert.ok(newer("v3.2.2_3", "3.2.2"));
  assert.ok(!newer("v3.3.1", "3.3.1"));
  assert.ok(!newer("v3.3.0", "3.3.1"));
  assert.ok(newer("v3.5.0_1", "3.5"));
  assert.ok(!newer("v3.5.0_1", "3.5.1"));
  assert.ok(newer("3.6.0_1", "3.6"));
  assert.ok(newer("3.6.0-1", "3.6.0"));
  assert.ok(newer("3.6.1", "3.6.0_1"));
  assert.ok(newer("3.6.1", "3.6.0-1"));
  assert.ok(newer("3.6.1_1", "3.6.1"));
  assert.ok(newer("3.6.1-1", "3.6.1"));
  assert.ok(!newer("3.6.1", "3.6.1_1"));
  assert.ok(newer("3.6.2_1", "3.6.2"));
  assert.ok(newer("3.6.2-1", "3.6.2"));
  assert.ok(!newer("3.6.2", "3.6.2_1"));
  assert.ok(newer("3.7", "3.6.2_1"));
  assert.ok(!newer("3.7", "3.7.0"));
});

test("each platform takes only its own release file", () => {
  const a = (n: string) => ({ name: n, browser_download_url: `https://github.com/x/${n}`, size: 1 });
  const assets = ["electoral-abomination-3.3.2-debug.apk", "electoral-abomination-3.3.2-linux-x86_64.AppImage", "electoral-abomination-3.3.2-mac-native.zip", "electoral-abomination-3.3.2-mac-x64.zip", "electoral-abomination-3.3.2-win-x64.zip"].map(a);
  assert.equal(assetFor(assets, { version: "3.3.1", platform: "win" })?.name, "electoral-abomination-3.3.2-win-x64.zip");
  assert.equal(assetFor(assets, { version: "3.3.1", platform: "linux" })?.name, "electoral-abomination-3.3.2-linux-x86_64.AppImage");
  assert.equal(assetFor(assets, { version: "3.3.1", platform: "android" })?.name, "electoral-abomination-3.3.2-debug.apk");
  // the Electron Mac app never takes the native app's file
  assert.equal(assetFor(assets, { version: "3.3.1", platform: "mac", arch: "arm64" })?.name, "electoral-abomination-3.3.2-mac-x64.zip");
  assert.equal(assetFor(assets.filter((x) => !x.name.includes("win")), { version: "3.3.1", platform: "win" }), null);
});

// The app was renamed to elabs: installs from before the rename look for a file by the end of its name.
test("release files under the new name are found", () => {
  const assets = ["elabs-3.9.0-linux-x86_64.AppImage", "elabs-3.9.0-win-x64.zip", "elabs-3.9.0-mac-x64.zip", "elabs-3.9.0-debug-native.apk", "elabs-3.9.0-debug.apk"].map((name) => ({ name, browser_download_url: `https://github.com/x/${name}`, size: 1 }));
  assert.equal(assetFor(assets, { version: "3.8.1", platform: "win" })?.name, "elabs-3.9.0-win-x64.zip");
  assert.equal(assetFor(assets, { version: "3.8.1", platform: "linux" })?.name, "elabs-3.9.0-linux-x86_64.AppImage");
  assert.equal(assetFor(assets, { version: "3.8.1", platform: "android" })?.name, "elabs-3.9.0-debug.apk");
  assert.equal(assetFor(assets, { version: "3.8.1", platform: "mac", arch: "x64" })?.name, "elabs-3.9.0-mac-x64.zip");
});

test("what's new shows the first time a version is opened, then not again", () => {
  assert.equal(RELEASE_VERSION, "420");
  assert.equal(releaseUnseen(null), true);
  assert.equal(releaseUnseen("3.4.1"), true);
  assert.equal(releaseUnseen("3.4"), true);
  assert.equal(releaseUnseen(RELEASE_VERSION), false);
});
