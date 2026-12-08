const privacyLink = document.getElementById('privacy-link');
const minimizeButtons = document.querySelectorAll('.win-btn.minimize');
const maximizeButtons = document.querySelectorAll('.win-btn.maximize');
const closeButtons = document.querySelectorAll('.win-btn.close');
const signInButton = document.querySelector('.sign-in');
const signInLabel = signInButton.querySelector('.sign-in-label');
const authStatus = document.getElementById('auth-status');

const moreRoot = document.querySelector('.more-root');
const moreButton = document.getElementById('more-button');
const moreMenu = document.getElementById('more-menu');
let moreMenuItems = moreMenu ? Array.from(moreMenu.querySelectorAll('.more-menu-item')) : [];
const menuSignIn = document.getElementById('menu-sign-in');
const menuSignOut = document.getElementById('menu-sign-out');
const menuAbout = document.getElementById('menu-about');
const menuSettings = document.getElementById('menu-settings');
const settingsScreen = document.getElementById('settings-screen');
const shortcutModeInputs = document.querySelectorAll('input[name="shortcut-mode"]');

const errorFlyout = document.getElementById('error-flyout');
const errorFlyoutMessage = document.getElementById('error-flyout-message');
const errorFlyoutClose = document.getElementById('error-flyout-close');
const errorFlyoutOk = document.getElementById('error-flyout-ok');

const signOutDialog = document.getElementById('signout-dialog');
const signOutConfirm = document.getElementById('signout-confirm');
const signOutCancel = document.getElementById('signout-cancel');

const privacyScreen = document.getElementById('privacy-screen');
const privacyClose = document.getElementById('privacy-close');
const privacyLearn = document.getElementById('privacy-learn');
const privacyAccept = document.getElementById('privacy-accept');
const privacyDecline = document.getElementById('privacy-decline');

const chatScreen = document.getElementById('chat-screen');
const aboutScreen = document.getElementById('about-screen');const titlebarBack = document.getElementById('titlebar-back');
const appWindow = document.querySelector('.window');
const aboutVersion = document.getElementById('about-version');
const aboutLicense = document.getElementById('about-license');
const aboutPrivacy = document.getElementById('about-privacy');
const aboutServices = document.getElementById('about-services');

let account = null;
let startupSignedIn = false;
let previousFocus = null;
let flyoutClosing = false;
let moreMenuAnimation = null;
let moreMenuClosing = false;

function showErrorFlyout(message) {
  if (!errorFlyout) return;
  errorFlyoutMessage.textContent = message;
  if (!errorFlyout.open) errorFlyout.showModal();
  flyoutClosing = false;

  previousFocus = document.activeElement;
  errorFlyoutOk?.focus();
  document.addEventListener('mousedown', onDocumentMouseDown, true);
  document.addEventListener('keydown', onFlyoutKeyDown, true);
}

function hideErrorFlyout() {
  if (!errorFlyout || !errorFlyout.open || flyoutClosing) return;
  flyoutClosing = true;
  document.removeEventListener('mousedown', onDocumentMouseDown, true);
  document.removeEventListener('keydown', onFlyoutKeyDown, true);
  errorFlyout.close();
  flyoutClosing = false;
  if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
}

function onDocumentMouseDown(event) {
  if (!errorFlyout.contains(event.target)) hideErrorFlyout();
}

function onFlyoutKeyDown(event) {
  if (event.key === 'Escape') {
    event.preventDefault();
    hideErrorFlyout();
  }
}

errorFlyoutClose?.addEventListener('click', hideErrorFlyout);
errorFlyoutOk?.addEventListener('click', hideErrorFlyout);
errorFlyout?.addEventListener('cancel', (event) => {
  event.preventDefault();
  hideErrorFlyout();
});

function showSignOutDialog() {
  if (!signOutDialog || signOutDialog.open) return;
  if (!(Boolean(account) || startupSignedIn)) return;
  if (errorFlyout && errorFlyout.open) hideErrorFlyout();
  signOutDialog.showModal();
  signOutCancel?.focus();
}

function hideSignOutDialog() {
  if (signOutDialog && signOutDialog.open) signOutDialog.close();
}

signOutCancel?.addEventListener('click', hideSignOutDialog);
signOutConfirm?.addEventListener('click', async () => {
  hideSignOutDialog();
  startupSignedIn = false;
  try {
    if (window.electronAPI) await window.electronAPI.signOut();
  } catch (_) {}
  await refreshAccount();
});
signOutDialog?.addEventListener('cancel', (event) => {
  event.preventDefault();
  hideSignOutDialog();
});

function showMoreMenu() {
  if (!moreMenu || !moreMenu.hidden || moreMenuClosing) return;
  moreMenuItems = Array.from(moreMenu.querySelectorAll('.more-menu-item')).filter(
    (item) => !item.hidden
  );
  moreMenu.hidden = false;
  moreButton?.setAttribute('aria-expanded', 'true');
  moreMenuClosing = false;

  if (moreMenuAnimation) {
    moreMenuAnimation.cancel();
    moreMenuAnimation = null;
  }

  document.addEventListener('mousedown', onMoreMenuMouseDown, true);
  document.addEventListener('keydown', onMoreMenuKeyDown, true);
  moreMenuItems[0]?.focus();
}

function hideMoreMenu({ restoreFocus = false } = {}) {
  if (!moreMenu || moreMenu.hidden || moreMenuClosing) return;
  moreButton?.setAttribute('aria-expanded', 'false');
  document.removeEventListener('mousedown', onMoreMenuMouseDown, true);
  document.removeEventListener('keydown', onMoreMenuKeyDown, true);

  if (moreMenuAnimation) {
    moreMenuAnimation.cancel();
    moreMenuAnimation = null;
  }

  moreMenu.hidden = true;
  moreMenuClosing = false;
  if (restoreFocus) moreButton?.focus();
}

function onMoreMenuMouseDown(event) {
  if (!moreRoot?.contains(event.target)) hideMoreMenu();
}

