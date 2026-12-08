const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { app, shell } = require('electron');
const { PublicClientApplication, LogLevel } = require('@azure/msal-node');

const CLIENT_ID = process.env.MS_CLIENT_ID || '19535bda-ac54-4e6e-bc3d-81169d6e1862';
const TENANT = process.env.MS_TENANT || 'common';
const AUTHORITY = `https://login.microsoftonline.com/${TENANT}`;


const GRAPH_SCOPES = ['User.Read', 'Mail.Send', 'Tasks.ReadWrite', 'Calendars.Read'];



const BROKER_REDIRECT_URI = `ms-appx-web://Microsoft.AAD.BrokerPlugin/${CLIENT_ID}`;

const GRAPH = 'https://graph.microsoft.com/v1.0';
const GRAPH_ME = `${GRAPH}/me`;
const MSA_TENANT_ID = '9188040d-6c67-4c5b-b112-36a304b66dad';


const PERMISSIONS = {
  'Mail.Send': {
    consent:
      'Cortana needs permission to send email for you. Sign out, then sign in again and allow access to send mail.',
    signIn: 'Sign in to Cortana to send email.',
    offline: "I couldn't reach Outlook. Check your internet connection and try again.",
  },
  'Tasks.ReadWrite': {
    consent:
      'Cortana needs permission to use your Microsoft To Do tasks. Sign out, then sign in again and allow access to your tasks.',
    signIn: 'Sign in to Cortana to use your Microsoft To Do tasks.',
    offline: "I couldn't reach Microsoft To Do. Check your internet connection and try again.",
  },
  'Calendars.Read': {
    consent:
      'Cortana needs permission to read your Outlook calendar. Sign out, then sign in again and allow access to your calendar.',
    signIn: 'Sign in to Cortana to see your calendar.',
    offline: "I couldn't reach your Outlook calendar. Check your internet connection and try again.",
  },
};

const SESSION_EXPIRED_MESSAGE = 'Your sign-in has expired. Sign out and sign in again.';



let session = null;
let inProgress = false;
let clientPromise = null;

function sessionFile() {
  return path.join(app.getPath('userData'), 'session.json');
}

function persistSession() {
  try {
    fs.mkdirSync(path.dirname(sessionFile()), { recursive: true });
    fs.writeFileSync(sessionFile(), JSON.stringify(session), 'utf8');
  } catch {
  }
}

function clearStoredSession() {
  try {
    fs.unlinkSync(sessionFile());
  } catch {
  }
}

function isConfigured() {
  return Boolean(CLIENT_ID) && CLIENT_ID !== 'PASTE_YOUR_CLIENT_ID_HERE';
}

function authError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}




function getClient() {
  if (!clientPromise) {
    clientPromise = (async () => {
      let nativeBrokerPlugin = null;
      try {
        const packageDir = path.dirname(require.resolve('@azure/msal-node-extensions/package.json'));
        const brokerFile = path.join(packageDir, 'dist', 'broker', 'NativeBrokerPlugin.mjs');
        const { NativeBrokerPlugin } = await import(pathToFileURL(brokerFile).href);
        const plugin = new NativeBrokerPlugin();
        if (plugin.isBrokerAvailable) nativeBrokerPlugin = plugin;
      } catch (err) {
        console.error('Windows account broker unavailable; falling back to the browser:', err && err.message);
      }
      return new PublicClientApplication({
        auth: { clientId: CLIENT_ID, authority: AUTHORITY },
        ...(nativeBrokerPlugin ? { broker: { nativeBrokerPlugin } } : {}),
        system: {
          
          
          
          loggerOptions: {
            logLevel: LogLevel.Error,
            piiLoggingEnabled: true,
            loggerCallback: () => {},
          },
        },
      });
    })();
  }
  return clientPromise;
}

function cancelledError() {
  const err = new Error('Sign-in was cancelled.');
  err.code = 'AUTH_CANCELLED';
  return err;
}



