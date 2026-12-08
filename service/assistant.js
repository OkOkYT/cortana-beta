
const { ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const auth = require('../account/auth');
const { getWeather } = require('./weather');
const { openApp } = require('./open-app');
const { bingWebSearch, bingImageSearch, bingSearchUrl, bingImagesUrl, getNews } = require('./bing');


const ASSIST_API_KEY = process.env.GEMINI_API_KEY || '';
const ASSIST_TIMEOUT_MS = 20000;

const EMAIL_ADDRESS_EXACT_RE = /^[^\s@<>(),;:"'[\]]+@[^\s@<>(),;:"'[\]]+\.[a-z]{2,}$/i;

ipcMain.handle('send-email', async (_event, payload) => {
  const to = payload && typeof payload.to === 'string' ? payload.to.trim() : '';
  const subject = payload && typeof payload.subject === 'string' ? payload.subject.trim().slice(0, 255) : '';
  const body = payload && typeof payload.body === 'string' ? payload.body.slice(0, 20000) : '';
  if (!EMAIL_ADDRESS_EXACT_RE.test(to)) return { error: "That doesn't look like a valid email address." };
  if (!body.trim()) return { error: 'The email is empty.' };
  try {
    await auth.sendMail({ to, subject: subject || 'Quick message', body });
    return { ok: true };
  } catch (err) {
    return { error: err && err.message ? err.message : String(err), code: err && err.code };
  }
});







const geminiConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '.gemini', 'settings.json'), 'utf8')
);
const GEMINI_URL = `${geminiConfig.baseUrl.replace(/\/$/, '')}/models/${geminiConfig.model}:generateContent`;
const MAX_TOOL_ROUNDS = 5;
const MAX_HISTORY = 40;

const CORTANA_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'get_weather',
        description:
          "Get the current weather and today's high/low, and show a weather card to the user. Use for any weather, temperature, rain or forecast question.",
        parameters: {
          type: 'object',
          properties: {
            location: {
              type: 'string',
              description: "City or place name. Leave empty for the user's current location.",
            },
          },
        },
      },
      {
        name: 'show_today',
        description:
          "Show a card with today's date and the next holiday. Use when the user asks what the date or day is.",
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'get_time',
        description: "Get the current local time on the user's device.",
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'open_app',
        description:
          "Open an app or website on the user's Windows PC. Supported apps: Word, Excel, PowerPoint, Outlook, OneNote, Notepad, Calculator, Paint, Task Manager, Command Prompt, File Explorer, the browser (Edge), Chrome, Settings, Microsoft Store, Camera and Photos. Also accepts a website address such as bing.com.",
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'App name or website address, e.g. "notepad" or "bing.com".' },
          },
          required: ['name'],
        },
      },
      {
        name: 'add_task',
        description:
          "Add a task to the user's Microsoft To Do (their Tasks list) and show the updated task list. Use for tasks, to-dos and \"remind me to …\" requests, including timed and repeating reminders.",
        parameters: {
          type: 'object',
          properties: {
            title: {
              type: 'string',
              description: 'The task without the timing words, e.g. "Update the status report".',
            },
            remindAt: {
              type: 'string',
              description:
                'When to remind the user, as a local date and time "YYYY-MM-DDTHH:mm" (for repeating reminders, the first occurrence). Only if the user gave a time or day.',
            },
            repeat: {
              type: 'string',
              enum: ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'],
              description: 'How often the task repeats, only if the user asked for it. Weekly repeats on the remindAt weekday.',
            },
          },
          required: ['title'],
        },
      },
      {
        name: 'get_calendar',
        description:
          "Show events from the user's Outlook calendar as a card. Use for questions like \"what's next on my calendar\", \"what's on my schedule today\" or \"am I free tomorrow\".",
        parameters: {
          type: 'object',
          properties: {
            range: {
              type: 'string',
              enum: ['next', 'today', 'tomorrow', 'week'],
              description: '"next" = the next few upcoming events; otherwise events for today, tomorrow or the next 7 days.',
            },
          },
          required: ['range'],
        },
      },
      {
        name: 'list_tasks',
        description: "Show the user's open tasks from Microsoft To Do as a card.",
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'search_web',
        description:
          'Search the web with Bing and show the top results as cards. Use it when the user asks to search for or look something up, and to answer questions about facts, people, places, products or recent events you are unsure about. Answer from the result snippets.',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string', description: 'What to search for.' } },
          required: ['query'],
        },
      },
      {
        name: 'search_images',
        description:
          'Find pictures on Bing Images and show them in an image grid. Use when the user asks to see or show pictures, photos or images of something, or asks what something looks like.',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string', description: 'What to find pictures of.' } },
          required: ['query'],
        },
      },
      {
        name: 'get_news',
        description: 'Get the latest news headlines from Bing News on a topic and show them as cards.',
        parameters: {
          type: 'object',
          properties: { topic: { type: 'string', description: 'News topic, e.g. "Windows 11" or "world".' } },
          required: ['topic'],
        },
      },
      {
        name: 'compose_email',
        description:
          "Start an email from the user's Microsoft account by showing an email draft card. Call it as soon as the user wants to send or write an email, even if the recipient or message is missing; the app asks for anything missing, and the user presses Send themselves.",
        parameters: {
          type: 'object',
          properties: {
            to: { type: 'string', description: 'Recipient email address, only if the user gave one.' },
            subject: { type: 'string', description: 'Subject line, only if the user gave one.' },
            body: { type: 'string', description: 'Message text, only if the user said what the email should say.' },
          },
        },
      },
    ],
  },
];

