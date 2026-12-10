const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sibaCanopy", {
  retry: () => ipcRenderer.invoke("canopy:retry"),
  getLocalModels: () => ipcRenderer.invoke("canopy:local-models"),
  platform: process.platform,
});
