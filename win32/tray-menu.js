const MF_STRING = 0x00000000;
const MF_SEPARATOR = 0x00000800;
const MF_DEFAULT = 0x00001000;
const TPM_RETURNCMD = 0x0100;
const TPM_NONOTIFY = 0x0080;
const TPM_RIGHTBUTTON = 0x0002;
const WM_NULL = 0x0000;

const MENU_ITEMS = [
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

function showTrayMenu(ownerWindow, onSelect) {
  const api = getUser32MenuApi();
  if (!api || !ownerWindow || ownerWindow.isDestroyed()) return;
  const menu = api.createPopupMenu();
  if (!menu) return;
  try {
    for (const item of MENU_ITEMS) {
      if (item.separator) api.appendMenu(menu, MF_SEPARATOR, 0, null);
      else api.appendMenu(menu, MF_STRING | (item.isDefault ? MF_DEFAULT : 0), item.id, item.label);
    }
    const handle = ownerWindow.getNativeWindowHandle();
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
    const item = MENU_ITEMS.find((entry) => !entry.separator && entry.id === command);
    if (item) onSelect(item.action);
  } finally {
    api.destroyMenu(menu);
  }
}

module.exports = { showTrayMenu };
