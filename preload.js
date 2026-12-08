const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  openPrivacyStatement: () => ipcRenderer.invoke('open-privacy-statement'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  minimizeWindow: () => ipcRenderer.send('window-minimize'),
  maximizeWindow: () => ipcRenderer.send('window-maximize'),
  onWindowMaximized: (callback) => {
    ipcRenderer.on('window-maximized', (_event, maximized) => callback(Boolean(maximized)));
  },
  closeWindow: () => ipcRenderer.send('window-close'),
  onShortcutActivated: (callback) => {
    ipcRenderer.on('shortcut-activated', () => callback());
  },
  onTalkRequested: (callback) => {
    ipcRenderer.on('talk-requested', () => callback());
  },
  onOpenSettings: (callback) => {
    ipcRenderer.on('open-settings', () => callback());
  },
  setWakeWord: (enabled) => ipcRenderer.send('set-wake-word', Boolean(enabled)),
  onVoiceQuery: (callback) => {
    ipcRenderer.on('voice-query', (_event, text) => callback(text));
  },
  onWakeWord: (callback) => {
    ipcRenderer.on('wake-word', () => callback());
  },
  msSignIn: () => ipcRenderer.invoke('ms-sign-in'),
  msSignOut: () => ipcRenderer.invoke('ms-sign-out'),
  getMsAccount: () => ipcRenderer.invoke('ms-account'),
  isMsConfigured: () => ipcRenderer.invoke('ms-configured'),
  isSignedIn: () => ipcRenderer.invoke('is-signed-in'),
  signIn: () => ipcRenderer.invoke('ms-sign-in'),
  signOut: () => ipcRenderer.invoke('ms-sign-out'),
  getSignedInAccount: () => ipcRenderer.invoke('ms-account'),
  assistMessage: (text) => ipcRenderer.invoke('assist-message', text),
  sendEmail: (message) => ipcRenderer.invoke('send-email', message),
  transcribeAudio: (data, mimeType) => ipcRenderer.invoke('transcribe-audio', { data, mimeType }),
});
