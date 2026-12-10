"use strict";

const { contextBridge, ipcRenderer, webUtils } = require("electron");

function subscribe(channel, callback) {
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld("motion", {
  info: () => ipcRenderer.invoke("app:info"),
  probe: (force) => ipcRenderer.invoke("engine:probe", force),
  generate: (job) => ipcRenderer.invoke("engine:generate", job),
  cancel: () => ipcRenderer.invoke("engine:cancel"),
  onJobEvent: (cb) => subscribe("job:event", cb),
  mediaUrl: (file) => ipcRenderer.invoke("media:url", file),
  pick: (kind) => ipcRenderer.invoke("dialog:pick", kind),
  outputs: () => ipcRenderer.invoke("outputs:list"),
  deleteOutput: (file) => ipcRenderer.invoke("outputs:delete", file),
  exportOutput: (file) => ipcRenderer.invoke("outputs:export", file),
  reveal: (file) => ipcRenderer.invoke("shell:show", file),
  open: (target) => ipcRenderer.invoke("shell:open", target),
  settings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (patch) => ipcRenderer.invoke("settings:set", patch),
  logs: (lines) => ipcRenderer.invoke("logs:tail", lines),
  setupStatus: () => ipcRenderer.invoke("setup:status"),
  startSetup: () => ipcRenderer.invoke("setup:start"),
  cancelSetup: () => ipcRenderer.invoke("setup:cancel"),
  onSetupEvent: (cb) => subscribe("setup:event", cb),
  filePath: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return "";
    }
  },
  platform: process.platform,
  versions: { electron: process.versions.electron, chrome: process.versions.chrome },
});
