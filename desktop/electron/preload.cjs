const { contextBridge, ipcRenderer } = require('electron');

const subscribe = (channel, callback) => {
  const listener = (_event, ...args) => callback(...args);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('lumen', {
  platform: process.platform,
  openPdf: () => ipcRenderer.invoke('open-pdf'),
  readPath: (p) => ipcRenderer.invoke('read-path', p),
  saveFile: (name, data) => ipcRenderer.invoke('save-file', name, data),
  writePath: (p, data) => ipcRenderer.invoke('write-path', p, data),
  saveDownload: (name, data) => ipcRenderer.invoke('save-download', name, data),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  autoStart: {
    get: () => ipcRenderer.invoke('auto-start-get'),
    set: (value) => ipcRenderer.invoke('auto-start-set', value),
  },
  printers: () => ipcRenderer.invoke('list-printers'),
  printJob: (job) => ipcRenderer.invoke('print-job', job),
  onOpenPath: (cb) => subscribe('open-path', cb),
  onSaveAndClose: (cb) => subscribe('save-and-close', cb),
  closeAfterSave: () => ipcRenderer.send('close-after-save'),
  defaultApp: {
    status: () => ipcRenderer.invoke('default-status'),
    register: () => ipcRenderer.invoke('default-register'),
    dismiss: () => ipcRenderer.invoke('default-dismiss'),
  },
  updater: {
    status: () => ipcRenderer.invoke('updater-status'),
    check: () => ipcRenderer.invoke('updater-check'),
    download: () => ipcRenderer.invoke('updater-download'),
    install: () => ipcRenderer.invoke('updater-install'),
    onStatus: (cb) => subscribe('updater-status', cb),
  },
});
