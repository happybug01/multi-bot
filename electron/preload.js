const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  loadConfig: () => ipcRenderer.invoke('config:load'),
  saveConfig: (cfg) => ipcRenderer.invoke('config:save', cfg),
  startBot: () => ipcRenderer.invoke('bot:start'),
  stopBot: () => ipcRenderer.invoke('bot:stop'),
  getStatus: () => ipcRenderer.invoke('bot:status'),
  runDoctor: () => ipcRenderer.invoke('doctor:run'),
  checkUpdates: () => ipcRenderer.invoke('updates:check'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  onLog: (cb) => ipcRenderer.on('bot:log', (_e, line) => cb(line)),
  onQr: (cb) => ipcRenderer.on('bot:qr', (_e, dataUrl) => cb(dataUrl)),
  onStatus: (cb) => ipcRenderer.on('bot:status', (_e, s) => cb(s)),
  onUpdate: (cb) => ipcRenderer.on('update:status', (_e, s) => cb(s))
});
