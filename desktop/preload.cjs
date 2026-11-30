const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('roughDesktop', Object.freeze({ saveServerUrl: value => ipcRenderer.invoke('rough:save-server', value) }));
