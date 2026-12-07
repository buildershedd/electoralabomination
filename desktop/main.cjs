// Desktop window for the offline site. The site is the same build the Android
// app carries (mobile/www). It is served on 127.0.0.1 because Chromium will
// not fetch() the map files from file://. The " EAApp/" user agent is what
// the page looks for to load the bundled fonts instead of Google Fonts.
const { app, BrowserWindow, shell, ipcMain } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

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
  ".bin": "application/octet-stream",
  ".txt": "text/plain; charset=utf-8",
  ".ico": "image/x-icon",
};

function inside(root, file) {
  const rel = path.relative(root, file);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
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
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

let server;
let win = null;

ipcMain.on("ea:min", () => win?.minimize());
ipcMain.on("ea:max", () => {
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});
ipcMain.on("ea:close", () => win?.close());
ipcMain.handle("ea:maximized", () => !!win?.isMaximized());
ipcMain.handle("ea:focused", () => !!win?.isFocused());

async function open() {
  const started = await startServer();
  server = started.server;
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 800,
    minHeight: 600,
    title: "Electoral Abomination",
    icon: path.join(__dirname, "build", "icon.png"),
    frame: false,
    backgroundColor: "#111111",
    autoHideMenuBar: process.platform !== "darwin",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  const tell = () => {
    if (win && !win.isDestroyed()) win.webContents.send("ea:maximized", win.isMaximized());
  };
  win.on("maximize", tell);
  win.on("unmaximize", tell);
  const tellFocus = (v) => {
    if (win && !win.isDestroyed()) win.webContents.send("ea:focus", v);
  };
  win.on("focus", () => tellFocus(true));
  win.on("blur", () => tellFocus(false));
  win.webContents.setUserAgent(`${win.webContents.getUserAgent()} EAApp/3.2.2`);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url)) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });
  await win.loadURL(`http://127.0.0.1:${started.port}/`);
}

app.whenReady().then(open);
app.on("window-all-closed", () => {
  server?.close();
  app.quit();
});
