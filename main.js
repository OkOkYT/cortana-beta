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



const localSettings = {};
for (const configFile of [
  path.join(__dirname, 'config.local.json'),
  path.join(app.getPath('userData'), 'config.local.json'),
]) {
  try {
    Object.assign(localSettings, JSON.parse(fs.readFileSync(configFile, 'utf8')));
  } catch (_) {
  }
}
for (const [key, value] of Object.entries(localSettings)) {
  if (typeof value === 'string' && process.env[key] === undefined) process.env[key] = value;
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





const { disableWindowAnimations } = require('./win32/window');
const { showTrayMenu } = require('./win32/tray-menu');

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
  tray.on('right-click', () => showTrayMenu(mainWindow, handleTrayAction));
  
  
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