function systemPrompt() {
  const now = new Date();
  const local = now.toLocaleString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  return [
    "You are Cortana, Microsoft's personal productivity assistant in Windows.",
    'Keep answers short, friendly and conversational, usually one or two sentences. Do not write code or include code snippets.',
    'Use your tools to take real actions and get real information. Never claim you did something unless a tool result confirms it, and never make up weather, dates, times, tasks or search results.',
    'When a tool shows a card (weather, today\'s date, an opened app, tasks, calendar events, search results or images), reply with at most one short sentence and do not repeat everything on the card.',
    'If a tool returns an error that tells the user what to do (for example to sign in again), pass that on in your own words.',
    'For email, call compose_email right away. The app collects anything missing and the user presses Send, so never say an email was sent.',
    'When the user only greets you (for example "hi", "hello" or "hey"), reply with exactly "Hi there, I\'m Cortana. What can I do for you today?" and nothing else; never start with "Hello" and never ask "How can I help you?".',
    `The current local date and time on the user's device is ${local} (time zone ${
      Intl.DateTimeFormat().resolvedOptions().timeZone
    }). Use it to work out dates like "next Friday" or "tomorrow at 3 PM".`,
  ].join('\n');
}

let conversation = [];
let assistQueue = Promise.resolve();

function resetConversation() {
  conversation = [];
}


function trimConversation() {
  while (conversation.length > MAX_HISTORY) {
    const next = conversation.findIndex(
      (entry, index) => index > 0 && entry.role === 'user' && entry.parts.some((part) => typeof part.text === 'string')
    );
    if (next <= 0) break;
    conversation = conversation.slice(next);
  }
}

async function callGemini(contents) {
  if (!ASSIST_API_KEY) throw new Error('Gemini key is not configured. Add GEMINI_API_KEY to config.local.json.');
  const response = await fetch(GEMINI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': ASSIST_API_KEY },
    signal: AbortSignal.timeout(ASSIST_TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt() }] },
      contents,
      tools: CORTANA_TOOLS,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((data && data.error && data.error.message) || `Request failed (${response.status})`);
  }
  const parts = data?.candidates?.[0]?.content?.parts;
  
  return {
    role: 'model',
    parts: Array.isArray(parts) && parts.length ? parts : [{ text: "I'm sorry, but I can't help with that." }],
  };
}


function parseLocalDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})/.exec(String(value || '').trim());
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  const date = new Date(y, mo - 1, d, h, mi);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatWhen(date) {
  return date.toLocaleString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function calendarWindow(range) {
  const now = new Date();
  const startOfDay = (offset) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  switch (range) {
    case 'today':
      return { start: now, end: startOfDay(1), label: 'Today' };
    case 'tomorrow':
      return { start: startOfDay(1), end: startOfDay(2), label: 'Tomorrow' };
    case 'week':
      return { start: now, end: startOfDay(7), label: 'Next 7 days' };
    default:
      return { start: now, end: startOfDay(30), label: 'Next up' };
  }
}

function todoWebUrl() {
  return auth.isPersonalAccount() ? 'https://to-do.live.com/tasks/' : 'https://to-do.office.com/tasks/';
}

function calendarWebUrl() {
  return auth.isPersonalAccount() ? 'https://outlook.live.com/calendar/' : 'https://outlook.office.com/calendar/';
}

function longDate(date) {
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}


async function runTool(name, args) {
  switch (name) {
    case 'get_weather': {
      const weather = await getWeather(typeof args.location === 'string' ? args.location.trim() : '');
      return { response: weather, card: { type: 'weather', data: weather } };
    }
    case 'show_today':
      return { response: { date: longDate(new Date()), shownToUser: true }, card: { type: 'date' } };
    case 'get_time':
      return {
        response: {
          time: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      };
    case 'open_app': {
      const opened = await openApp(String(args.name || ''));
      if (!opened) return { response: { ok: false, error: "That app or website isn't supported." } };
      return {
        response: { ok: opened.ok, opened: opened.label },
        card: opened.ok ? { type: 'app', data: opened } : null,
      };
    }
    case 'add_task': {
      const title = String(args.title || '').trim().replace(/[.!?]+$/, '');
      if (!title) return { response: { ok: false, error: 'The task was empty.' } };
      const remindAt = parseLocalDateTime(args.remindAt);
      if (args.remindAt && !remindAt) {
        return { response: { ok: false, error: 'The reminder time was not a valid date and time.' } };
      }
      const repeat = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'].includes(args.repeat) ? args.repeat : '';
      const added = await auth.addTask(title, { remindAt, repeat });
      const tasks = await auth.listTasks();
      return {
        response: {
          ok: true,
          added: added.title,
          reminder: remindAt ? formatWhen(remindAt) : null,
          repeats: repeat || null,
          openTasks: tasks.length,
          shownToUser: true,
        },
        card: { type: 'tasks', data: { tasks: tasks.map((task) => task.title), openUrl: todoWebUrl() } },
      };
    }
    case 'list_tasks': {
      const tasks = await auth.listTasks();
      return {
        response: { tasks: tasks.map((task) => task.title), shownToUser: true },
        card: { type: 'tasks', data: { tasks: tasks.map((task) => task.title), openUrl: todoWebUrl() } },
      };
    }
    case 'get_calendar': {
      const range = ['next', 'today', 'tomorrow', 'week'].includes(args.range) ? args.range : 'next';
      const { start, end, label } = calendarWindow(range);
      const events = await auth.getCalendarEvents(start, end, range === 'next' ? 4 : 10);
      return {
        response: {
          range: label,
          events: events.map((event) => ({
            subject: event.subject,
            when: event.isAllDay ? `${event.start} (all day)` : formatWhen(new Date(event.start)),
            location: event.location || undefined,
          })),
          shownToUser: true,
        },
        card: { type: 'calendar', data: { label, events, openUrl: calendarWebUrl() } },
      };
    }
    case 'search_web': {
      const query = String(args.query || '').trim();
      if (!query) return { response: { error: 'The search was empty.' } };
      const results = await bingWebSearch(query);
      return {
        response: {
          query,
          results: results.map((item) => ({ title: item.title, url: item.url, snippet: item.snippet })),
          shownToUser: results.length > 0,
        },
        card: results.length
          ? { type: 'search', data: { query, results, moreUrl: bingSearchUrl(query) } }
          : null,
      };
    }
    case 'search_images': {
      const query = String(args.query || '').trim();
      if (!query) return { response: { error: 'The image search was empty.' } };
      const images = await bingImageSearch(query);
      return {
        response: {
          query,
          imagesShown: images.length,
          examples: images.slice(0, 5).map((item) => item.title).filter(Boolean),
        },
        card: images.length ? { type: 'images', data: { query, images, moreUrl: bingImagesUrl(query) } } : null,
      };
    }
    case 'get_news': {
      const topic = String(args.topic || '').trim();
      if (!topic) return { response: { error: 'The news topic was empty.' } };
      const results = await getNews(topic);
      return {
        response: {
          topic,
          results: results.map((item) => ({ title: item.title, source: item.source, published: item.published })),
          shownToUser: results.length > 0,
        },
        card: results.length
          ? {
              type: 'search',
              data: {
                query: topic,
                results,
                moreUrl: `https://www.bing.com/news/search?q=${encodeURIComponent(topic)}`,
              },
            }
          : null,
      };
    }
    case 'compose_email': {
      const to = typeof args.to === 'string' && EMAIL_ADDRESS_EXACT_RE.test(args.to.trim()) ? args.to.trim() : '';
      const subject = typeof args.subject === 'string' ? args.subject.trim().slice(0, 255) : '';
      const body = typeof args.body === 'string' ? args.body.trim() : '';
      return {
        response: { status: 'The email draft is shown to the user, who will finish and send it in the app.' },
        card: { type: 'email', data: { to, subject: subject || 'Quick message', body } },
        endTurn: true,
      };
    }
    default:
      return { response: { error: `Unknown tool: ${name}` } };
  }
}

async function runToolSafely(call) {
  try {
    return await runTool(call.name, call.args || {});
  } catch (err) {
    return { response: { error: err && err.message ? err.message : String(err) } };
  }
}

async function runAssistant(text) {
  const turnStart = conversation.length;
  conversation.push({ role: 'user', parts: [{ text }] });
  const cards = [];

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
      const content = await callGemini(conversation);
      conversation.push(content);

      const calls = content.parts.filter((part) => part.functionCall).map((part) => part.functionCall);
      if (!calls.length) {
        const reply = content.parts.map((part) => part.text).filter(Boolean).join('').trim();
        return { cards, reply };
      }

      const results = await Promise.all(calls.map(runToolSafely));
      conversation.push({
        role: 'user',
        parts: calls.map((call, index) => ({
          functionResponse: {
            name: call.name,
            ...(call.id ? { id: call.id } : {}),
            response: results[index].response,
          },
        })),
      });
      for (const result of results) if (result.card) cards.push(result.card);

      
      if (results.some((result) => result.endTurn)) {
        conversation.push({ role: 'model', parts: [{ text: 'I showed the email draft to the user.' }] });
        return { cards, reply: '' };
      }
    }
    return { cards, reply: '' };
  } catch (err) {
    conversation.length = turnStart;
    return { cards, error: err && err.message ? err.message : String(err) };
  } finally {
    trimConversation();
  }
}


