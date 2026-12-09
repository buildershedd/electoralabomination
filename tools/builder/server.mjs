#!/usr/bin/env node
// Electoral Abomination Builder: a small local app (it opens in your browser) that checks what each
// build needs, builds and packages the native macOS app, the Android APK and the desktop app
// (Electron: Windows, macOS, Linux), shows the log as it goes, and opens the folder it made.
// No dependencies beyond Node. Start it with a launcher in this folder, or `node tools/builder/server.mjs`.
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { platform as osPlatform, homedir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "..", "..");
const OS = osPlatform(); // "darwin" | "win32" | "linux"
const WIN = OS === "win32";
const p = (...a) => join(ROOT, ...a);

// ── small helpers ────────────────────────────────────────────────────────────────
/** run a command quickly and return its output (null when it can't run) */
function probe(cmd, args = []) {
  try {
    const r = spawnSync(cmd, args, { encoding: "utf8", shell: WIN, timeout: 20000 });
    if (r.error) return null;
    return `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() || (r.status === 0 ? "ok" : null);
  } catch {
    return null;
  }
}
const majorOf = (s) => Number(/(\d+)(?:\.\d+)*/.exec(s ?? "")?.[1] ?? 0);

function androidSdk() {
  const lp = p("mobile", "android", "local.properties");
  if (existsSync(lp)) {
    const m = /^sdk\.dir=(.*)$/m.exec(readFileSync(lp, "utf8"));
    if (m) return m[1].trim().replace(/\\\\/g, "\\").replace(/\\:/g, ":");
  }
  const env = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (env) return env;
  const guesses = [join(homedir(), "Library", "Android", "sdk"), join(homedir(), "Android", "Sdk"), join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk")];
  return guesses.find((g) => g && existsSync(g)) ?? null;
}

// ── what each build needs ───────────────────────────────────────────────────────
/** One check: ok, what was found, and what to do if it's missing. */
const check = (name, ok, found, fix, optional = false) => ({ name, ok: !!ok, found: found ?? "", fix: ok ? "" : fix, optional });

function checks() {
  const node = process.versions.node;
  const nodeOk = majorOf(node) >= 22;
  const common = [check("Node.js 22 or newer", nodeOk, `Node ${node}`, "Install Node.js 22 LTS or newer from nodejs.org.")];
  const rootDeps = existsSync(p("node_modules", "esbuild"));

  // the native Mac app (SwiftUI): only on a Mac
  const xcodePath = OS === "darwin" ? probe("xcode-select", ["-p"]) : null;
  const swift = OS === "darwin" ? probe("swift", ["--version"]) : null;
  const license = OS === "darwin" ? spawnSync("xcodebuild", ["-license", "check"], { encoding: "utf8" }) : null;
  const mac = [
    check("A Mac", OS === "darwin", OS === "darwin" ? "macOS" : OS, "The native Mac app can only be built on a Mac (it links Apple's frameworks)."),
    ...common,
    check("Xcode or its command line tools", !!xcodePath && !/error/i.test(xcodePath), xcodePath ?? "", "Install Xcode from the App Store, or run: xcode-select --install"),
    check("Swift", !!swift && /Swift version/i.test(swift), swift?.split("\n")[0] ?? "", "Comes with Xcode; install Xcode first."),
    check("Xcode licence accepted", OS === "darwin" && license?.status === 0, license?.status === 0 ? "accepted" : "", "In Terminal run: sudo xcodebuild -license  (then type agree)"),
    check("The app's packages installed", rootDeps, rootDeps ? "installed" : "not yet", "The builder runs npm install for you.", true),
  ];

  // the Android app (Capacitor)
  const java = probe("java", ["-version"]);
  const javaMajor = majorOf(/version "([^"]+)"/.exec(java ?? "")?.[1]);
  const sdk = androidSdk();
  const sdkOk = !!sdk && existsSync(join(sdk, "platforms"));
  const mobileDeps = existsSync(p("mobile", "node_modules", "@capacitor", "cli"));
  const android = [
    ...common,
    check("Java 21", javaMajor >= 21, java ? `Java ${javaMajor || "?"}` : "", "Install a Java 21 JDK (for example Temurin 21 from adoptium.net) and make sure `java` is on your PATH."),
    check("Android SDK (platform 36)", sdkOk, sdk ?? "", "Install Android Studio (it brings the SDK), or the command line tools, then choose the SDK folder below.", false),
    check("The Android project's packages", mobileDeps, mobileDeps ? "installed" : "not yet", "The builder runs npm install for you.", true),
  ];

  // the desktop app (Electron): Windows, macOS, Linux
  const desktopDeps = existsSync(p("desktop", "node_modules", "electron-builder"));
  const wine = !WIN ? probe("wine", ["--version"]) : null;
  const desktop = [
    ...common,
    check("The desktop project's packages", desktopDeps, desktopDeps ? "installed" : "not yet", "The builder runs npm install for you (Electron is a large download).", true),
    check("Wine (only for a Windows installer built on macOS or Linux)", WIN || !!wine, WIN ? "not needed on Windows" : (wine ?? ""), "Optional: install Wine to make the Windows installer from here, or run the builder on a Windows PC.", true),
  ];
  return { os: OS, root: ROOT, sdk, targets: { mac, android, desktop } };
}

// ── the builds ───────────────────────────────────────────────────────────────────
const npm = WIN ? "npm.cmd" : "npm";
const npx = WIN ? "npx.cmd" : "npx";

/** the steps of one build: a label, a command, its folder, and when to skip it */
function steps(target, opts) {
  const webSteps = [
    { label: "Install the Android project's packages", cmd: npm, args: ["install", "--no-audit", "--no-fund"], cwd: p("mobile"), skip: () => existsSync(p("mobile", "node_modules", "@capacitor", "cli")) },
    { label: "Build the offline site", cmd: "node", args: ["build-web.mjs"], cwd: p("mobile") },
    { label: "Bundle the site with its fonts", cmd: "node", args: ["build-app.mjs", "dist", "../src/theme/themes.ts"], cwd: p("mobile") },
  ];
  if (target === "android")
    return [
      ...webSteps,
      { label: "Copy the site into the Android project", cmd: npx, args: ["cap", "sync", "android"], cwd: p("mobile") },
      { label: "Build the APK", cmd: WIN ? "gradlew.bat" : "./gradlew", args: ["assembleDebug"], cwd: p("mobile", "android"), shell: WIN },
    ];
  if (target === "desktop") {
    const os = opts.os?.length ? opts.os : [OS === "darwin" ? "mac" : OS === "win32" ? "win" : "linux"];
    // the Windows installer needs Wine off Windows; the Windows zip doesn't
    const canNsis = WIN || !!probe("wine", ["--version"]);
    const flags = os.flatMap((o) => (o === "win" ? ["--win", ...(canNsis ? ["nsis"] : []), "zip", "--x64"] : o === "mac" ? ["--mac", "zip", "--x64"] : ["--linux", "AppImage", "--x64"]));
    if (os.includes("win") && !canNsis) emit({ kind: "out", text: "No Wine here, so Windows gets a zip (unzip and run electoral-abomination.exe). Build on Windows, or install Wine, for the installer too." });
    return [
      ...webSteps,
      { label: "Install the desktop project's packages", cmd: npm, args: ["install", "--no-audit", "--no-fund"], cwd: p("desktop"), skip: () => existsSync(p("desktop", "node_modules", "electron-builder")) },
      { label: `Package for ${os.map((o) => ({ win: "Windows", mac: "macOS", linux: "Linux" })[o]).join(", ")}`, cmd: npx, args: ["electron-builder", ...flags, "--publish", "never"], cwd: p("desktop"), env: { CSC_IDENTITY_AUTO_DISCOVERY: "false" } },
    ];
  }
  // the native Mac app
  return [
    { label: "Install the app's packages", cmd: npm, args: ["install", "--no-audit", "--no-fund"], cwd: ROOT, skip: () => existsSync(p("node_modules", "esbuild")) },
    { label: "Bundle the engine and copy the map data", cmd: "bash", args: ["mac/prepare.sh"], cwd: ROOT },
    { label: "Build the app (Apple silicon and Intel)", cmd: "bash", args: ["build.sh"], cwd: p("mac", "ElectoralAbomination") },
    { label: "Zip it for sharing", cmd: "ditto", args: ["-c", "-k", "--keepParent", "Electoral Abomination.app", "Electoral Abomination.zip"], cwd: p("mac", "ElectoralAbomination", "build") },
  ];
}

/** where each build's finished files are */
function outputs(target) {
  const list = (dir, test) => (existsSync(dir) ? readdirSync(dir).filter(test).map((f) => join(dir, f)) : []);
  if (target === "android") return { folder: p("mobile", "android", "app", "build", "outputs", "apk", "debug"), files: list(p("mobile", "android", "app", "build", "outputs", "apk", "debug"), (f) => f.endsWith(".apk")) };
  if (target === "desktop") return { folder: p("desktop", "release"), files: list(p("desktop", "release"), (f) => /\.(exe|zip|AppImage|dmg)$/.test(f)) };
  return { folder: p("mac", "ElectoralAbomination", "build"), files: list(p("mac", "ElectoralAbomination", "build"), (f) => /\.(app|zip)$/.test(f)) };
}

// one build at a time; its log is kept for anyone watching
let job = null; // { target, lines: [], done: false, ok: null, step: 0, total: 0, listeners: Set }
function emit(line) {
  if (!job) return;
  job.lines.push(line);
  if (job.lines.length > 5000) job.lines.splice(0, 1000);
  for (const res of job.listeners) res.write(`data: ${JSON.stringify(line)}\n\n`);
}

async function runBuild(target, opts) {
  const list = steps(target, opts);
  job = { target, lines: [], done: false, ok: null, step: 0, total: list.length, listeners: job?.listeners ?? new Set(), started: Date.now() };
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    job.step = i + 1;
    if (s.skip?.()) {
      emit({ kind: "step", n: i + 1, of: list.length, label: `${s.label} (already done)` });
      continue;
    }
    emit({ kind: "step", n: i + 1, of: list.length, label: s.label });
    const code = await new Promise((done) => {
      const child = spawn(s.cmd, s.args, { cwd: s.cwd, shell: s.shell ?? WIN, env: { ...process.env, ...(s.env ?? {}), FORCE_COLOR: "0" } });
      const pipe = (buf) => {
        for (const line of buf.toString().split(/\r?\n/)) if (line.trim()) emit({ kind: "out", text: line });
      };
      child.stdout.on("data", pipe);
      child.stderr.on("data", pipe);
      child.on("error", (err) => {
        emit({ kind: "out", text: String(err.message ?? err) });
        done(1);
      });
      child.on("close", (c) => done(c ?? 1));
    });
    if (code !== 0) {
      emit({ kind: "fail", text: `${s.label} failed (exit code ${code}).` });
      job.done = true;
      job.ok = false;
      emit({ kind: "end", ok: false });
      return;
    }
  }
  const out = outputs(target);
  job.done = true;
  job.ok = true;
  emit({ kind: "done", folder: out.folder, files: out.files.map((f) => ({ path: f, size: statSync(f).isFile() ? statSync(f).size : null })) });
  emit({ kind: "end", ok: true });
}

function openFolder(folder) {
  const cmd = OS === "darwin" ? "open" : WIN ? "explorer" : "xdg-open";
  spawn(cmd, [folder], { detached: true, stdio: "ignore", shell: false }).unref();
}

// ── the server ───────────────────────────────────────────────────────────────────
const body = (req) =>
  new Promise((done) => {
    let s = "";
    req.on("data", (c) => (s += c));
    req.on("end", () => {
      try {
        done(s ? JSON.parse(s) : {});
      } catch {
        done({});
      }
    });
  });
const json = (res, code, obj) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  // only this machine, and only the page this server made (no other site can drive builds)
  if (req.method !== "GET" && req.headers["x-builder"] !== token) return json(res, 403, { error: "forbidden" });
  if (url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(readFileSync(join(here, "index.html"), "utf8").replace("__TOKEN__", token));
  }
  if (url.pathname === "/api/checks") return json(res, 200, { ...checks(), busy: !!job && !job.done, job: job ? { target: job.target, done: job.done, ok: job.ok } : null });
  if (url.pathname === "/api/log") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
    if (job) for (const line of job.lines) res.write(`data: ${JSON.stringify(line)}\n\n`);
    if (!job) job = { target: null, lines: [], done: true, ok: null, listeners: new Set() };
    job.listeners.add(res);
    req.on("close", () => job?.listeners.delete(res));
    return;
  }
  if (url.pathname === "/api/build" && req.method === "POST") {
    const b = await body(req);
    if (job && !job.done) return json(res, 409, { error: "A build is already running." });
    if (!["mac", "android", "desktop"].includes(b.target)) return json(res, 400, { error: "Unknown build." });
    runBuild(b.target, { os: Array.isArray(b.os) ? b.os.filter((o) => ["win", "mac", "linux"].includes(o)) : [] });
    return json(res, 200, { ok: true });
  }
  if (url.pathname === "/api/sdk" && req.method === "POST") {
    const b = await body(req);
    const dir = String(b.dir ?? "").trim();
    if (!dir || !existsSync(dir)) return json(res, 400, { error: "That folder doesn't exist." });
    writeFileSync(p("mobile", "android", "local.properties"), `sdk.dir=${dir.replace(/\\/g, "\\\\").replace(/:/g, "\\:")}\n`);
    return json(res, 200, { ok: true });
  }
  if (url.pathname === "/api/open" && req.method === "POST") {
    const b = await body(req);
    const t = ["mac", "android", "desktop"].includes(b.target) ? b.target : null;
    if (!t) return json(res, 400, { error: "Unknown build." });
    const folder = outputs(t).folder;
    if (!existsSync(folder)) return json(res, 404, { error: "Nothing built yet." });
    openFolder(folder);
    return json(res, 200, { ok: true });
  }
  json(res, 404, { error: "not found" });
});

const token = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
const port = Number(process.env.PORT ?? 0);
server.listen(port, "127.0.0.1", () => {
  const addr = server.address();
  const link = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : port}/`;
  console.log(`Electoral Abomination Builder: ${link}`);
  console.log("Leave this window open while you build; close it when you're done.");
  if (process.env.NO_OPEN !== "1") openFolder(link);
});