function onMoreMenuKeyDown(event) {
  if (event.key === 'Escape') {
    event.preventDefault();
    hideMoreMenu({ restoreFocus: true });
    return;
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const current = moreMenuItems.indexOf(document.activeElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = (current + step + moreMenuItems.length) % moreMenuItems.length;
    moreMenuItems[next]?.focus();
    return;
  }
  if (event.key === 'Tab') hideMoreMenu();
}

function showPrivacyScreen() {
  if (!privacyScreen) return;
  privacyScreen.hidden = false;
  appWindow?.classList.add('privacy-open');
  privacyAccept?.focus();
}

function hidePrivacyScreen() {
  if (!privacyScreen) return;
  privacyScreen.hidden = true;
  appWindow?.classList.remove('privacy-open');
}

async function showAboutScreen() {
  if (!aboutScreen) return;
  aboutScreen.hidden = false;
  appWindow?.classList.add('about-open');
  if (aboutVersion && window.electronAPI) {
    try {
      const version = await window.electronAPI.getAppVersion();
      if (version) aboutVersion.textContent = version;
    } catch (_) {}
  }
  titlebarBack?.focus();
}

function hideAboutScreen() {
  if (!aboutScreen) return;
  aboutScreen.hidden = true;
  appWindow?.classList.remove('about-open');
  moreButton?.focus();
}


const SHORTCUT_MODE_KEY = 'cortana-shortcut-mode';

function getShortcutMode() {
  try {
    return localStorage.getItem(SHORTCUT_MODE_KEY) === 'type' ? 'type' : 'talk';
  } catch (_) {
    return 'talk';
  }
}

function showSettingsScreen() {
  if (!settingsScreen) return;
  const mode = getShortcutMode();
  shortcutModeInputs.forEach((input) => {
    input.checked = input.value === mode;
  });
  renderWakeWordToggle();
  settingsScreen.hidden = false;
  appWindow?.classList.add('settings-open');
  titlebarBack?.focus();
}

function hideSettingsScreen({ restoreFocus = true } = {}) {
  if (!settingsScreen || settingsScreen.hidden) return;
  settingsScreen.hidden = true;
  appWindow?.classList.remove('settings-open');
  if (restoreFocus) moreButton?.focus();
}

shortcutModeInputs.forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    try {
      localStorage.setItem(SHORTCUT_MODE_KEY, input.value);
    } catch (_) {}
  });
});



const WAKE_WORD_KEY = 'cortana-wake-word';
const wakeWordToggle = document.getElementById('wake-word-toggle');
const wakeWordState = document.getElementById('wake-word-state');

function isWakeWordOn() {
  try {
    return localStorage.getItem(WAKE_WORD_KEY) === 'on';
  } catch (_) {
    return false;
  }
}

function renderWakeWordToggle() {
  const on = isWakeWordOn();
  if (wakeWordToggle) wakeWordToggle.checked = on;
  if (wakeWordState) wakeWordState.textContent = on ? 'On' : 'Off';
}

wakeWordToggle?.addEventListener('change', () => {
  const on = wakeWordToggle.checked;
  try {
    localStorage.setItem(WAKE_WORD_KEY, on ? 'on' : 'off');
  } catch (_) {}
  renderWakeWordToggle();
  window.electronAPI?.setWakeWord?.(on);
});

renderWakeWordToggle();
window.electronAPI?.setWakeWord?.(isWakeWordOn());


function closeOpenPage() {
  if (settingsScreen && !settingsScreen.hidden) hideSettingsScreen();
  else if (aboutScreen && !aboutScreen.hidden) hideAboutScreen();
}

titlebarBack?.addEventListener('click', closeOpenPage);

document.addEventListener('keydown', (event) => {
  const pageOpen = (settingsScreen && !settingsScreen.hidden) || (aboutScreen && !aboutScreen.hidden);
  if (event.key === 'Escape' && pageOpen) {
    event.preventDefault();
    closeOpenPage();
  }
});

aboutLicense?.addEventListener('click', (event) => {
  event.preventDefault();
  if (window.electronAPI) {
    window.electronAPI.openExternal('https://www.microsoft.com/en-us/useterms');
  }
});

aboutPrivacy?.addEventListener('click', (event) => {
  event.preventDefault();
  if (window.electronAPI) window.electronAPI.openPrivacyStatement();
});

aboutServices?.addEventListener('click', (event) => {
  event.preventDefault();
  if (window.electronAPI) {
    window.electronAPI.openExternal('https://www.microsoft.com/en-us/servicesagreement');
  }
});

privacyClose?.addEventListener('click', hidePrivacyScreen);

privacyLearn?.addEventListener('click', () => {
  if (window.electronAPI) window.electronAPI.openPrivacyStatement();
});

privacyAccept?.addEventListener('click', () => {
  const key = accountKey();
  if (key) addAccountToList(PRIVACY_ACCEPTED_KEY, key);
  hidePrivacyScreen();
  updateView();
});

privacyDecline?.addEventListener('click', async () => {
  hidePrivacyScreen();
  startupSignedIn = false;
  if (window.electronAPI) await window.electronAPI.msSignOut();
  await refreshAccount();
});

function renderAuth() {
  if (!signInButton) return;
  signInButton.disabled = false;
  if (account) {
    signInLabel.textContent = 'Sign out';
    const who = account.username ? `${account.name} (${account.username})` : account.name;
    authStatus.textContent = `Signed in as ${who}`;
  } else {
    signInLabel.textContent = 'Sign in';
    authStatus.textContent = '';
  }
}


const PRIVACY_ACCEPTED_KEY = 'cortana-privacy-accepted-accounts';
const LEGACY_PRIVACY_KEY = 'cortana-privacy-accepted';

function accountKey() {
  return account ? String(account.id || account.username || '') : '';
}

function readAccountList(storageKey) {
  try {
    const list = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

function addAccountToList(storageKey, key) {
  try {
    const list = readAccountList(storageKey);
    if (!list.includes(key)) localStorage.setItem(storageKey, JSON.stringify([...list, key]));
  } catch (_) {}
}


function isPrivacyAccepted() {
  const key = accountKey();
  if (!key) return false;
  try {
    
    if (localStorage.getItem(LEGACY_PRIVACY_KEY) === 'true') {
      addAccountToList(PRIVACY_ACCEPTED_KEY, key);
      localStorage.removeItem(LEGACY_PRIVACY_KEY);
    }
  } catch (_) {}
  return readAccountList(PRIVACY_ACCEPTED_KEY).includes(key);
}

function updateMenuItems() {
  const signedIn = Boolean(account) || startupSignedIn;
  if (menuSignIn) menuSignIn.hidden = signedIn;
  if (menuSignOut) menuSignOut.hidden = !signedIn;
}

function updateView() {
  if (!chatScreen) return;
  const signedIn = Boolean(account) || startupSignedIn;
  const accepted = isPrivacyAccepted() || startupSignedIn;
  chatScreen.hidden = !(signedIn && accepted);
  if (!signedIn) {
    hideSignOutDialog();
    
    chatLog?.replaceChildren();
    pendingEmail = null;
  }
  updateMenuItems();
  showWelcome();
}

async function refreshAccount() {
  account = window.electronAPI ? await window.electronAPI.getSignedInAccount() : null;
  renderAuth();
  const accepted = isPrivacyAccepted() || startupSignedIn;
  if (account && !accepted) showPrivacyScreen();
  else hidePrivacyScreen();
  updateView();
}

async function handleSignIn() {
  if (signInButton.getAttribute('aria-busy') === 'true') return;
  if (!window.electronAPI) return;
  if (account) {
    startupSignedIn = false;
    await window.electronAPI.signOut();
    await refreshAccount();
    return;
  }

  signInButton.setAttribute('aria-busy', 'true');
  signInButton.disabled = true;

  try {
    const result = await window.electronAPI.signIn();
    if (result && result.cancelled) return;
    
    if (result && result.error) showErrorFlyout(result.error);
  } catch (err) {
    showErrorFlyout(err.message || String(err));
  } finally {
    signInButton.removeAttribute('aria-busy');
    signInButton.disabled = false;
  }

  await refreshAccount();
}

signInButton?.addEventListener('click', handleSignIn);

moreButton?.addEventListener('click', () => {
  if (moreMenu && !moreMenu.hidden) hideMoreMenu();
  else showMoreMenu();
});

menuSignIn?.addEventListener('click', () => {
  hideMoreMenu();
  handleSignIn();
});

menuSignOut?.addEventListener('click', () => {
  hideMoreMenu();
  showSignOutDialog();
});

menuAbout?.addEventListener('click', () => {
  hideMoreMenu();
  showAboutScreen();
});

menuSettings?.addEventListener('click', () => {
  hideMoreMenu();
  showSettingsScreen();
});

privacyLink.addEventListener('click', (event) => {
  event.preventDefault();
  if (window.electronAPI) window.electronAPI.openPrivacyStatement();
});

minimizeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (window.electronAPI) window.electronAPI.minimizeWindow();
  });
});

maximizeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (window.electronAPI) window.electronAPI.maximizeWindow();
  });
});

function applyMaximizedState(maximized) {
  document.body.classList.toggle('is-maximized', maximized);
  const label = maximized ? 'Restore' : 'Maximize';
  maximizeButtons.forEach((button) => {
    button.setAttribute('aria-label', label);
    button.setAttribute('data-tooltip', label);
  });
}

if (window.electronAPI && window.electronAPI.onWindowMaximized) {
  window.electronAPI.onWindowMaximized(applyMaximizedState);
}

closeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (window.electronAPI) window.electronAPI.closeWindow();
  });
});

const askInput = document.getElementById('ask-input');
const askMic = document.getElementById('ask-mic');
const askClear = document.getElementById('ask-clear');
const askSend = document.getElementById('ask-send');



function updateAskButtons() {
  if (!askInput) return;
  const hasText = askInput.value.length > 0;
  const recording = Boolean(voiceRecorder && voiceRecorder.state === 'recording');
  if (askClear) askClear.hidden = !hasText;
  if (askSend) askSend.hidden = !hasText || recording;
  if (askMic) askMic.hidden = hasText && !recording;
}

askInput?.addEventListener('input', () => {
  
  if (voiceRecorder && voiceRecorder.state === 'recording') cancelVoiceCapture();
  updateAskButtons();
});
askClear?.addEventListener('click', () => {
  if (!askInput) return;
  askInput.value = '';
  updateAskButtons();
  askInput.focus();
});
askSend?.addEventListener('click', () => {
  sendChatMessage();
  askInput?.focus();
});
const chatLog = document.querySelector('.chat-log');




function scrollChatToBottom() {
  const last = chatLog && chatLog.lastElementChild;
  if (!last) return;
  const padding = parseFloat(getComputedStyle(chatLog).paddingBottom) || 0;
  chatLog.scrollTop = Math.max(0, last.offsetTop + last.offsetHeight + padding - chatLog.clientHeight);
}

const WEATHER_ICONS = {
  clear:
    '<svg viewBox="0 0 48 40"><path class="wx-ray" d="M24 1.5v5M24 33.5v5M5 20h5M38 20h5M10.6 6.6l3.5 3.5M33.9 29.9l3.5 3.5M37.4 6.6l-3.5 3.5M14.1 29.9l-3.5 3.5"/><circle class="wx-sun" cx="24" cy="20" r="9"/></svg>',
  partly:
    '<svg viewBox="0 0 48 40"><path class="wx-ray" d="M33 1.5v3M33 21.5v3M21.5 13h3M41.5 13h3M24.9 4.9l2.1 2.1M39 19l2.1 2.1M41.1 4.9 39 7"/><circle class="wx-sun" cx="33" cy="13" r="6"/><path class="wx-cloud" d="M11 34h21a6 6 0 0 0 .7-12A8.5 8.5 0 0 0 16.5 17 7 7 0 0 0 11 34z"/></svg>',
  cloudy:
    '<svg viewBox="0 0 48 40"><path class="wx-cloud" d="M11 33h21a6 6 0 0 0 .7-12A8.5 8.5 0 0 0 16.5 16 7 7 0 0 0 11 33z"/></svg>',
  rain:
    '<svg viewBox="0 0 48 40"><path class="wx-cloud" d="M11 28h21a6 6 0 0 0 .7-12A8.5 8.5 0 0 0 16.5 11 7 7 0 0 0 11 28z"/><path class="wx-drop" d="M16 32.5l-2 4M24 32.5l-2 4M32 32.5l-2 4"/></svg>',
  snow:
    '<svg viewBox="0 0 48 40"><path class="wx-cloud" d="M11 28h21a6 6 0 0 0 .7-12A8.5 8.5 0 0 0 16.5 11 7 7 0 0 0 11 28z"/><circle class="wx-flake" cx="16" cy="34" r="1.8"/><circle class="wx-flake" cx="24" cy="36" r="1.8"/><circle class="wx-flake" cx="32" cy="34" r="1.8"/></svg>',
  storm:
    '<svg viewBox="0 0 48 40"><path class="wx-cloud" d="M11 27h21a6 6 0 0 0 .7-12A8.5 8.5 0 0 0 16.5 10 7 7 0 0 0 11 27z"/><path class="wx-bolt" d="M25 28l-5 8h5l-3 6 8-9h-5l3-5z"/></svg>',
  fog:
    '<svg viewBox="0 0 48 40"><path class="wx-cloud" d="M11 24h21a6 6 0 0 0 .7-12A8.5 8.5 0 0 0 16.5 7 7 7 0 0 0 11 24z"/><path class="wx-fog" d="M8 30h30M12 35h24"/></svg>',
};


function weatherIconKind(code) {
  if ([200, 386, 389, 392, 395].includes(code)) return 'storm';
  if ([179, 182, 227, 230, 311, 314, 317, 320, 323, 326, 329, 332, 335, 338, 350, 362, 365, 368, 371, 374, 377].includes(code)) return 'snow';
  if ([176, 185, 263, 266, 281, 284, 293, 296, 299, 302, 305, 308, 353, 356, 359].includes(code)) return 'rain';
  if ([143, 248, 260].includes(code)) return 'fog';
  if (code === 113) return 'clear';
  if (code === 116) return 'partly';
  return 'cloudy';
}

function formatWeatherTime(raw) {
  const match = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(raw || '').trim());
  if (!match) return raw || '';
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return `${months[Number(match[2]) - 1]} ${Number(match[3])}, ${Number(match[4])}:${match[5]} ${match[6].toUpperCase()}`;
}

