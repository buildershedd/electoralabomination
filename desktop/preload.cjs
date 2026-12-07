// The page is sandboxed. It asks the window to minimize, maximize, or close through this bridge.
const { contextBridge, ipcRenderer } = require("electron");

let onMax = () => {};
ipcRenderer.on("ea:maximized", (_e, v) => onMax(!!v));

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
  setOnMaximized(fn) {
    onMax = typeof fn === "function" ? fn : () => {};
  },
});
