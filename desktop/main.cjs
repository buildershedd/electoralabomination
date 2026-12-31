// Desktop window for the offline site. The site is the same build the Android
// app carries (mobile/www). It is served on 127.0.0.1 because Chromium will
// not fetch() the map files from file://. The " EAApp/" user agent is what
// the page looks for to load the bundled fonts instead of Google Fonts.
const { app, BrowserWindow, shell, ipcMain } = require("electron");
// The app was called Electoral Abomination. Its settings stay where they have always been, so an update
// keeps the theme, the saved elections and the window as they were.
app.setPath("userData", require("node:path").join(app.getPath("appData"), "Electoral Abomination"));
// first of all: on KDE this may start the app over, before there is a window, so that KDE can blur behind it
const graphics = require("./graphics.cjs");
const kdeBlur = graphics.kdeBlur();
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { registerUpdater } = require("./updater.cjs");
const { rebrand } = require("./brand.cjs");

const WWW = path.resolve(
  app.isPackaged ? path.join(process.resourcesPath, "www") : path.join(__dirname, "..", "mobile", "www"),
);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".bin": "application/octet-stream",
  ".txt": "text/plain; charset=utf-8",
  ".ico": "image/x-icon",
};

function inside(root, file) {
  const rel = path.relative(root, file);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

// A fixed port, remembered if that one is taken. The page keeps its theme (and the rest of
// its settings) in localStorage, which is tied to the address. A fresh port every launch
// looked like a new site, so a theme other than the device's own was forgotten on quit.
const PORT_FILE = () => path.join(app.getPath("userData"), "listen-port");
function rememberedPort() {
  try {
    const n = Number(fs.readFileSync(PORT_FILE(), "utf8").trim());
    if (Number.isInteger(n) && n >= 1024 && n <= 65535) return n;
  } catch {
    /* first run */
  }
  return 47321;
}
function rememberPort(port) {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(PORT_FILE(), String(port));
  } catch {
    /* settings still last for this run */
  }
}
function listen(server, port, tries = 12) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener("error", onError);
      // the run before this one (before an update, say) may still be letting go of it: a new address would
      // look like a new site, with no settings and the intro again
      if (err && err.code === "EADDRINUSE" && port !== 0 && tries > 0) setTimeout(() => resolve(listen(server, port, tries - 1)), 250);
      else if (err && err.code === "EADDRINUSE" && port !== 0) resolve(listen(server, 0));
      else reject(err);
    };
    server.on("error", onError);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", onError);
      const got = server.address().port;
      rememberPort(got);
      resolve({ server, port: got });
    });
  });
}