function buildWeatherCard(weather) {
  const card = document.createElement('div');
  card.className = 'chat-bubble assistant weather-card';

  const location = weather.location || '';

  const main = document.createElement('div');
  main.className = 'weather-main';

  const icon = document.createElement('div');
  icon.className = 'weather-icon';
  icon.innerHTML = WEATHER_ICONS[weatherIconKind(weather.code)] || WEATHER_ICONS.cloudy;

  const info = document.createElement('div');
  info.className = 'weather-info';

  const meta = document.createElement('div');
  meta.className = 'weather-meta';
  meta.textContent = formatWeatherTime(weather.time);

  const row = document.createElement('div');
  row.className = 'weather-row';

  const temp = document.createElement('div');
  temp.className = 'weather-temp';
  temp.textContent = Number.isFinite(weather.tempF) ? String(weather.tempF) : '--';
  const unit = document.createElement('span');
  unit.textContent = '°F';
  temp.appendChild(unit);

  const hiLo = document.createElement('div');
  hiLo.className = 'weather-hi-lo';
  const hi = document.createElement('div');
  hi.textContent = `Hi ${Number.isFinite(weather.highF) ? weather.highF : '--'}`;
  const lo = document.createElement('div');
  lo.textContent = `Lo ${Number.isFinite(weather.lowF) ? weather.lowF : '--'}`;
  hiLo.append(hi, lo);
  row.append(temp, hiLo);

  const condition = document.createElement('div');
  condition.className = 'weather-cond';
  condition.textContent = weather.condition || '';

  if (meta.textContent) info.append(meta);
  info.append(row, condition);
  main.append(icon, info);

  const source = document.createElement('a');
  source.className = 'weather-source';
  source.href = `https://www.bing.com/search?q=${encodeURIComponent(
    location ? `weather ${location}` : 'weather'
  )}`;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  const logo = document.createElement('img');
  logo.className = 'weather-source-logo';
  logo.src = 'assets/bing.svg';
  logo.alt = '';
  source.append(logo);
  const sourceName = document.createElement('span');
  sourceName.className = 'weather-source-name';
  sourceName.textContent = 'Bing';
  source.append(sourceName);
  if (location) {
    const place = document.createElement('span');
    place.className = 'weather-source-location';
    place.textContent = location;
    place.title = location;
    source.append(place);
  }

  card.append(main, source);
  return card;
}


function nthWeekdayOfMonth(year, month, weekday, n) {
  if (n > 0) {
    const offset = (weekday - new Date(year, month, 1).getDay() + 7) % 7;
    return new Date(year, month, 1 + offset + (n - 1) * 7);
  }
  const last = new Date(year, month + 1, 0);
  return new Date(year, month, last.getDate() - ((last.getDay() - weekday + 7) % 7));
}

function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day);
}

function holidaysForYear(year) {
  return [
    ["New Year's Day", new Date(year, 0, 1)],
    ['Martin Luther King Jr. Day', nthWeekdayOfMonth(year, 0, 1, 3)],
    ["Valentine's Day", new Date(year, 1, 14)],
    ["Presidents' Day", nthWeekdayOfMonth(year, 1, 1, 3)],
    ["St. Patrick's Day", new Date(year, 2, 17)],
    ['Easter', easterSunday(year)],
    ["Mother's Day", nthWeekdayOfMonth(year, 4, 0, 2)],
    ['Memorial Day', nthWeekdayOfMonth(year, 4, 1, -1)],
    ["Father's Day", nthWeekdayOfMonth(year, 5, 0, 3)],
    ['Juneteenth', new Date(year, 5, 19)],
    ['Independence Day', new Date(year, 6, 4)],
    ['Labor Day', nthWeekdayOfMonth(year, 8, 1, 1)],
    ['Columbus Day', nthWeekdayOfMonth(year, 9, 1, 2)],
    ['Halloween', new Date(year, 9, 31)],
    ['Veterans Day', new Date(year, 10, 11)],
    ['Thanksgiving Day', nthWeekdayOfMonth(year, 10, 4, 4)],
    ['Christmas Eve', new Date(year, 11, 24)],
    ['Christmas Day', new Date(year, 11, 25)],
    ["New Year's Eve", new Date(year, 11, 31)],
  ].map(([name, date]) => ({ name, date }));
}

function nextHoliday(today) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const upcoming = [...holidaysForYear(start.getFullYear()), ...holidaysForYear(start.getFullYear() + 1)]
    .filter((holiday) => holiday.date >= start)
    .sort((a, b) => a.date - b.date)[0];
  if (!upcoming) return null;
  return { name: upcoming.name, days: Math.round((upcoming.date - start) / 86400000) };
}

function formatLongDate(date) {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function buildDateCard(today) {
  const card = document.createElement('div');
  card.className = 'chat-bubble assistant date-card';

  const label = document.createElement('div');
  label.className = 'date-label';
  label.textContent = 'Today';

  const main = document.createElement('div');
  main.className = 'date-main';
  main.textContent = formatLongDate(today);

  card.append(label, main);

  const holiday = nextHoliday(today);
  if (holiday) {
    const sub = document.createElement('div');
    sub.className = 'date-sub';
    sub.textContent =
      holiday.days === 0
        ? `(Today is ${holiday.name})`
        : `(${holiday.days} ${holiday.days === 1 ? 'day' : 'days'} from ${holiday.name})`;
    card.appendChild(sub);
  }

  const footer = document.createElement('div');
  footer.className = 'card-footer';
  const logo = document.createElement('img');
  logo.className = 'card-footer-logo';
  logo.src = 'assets/bing.svg';
  logo.alt = '';
  const name = document.createElement('span');
  name.textContent = 'Bing';
  const more = document.createElement('a');
  more.className = 'card-footer-more';
  more.href = `https://www.bing.com/search?q=${encodeURIComponent("today's date")}`;
  more.target = '_blank';
  more.rel = 'noopener noreferrer';
  more.textContent = 'See more';
  footer.append(logo, name, more);
  card.appendChild(footer);
  return card;
}


function buildToolCard(card) {
  switch (card.type) {
    case 'weather':
      return card.data ? buildWeatherCard(card.data) : null;
    case 'date':
      return buildDateCard(new Date());
    case 'app':
      return card.data ? buildAppCard(card.data) : null;
    case 'tasks':
      return buildTasksCard(card.data);
    case 'calendar':
      return buildCalendarCard(card.data);
    case 'search':
      return card.data ? buildSearchCard(card.data) : null;
    case 'images':
      return card.data ? buildImagesCard(card.data) : null;
    default:
      return null;
  }
}

function buildBingMoreLink(url) {
  if (!/^https:\/\/www\.bing\.com\//.test(url || '')) return null;
  const more = document.createElement('a');
  more.className = 'search-more';
  more.href = url;
  more.target = '_blank';
  more.rel = 'noopener noreferrer';
  const logo = document.createElement('img');
  logo.className = 'card-footer-logo';
  logo.src = 'assets/bing.svg';
  logo.alt = '';
  const label = document.createElement('span');
  label.textContent = 'See more on Bing';
  more.append(logo, label);
  return more;
}

function buildImagesCard(data) {
  const wrap = document.createElement('div');
  wrap.className = 'images-card';

  const grid = document.createElement('div');
  grid.className = 'images-grid';
  for (const item of data.images || []) {
    const tile = document.createElement('a');
    tile.className = 'images-tile';
    tile.href = item.page;
    tile.target = '_blank';
    tile.rel = 'noopener noreferrer';
    tile.title = item.source ? `${item.title} (${item.source})` : item.title;

    const img = document.createElement('img');
    img.src = item.thumb;
    img.alt = item.title || '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => tile.remove());
    tile.appendChild(img);
    grid.appendChild(tile);
  }
  wrap.appendChild(grid);

  const more = buildBingMoreLink(data.moreUrl);
  if (more) wrap.appendChild(more);
  return wrap;
}

function formatRelativeTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function buildSearchCard(search) {
  const wrap = document.createElement('div');
  wrap.className = 'search-card';
  for (const item of (search && search.results) || []) {
    const row = document.createElement('a');
    row.className = 'search-item';
    row.href = item.url;
    row.target = '_blank';
    row.rel = 'noopener noreferrer';

    const text = document.createElement('div');
    text.className = 'search-text';

    const title = document.createElement('div');
    title.className = 'search-title';
    title.textContent = item.title;

    let snippet = null;
    if (item.snippet) {
      snippet = document.createElement('div');
      snippet.className = 'search-snippet';
      snippet.textContent = item.snippet;
    }

    const meta = document.createElement('div');
    meta.className = 'search-meta';
    if (item.source) {
      const source = document.createElement('span');
      source.className = 'search-source';
      source.textContent = item.source;
      meta.appendChild(source);
    }
    const when = formatRelativeTime(item.published);
    if (when) meta.append(`${item.source ? ' · ' : ''}${when}`);

    text.append(title);
    if (snippet) text.append(snippet);
    text.append(meta);
    row.appendChild(text);

    if (item.image) {
      const img = document.createElement('img');
      img.className = 'search-thumb';
      img.src = item.image;
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => img.remove());
      row.appendChild(img);
    }
    wrap.appendChild(row);
  }

  const more = buildBingMoreLink(search && search.moreUrl);
  if (more) wrap.appendChild(more);
  return wrap;
}

function buildAppCard(appInfo) {
  const card = document.createElement('div');
  card.className = 'chat-bubble assistant app-card';
  const icon = (appInfo && appInfo.icon) || '';
  if (/^(?:data:|https?:)/.test(icon)) {
    const img = document.createElement('img');
    img.className = 'app-card-icon';
    img.src = icon;
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => img.remove());
    card.appendChild(img);
  } else {
    const glyph = document.createElement('span');
    glyph.className = 'app-card-glyph';
    glyph.textContent = icon || '\uE731';
    card.appendChild(glyph);
  }
  const name = document.createElement('span');
  name.className = 'app-card-name';
  name.textContent = (appInfo && appInfo.label) || '';
  card.appendChild(name);
  return card;
}

