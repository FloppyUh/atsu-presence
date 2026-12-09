const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, shell } = require('electron');

const { parseAtsuUrl, isAtsuHost } = require('./route');
const { computeProgress, unitForSeriesType } = require('./progress');
const { buildActivity } = require('./activity');
const { createAtsuApi } = require('./atsu');
const { Presence } = require('./presence');

const START_URL = 'https://atsu.moe/';

let win = null;
let presence = null;
let api = null;

let currentUrl = null;
let activityKey = null;
let startedAt = Date.now();
let seq = 0;

function log(...args) {
  console.log(new Date().toLocaleTimeString(), ...args);
}

function configError(file, message) {
  log(`[config] ${file}: ${message}`);
  dialog.showErrorBox('atsu-presence: config.json problem',
    `${file}\n\n${message}\n\nThe reader will work, but Discord Rich Presence is off.`);
}

function loadClientId() {
  if (process.env.DISCORD_CLIENT_ID) return process.env.DISCORD_CLIENT_ID.trim();
  const file = path.join(app.getAppPath(), 'config.json');
  try {
    const { clientId } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (clientId && /^\d{17,20}$/.test(String(clientId))) return String(clientId);
    configError(file, '"clientId" should be your Application ID, e.g. "123456789012345678".');
  } catch (err) {
    if (err.code === 'ENOENT') log(`[config] ${file} not found`);
    else configError(file, err.message);
  }
  return null;
}

// Restarts the elapsed timer only when the chapter or series changes.
function keyFor(route) {
  if (route.kind === 'chapter' || route.kind === 'novel') return `${route.kind}:${route.seriesId}/${route.chapterId}`;
  if (route.kind === 'series') return `series:${route.seriesId}`;
  return route.kind;
}

async function refresh() {
  if (!presence || !win || win.isDestroyed()) return;
  const mySeq = ++seq;
  const route = parseAtsuUrl(currentUrl);

  if (route.kind === 'external') return;

  const key = keyFor(route);
  if (key !== activityKey) {
    activityKey = key;
    startedAt = Date.now();
  }

  let series = null;
  let chapter = null;
  try {
    if (route.seriesId) series = await api.series(route.seriesId);
    if (route.kind === 'chapter') chapter = await api.chapter(route.seriesId, route.chapterId);
  } catch (err) {
    log(`[atsu] ${err.message}`);
  }
  if (mySeq !== seq) return; // a newer navigation superseded this one

  const progress = chapter
    ? computeProgress(route.position, chapter.pages, unitForSeriesType(series?.type))
    : null;

  presence.set(buildActivity({ route, series, chapter, progress, startedAt }));
}

function onUrl(url) {
  if (!url || url === currentUrl) return;
  currentUrl = url;
  refresh();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 900,
    title: 'atsu',
    autoHideMenuBar: true,
    backgroundColor: '#1d1e20',
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  // The window's session sends Chromium's User-Agent and the user's atsu cookies.
  // (The API rejects Node's default "node" User-Agent.)
  api = createAtsuApi((url, init) => win.webContents.session.fetch(url, init));

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      if (isAtsuHost(new URL(url).hostname)) {
        win.loadURL(url);
        return { action: 'deny' };
      }
    } catch {}
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  const wc = win.webContents;
  wc.on('did-navigate', (_e, url) => onUrl(url));
  // Also fires for the reader's history.replaceState hash updates while scrolling.
  wc.on('did-navigate-in-page', (_e, url) => onUrl(url));

  win.on('closed', () => {
    win = null;
  });

  win.loadURL(START_URL);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    const clientId = loadClientId();
    if (clientId) {
      presence = new Presence(clientId, log);
      presence.start();
    } else {
      log('[config] No Discord Client ID, Rich Presence is off. See README.md.');
    }
    createWindow();
  });

  app.on('window-all-closed', async () => {
    if (presence) await presence.stop();
    app.quit();
  });
}
