const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('voiceBar', {
  transcribe: (data, mimeType) => ipcRenderer.invoke('transcribe-audio', { data, mimeType }),
  submit: (text) => ipcRenderer.send('voice-bar-result', text),
  close: () => ipcRenderer.send('voice-bar-close'),
  openSettings: () => ipcRenderer.send('voice-bar-settings'),
  onStart: (callback) => {
    ipcRenderer.on('voice-bar-start', () => callback());
  },
  onStop: (callback) => {
    ipcRenderer.on('voice-bar-stop', () => callback());
  },
});
