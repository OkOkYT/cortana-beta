const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  shell,
  screen,
  nativeTheme,
  globalShortcut,
  Tray,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const auth = require('./account/auth');



try {
  const localConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.local.json'), 'utf8'));
  for (const [key, value] of Object.entries(localConfig)) {
    if (typeof value === 'string' && process.env[key] === undefined) process.env[key] = value;
  }
} catch (_) {
}

const assistant = require('./service/assistant');

const DEV_URL = process.env.CORTANA_DEV_URL ? process.env.CORTANA_DEV_URL.replace(/\/$/, '') : '';
const RENDERER_ROOT = !DEV_URL && fs.existsSync(path.join(__dirname, 'dist', 'index.html'))
  ? path.join(__dirname, 'dist')
  : __dirname;

function loadPage(win, ...parts) {
  if (DEV_URL) return win.loadURL(`${DEV_URL}/${parts.join('/')}`);
  return win.loadFile(path.join(RENDERER_ROOT, ...parts));
}

app.commandLine.appendSwitch(
  'disable-features',
  'WebAuthenticationUseNativeWinApi,WebAuthenticationConditionalUI'
);

let mainWindow;
let tray = null;

let quitting = false;


if (!app.requestSingleInstanceLock()) {
  app.exit(0);
}
app.on('second-instance', () => showMainWindow());

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}





const DWMWA_TRANSITIONS_FORCEDISABLED = 3;
let dwmSetWindowAttribute;

function disableWindowAnimations(win) {
  if (process.platform !== 'win32') return;
  try {
    if (!dwmSetWindowAttribute) {
      const koffi = require('koffi');
      dwmSetWindowAttribute = koffi
        .load('dwmapi.dll')
        .func('long __stdcall DwmSetWindowAttribute(intptr_t hwnd, uint32_t attr, _In_ int *value, uint32_t size)');
    }
    const handle = win.getNativeWindowHandle();
    const hwnd = handle.length >= 8 ? handle.readBigUInt64LE(0) : BigInt(handle.readUInt32LE(0));
    dwmSetWindowAttribute(hwnd, DWMWA_TRANSITIONS_FORCEDISABLED, [1], 4);
  } catch (err) {
    console.error('Could not turn off window animations:', err && err.message);
  }
}

const MF_STRING = 0x00000000;
const MF_SEPARATOR = 0x00000800;
const MF_DEFAULT = 0x00001000;
const TPM_RETURNCMD = 0x0100;
const TPM_NONOTIFY = 0x0080;
const TPM_RIGHTBUTTON = 0x0002;
const WM_NULL = 0x0000;

const TRAY_MENU_ITEMS = [
  { id: 1, label: 'Open Cortana', action: 'open', isDefault: true },
  { id: 2, label: 'Talk to Cortana', action: 'talk' },
  { id: 3, label: 'Settings', action: 'settings' },
  { id: 0, separator: true },
  { id: 4, label: 'Quit Cortana', action: 'quit' },
];

let user32MenuApi = null;

function getUser32MenuApi() {
  if (user32MenuApi || process.platform !== 'win32') return user32MenuApi;
  const koffi = require('koffi');
  const user32 = koffi.load('user32.dll');
  const POINT = koffi.struct('POINT', { x: 'long', y: 'long' });
  user32MenuApi = {
    createPopupMenu: user32.func('void *CreatePopupMenu()'),
    appendMenu: user32.func(
      'bool AppendMenuW(void *hMenu, uint32_t uFlags, uintptr_t uIDNewItem, str16 lpNewItem)'
    ),
    trackPopupMenu: user32.func(
      'int __stdcall TrackPopupMenuEx(void *hMenu, uint32_t uFlags, int x, int y, intptr_t hwnd, void *lptpm)'
    ),
    destroyMenu: user32.func('bool DestroyMenu(void *hMenu)'),
    setForegroundWindow: user32.func('bool __stdcall SetForegroundWindow(intptr_t hwnd)'),
    postMessage: user32.func(
      'bool __stdcall PostMessageW(intptr_t hwnd, uint32_t msg, uintptr_t wParam, intptr_t lParam)'
    ),
    getCursorPos: user32.func('bool __stdcall GetCursorPos(_Out_ POINT *pt)'),
    POINT,
  };
  return user32MenuApi;
}

function handleTrayAction(action) {
  switch (action) {
    case 'open':
      showMainWindow();
      break;
    case 'talk':
      showMainWindow();
      mainWindow?.webContents.send('talk-requested');
      break;
    case 'settings':
      showMainWindow();
      mainWindow?.webContents.send('open-settings');
      break;
    case 'quit':
      quitting = true;
      app.quit();
      break;
    default:
      break;
  }
}

