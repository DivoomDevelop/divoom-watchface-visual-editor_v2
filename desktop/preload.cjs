const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopClipboard", {
  writeText: (text) => ipcRenderer.invoke("desktop-clipboard:write-text", text)
});

contextBridge.exposeInMainWorld("desktopUpdates", {
  getState: () => ipcRenderer.invoke("desktop-update:get-state"),
  check: () => ipcRenderer.invoke("desktop-update:check"),
  apply: () => ipcRenderer.invoke("desktop-update:apply"),
  install: () => ipcRenderer.invoke("desktop-update:install"),
  onState: (listener) => {
    ipcRenderer.on("desktop-update:state", (_event, state) => listener(state));
  }
});
