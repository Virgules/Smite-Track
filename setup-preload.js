const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('setup', {
  onProfiles: cb => ipcRenderer.on('profiles', (_e, p) => cb(p)),
  onStatus: cb => ipcRenderer.on('status', (_e, s) => cb(s)),
  onHotkeyResult: cb => ipcRenderer.on('hotkey-result', (_e, r) => cb(r)),
  ready: () => ipcRenderer.send('setup-ready'),
  addProfile: p => ipcRenderer.send('profile-add', p),
  selectProfile: id => ipcRenderer.send('profile-select', id),
  removeProfile: id => ipcRenderer.send('profile-remove', id),
  openSource: () => ipcRenderer.send('open-source'),
  setAccent: c => ipcRenderer.send('set-accent', c),
  setSetting: (key, value) => ipcRenderer.send('set-setting', { key, value }),
  setHotkey: (action, acc) => ipcRenderer.send('set-hotkey', { action, acc }),
  hotkeyCapture: on => ipcRenderer.send('hotkey-capture', !!on),
  calibrate: () => ipcRenderer.send('calibrate'),
  action: a => ipcRenderer.send('about-action', a),
  minimize: () => ipcRenderer.send('setup-minimize'),
  maximize: () => ipcRenderer.send('setup-maximize'),
  fullscreen: () => ipcRenderer.send('setup-fullscreen'),
  close: () => ipcRenderer.send('setup-close')
});