ipcMain.handle('assist-message', (_event, text) => {
  if (typeof text !== 'string' || !text.trim()) return { error: 'Empty message' };
  const run = assistQueue.then(() => runAssistant(text.trim()));
  assistQueue = run.catch(() => {});
  return run;
});

ipcMain.handle('transcribe-audio', async (_event, payload) => {
  const data = payload && typeof payload.data === 'string' ? payload.data : '';
  const mimeType = payload && typeof payload.mimeType === 'string' ? payload.mimeType : 'audio/wav';
  if (!data) return { error: 'No audio recorded' };
  if (!ASSIST_API_KEY) return { error: 'Gemini key is not configured. Add GEMINI_API_KEY to config.local.json.' };

  try {
    const response = await fetch(
      GEMINI_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': ASSIST_API_KEY,
        },
        signal: AbortSignal.timeout(geminiConfig.timeoutMs),
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: 'Transcribe the speech in this audio clip exactly as spoken. Return only the transcribed text and nothing else. If there is no speech, return an empty string.',
                },
                { inlineData: { mimeType, data } },
              ],
            },
          ],
        }),
      }
    );
    const result = await response.json();
    if (!response.ok) {
      return {
        error: (result && result.error && result.error.message) || `Transcription failed (${response.status})`,
      };
    }
    const parts = result?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((part) => part.text).filter(Boolean).join('').trim();
    return { text };
  } catch (err) {
    return { error: err && err.message ? err.message : String(err) };
  }
});

module.exports = { resetConversation };