const CALENDAR_WEB_URL = 'https://outlook.office.com/calendar/';

function sameLocalDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}


function calendarDayLabel(date) {
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (sameLocalDay(date, today)) return 'Today';
  if (sameLocalDay(date, tomorrow)) return 'Tomorrow';
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}


function buildCalendarCard(data) {
  const events = data && Array.isArray(data.events) ? data.events : [];
  const card = document.createElement('div');
  card.className = 'chat-bubble assistant calendar-card';

  const head = document.createElement('div');
  head.className = 'tasks-head';
  head.textContent = (data && data.label) || 'Calendar';
  card.appendChild(head);

  if (!events.length) {
    const empty = document.createElement('div');
    empty.className = 'tasks-empty';
    empty.textContent = 'Nothing on your calendar.';
    card.appendChild(empty);
  } else {
    const list = document.createElement('div');
    list.className = 'calendar-list';
    for (const event of events) {
      const row = document.createElement(/^https:\/\//.test(event.webLink || '') ? 'a' : 'div');
      row.className = 'calendar-event';
      if (row.tagName === 'A') {
        row.href = event.webLink;
        row.target = '_blank';
        row.rel = 'noopener noreferrer';
      }

      let start;
      if (event.isAllDay) {
        const [y, m, d] = String(event.start).split('-').map(Number);
        start = new Date(y, m - 1, d);
      } else {
        start = new Date(event.start);
      }

      const when = document.createElement('div');
      when.className = 'calendar-when';
      const day = document.createElement('div');
      day.textContent = calendarDayLabel(start);
      const time = document.createElement('div');
      time.className = 'calendar-time';
      time.textContent = event.isAllDay
        ? 'All day'
        : start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      when.append(day, time);

      const what = document.createElement('div');
      what.className = 'calendar-what';
      const subject = document.createElement('div');
      subject.className = 'calendar-subject';
      subject.textContent = event.subject;
      what.appendChild(subject);
      if (event.location) {
        const location = document.createElement('div');
        location.className = 'calendar-location';
        location.textContent = event.location;
        what.appendChild(location);
      }

      row.append(when, what);
      list.appendChild(row);
    }
    card.appendChild(list);
  }

  const footer = document.createElement('div');
  footer.className = 'tasks-footer';
  const logo = document.createElement('img');
  logo.className = 'tasks-footer-logo';
  logo.src = 'assets/outlook.svg';
  logo.alt = '';
  const name = document.createElement('span');
  name.textContent = 'Outlook Calendar';
  const open = document.createElement('a');
  open.className = 'tasks-open';
  open.href = /^https:\/\/outlook\.(?:live|office)\.com\//.test((data && data.openUrl) || '')
    ? data.openUrl
    : CALENDAR_WEB_URL;
  open.target = '_blank';
  open.rel = 'noopener noreferrer';
  open.textContent = 'Open Calendar \u203A';
  footer.append(logo, name, open);
  card.appendChild(footer);
  return card;
}

const TASKS_CARD_LIMIT = 6;
const TODO_WEB_URL = 'https://to-do.office.com/tasks/';


function buildTasksCard(data) {
  const tasks = (data && Array.isArray(data.tasks) ? data.tasks : []).filter(Boolean);
  const card = document.createElement('div');
  card.className = 'chat-bubble assistant tasks-card';

  const head = document.createElement('div');
  head.className = 'tasks-head';
  head.textContent = 'Tasks';
  card.appendChild(head);

  if (!tasks.length) {
    const empty = document.createElement('div');
    empty.className = 'tasks-empty';
    empty.textContent = "You're all caught up. No tasks.";
    card.appendChild(empty);
  } else {
    const list = document.createElement('ul');
    list.className = 'tasks-list';
    for (const title of tasks.slice(0, TASKS_CARD_LIMIT)) {
      const item = document.createElement('li');
      item.textContent = title;
      list.appendChild(item);
    }
    card.appendChild(list);
    if (tasks.length > TASKS_CARD_LIMIT) {
      const more = document.createElement('div');
      more.className = 'tasks-more';
      more.textContent = `+${tasks.length - TASKS_CARD_LIMIT} more`;
      card.appendChild(more);
    }
  }

  const footer = document.createElement('div');
  footer.className = 'tasks-footer';
  const logo = document.createElement('img');
  logo.className = 'tasks-footer-logo';
  logo.src = 'assets/todo.svg';
  logo.alt = '';
  const name = document.createElement('span');
  name.textContent = 'Microsoft To Do';
  const open = document.createElement('a');
  open.className = 'tasks-open';
  open.href = /^https:\/\/to-do\.(?:live|office)\.com\//.test((data && data.openUrl) || '')
    ? data.openUrl
    : TODO_WEB_URL;
  open.target = '_blank';
  open.rel = 'noopener noreferrer';
  open.textContent = 'Open To Do \u203A';
  footer.append(logo, name, open);
  card.appendChild(footer);
  return card;
}

function escapeMarkdownHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => {
    if (ch === '&') return '&amp;';
    if (ch === '<') return '&lt;';
    if (ch === '>') return '&gt;';
    if (ch === '"') return '&quot;';
    return '&#39;';
  });
}

