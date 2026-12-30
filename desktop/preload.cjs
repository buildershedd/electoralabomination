// The page is sandboxed. It asks the window to minimize, maximize, or close through this bridge.
const { contextBridge, ipcRenderer } = require("electron");

let onMax = () => {};
let onFocus = () => {};
let onUpdate = () => {};
let onFile = () => {};
ipcRenderer.on("ea:openFile", (_e, bytes) => onFile(bytes));
ipcRenderer.on("ea:updateProgress", (_e, v) => onUpdate(Number(v) || 0));
ipcRenderer.on("ea:maximized", (_e, v) => onMax(!!v));
ipcRenderer.on("ea:focus", (_e, v) => onFocus(!!v));

contextBridge.exposeInMainWorld("eaWindow", {
  minimize() {
    ipcRenderer.send("ea:min");
  },
  toggleMax() {
    ipcRenderer.send("ea:max");
  },
  close() {
    ipcRenderer.send("ea:close");
  },
  maximized() {
    return ipcRenderer.invoke("ea:maximized");
  },
  focused() {
    return ipcRenderer.invoke("ea:focused");
  },
  setOnMaximized(fn) {
    onMax = typeof fn === "function" ? fn : () => {};
  },
  /** This app's version and platform, for the update check. */
  appInfo() {
    return ipcRenderer.invoke("ea:appInfo");
  },
  /** Download and install a release file; resolves "ok" (the app restarts), "manual" or "error: …". */
  update(url, name) {
    return ipcRenderer.invoke("ea:update", String(url), String(name));
  },
  setOnUpdateProgress(fn) {
    onUpdate = typeof fn === "function" ? fn : () => {};
  },
  /** Whether the window was made see-through (macOS, Linux). */
  seeThrough() { return ipcRenderer.invoke("ea:seeThrough"); },
  /** Which see-through a theme gets ("blur", "clear" or "none"); the window itself never changes. */
  material(kind) {
    return ipcRenderer.invoke("ea:material", String(kind));
  },
  /** The see-through part of the window, for KDE's blur: [width, height, x, y, w, h, …] in the page's pixels, [] for none. */
  blurBehind(list) {
    ipcRenderer.send("ea:blurBehind", Array.from(list, Number));
  },
  /** The theme now on: the window's icon follows Aero (Windows and Linux). */
  look(theme) {
    ipcRenderer.send("ea:look", String(theme));
  },
  /** Hear about .elabs files the system asks the app to open (their bytes), the one it started with first. */
  onOpenFile(fn) {
    onFile = typeof fn === "function" ? fn : () => {};
    void ipcRenderer.invoke("ea:takeFile").then((bytes) => bytes && onFile(bytes));
  },
  setOnFocus(fn) {
    onFocus = typeof fn === "function" ? fn : () => {};
  },
});

// the system's GTK 3 theme, for the GTK theme (Linux; null elsewhere or when none is found)
contextBridge.exposeInMainWorld("eaDesktop", {
  gtkTheme() {
    return ipcRenderer.invoke("ea:gtkTheme");
  },
});
