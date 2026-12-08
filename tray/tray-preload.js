const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('trayMenu', {
  select: (action) => ipcRenderer.send('tray-menu-select', action),
  close: () => ipcRenderer.send('tray-menu-close'),
  onShown: (callback) => {
    ipcRenderer.on('tray-menu-shown', () => callback());
  },
});