function brokerDetails(err) {
  const inner = err && err.platformBrokerError;
  if (!inner) return null;
  return {
    status: inner.errorCode || '',
    context: inner.errorMessage || inner.message || '',
    code: inner.statusCode,
    tag: inner.tag,
  };
}

function errorText(err) {
  const broker = brokerDetails(err);
  return [
    err && err.errorCode,
    err && err.errorMessage,
    err && err.message,
    broker && broker.status,
    broker && broker.context,
  ]
    .filter(Boolean)
    .join(' ');
}

function friendlySignInError(err) {
  const broker = brokerDetails(err);
  console.error('Sign-in failed:', JSON.stringify({
    errorCode: err && err.errorCode,
    message: err && err.message,
    broker,
  }));

  const text = errorText(err);
  if (/user_cancel|usercancel|access_denied/i.test(text)) return cancelledError();
  if (/AADSTS50011|AADSTS500113|redirect.?uri|ms-appx-web/i.test(text)) {
    return new Error(
      `Windows sign-in isn't set up for Cortana yet. Add the redirect URI ${BROKER_REDIRECT_URI} to the app registration in the Azure portal.`
    );
  }
  
  
  if (/incorrectly configured|80860003/i.test(text) || (broker && broker.code === 2156265475)) {
    return new Error(
      `Microsoft hasn't accepted Cortana's Windows sign-in setup yet. If you just changed the app registration, wait a few minutes and try again. Otherwise, check that the redirect URI ${BROKER_REDIRECT_URI} is added and "Allow public client flows" is enabled.`
    );
  }
  if (/no_network|NoNetwork|network|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(text)) {
    return new Error("Can't connect to Microsoft sign-in. Check your internet connection and try again.");
  }
  if (broker && broker.context) {
    
    
    const reason = broker.context
      .replace(/\s*\(Error Code:[^)]*\)\s*$/, '')
      .split(/\r?\n/)[0]
      .trim();
    return new Error(`Windows couldn't sign you in: ${reason || broker.status}`);
  }
  return new Error((err && (err.errorMessage || err.message)) || 'Something went wrong while signing in. Please try again.');
}

async function fetchProfile(accessToken) {
  try {
    const response = await fetch(GRAPH_ME, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}


async function signIn(windowHandle) {
  if (inProgress) throw new Error('Sign-in is already in progress.');
  if (!isConfigured()) {
    throw new Error("Microsoft sign-in isn't available right now. Please try again later.");
  }

  inProgress = true;
  try {
    const client = await getClient();
    let result;
    try {
      result = await client.acquireTokenInteractive({
        scopes: GRAPH_SCOPES,
        prompt: 'select_account',
        windowHandle,
        
        openBrowser: (url) => shell.openExternal(url),
      });
    } catch (err) {
      throw friendlySignInError(err);
    }

    const msalAccount = result.account || {};
    const profile = await fetchProfile(result.accessToken);
    const account = {
      name: profile?.displayName || msalAccount.name || msalAccount.username || 'Microsoft account',
      username: profile?.userPrincipalName || profile?.mail || msalAccount.username || '',
      
      id: profile?.id || msalAccount.localAccountId || msalAccount.homeAccountId || '',
    };

    session = { account, homeAccountId: msalAccount.homeAccountId, tenantId: msalAccount.tenantId || '' };
    defaultTaskListId = null;
    persistSession();
    return account;
  } finally {
    inProgress = false;
  }
}


async function findMsalAccount() {
  if (!session || !session.homeAccountId) return null;
  const client = await getClient();
  const accounts = await client.getAllAccounts();
  return accounts.find((item) => item.homeAccountId === session.homeAccountId) || null;
}

async function signOut() {
  const msalAccount = await findMsalAccount().catch(() => null);
  session = null;
  defaultTaskListId = null;
  clearStoredSession();
  if (msalAccount) {
    try {
      
      const client = await getClient();
      await client.signOut({ account: msalAccount });
    } catch {
    }
  }
  return true;
}

async function restore() {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(sessionFile(), 'utf8'));
  } catch {
    return null;
  }
  
  if (!data || !data.account || !data.homeAccountId) {
    clearStoredSession();
    return null;
  }
  session = { account: data.account, homeAccountId: data.homeAccountId, tenantId: data.tenantId || '' };

  try {
    if (!(await findMsalAccount())) {
      session = null;
      clearStoredSession();
      return null;
    }
  } catch {
    
  }
  return session.account;
}


