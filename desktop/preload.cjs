// The page is sandboxed. It asks the window to minimize, maximize, or close through this bridge.
const { contextBridge, ipcRenderer } = require("electron");

let onMax = () => {};
let onFocus = () => {};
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
  /** Ask for a system material behind the page: "blur", "mica" or "none". Resolves to the kind applied. */
  material(kind) {
    return ipcRenderer.invoke("ea:material", String(kind));
  },
  setOnFocus(fn) {
    onFocus = typeof fn === "function" ? fn : () => {};
  },
});