function renderMarkdown(value) {
  const blocks = [];
  const stash = (html) => {
    blocks.push(html);
    return `\u0000b${blocks.length - 1}\u0000`;
  };

  let src = String(value == null ? '' : value).replace(/\r\n/g, '\n');
  src = src.replace(/```[^\n`]*\n?([\s\S]*?)```/g, (_match, code) =>
    stash(`<pre class="md-code"><code>${escapeMarkdownHtml(code.replace(/\n$/, ''))}</code></pre>`)
  );
  src = src.replace(/`([^`\n]+)`/g, (_match, code) =>
    stash(`<code class="md-inline">${escapeMarkdownHtml(code)}</code>`)
  );
  src = escapeMarkdownHtml(src);

  src = src.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  src = src.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  src = src.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  src = src.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  src = src.replace(/(^|[\s(])_([^_\n]+)_/g, '$1<em>$2</em>');
  src = src.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

  const lines = src.split('\n');
  const out = [];
  const paragraph = [];
  let list = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      out.push(`<p>${paragraph.join('<br>')}</p>`);
      paragraph.length = 0;
    }
  };
  const flushList = () => {
    if (list) {
      out.push(`</${list}>`);
      list = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, '');
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    const unordered = line.match(/^\s{0,3}[-*•]\s+(.*)$/);
    const ordered = line.match(/^\s{0,3}\d+[.)]\s+(.*)$/);
    const heading = line.match(/^\s{0,3}#{1,6}\s+(.*)$/);
    const quote = line.match(/^\s{0,3}&gt;\s?(.*)$/);

    if (unordered) {
      flushParagraph();
      if (list !== 'ul') {
        flushList();
        out.push('<ul>');
        list = 'ul';
      }
      out.push(`<li>${unordered[1]}</li>`);
      continue;
    }
    if (ordered) {
      flushParagraph();
      if (list !== 'ol') {
        flushList();
        out.push('<ol>');
        list = 'ol';
      }
      out.push(`<li>${ordered[1]}</li>`);
      continue;
    }
    flushList();
    if (heading) {
      flushParagraph();
      out.push(`<p class="md-heading">${heading[1]}</p>`);
      continue;
    }
    if (quote) {
      flushParagraph();
      out.push(`<blockquote>${quote[1]}</blockquote>`);
      continue;
    }
    paragraph.push(line);
  }
  flushParagraph();
  flushList();

  let html = out.join('');
  html = html.replace(/\u0000b(\d+)\u0000/g, (_match, index) => blocks[Number(index)] || '');
  return html;
}


function typeAssistantText(el, text) {
  el.innerHTML = renderMarkdown(text);
  scrollChatToBottom();
  return Promise.resolve();
}

let speakNextReply = false;

const FALLBACK_REPLY = "I'm sorry, but I can't help with that.";