async function getAccessToken(permission) {
  const text = PERMISSIONS[permission];
  const msalAccount = await findMsalAccount().catch(() => null);
  if (!msalAccount) throw authError('SESSION_EXPIRED', SESSION_EXPIRED_MESSAGE);
  try {
    const client = await getClient();
    const result = await client.acquireTokenSilent({ account: msalAccount, scopes: [permission] });
    return result.accessToken;
  } catch (err) {
    const detail = errorText(err);
    console.error(`Token for ${permission} failed:`, JSON.stringify({ errorCode: err && err.errorCode, broker: brokerDetails(err) }));
    if (err && err.name === 'InteractionRequiredAuthError') throw authError('CONSENT_REQUIRED', text.consent);
    if (/interaction_required|consent_required|invalid_grant|AADSTS65001/i.test(detail)) {
      throw authError('CONSENT_REQUIRED', text.consent);
    }
    if (/no_network|network|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(detail)) {
      throw authError('GRAPH_OFFLINE', text.offline);
    }
    throw authError('SESSION_EXPIRED', SESSION_EXPIRED_MESSAGE);
  }
}



async function graphRequest(permission, apiPath, { method = 'GET', body, headers = {} } = {}) {
  const text = PERMISSIONS[permission];
  if (!session) throw authError('NOT_SIGNED_IN', text.signIn);
  const token = await getAccessToken(permission);

  let response;
  try {
    response = await fetch(`${GRAPH}${apiPath}`, {
      method,
      headers: { ...headers, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw authError('GRAPH_OFFLINE', text.offline);
  }

  if (response.status === 401 || response.status === 403) throw authError('CONSENT_REQUIRED', text.consent);
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw authError(
      'GRAPH_FAILED',
      (data && data.error && data.error.message) || `The request to Microsoft failed (${response.status}).`
    );
  }
  if (response.status === 202 || response.status === 204) return null;
  return response.json().catch(() => null);
}

async function sendMail({ to, subject, body }) {
  await graphRequest('Mail.Send', '/me/sendMail', {
    method: 'POST',
    body: {
      message: {
        subject,
        body: { contentType: 'Text', content: body },
        toRecipients: [{ emailAddress: { address: to } }],
      },
      saveToSentItems: true,
    },
  });
  return true;
}


let defaultTaskListId = null;

async function getDefaultTaskListId() {
  if (defaultTaskListId) return defaultTaskListId;
  const data = await graphRequest('Tasks.ReadWrite', '/me/todo/lists');
  const lists = (data && Array.isArray(data.value) && data.value) || [];
  const list = lists.find((item) => item.wellknownListName === 'defaultList') || lists[0];
  if (!list) throw authError('GRAPH_FAILED', "I couldn't find your Microsoft To Do task list.");
  defaultTaskListId = list.id;
  return defaultTaskListId;
}

async function listTasks() {
  const listId = await getDefaultTaskListId();
  const filter = encodeURIComponent("status ne 'completed'");
  const data = await graphRequest(
    'Tasks.ReadWrite',
    `/me/todo/lists/${encodeURIComponent(listId)}/tasks?$filter=${filter}&$top=50`
  );
  const tasks = (data && Array.isArray(data.value) && data.value) || [];
  return tasks
    .map((task) => ({ id: task.id, title: String(task.title || '').trim(), created: task.createdDateTime || '' }))
    .filter((task) => task.title)
    .sort((a, b) => String(b.created).localeCompare(String(a.created)));
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function pad2(value) {
  return String(value).padStart(2, '0');
}

function localDateString(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}


function utcDateTime(date) {
  return date.toISOString().replace(/\.\d{3}Z$/, '');
}


function recurrenceFor(repeat, on) {
  const range = { type: 'noEnd', startDate: localDateString(on) };
  switch (repeat) {
    case 'daily':
      return { pattern: { type: 'daily', interval: 1 }, range };
    case 'weekdays':
      return {
        pattern: { type: 'weekly', interval: 1, firstDayOfWeek: 'sunday', daysOfWeek: WEEKDAYS.slice(1, 6) },
        range,
      };
    case 'weekly':
      return {
        pattern: { type: 'weekly', interval: 1, firstDayOfWeek: 'sunday', daysOfWeek: [WEEKDAYS[on.getDay()]] },
        range,
      };
    case 'monthly':
      return { pattern: { type: 'absoluteMonthly', interval: 1, dayOfMonth: on.getDate() }, range };
    case 'yearly':
      return {
        pattern: { type: 'absoluteYearly', interval: 1, dayOfMonth: on.getDate(), month: on.getMonth() + 1 },
        range,
      };
    default:
      return null;
  }
}



async function addTask(title, { remindAt = null, repeat = '' } = {}) {
  const listId = await getDefaultTaskListId();
  const body = { title };
  const recurrence = recurrenceFor(repeat, remindAt || new Date());
  if (remindAt) {
    body.isReminderOn = true;
    body.reminderDateTime = { dateTime: utcDateTime(remindAt), timeZone: 'UTC' };
  }
  if (remindAt || recurrence) {
    const day = remindAt || new Date();
    body.dueDateTime = { dateTime: `${localDateString(day)}T00:00:00`, timeZone: 'UTC' };
  }
  if (recurrence) body.recurrence = recurrence;

  const task = await graphRequest('Tasks.ReadWrite', `/me/todo/lists/${encodeURIComponent(listId)}/tasks`, {
    method: 'POST',
    body,
  });
  return { id: task && task.id, title: (task && task.title) || title };
}


async function getCalendarEvents(start, end, top = 10) {
  const params = new URLSearchParams({
    startDateTime: start.toISOString(),
    endDateTime: end.toISOString(),
    $orderby: 'start/dateTime',
    $top: String(top),
    $select: 'subject,start,end,isAllDay,location,webLink,isCancelled',
  });
  const data = await graphRequest('Calendars.Read', `/me/calendarView?${params.toString()}`, {
    headers: { Prefer: 'outlook.timezone="UTC"' },
  });
  const events = (data && Array.isArray(data.value) && data.value) || [];
  return events
    .filter((event) => !event.isCancelled)
    .map((event) => ({
      subject: String(event.subject || '(No title)').trim(),
      isAllDay: Boolean(event.isAllDay),
      
      start: event.isAllDay
        ? String(event.start && event.start.dateTime).slice(0, 10)
        : `${event.start && event.start.dateTime}Z`,
      end: event.isAllDay ? String(event.end && event.end.dateTime).slice(0, 10) : `${event.end && event.end.dateTime}Z`,
      location: String((event.location && event.location.displayName) || '').trim(),
      webLink: String(event.webLink || ''),
    }));
}

function getAccount() {
  return session ? session.account : null;
}


function isPersonalAccount() {
  if (session && session.tenantId) return session.tenantId === MSA_TENANT_ID;
  const username = String((session && session.account && session.account.username) || '');
  return /@(outlook|hotmail|live|msn|passport)\.[a-z.]+$/i.test(username);
}

module.exports = {
  signIn,
  signOut,
  restore,
  getAccount,
  isConfigured,
  sendMail,
  listTasks,
  addTask,
  getCalendarEvents,
  isPersonalAccount,
};