function showTrayMenu() {
  const api = getUser32MenuApi();
  if (!api || !mainWindow || mainWindow.isDestroyed()) return;
  const menu = api.createPopupMenu();
  if (!menu) return;
  try {
    for (const item of TRAY_MENU_ITEMS) {
      if (item.separator) api.appendMenu(menu, MF_SEPARATOR, 0, null);
      else api.appendMenu(menu, MF_STRING | (item.isDefault ? MF_DEFAULT : 0), item.id, item.label);
    }
    const handle = mainWindow.getNativeWindowHandle();
    const hwnd = handle.length >= 8 ? handle.readBigUInt64LE(0) : BigInt(handle.readUInt32LE(0));
    const point = {};
    api.getCursorPos(point);
    api.setForegroundWindow(hwnd);
    const command = api.trackPopupMenu(
      menu,
      TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON,
      point.x,
      point.y,
      hwnd,
      null
    );
    api.postMessage(hwnd, WM_NULL, 0, 0);
    const item = TRAY_MENU_ITEMS.find((entry) => !entry.separator && entry.id === command);
    if (item) handleTrayAction(item.action);
  } finally {
    api.destroyMenu(menu);
  }
}




const VOICE_BAR_WIDTH = 200;
const VOICE_BAR_HEIGHT = 84;
const VOICE_BAR_BOTTOM_GAP = 12;
let voiceBarWindow = null;

function createVoiceBarWindow() {
  voiceBarWindow = new BrowserWindow({
    width: VOICE_BAR_WIDTH,
    height: VOICE_BAR_HEIGHT,
    useContentSize: true,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    roundedCorners: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false, 
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'voice-bar', 'voice-bar-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
    },
  });
  disableWindowAnimations(voiceBarWindow); 
  loadPage(voiceBarWindow, 'voice-bar', 'voice-bar.html');
  voiceBarWindow.on('closed', () => {
    voiceBarWindow = null;
  });
}

function isVoiceBarShowing() {
  return Boolean(voiceBarWindow && !voiceBarWindow.isDestroyed() && voiceBarWindow.isVisible());
}

function showVoiceBar() {
  if (!voiceBarWindow || voiceBarWindow.isDestroyed()) createVoiceBarWindow();
  const area = screen.getPrimaryDisplay().workArea;
  voiceBarWindow.setBounds({
    x: area.x + Math.round((area.width - VOICE_BAR_WIDTH) / 2),
    y: area.y + area.height - VOICE_BAR_HEIGHT - VOICE_BAR_BOTTOM_GAP,
    width: VOICE_BAR_WIDTH,
    height: VOICE_BAR_HEIGHT,
  });
  voiceBarWindow.showInactive();
  const start = () => voiceBarWindow?.webContents.send('voice-bar-start');
  if (voiceBarWindow.webContents.isLoading()) voiceBarWindow.webContents.once('did-finish-load', start);
  else start();
}

function hideVoiceBar() {
  if (!voiceBarWindow || voiceBarWindow.isDestroyed()) return;
  voiceBarWindow.webContents.send('voice-bar-stop');
  voiceBarWindow.hide();
}

ipcMain.on('voice-bar-close', () => hideVoiceBar());
ipcMain.on('voice-bar-settings', () => {
  hideVoiceBar();
  showMainWindow();
  mainWindow?.webContents.send('open-settings');
});
ipcMain.on('voice-bar-result', (_event, text) => {
  hideVoiceBar();
  const query = typeof text === 'string' ? text.trim().slice(0, 2000) : '';
  if (!query) return;
  showMainWindow();
  mainWindow?.webContents.send('voice-query', query);
});

function createTray() {
  tray = new Tray(path.join(__dirname, 'assets/cortana.ico'));
  tray.setToolTip('Cortana');
  tray.on('right-click', () => showTrayMenu());
  
  
  tray.on('click', () => {
    const wasInFront =
      mainWindow &&
      mainWindow.isVisible() &&
      !mainWindow.isMinimized() &&
      (mainWindow.isFocused() || Date.now() - lastWindowBlur < 400);
    if (wasInFront) mainWindow.hide();
    else showMainWindow();
  });
}

let lastWindowBlur = 0;

app.on('before-quit', () => {
  quitting = true;
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 480,
    height: 860,
    minWidth: 420,
    minHeight: 760,
    minimizable: true,
    maximizable: true,
    resizable: true,
    frame: false,
    icon: path.join(__dirname, 'assets/cortana.ico'),
    title: 'Cortana Beta',
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#000000' : '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
    },
  });

  loadPage(mainWindow, 'index.html');

  const ses = mainWindow.webContents.session;
  ses.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(permission === 'media');
  });
  ses.setPermissionCheckHandler((_contents, permission) => permission === 'media');

  mainWindow.once('ready-to-show', () => {
    const workArea = screen.getDisplayMatching(mainWindow.getBounds()).workArea;
    const { width, height } = mainWindow.getBounds();
    mainWindow.setPosition(workArea.x, workArea.y + workArea.height - height);
    mainWindow.show();
  });

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow?.webContents.send('window-maximized', mainWindow.isMaximized());
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window-maximized', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window-maximized', false);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    const key = (input.key || '').toLowerCase();
    const devToolsShortcut =
      key === 'f12' ||
      (input.control && input.shift && ['i', 'j', 'c'].includes(key)) ||
      (input.control && key === 'u');
    if (devToolsShortcut) event.preventDefault();
  });

  mainWindow.on('blur', () => {
    lastWindowBlur = Date.now();
  });

  
  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow.hide();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}