function startServer() {
  const server = http.createServer((req, res) => {
    let file = path.resolve(WWW, "." + decodeURIComponent((req.url || "/").split("?")[0]));
    if (!inside(WWW, file)) {
      res.writeHead(403).end();
      return;
    }
    try {
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
      if (!inside(WWW, file) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404).end();
        return;
      }
    } catch {
      res.writeHead(404).end();
      return;
    }
    const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
    // a film is asked for in parts, so that it can start anywhere
    const part = type.startsWith("video/") && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    if (part) {
      const size = fs.statSync(file).size;
      const start = Number(part[1]);
      const end = part[2] ? Math.min(Number(part[2]), size - 1) : size - 1;
      if (start > end) {
        res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
        return;
      }
      res.writeHead(206, { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
      const film = fs.createReadStream(file, { start, end });
      res.on("close", () => film.destroy());
      film.pipe(res);
      return;
    }
    res.writeHead(200, { "Content-Type": type });
    fs.createReadStream(file).pipe(res);
  });
  return listen(server, rememberedPort());
}

let server;
let win = null;
// See-through windows (macOS and Linux): the window is made see-through once, when it is created,
// and never switched afterwards; switching vibrancy or the background colour on a live window leaves
// stale, patchy paint on macOS. Each theme's page paints its own opaque background, so only the
// see-through themes (which leave it clear) show the desktop. ELECTORAL_NO_TRANSPARENCY=1 turns it off.
// Linux has no system blur Electron can ask for, except KDE's: graphics.cjs says how, and when it can be had.
// Elsewhere (GNOME and the rest) the window stays opaque and the glass themes blur their own page, as in the
// browser, rather than showing an unblurred desktop.
const seeThrough = process.env.ELECTORAL_NO_TRANSPARENCY !== "1" && (process.platform === "darwin" || !!kdeBlur);
// speed: draw the page and its canvases on the GPU even where Chromium's list of graphics chips
// would leave it to the CPU (most of the maps' time goes on filling shapes), and copy tiles to the
// screen without an extra pass. ELECTORAL_SAFE_GPU=1 leaves Chromium's own choices.
if (process.env.ELECTORAL_SAFE_GPU !== "1" && graphics.step === 0 && !graphics.plain) {
  app.commandLine.appendSwitch("ignore-gpu-blocklist");
  app.commandLine.appendSwitch("enable-gpu-rasterization");
  // (not for a Wayland window: there it wants buffers that not every driver gives)
  if (kdeBlur !== "wayland") app.commandLine.appendSwitch("enable-zero-copy");
  app.commandLine.appendSwitch("canvas-oop-rasterization");
}
/** ask KWin to blur what is behind an X11 window (all of it) */
function askKdeBlur(w) {
  try {
    const h = w.getNativeWindowHandle();
    const id = h.length >= 8 ? Number(h.readBigUInt64LE(0)) : h.readUInt32LE(0);
    execFile(graphics.xprop, ["-id", String(id), "-f", "_KDE_NET_WM_BLUR_BEHIND_REGION", "32c", "-set", "_KDE_NET_WM_BLUR_BEHIND_REGION", "0"], () => {});
  } catch {
    /* no blur: the tint still reads */
  }
}

ipcMain.on("ea:min", () => win?.minimize());
ipcMain.on("ea:max", () => {
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});
ipcMain.on("ea:close", () => win?.close());
// The system's GTK 3 theme, for the GTK theme (Linux only): its name, and its gtk.css with the
// local @imports filled in. Themes kept inside a GResource are read with the gresource tool.
function runText(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 4000, maxBuffer: 8 * 1024 * 1024 }, (err, out) => resolve(err ? "" : String(out)));
  });
}
async function gtkTheme() {
  if (process.platform !== "linux") return null;
  const home = require("node:os").homedir();
  let name = (await runText("gsettings", ["get", "org.gnome.desktop.interface", "gtk-theme"])).trim().replace(/^'|'$/g, "");
  const scheme = (await runText("gsettings", ["get", "org.gnome.desktop.interface", "color-scheme"])).trim();
  let preferDark = scheme.includes("dark");
  if (!name) {
    try {
      const ini = fs.readFileSync(path.join(home, ".config/gtk-3.0/settings.ini"), "utf8");
      name = /^\s*gtk-theme-name\s*=\s*(.+)$/m.exec(ini)?.[1]?.trim() ?? "";
      if (/^\s*gtk-application-prefer-dark-theme\s*=\s*(1|true)/m.test(ini)) preferDark = true;
    } catch {
      /* no settings.ini */
    }
  }
  if (!name) name = "Adwaita";
  if (/-dark$/i.test(name)) preferDark = true;
  const dirs = [path.join(home, ".themes"), path.join(home, ".local/share/themes"), "/usr/local/share/themes", "/usr/share/themes"];
  for (const d of dirs) {
    const g = path.join(d, name, "gtk-3.0");
    const files = preferDark ? ["gtk-dark.css", "gtk.css"] : ["gtk.css"];
    for (const f of files) {
      const p = path.join(g, f);
      if (!fs.existsSync(p)) continue;
      const read = async (file, depth) => {
        if (depth > 6) return "";
        let text = "";
        try {
          text = fs.readFileSync(file, "utf8");
        } catch {
          return "";
        }
        for (const m of [...text.matchAll(/@import\s+(?:url\()?\s*["']?([^"')]+)["']?\s*\)?\s*;/g)]) {
          const target = m[1];
          let inner = "";
          if (target.startsWith("resource://")) {
            const res = path.join(g, "gtk.gresource");
            if (fs.existsSync(res)) inner = await runText("gresource", ["extract", res, target.replace("resource://", "")]);
          } else if (!/^(https?|file):/i.test(target)) {
            const full = path.resolve(path.dirname(file), target);
            if (full.startsWith(path.join(d, name))) inner = await read(full, depth + 1);
          }
          text = text.replace(m[0], inner);
        }
        return text;
      };
      const css = await read(p, 0);
      if (css.includes("@define-color")) return { name, css: css.slice(0, 4_000_000) };
    }
  }
  // GTK's own default lives inside the library, not in a theme folder
  if (/^adwaita/i.test(name)) return { name: "Adwaita", css: "", builtin: preferDark ? "adwaita-dark" : "adwaita" };
  return null;
}
ipcMain.handle("ea:gtkTheme", () => gtkTheme().catch(() => null));
ipcMain.handle("ea:maximized", () => !!win?.isMaximized());
ipcMain.handle("ea:focused", () => !!win?.isFocused());

// The page asks whether the window is see-through, and which kind of see-through it gets for a
// theme: "blur" on macOS (the window's vibrancy blurs what is behind it) and on KDE (KWin blurs it),
// "none" for opaque themes, on other Linux desktops (no system blur; the page blurs itself), on Windows (a frameless window can't show
// Acrylic or Mica reliably) and when see-through is off. Nothing on the window changes.
const OPAQUE = "#111111";
ipcMain.handle("ea:seeThrough", () => seeThrough);
// updates from GitHub releases (updater.cjs; the page asks and shows the prompt)
registerUpdater(ipcMain, () => win);
ipcMain.handle("ea:material", (_e, kind) => {
  if (!seeThrough || (kind !== "blur" && kind !== "mica")) return "none";
  return "blur";
});
// on KDE under Wayland the page says which part of the window is see-through (none, for most themes)
ipcMain.on("ea:blurBehind", (_e, list) => {
  if (kdeBlur !== "wayland" || !Array.isArray(list) || !graphics.blurBehind(list)) return;
  if (win && !win.isDestroyed()) win.webContents.invalidate(); // it goes out with a frame
});

