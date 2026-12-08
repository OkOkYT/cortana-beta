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

module.exports = { disableWindowAnimations };
