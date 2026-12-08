
const { BrowserWindow, session } = require('electron');

const ASSIST_TIMEOUT_MS = 20000;

function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message || 'Request timed out')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}







const SEARCH_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0';
const BING_PARTITION = 'persist:bing-search';
const BING_EXTRACT_SCRIPT = `(() => Array.from(document.querySelectorAll('#b_results > li.b_algo')).map((li) => {
  const link = li.querySelector('h2 a');
  const text = li.querySelector('.b_caption p, p');
  return link ? { title: link.textContent.trim(), url: link.href, snippet: text ? text.textContent.trim() : '' } : null;
}).filter(Boolean))()`;

let bingWarmedUp = false;
let bingQueue = Promise.resolve();

function bingSearchUrl(query) {
  return `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=en-US&cc=US`;
}



function decodeBingLink(href) {
  try {
    let url = new URL(href);
    if (url.hostname.endsWith('bing.com') && url.pathname.startsWith('/ck/')) {
      const encoded = url.searchParams.get('u');
      if (!encoded || !encoded.startsWith('a1')) return '';
      url = new URL(
        Buffer.from(encoded.slice(2).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
      );
    }
    url.searchParams.delete('ntb');
    url.searchParams.delete('msockid');
    return url.toString();
  } catch (_) {
    return '';
  }
}

function hostLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (_) {
    return '';
  }
}


function looksRelevant(query, results) {
  if (!results.length) return false;
  const words = query.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || [];
  if (!words.length) return true;
  const text = results.map((item) => `${item.title} ${item.snippet} ${item.url}`).join(' ').toLowerCase();
  return words.some((word) => text.includes(word));
}



async function loadBingPage(win, url) {
  const load = win.loadURL(url).catch((err) => {
    if (err && err.code === 'ERR_ABORTED' && !win.isDestroyed() && win.webContents.isLoading()) {
      return new Promise((resolve) => win.webContents.once('did-stop-loading', resolve));
    }
    throw err;
  });
  await withTimeout(load, ASSIST_TIMEOUT_MS, 'Bing search timed out');
}

async function searchBingOnce(win, query) {
  await loadBingPage(win, bingSearchUrl(query));
  const raw = await win.webContents.executeJavaScript(BING_EXTRACT_SCRIPT);
  return (Array.isArray(raw) ? raw : [])
    .map((item) => {
      const url = decodeBingLink(item.url);
      return {
        title: String(item.title || '').trim(),
        url,
        snippet: String(item.snippet || '').replace(/\s+/g, ' ').trim(),
        source: hostLabel(url),
      };
    })
    .filter((item) => item.title && /^https?:\/\//.test(item.url));
}


async function withBingWindow(task) {
  const ses = session.fromPartition(BING_PARTITION);
  ses.setUserAgent(SEARCH_USER_AGENT, 'en-US,en');
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      images: false,
      devTools: false,
    },
  });
  win.webContents.setAudioMuted(true);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  try {
    if (!bingWarmedUp) {
      try {
        await loadBingPage(win, bingSearchUrl('bing'));
      } catch (_) {
      }
      bingWarmedUp = true;
    }
    return await task(win);
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}


function queueBing(task) {
  const run = bingQueue.then(() => withBingWindow(task));
  bingQueue = run.catch(() => {});
  return run;
}

function bingWebSearch(query) {
  return queueBing(async (win) => {
    let results = await searchBingOnce(win, query);
    if (!looksRelevant(query, results)) results = await searchBingOnce(win, query);
    return results.slice(0, 5);
  });
}


const BING_IMAGES_EXTRACT_SCRIPT = `(() => Array.from(document.querySelectorAll('a.iusc')).slice(0, 20).map((a) => {
  try {
    const m = JSON.parse(a.getAttribute('m') || '{}');
    return { title: m.t || '', image: m.murl || '', thumb: m.turl || '', page: m.purl || '' };
  } catch (e) {
    return null;
  }
}).filter(Boolean))()`;

function bingImagesUrl(query) {
  return `https://www.bing.com/images/search?q=${encodeURIComponent(query)}&setlang=en-US&cc=US&adlt=strict`;
}

function bingImageSearch(query) {
  return queueBing(async (win) => {
    await loadBingPage(win, bingImagesUrl(query));
    const raw = await win.webContents.executeJavaScript(BING_IMAGES_EXTRACT_SCRIPT);
    return (Array.isArray(raw) ? raw : [])
      .map((item) => ({
        title: String(item.title || '').replace(/\s+/g, ' ').trim(),
        thumb: String(item.thumb || ''),
        image: String(item.image || ''),
        page: String(item.page || ''),
        source: hostLabel(item.page),
      }))
      .filter((item) => /^https:\/\//.test(item.thumb) && /^https?:\/\//.test(item.page))
      .slice(0, 9);
  });
}


async function getNews(query) {
  const response = await fetch(
    `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=RSS&setlang=en-US&mkt=en-US&cc=US`,
    {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(ASSIST_TIMEOUT_MS),
    }
  );
  if (!response.ok) throw new Error(`Search request failed (${response.status})`);
  const xml = await response.text();
  const items = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g));
  return items.slice(0, 4).map((match) => {
    const block = match[1];
    const pick = (tag) => {
      const found = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
      return found ? decodeXml(found[1].trim()) : '';
    };
    let url = pick('link');
    const direct = url.match(/[?&]url=([^&]+)/);
    if (direct) {
      try {
        url = decodeURIComponent(direct[1]);
      } catch (_) {
      }
    }
    const image = pick('News:Image').replace(/^http:/, 'https:');
    const description = pick('description')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      title: pick('title').replace(/<[^>]+>/g, '').trim(),
      url,
      source: pick('News:Source').replace(/<[^>]+>/g, '').trim(),
      image,
      published: pick('pubDate'),
      description,
    };
  }).filter((item) => item.title && item.url);
}


function decodeXml(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}


module.exports = { bingWebSearch, bingImageSearch, bingSearchUrl, bingImagesUrl, getNews };
