const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlay', {
  onState: cb => ipcRenderer.on('state', (_e, s) => cb(s)),
  ready: () => ipcRenderer.send('overlay-ready'),
  setLayout: patch => ipcRenderer.send('overlay-layout', patch),   // mode édition : positions / tailles
  editDone: () => ipcRenderer.send('overlay-edit-done')
});
