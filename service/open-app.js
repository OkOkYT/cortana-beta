
const { app, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const OPEN_TIMEOUT_MS = 8000;

function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message || 'Request timed out')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

function findExecutable(name, candidates) {
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  try {
    const output = execFileSync('where.exe', [name], {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const found = output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (found) return found;
  } catch (_) {
  }
  return '';
}

function officeCandidates(name) {
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const localAppData = process.env.LOCALAPPDATA || '';
  const roots = [programFiles, programFilesX86].filter(Boolean);
  const versions = ['Office16', 'Office15'];
  const list = [];
  for (const root of roots) {
    for (const version of versions) {
      list.push(path.join(root, 'Microsoft Office', 'root', version, name));
      list.push(path.join(root, 'Microsoft Office', version, name));
    }
  }
  if (localAppData) {
    list.push(path.join(localAppData, 'Microsoft', 'Office', 'root', 'Office16', name));
  }
  return list;
}

function launchExe(exe) {
  const child = spawn(exe, [], { detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
}

const APP_TARGETS = [
  { re: /\bpowerpoint\b|\bppt\b/, exe: 'POWERPNT.EXE', label: 'PowerPoint', office: true, glyph: '\uE8A5' },
  { re: /\bword\b/, exe: 'WINWORD.EXE', label: 'Word', office: true, glyph: '\uE8A4' },
  { re: /\bexcel\b/, exe: 'EXCEL.EXE', label: 'Excel', office: true, glyph: '\uE8A6' },
  { re: /\boutlook\b/, exe: 'OUTLOOK.EXE', label: 'Outlook', office: true, glyph: '\uE8A7' },
  { re: /\bonenote\b/, exe: 'ONENOTE.EXE', label: 'OneNote', office: true, glyph: '\uE8A8' },
  { re: /\bnotepad\b/, exe: 'notepad.exe', label: 'Notepad', glyph: '\uE70F' },
  { re: /\bcalculator\b|\bcalc\b/, exe: 'calc.exe', label: 'Calculator', glyph: '\uE8EF' },
  { re: /\bpaint\b/, exe: 'mspaint.exe', label: 'Paint', glyph: '\uE790' },
  { re: /\btask manager\b/, exe: 'taskmgr.exe', label: 'Task Manager', glyph: '\uE9D9' },
  { re: /\bcommand prompt\b|\bcmd\b/, exe: 'cmd.exe', label: 'Command Prompt', glyph: '\uE756' },
  { re: /\bfile explorer\b|\bexplorer\b|\bfiles\b/, exe: 'explorer.exe', label: 'File Explorer', glyph: '\uE8B7' },
  { re: /\bedge\b|\bbrowser\b/, url: 'https://www.google.com', label: 'the browser', glyph: '\uE774' },
  { re: /\bchrome\b/, exe: 'chrome.exe', label: 'Chrome', glyph: '\uE774' },
  {
    re: /\bsettings\b/,
    uri: 'ms-settings:',
    label: 'Settings',
    glyph: '\uE713',
    iconExe: path.join(process.env.windir || 'C:\\Windows', 'ImmersiveControlPanel', 'SystemSettings.exe'),
  },
  { re: /\bstore\b/, uri: 'ms-windows-store:', label: 'Microsoft Store', glyph: '\uE719' },
  { re: /\bcamera\b/, uri: 'microsoft.windows.camera:', label: 'Camera', glyph: '\uE722' },
  { re: /\bphotos\b/, uri: 'ms-photos:', label: 'Photos', glyph: '\uE91B' },
];

async function openUri(uri) {
  try {
    await withTimeout(shell.openExternal(uri), OPEN_TIMEOUT_MS, 'Opening the item timed out');
    return true;
  } catch (_) {
  }
  try {
    const child = spawn('explorer.exe', [uri], { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch (_) {
    return false;
  }
}

async function fileIconDataUrl(exe) {
  if (!exe) return '';
  try {
    const image = await app.getFileIcon(exe, { size: 'normal' });
    return image && !image.isEmpty() ? image.toDataURL() : '';
  } catch (_) {
    return '';
  }
}

function faviconUrl(url) {
  try {
    const host = new URL(url).hostname;
    return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` : '';
  } catch (_) {
    return '';
  }
}

async function openApp(raw) {
  const target = raw
    .toLowerCase()
    .replace(/[.!?]+$/g, '')
    .replace(/\b(?:the|a|an|my|microsoft|app|application)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!target) return null;

  if (/^(?:https?:\/\/|www\.)/.test(target)) {
    const url = target.startsWith('http') ? target : `https://${target}`;
    const icon = faviconUrl(url) || '\uE774';
    return { ok: await openUri(url), label: 'the link in your browser', icon };
  }
  if (/^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/.test(target)) {
    const url = `https://${target}`;
    const icon = faviconUrl(url) || '\uE774';
    return { ok: await openUri(url), label: 'the link in your browser', icon };
  }

  const appTarget = APP_TARGETS.find((entry) => entry.re.test(target));
  if (!appTarget) return null;
  if (appTarget.url) {
    return {
      ok: await openUri(appTarget.url),
      label: appTarget.label,
      icon: faviconUrl(appTarget.url) || appTarget.glyph,
    };
  }
  if (appTarget.uri) {
    const icon = (await fileIconDataUrl(appTarget.iconExe)) || appTarget.glyph;
    return { ok: await openUri(appTarget.uri), label: appTarget.label, icon };
  }
  const exe = appTarget.office
    ? findExecutable(appTarget.exe, officeCandidates(appTarget.exe))
    : findExecutable(appTarget.exe, []);
  if (!exe) return { ok: false, label: appTarget.label, icon: appTarget.glyph };
  launchExe(exe);
  return { ok: true, label: appTarget.label, icon: (await fileIconDataUrl(exe)) || appTarget.glyph };
}


module.exports = { openApp };
