// Self-update for the desktop app. The page (src/ui/UpdatePrompt.tsx) finds a newer release on
// GitHub and asks here to install the file for this platform; each platform swaps itself out its
// own way, after this app has quit:
//   Windows: the zip is unpacked and copied over the app's folder by a small batch script, which
//            waits for the app to close and starts it again.
//   macOS:   the zip is unpacked with ditto; a shell script waits for the app to close, replaces
//            the .app bundle, clears the download quarantine and opens it again.
//   Linux:   the new AppImage replaces the running one ($APPIMAGE) and starts.
// Where the app can't replace itself (a folder it can't write to, not an AppImage, a development
// run), it answers "manual" and the page opens the release page instead.
const { app, net } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");

const RELEASE_HOSTS = /^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//;

function appInfo() {
  return {
    version: app.getVersion(),
    platform: process.platform === "win32" ? "win" : process.platform === "darwin" ? "mac" : "linux",
    arch: process.arch,
  };
}

function writable(dir) {
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** Where this install lives, and whether it can replace itself; null = it can't. */
function target() {
  if (!app.isPackaged) return null;
  if (process.platform === "linux") {
    const img = process.env.APPIMAGE;
    return img && writable(path.dirname(img)) ? { kind: "appimage", file: img } : null;
  }
  if (process.platform === "darwin") {
    // …/elabs.app/Contents/MacOS/<exe>
    const bundle = path.resolve(process.execPath, "..", "..", "..");
    return bundle.endsWith(".app") && writable(path.dirname(bundle)) ? { kind: "mac", bundle } : null;
  }
  const dir = path.dirname(process.execPath);
  return writable(dir) ? { kind: "win", dir, exe: path.basename(process.execPath) } : null;
}

/** Download a release file to a fresh temporary folder, reporting progress (0–100). */
async function download(url, name, onProgress) {
  if (!RELEASE_HOSTS.test(url) || /[\\/]/.test(name)) throw new Error("bad url");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ea-update-"));
  const file = path.join(dir, name);
  const res = await net.fetch(url);
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get("content-length")) || 0;
  const out = fs.createWriteStream(file);
  let got = 0;
  let last = -1;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (!out.write(Buffer.from(value))) await new Promise((r) => out.once("drain", r));
    const pct = total ? Math.floor((got / total) * 100) : 0;
    if (pct !== last) {
      last = pct;
      onProgress(pct);
    }
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  onProgress(100);
  return { dir, file };
}

/** the first entry under `dir` (depth ≤ 3) that `test` accepts */
function find(dir, test, depth = 0) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (test(e, p)) return p;
    if (e.isDirectory() && depth < 3 && !e.name.endsWith(".app")) {
      const hit = find(p, test, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

/** are these two .app bundles the same application (by bundle id)? */
function sameApp(a, b) {
  const id = (app) => {
    try {
      return /<key>CFBundleIdentifier<\/key>\s*<string>([^<]*)<\/string>/.exec(fs.readFileSync(path.join(app, "Contents", "Info.plist"), "utf8"))?.[1] ?? "";
    } catch {
      return "";
    }
  };
  return !!id(a) && id(a) === id(b);
}

/** Install a downloaded release and quit; the helper started here reopens the app. */
async function install(url, name, onProgress) {
  const t = target();
  if (!t) return "manual";
  const { dir, file } = await download(url, name, onProgress);
  const detached = (cmd, args) => spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: true }).unref();

  if (t.kind === "appimage") {
    const next = `${t.file}.new`;
    fs.copyFileSync(file, next);
    fs.chmodSync(next, 0o755);
    fs.renameSync(next, t.file);
    detached(t.file, []);
    setTimeout(() => app.quit(), 300);
    return "ok";
  }

  if (t.kind === "mac") {
    const out = path.join(dir, "unpacked");
    fs.mkdirSync(out);
    execFileSync("/usr/bin/ditto", ["-x", "-k", file, out]);
    const fresh = find(out, (e) => e.isDirectory() && e.name.endsWith(".app"));
    if (!fresh) throw new Error("no app in the zip");
    // the new app is elabs.app, even when this copy is still "Electoral Abomination.app";
    // the native Mac app is also called elabs.app, and is left alone
    const renamed = path.join(path.dirname(t.bundle), "elabs.app");
    const dest = !fs.existsSync(renamed) || sameApp(renamed, fresh) ? renamed : t.bundle;
    const q = (p) => `'${String(p).replace(/'/g, `'\\''`)}'`;
    const script = path.join(dir, "swap.sh");
    fs.writeFileSync(
      script,
      [
        "#!/bin/sh",
        `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done`,
        `rm -rf ${q(dest + ".new")}`,
        // a copy that fails (a full disk) must leave the app that is there
        `/usr/bin/ditto ${q(fresh)} ${q(dest + ".new")} || { rm -rf ${q(dest + ".new")}; /usr/bin/open ${q(t.bundle)}; exit 1; }`,
        `rm -rf ${q(dest)}`,
        `mv ${q(dest + ".new")} ${q(dest)}`,
        dest !== t.bundle ? `rm -rf ${q(t.bundle)}` : "",
        `/usr/bin/xattr -dr com.apple.quarantine ${q(dest)} 2>/dev/null`,
        `/usr/bin/touch ${q(dest)}`,
        `/usr/bin/open ${q(dest)}`,
        `rm -rf ${q(dir)}`,
      ]
        .filter(Boolean)
        .join("\n"),
      { mode: 0o755 },
    );
    detached("/bin/sh", [script]);
    setTimeout(() => app.quit(), 300);
    return "ok";
  }

  // Windows: unpack with PowerShell, then copy over the app's folder once it has closed
  const out = path.join(dir, "unpacked");
  execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `Expand-Archive -LiteralPath '${file.replace(/'/g, "''")}' -DestinationPath '${out.replace(/'/g, "''")}' -Force`], { windowsHide: true });
  const exe = find(out, (e) => e.isFile() && e.name.toLowerCase() === t.exe.toLowerCase());
  if (!exe) throw new Error("no app in the zip");
  const src = path.dirname(exe);
  const script = path.join(dir, "swap.cmd");
  fs.writeFileSync(
    script,
    [
      "@echo off",
      ":wait",
      `tasklist /FI "PID eq ${process.pid}" | find "${process.pid}" >nul && (timeout /t 1 /nobreak >nul & goto wait)`,
      `robocopy "${src}" "${t.dir}" /E /R:3 /W:1 /NFL /NDL /NJH /NJS /NP >nul`,
      `start "" "${path.join(t.dir, t.exe)}"`,
    ].join("\r\n"),
  );
  detached("cmd.exe", ["/c", script]);
  setTimeout(() => app.quit(), 300);
  return "ok";
}

/** Wire the page's bridge (preload.cjs) to this module. */
function registerUpdater(ipcMain, getWin) {
  ipcMain.handle("ea:appInfo", () => appInfo());
  ipcMain.handle("ea:update", async (_e, url, name) => {
    try {
      return await install(String(url), String(name), (pct) => {
        const w = getWin();
        if (w && !w.isDestroyed()) w.webContents.send("ea:updateProgress", pct);
      });
    } catch (e) {
      return `error: ${e && e.message ? e.message : e}`;
    }
  });
}

module.exports = { registerUpdater };