// The window's icon: Windows' own style there; on Linux Breeze's on KDE and the other Qt desktops, Adwaita's on
// GNOME and the rest (tools/icons). macOS takes it from the app itself. With the Aero theme on, Windows 7's style.
let look = "";
ipcMain.on("ea:look", (_e, theme) => {
  const next = theme === "aero" ? "aero" : "";
  if (next === look) return;
  look = next;
  const icon = windowIcon();
  try {
    if (icon && win && !win.isDestroyed()) win.setIcon(icon);
  } catch {
    /* the picture is gone: the icon stays as it was */
  }
});
function windowIcon() {
  if (process.platform === "darwin") return undefined;
  if (process.platform === "win32") {
    if (look !== "aero") return path.join(__dirname, "build", "icon.ico");
    // (packaged, this one lies beside the .exe, where a shortcut can use it too)
    return app.isPackaged ? path.join(path.dirname(process.execPath), "Windows 7 icon.ico") : path.join(__dirname, "build", "aero.ico");
  }
  if (look === "aero") return path.join(__dirname, "build", "linux", "aero", "256x256.png");
  const qt = /kde|plasma|lxqt|deepin|dde|ukui|trinity/i.test(`${process.env.XDG_CURRENT_DESKTOP ?? ""}:${process.env.DESKTOP_SESSION ?? ""}`);
  return path.join(__dirname, "build", "linux", qt ? "breeze" : "adwaita", "256x256.png");
}

async function open() {
  rebrand();
  const started = await startServer();
  server = started.server;
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    // small enough for a quarter of a small screen: under Wayland a tiled window is never made smaller than this
    minWidth: 480,
    minHeight: 320,
    title: "elabs",
    icon: windowIcon(),
    frame: false,
    backgroundColor: seeThrough ? "#00000000" : OPAQUE,
    transparent: seeThrough && process.platform === "linux",
    ...(seeThrough && process.platform === "darwin" ? { vibrancy: "under-window", visualEffectState: "followWindow" } : {}),
    autoHideMenuBar: process.platform !== "darwin",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // the page's code is compiled once and kept (starts faster after the first run); no spell
      // checker going over every field
      v8CacheOptions: "bypassHeatCheck",
      spellcheck: false,
      // the intro starts with its sound the first time the app opens
      autoplayPolicy: "no-user-gesture-required",
    },
  });
  const tell = () => {
    if (win && !win.isDestroyed()) win.webContents.send("ea:maximized", win.isMaximized());
  };
  if (kdeBlur === "x11") {
    win.once("ready-to-show", () => askKdeBlur(win));
    win.webContents.once("did-finish-load", () => askKdeBlur(win));
  }
  win.on("maximize", tell);
  win.on("unmaximize", tell);
  const tellFocus = (v) => {
    if (win && !win.isDestroyed()) win.webContents.send("ea:focus", v);
  };
  win.on("focus", () => tellFocus(true));
  win.on("blur", () => tellFocus(false));
  win.webContents.setUserAgent(`${win.webContents.getUserAgent()} EAApp/410`);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url)) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });
  // closing the window (or the app) before the page is in is no error
  await win.loadURL(`http://127.0.0.1:${started.port}/`).catch((e) => console.error(`elabs: the page didn't load (${e.code ?? e.message}).`));
}

graphics.watch(() => {
  app.releaseSingleInstanceLock();
  server?.close();
});

// ── one copy, and the .elabs files it is asked to open ───────────────────────
// (a second copy would get another address, and so none of the settings)
let pending = "";
const elabsIn = (argv) => argv.slice(1).find((a) => !a.startsWith("-") && /\.elabs$/i.test(a)) || "";
function readScenario(file) {
  try {
    return fs.statSync(file).size < 64 * 1024 * 1024 ? fs.readFileSync(file) : null;
  } catch {
    return null;
  }
}
function openFile(file) {
  if (!file) return;
  if (!win || win.isDestroyed() || win.webContents.isLoading()) {
    pending = file;
    return;
  }
  const bytes = readScenario(file);
  if (bytes) win.webContents.send("ea:openFile", bytes);
}
ipcMain.handle("ea:takeFile", () => {
  const bytes = pending ? readScenario(pending) : null;
  pending = "";
  return bytes;
});
// macOS hands the file over as an event, which can come before the app is ready
app.on("open-file", (e, file) => {
  e.preventDefault();
  openFile(file);
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (_e, argv, cwd) => {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
    const file = elabsIn(argv);
    if (file) openFile(path.resolve(cwd, file));
  });
  const file = elabsIn(process.argv);
  if (file) pending = path.resolve(file);
  app.whenReady().then(open);
}
app.on("window-all-closed", () => {
  server?.close();
  app.quit();
});