const EMAIL_ADDRESS_RE = /[^\s<>(),;:"'[\]]+@[^\s<>(),;:"'[\]]+\.[a-z]{2,}/i;
let pendingEmail = null;

function findEmailAddress(text) {
  const spoken = String(text || '').replace(
    /\b([\w.+-]+)\s+at\s+([\w-]+(?:(?:\s+dot\s+|\.)[\w-]+)+)/gi,
    (_match, user, domain) => `${user}@${domain.replace(/\s+dot\s+/gi, '.')}`
  );
  const match = spoken.match(EMAIL_ADDRESS_RE);
  return match ? match[0].replace(/[.,]+$/, '') : '';
}

async function assistantSay(text, shouldSpeak, attachment) {
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble assistant';
  chatLog.appendChild(bubble);
  if (attachment) chatLog.appendChild(attachment);
  if (shouldSpeak) speakReply(text);
  await typeAssistantText(bubble, text);
  scrollChatToBottom();
}

function renderEmailCard(draft) {
  const card = draft.card || document.createElement('div');
  draft.card = card;
  card.className = `chat-bubble assistant email-card is-${draft.stage}`;
  card.replaceChildren();

  const to = document.createElement('div');
  to.className = 'email-to';
  to.textContent = draft.to;
  to.title = draft.to;

  const subjectRow = document.createElement('div');
  subjectRow.className = 'email-row';
  const subjectLabel = document.createElement('span');
  subjectLabel.className = 'email-label';
  subjectLabel.textContent = 'Subject:';
  const subjectValue = document.createElement('span');
  subjectValue.className = 'email-value';
  subjectValue.textContent = draft.subject;
  subjectRow.append(subjectLabel, subjectValue);
  card.append(to, subjectRow);

  if (draft.body) {
    const message = document.createElement('div');
    message.className = 'email-message';
    message.textContent = draft.body;
    card.appendChild(message);
  }

  if (draft.stage === 'sent' || draft.stage === 'cancelled') {
    const status = document.createElement('div');
    status.className = 'email-status';
    status.textContent = draft.stage === 'sent' ? 'Sent' : 'Cancelled';
    card.appendChild(status);
    return card;
  }

  const actions = document.createElement('div');
  actions.className = 'email-actions';
  const sending = draft.stage === 'sending';
  if (draft.stage === 'confirm' || sending) {
    const send = document.createElement('button');
    send.type = 'button';
    send.className = 'email-btn primary';
    send.textContent = sending ? 'Sending…' : 'Send';
    send.disabled = sending;
    send.addEventListener('click', () => sendEmailDraft(draft, false));
    actions.appendChild(send);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'email-btn';
  cancel.textContent = 'Cancel';
  cancel.disabled = sending;
  cancel.addEventListener('click', () => cancelEmail(draft, false));
  actions.appendChild(cancel);
  card.appendChild(actions);
  return card;
}

async function startEmail(email, shouldSpeak) {
  if (pendingEmail && pendingEmail.stage !== 'sending') {
    pendingEmail.stage = 'cancelled';
    if (pendingEmail.card) renderEmailCard(pendingEmail);
  }
  const draft = {
    to: (email && email.to) || '',
    subject: (email && email.subject) || 'Quick message',
    body: (email && email.body) || '',
    stage: 'to',
    card: null,
  };
  pendingEmail = draft;
  if (!draft.to) {
    await assistantSay('Who do you want to email? Tell me their email address.', shouldSpeak);
    return;
  }
  draft.stage = draft.body ? 'confirm' : 'body';
  await assistantSay(
    draft.stage === 'body' ? 'What should the email say?' : 'Do you want to send it?',
    shouldSpeak,
    renderEmailCard(draft)
  );
}

async function continueEmail(text, shouldSpeak) {
  const draft = pendingEmail;
  const command = text.toLowerCase().replace(/[.!?]+$/, '').trim();

  if (/^(?:cancel(?: it)?|stop|never ?mind|no|nope|don'?t send(?: it)?)$/.test(command)) {
    await cancelEmail(draft, shouldSpeak);
    return;
  }

  if (draft.stage === 'to') {
    const address = findEmailAddress(text);
    if (!address) {
      await assistantSay("I need an email address, like name@example.com. Who should I send it to?", shouldSpeak);
      return;
    }
    draft.to = address;
    draft.stage = draft.body ? 'confirm' : 'body';
    await assistantSay(
      draft.stage === 'body' ? 'What should the email say?' : 'Do you want to send it?',
      shouldSpeak,
      renderEmailCard(draft)
    );
    return;
  }

  if (draft.stage === 'body') {
    draft.body = text;
    draft.stage = 'confirm';
    await assistantSay('Do you want to send it?', shouldSpeak, renderEmailCard(draft));
    return;
  }

  if (draft.stage === 'confirm') {
    if (/^(?:yes|yeah|yep|sure|ok(?:ay)?|send(?: it)?|yes,? send(?: it)?)$/.test(command)) {
      await sendEmailDraft(draft, shouldSpeak);
      return;
    }
    await assistantSay('Say "send" to send it, or "cancel" to stop.', shouldSpeak);
  }
}

async function cancelEmail(draft, shouldSpeak) {
  if (!draft || !['to', 'body', 'confirm'].includes(draft.stage)) return;
  draft.stage = 'cancelled';
  if (pendingEmail === draft) pendingEmail = null;
  if (draft.card) renderEmailCard(draft);
  await assistantSay("OK, I won't send it.", shouldSpeak);
}

async function sendEmailDraft(draft, shouldSpeak) {
  if (!draft || draft.stage !== 'confirm') return;
  draft.stage = 'sending';
  renderEmailCard(draft);

  let result;
  try {
    result = window.electronAPI && window.electronAPI.sendEmail
      ? await window.electronAPI.sendEmail({ to: draft.to, subject: draft.subject, body: draft.body })
      : { error: "I can't send email right now." };
  } catch (err) {
    result = { error: "I couldn't send the email." };
  }

  if (result && result.ok) {
    draft.stage = 'sent';
    if (pendingEmail === draft) pendingEmail = null;
    renderEmailCard(draft);
    await assistantSay('I sent your email.', shouldSpeak);
    return;
  }

  draft.stage = 'confirm';
  renderEmailCard(draft);
  await assistantSay((result && result.error) || "I couldn't send the email.", shouldSpeak);
}

function speechPlainText(value) {
  return String(value || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function speakReply(value) {
  if (!('speechSynthesis' in window)) return;
  const text = speechPlainText(value);
  if (!text) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  utterance.pitch = 1;
  const voices = speechSynthesis.getVoices();
  const preferred =
    voices.find(
      (voice) => /en[-_]US/i.test(voice.lang) && /(aria|zira|jenny|female)/i.test(voice.name)
    ) || voices.find((voice) => /en[-_]US/i.test(voice.lang));
  if (preferred) utterance.voice = preferred;
  speechSynthesis.speak(utterance);
}

async function sendChatMessage(overrideText, options = {}) {
  if (!chatLog) return;
  const text = String(
    typeof overrideText === 'string' ? overrideText : askInput ? askInput.value : ''
  ).trim();
  if (!text) return;
  const shouldSpeak = Boolean(options.fromVoice) || speakNextReply;
  speakNextReply = false;
  speechSynthesis?.cancel();
  if (!options.skipUserBubble) {
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble user';
    bubble.innerHTML = renderMarkdown(text);
    chatLog.appendChild(bubble);
    scrollChatToBottom();
  }
  if (askInput && !options.skipUserBubble) {
    askInput.value = '';
    updateAskButtons();
  }

  if (pendingEmail && ['to', 'body', 'confirm'].includes(pendingEmail.stage)) {
    await continueEmail(text, shouldSpeak);
    scrollChatToBottom();
    return;
  }

  if (!window.electronAPI || !window.electronAPI.assistMessage) return;

  try {
    const result = (await window.electronAPI.assistMessage(text)) || {};
    const cards = Array.isArray(result.cards) ? result.cards : [];
    const emailCard = cards.find((card) => card && card.type === 'email');
    const shown = document.createDocumentFragment();
    for (const card of cards) {
      const element = card && card.type !== 'email' ? buildToolCard(card) : null;
      if (element) shown.appendChild(element);
    }
    const hasCards = shown.childNodes.length > 0;

    
    
    
    const reply = result.reply || '';
    if (reply) {
      await assistantSay(reply, shouldSpeak, hasCards ? shown : null);
    } else if (hasCards) {
      chatLog.appendChild(shown);
      scrollChatToBottom();
    } else if (!emailCard) {
      await assistantSay(result.error ? `Sorry, that didn't work: ${result.error}` : FALLBACK_REPLY, shouldSpeak);
    }
    if (emailCard) await startEmail(emailCard.data, shouldSpeak);
  } catch (err) {
    const assistant = document.createElement('div');
    assistant.className = 'chat-bubble assistant';
    chatLog.appendChild(assistant);
    const detail = err && err.message
      ? err.message.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '')
      : '';
    const message = detail ? `Sorry, that didn't work: ${detail}` : FALLBACK_REPLY;
    if (shouldSpeak) speakReply(message);
    await typeAssistantText(assistant, message);
  }
  scrollChatToBottom();
}

if (askInput) {
  askInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      sendChatMessage();
    }
  });
}


const WELCOME_LINES = ['Hi there.', 'Talk to me by typing in the text box.', 'Here are some things I can help you do:'];
const WELCOME_SUGGESTIONS = [
  {
    icon: 'assets/welcome-track.svg',
    title: 'Stay on track',
    example: 'Remind me to update the status report every Friday at 3 PM',
  },
  { icon: 'assets/welcome-calendar.svg', title: 'Plan ahead', example: "What's next on my calendar?" },
  { icon: 'assets/welcome-sparkles.svg', title: 'Get started quickly', example: 'Open Calculator' },
];
const WELCOME_STAGGER_MS = 220;

function buildWelcomeCard() {
  const card = document.createElement('div');
  card.className = 'chat-bubble assistant welcome-card';
  for (const suggestion of WELCOME_SUGGESTIONS) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'welcome-item';

    const icon = document.createElement('img');
    icon.className = 'welcome-icon';
    icon.src = suggestion.icon;
    icon.alt = '';

    const text = document.createElement('span');
    text.className = 'welcome-text';
    const title = document.createElement('span');
    title.className = 'welcome-title';
    title.textContent = suggestion.title;
    const example = document.createElement('span');
    example.className = 'welcome-example';
    example.textContent = suggestion.example;
    text.append(title, example);

    item.append(icon, text);
    item.addEventListener('click', () => sendChatMessage(suggestion.example));
    card.appendChild(item);
  }
  return card;
}