const TALK_SHORTCUT = 'Super+C';

function registerTalkShortcut() {
  try {
    const registered = globalShortcut.register(TALK_SHORTCUT, () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      showMainWindow();
      mainWindow.webContents.send('shortcut-activated');
    });
    if (!registered) console.error('Windows logo key + C is already used by another app.');
  } catch (err) {
    console.error('Could not register Windows logo key + C:', err && err.message);
  }
}

app.on('will-quit', () => globalShortcut.unregisterAll());



const WAKE_RESTART_DELAY_MS = 5000;
const WAKE_COOLDOWN_MS = 3000;
let wakeWordEnabled = false;
let wakeProcess = null;
let wakeRestartTimer = null;
let lastWake = 0;

function handleWakeLine(line) {
  if (line.startsWith('ERROR')) {
    console.error('Hey Cortana listener:', line.slice(6));
  } else if (line.startsWith('WAKE')) {
    if (Date.now() - lastWake < WAKE_COOLDOWN_MS || isVoiceBarShowing()) return;
    lastWake = Date.now();
    
    if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) {
      mainWindow.webContents.send('wake-word');
    } else {
      showVoiceBar();
    }
  }
}

function startWakeWord() {
  if (process.platform !== 'win32' || wakeProcess || !wakeWordEnabled || quitting) return;
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'wake-word.ps1')],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
  );
  wakeProcess = child;

  let pending = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    pending += chunk;
    let newline;
    while ((newline = pending.indexOf('\n')) >= 0) {
      handleWakeLine(pending.slice(0, newline).trim());
      pending = pending.slice(newline + 1);
    }
  });
  child.on('error', (err) => console.error('Could not start the Hey Cortana listener:', err && err.message));
  child.on('exit', () => {
    if (wakeProcess === child) wakeProcess = null;
    
    if (wakeWordEnabled && !quitting) {
      clearTimeout(wakeRestartTimer);
      wakeRestartTimer = setTimeout(startWakeWord, WAKE_RESTART_DELAY_MS);
    }
  });
}

function stopWakeWord() {
  clearTimeout(wakeRestartTimer);
  wakeRestartTimer = null;
  const child = wakeProcess;
  wakeProcess = null;
  if (child) child.kill();
}

ipcMain.on('set-wake-word', (_event, enabled) => {
  wakeWordEnabled = Boolean(enabled);
  if (wakeWordEnabled) startWakeWord();
  else stopWakeWord();
});

app.on('will-quit', () => {
  wakeWordEnabled = false;
  stopWakeWord();
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  app.setAppUserModelId('Microsoft.CortanaBeta');
  await auth.restore();
  createWindow();
  createTray();
  createVoiceBarWindow(); 
  registerTalkShortcut();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-app-version', () => app.getVersion());
ipcMain.handle('auth-spinner', () => {
  try {
    const data = fs.readFileSync(path.join(__dirname, 'assets/windows-spinner.gif'));
    return `data:image/gif;base64,${data.toString('base64')}`;
  } catch {
    return '';
  }
});
ipcMain.handle('open-privacy-statement', () =>
  shell.openExternal('https://privacy.microsoft.com/privacystatement')
);
ipcMain.handle('open-external', (_event, url) => {
  const allowed = new Set([
    'https://www.microsoft.com/en-us/useterms',
    'https://www.microsoft.com/en-us/servicesagreement',
  ]);
  if (typeof url === 'string' && allowed.has(url)) return shell.openExternal(url);
  return undefined;
});
ipcMain.on('window-minimize', () => mainWindow?.minimize());
ipcMain.on('window-maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on('window-close', () => mainWindow?.close());

ipcMain.handle('ms-sign-in', async () => {
  try {
    
    const windowHandle = mainWindow && !mainWindow.isDestroyed() ? mainWindow.getNativeWindowHandle() : undefined;
    return { account: await auth.signIn(windowHandle) };
  } catch (err) {
    if (err && err.code === 'AUTH_CANCELLED') return { cancelled: true };
    return { error: err && err.message ? err.message : String(err) };
  }
});
ipcMain.handle('ms-sign-out', async () => {
  assistant.resetConversation();
  return auth.signOut();
});
ipcMain.handle('ms-account', () => auth.getAccount());
ipcMain.handle('ms-configured', () => auth.isConfigured());
ipcMain.handle('is-signed-in', () => Boolean(auth.getAccount()));

