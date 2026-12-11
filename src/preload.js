const { contextBridge, ipcRenderer } = require("electron");

// The bridge of the app's own shell (shell.html). The chat page gets no preload.
contextBridge.exposeInMainWorld("canopy", {
  platform: process.platform,
  go: (page) => ipcRenderer.invoke("canopy:go", page),
  retry: () => ipcRenderer.invoke("canopy:retry"),
  open: (key) => ipcRenderer.invoke("canopy:open", key),
  localModels: () => ipcRenderer.invoke("canopy:local-models"),
  onState: (fn) => ipcRenderer.on("canopy:state", (_e, state) => fn(state)),
});