const WELCOME_SEEN_KEY = 'cortana-welcome-seen';


function showWelcome() {
  if (!chatLog || !chatScreen || chatScreen.hidden || chatLog.childElementCount) return;
  if (appWindow && appWindow.classList.contains('splashing')) return;
  const key = accountKey();
  if (!key || readAccountList(WELCOME_SEEN_KEY).includes(key)) return;
  addAccountToList(WELCOME_SEEN_KEY, key);
  WELCOME_LINES.forEach((line, index) => {
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble assistant';
    bubble.textContent = line;
    bubble.style.animationDelay = `${index * WELCOME_STAGGER_MS}ms`;
    chatLog.appendChild(bubble);
  });
  const card = buildWelcomeCard();
  card.style.animationDelay = `${WELCOME_LINES.length * WELCOME_STAGGER_MS}ms`;
  chatLog.appendChild(card);
  scrollChatToBottom();
}

let voiceRecorder = null;
let voiceStream = null;
let voiceChunks = [];
let voiceBubble = null;
let voiceTimer = null;

function showAssistantNotice(text) {
  if (!chatLog) return;
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble assistant';
  bubble.textContent = text;
  chatLog.appendChild(bubble);
  scrollChatToBottom();
}

function buildVoiceBubble() {
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble user voice-bubble';
  for (let i = 0; i < 26; i += 1) {
    const bar = document.createElement('span');
    bar.className = 'voice-bar';
    bar.style.height = `${6 + Math.round(Math.abs(Math.sin(i * 1.7)) * 14)}px`;
    bar.style.animationDelay = `${(i % 7) * 90}ms`;
    bubble.appendChild(bar);
  }
  return bubble;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function encodeWav(audioBuffer) {
  const samples = audioBuffer.length;
  const sampleRate = audioBuffer.sampleRate;
  const dataSize = samples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeString = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channel = audioBuffer.getChannelData(0);
  let offset = 44;
  for (let i = 0; i < samples; i += 1) {
    const sample = Math.max(-1, Math.min(1, channel[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }
  return buffer;
}

function stopVoiceCapture() {
  if (voiceTimer) {
    clearTimeout(voiceTimer);
    voiceTimer = null;
  }
  if (voiceRecorder && voiceRecorder.state !== 'inactive') voiceRecorder.stop();
}


let voiceCancelled = false;

function cancelVoiceCapture() {
  voiceCancelled = true;
  stopVoiceCapture();
}

async function startVoiceCapture() {
  if (!chatLog) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    showAssistantNotice('Voice input is not available on this device.');
    return;
  }
  speechSynthesis?.cancel();
  try {
    voiceStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (_) {
    showAssistantNotice('I could not access the microphone.');
    return;
  }

  voiceChunks = [];
  voiceBubble = buildVoiceBubble();
  chatLog.appendChild(voiceBubble);
  scrollChatToBottom();
  askMic?.classList.add('is-recording');

  voiceRecorder = new MediaRecorder(voiceStream);
  voiceRecorder.addEventListener('dataavailable', (event) => {
    if (event.data && event.data.size) voiceChunks.push(event.data);
  });
  voiceRecorder.addEventListener('stop', () => {
    handleVoiceComplete();
  });
  voiceRecorder.start();
  updateAskButtons();
  voiceTimer = setTimeout(stopVoiceCapture, 30000);
}

async function handleVoiceComplete() {
  askMic?.classList.remove('is-recording');
  if (voiceTimer) {
    clearTimeout(voiceTimer);
    voiceTimer = null;
  }
  if (voiceStream) {
    voiceStream.getTracks().forEach((track) => track.stop());
    voiceStream = null;
  }
  const chunks = voiceChunks;
  voiceChunks = [];
  voiceRecorder = null;
  updateAskButtons();

  if (voiceCancelled) {
    voiceCancelled = false;
    voiceBubble?.remove();
    voiceBubble = null;
    return;
  }
  if (voiceBubble) voiceBubble.classList.add('is-processing');

  if (!chunks.length) {
    voiceBubble?.remove();
    voiceBubble = null;
    showAssistantNotice('I could not hear anything.');
    return;
  }

  try {
    const blob = new Blob(chunks, { type: chunks[0].type || 'audio/webm' });
    const arrayBuffer = await blob.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const audioContext = new AudioCtx();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    audioContext.close();
    const wav = encodeWav(audioBuffer);
    const result = await window.electronAPI.transcribeAudio(arrayBufferToBase64(wav), 'audio/wav');
    voiceBubble?.remove();
    voiceBubble = null;
    if (result && result.text) {
      sendChatMessage(result.text, { fromVoice: true });
    } else if (result && result.error) {
      showAssistantNotice(FALLBACK_REPLY);
    } else {
      showAssistantNotice('I could not hear anything.');
    }
  } catch (_) {
    voiceBubble?.remove();
    voiceBubble = null;
    showAssistantNotice('I could not process the recording.');
  }
}

askMic?.addEventListener('click', () => {
  if (voiceRecorder && voiceRecorder.state === 'recording') {
    stopVoiceCapture();
    return;
  }
  startVoiceCapture();
});


function openChatFromOutside({ listen }) {
  hideMoreMenu();
  hideSettingsScreen({ restoreFocus: false });
  if (aboutScreen && !aboutScreen.hidden) {
    aboutScreen.hidden = true;
    appWindow?.classList.remove('about-open');
  }
  if (!chatScreen || chatScreen.hidden) return;
  askInput?.focus();
  const listening = voiceRecorder && voiceRecorder.state === 'recording';
  if (listen && !listening) startVoiceCapture();
}



window.electronAPI?.onShortcutActivated?.(() => openChatFromOutside({ listen: getShortcutMode() === 'talk' }));


window.electronAPI?.onTalkRequested?.(() => openChatFromOutside({ listen: true }));


window.electronAPI?.onVoiceQuery?.((text) => {
  openChatFromOutside({ listen: false });
  if (chatScreen && !chatScreen.hidden && typeof text === 'string' && text.trim()) {
    sendChatMessage(text.trim(), { fromVoice: true });
  }
});


window.electronAPI?.onWakeWord?.(() => {
  if (voiceRecorder && voiceRecorder.state === 'recording') return;
  openChatFromOutside({ listen: true });
});
window.electronAPI?.onOpenSettings?.(() => {
  hideMoreMenu();
  if (aboutScreen && !aboutScreen.hidden) {
    aboutScreen.hidden = true;
    appWindow?.classList.remove('about-open');
  }
  showSettingsScreen();
});

const splash = document.getElementById('splash');
if (splash) {
  setTimeout(() => {
    splash.classList.add('is-hiding');
    setTimeout(() => {
      splash.hidden = true;
      appWindow?.classList.remove('splashing');
      showWelcome();
    }, 200);
  }, 5000);
}


(async () => {
  try {
    startupSignedIn = Boolean(window.electronAPI && (await window.electronAPI.isSignedIn()));
  } catch (_) {
    startupSignedIn = false;
  }
  await refreshAccount();
})();
