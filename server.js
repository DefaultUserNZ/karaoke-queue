// Karaoke request queue: singers search the song index from their phones and join a queue;
// the DJ accepts, loads and finishes requests from /dj. No dependencies beyond Node 18+.
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
const { execFile, execFileSync } = require('child_process');
const { scan } = require('./indexer');

// ---------- config ----------
const env = process.env;
const CONFIG = {
  roots: (env.KARAOKE_ROOTS || '').split(';').map(s => s.trim()).filter(Boolean),
  port: Number(env.PORT || 8080),
  httpsPort: env.HTTPS_PORT ? Number(env.HTTPS_PORT) : null,
  pin: env.DJ_PIN || '',                      // empty: a PIN is generated once and remembered
  avgSlotMin: Number(env.AVG_SLOT_MIN || 4.5),
  maxPerSinger: Number(env.MAX_PER_SINGER || 2),
  karaokeApp: env.KARAOKE_APP || '',          // e.g. "KaraFun" — used by the DJ "Open" button
  openWhich: env.OPEN_FILE || 'lyrics',       // 'lyrics' (.cdg/.mcg/.zip) or 'audio' (.mp3)
  publicUrl: env.PUBLIC_URL || '',            // address phones use, when it can't be detected (e.g. in Docker)
  inDocker: env.IN_DOCKER === '1',
  // In Docker the songs are mounted at e.g. /songs; show the DJ the real path on the host instead.
  hostSongsPath: env.HOST_SONGS_PATH || '',
  containerSongsPath: env.KARAOKE_ROOTS && env.IN_DOCKER === '1' ? env.KARAOKE_ROOTS.split(';')[0] : '',
};
const DATA = env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA, { recursive: true });
const INDEX_FILE = path.join(DATA, 'index.json');
const QUEUE_FILE = path.join(DATA, 'queue.json');
const CONFIG_FILE = path.join(DATA, 'config.json');

// Settings changed from the DJ console (song folders, branding, Wi-Fi) live in data/config.json
// and take precedence over the environment defaults.
// Text on the join screen; {ssid} {password} {url} {venue} are filled in when shown.
const DISPLAY_DEFAULTS = {
  tagline: "Scan with your phone camera to pick a song — we'll buzz you when you're up",
  wifiTitle: 'Join the Wi-Fi',
  wifiCaption: 'Network {ssid}\nPassword {password}',
  joinTitle: 'Request a song',
  joinCaption: '{url}',
  footer: '',
};
let saved = { venueName: '', logo: null, logoVersion: 0, wifi: { ssid: '', password: '', security: 'WPA', hidden: false }, joinUrl: '', display: {} };
try { saved = { ...saved, ...JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) }; } catch { /* first run */ }
// Folders the DJ picked win over KARAOKE_ROOTS, as long as at least one of them still exists.
if (Array.isArray(saved.roots) && saved.roots.some(r => fs.existsSync(r))) CONFIG.roots = saved.roots;
if (!CONFIG.pin) {
  if (!/^\d{4,8}$/.test(saved.pin || '')) { saved.pin = String(crypto.randomInt(1000, 9999)); fs.writeFileSync(CONFIG_FILE, JSON.stringify({ ...saved, roots: CONFIG.roots }, null, 1)); }
  CONFIG.pin = saved.pin;
}
function saveConfig() { saved.roots = CONFIG.roots; saved.cfgVersion = Date.now(); fs.writeFileSync(CONFIG_FILE, JSON.stringify(saved, null, 1)); }
saved.display = { ...DISPLAY_DEFAULTS, ...(saved.display || {}) };
const LOGO_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg' };

// ---------- song index ----------
let index = { songs: [], scannedAt: null, roots: CONFIG.roots };
let byId = new Map();
let searchRows = [];
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

function setIndex(ix) {
  index = ix;
  byId = new Map(ix.songs.map(s => [s.id, s]));
  searchRows = ix.songs.map(s => {
    const hay = ' ' + norm(s.title + ' ' + s.artist + ' ' + s.disc) + ' ';
    return { s, hay, words: hay.trim().split(' ') };
  });
}

// true if a and b are within a small edit distance (1 for short words, 2 for long ones)
function close(a, b) {
  if (a.length < 4) return false;
  const max = a.length > 6 ? 2 : 1;
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

function rescan() {
  if (!CONFIG.roots.length) { console.log('No song folders chosen yet — add one from the DJ console.'); return false; }
  const mounted = CONFIG.roots.filter(r => fs.existsSync(r));
  if (!mounted.length) { console.warn(`! No song folders found (${CONFIG.roots.join(', ')}). Is the drive plugged in?`); return false; }
  console.log('Scanning', mounted.join(', '), '...');
  const t = Date.now();
  const ix = scan(mounted, m => console.log(m));
  setIndex(ix);
  fs.writeFileSync(INDEX_FILE, JSON.stringify(ix));
  console.log(`Indexed ${ix.songs.length} songs (${ix.dupes} duplicate copies hidden) in ${Date.now() - t} ms`);
  return true;
}

function search(q, artist, limit = 60, offset = 0) {
  let rows = searchRows;
  if (artist) { const a = norm(artist); rows = rows.filter(r => norm(r.s.artist) === a); }
  const terms = norm(q).split(' ').filter(Boolean);
  if (terms.length) {
    const exact = rows.filter(r => terms.every(t => r.hay.includes(' ' + t) || (t.length > 2 && r.hay.includes(t))));
    // Forgive typos (and the catalog's own misspellings, e.g. "Rapsody") when exact matching finds little.
    rows = exact.length >= 5 ? exact : exact.concat(rows.filter(r => !exact.includes(r) &&
      terms.every(t => r.hay.includes(' ' + t) || r.words.some(w => close(t, w)))));
    // rank: title starts with query > artist starts with query > rest
    const qn = terms.join(' ');
    const score = r => (norm(r.s.title).startsWith(qn) ? 0 : norm(r.s.artist).startsWith(qn) ? 1 : 2);
    rows = rows.map(r => [score(r), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  return { total: rows.length, results: rows.slice(offset, offset + limit).map(r => publicSong(r.s)) };
}
const publicSong = s => ({ id: s.id, title: s.title, artist: s.artist, format: s.format });

// ---------- queue state ----------
// status: pending (waiting for DJ) -> queued (accepted) -> up (loaded, singing) -> done
//         or rejected / cancelled
let state = { requests: [], settings: { avgSlotMin: CONFIG.avgSlotMin, open: true, message: '' }, durations: [] };
try { Object.assign(state, JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8'))); } catch { /* fresh start */ }

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(QUEUE_FILE, JSON.stringify(state, null, 1), () => {}), 300);
}

const ACTIVE = new Set(['pending', 'queued']);
const active = () => state.requests.filter(r => ACTIVE.has(r.status));
const current = () => state.requests.find(r => r.status === 'up') || null;

function avgSlotMs() {
  const d = state.durations.slice(-10);
  if (d.length >= 3) {
    const avg = d.reduce((a, b) => a + b, 0) / d.length;
    return Math.min(10, Math.max(2, avg / 60000)) * 60000;
  }
  return state.settings.avgSlotMin * 60000;
}

function computeEtas() {
  const slot = avgSlotMs();
  const cur = current();
  let remaining = 0;
  if (cur) remaining = Math.max(60000, slot - (Date.now() - cur.loadedAt));
  const out = new Map();
  active().forEach((r, i) => out.set(r.id, { position: i + 1, etaMs: remaining + i * slot }));
  return { out, slot };
}

function ticketView(r, etas) {
  const e = etas.out.get(r.id);
  return {
    id: r.id, name: r.name, title: r.title, artist: r.artist, status: r.status,
    position: e ? e.position : null, etaMs: e ? e.etaMs : null,
    createdAt: r.createdAt, note: r.note || '',
  };
}

function publicSummary(etas) {
  const cur = current();
  return {
    nowSinging: cur ? { name: cur.name, title: cur.title, artist: cur.artist } : null,
    queueLength: active().length,
    avgSlotMin: Math.round(etas.slot / 6000) / 10,
    open: state.settings.open,
    message: state.settings.message,
    venueName: saved.venueName,
    cfgVersion: saved.cfgVersion || 0,
    logo: saved.logo ? `/logo?v=${saved.logoVersion}` : null,
    upNext: active().filter(r => r.status === 'queued').slice(0, 6).map(r => ({ name: r.name, title: r.title })),
  };
}

// ---------- server-sent events ----------
const singerClients = new Set(); // { res, device }
const djClients = new Set();

function sse(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
}
const send = (res, obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

function singerPayload(device, etas) {
  const mine = state.requests
    .filter(r => r.device === device && (ACTIVE.has(r.status) || r.status === 'up' ||
      (Date.now() - (r.doneAt || r.updatedAt || 0) < 30 * 60000)))
    .map(r => ticketView(r, etas));
  return { type: 'state', tickets: mine, ...publicSummary(etas), now: Date.now() };
}

function djPayload(etas) {
  const recent = state.requests.filter(r => !ACTIVE.has(r.status) && r.status !== 'up')
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 40);
  const full = r => ({ ...ticketView(r, etas), file: hostPath(r.file), audio: hostPath(r.audio), folder: hostPath(r.folder), format: r.format,
    disc: r.disc, loadedAt: r.loadedAt, device: r.device.slice(0, 6), online: isOnline(r.device) });
  return {
    type: 'state', now: Date.now(),
    current: current() ? full(current()) : null,
    queue: active().map(full),
    history: recent.map(full),
    settings: state.settings,
    avgSlotMin: Math.round(etas.slot / 6000) / 10,
    learned: state.durations.length >= 3,
    index: { count: index.songs.length, scannedAt: index.scannedAt, roots: index.roots },
    singersOnline: new Set([...singerClients].map(c => c.device).filter(d => !d.startsWith('display-'))).size,
  };
}
const isOnline = device => [...singerClients].some(c => c.device === device);

function broadcast(events = []) {
  const etas = computeEtas();
  for (const c of singerClients) {
    const evs = events.filter(e => e.device === c.device);
    for (const e of evs) send(c.res, { type: 'alert', ...e });
    send(c.res, singerPayload(c.device, etas));
  }
  const dj = djPayload(etas);
  for (const res of djClients) send(res, dj);
  save();
}

// Ping every 15s so proxies/phones keep the connection open; also refreshes ETAs.
setInterval(() => {
  for (const c of singerClients) c.res.write(': ping\n\n');
  for (const r of djClients) r.write(': ping\n\n');
}, 15000);
setInterval(() => broadcast(), 30000);

// ---------- actions ----------
function touch(r, patch) { Object.assign(r, patch, { updatedAt: Date.now() }); }

function finishCurrent() {
  const cur = current();
  if (!cur) return;
  const dur = Date.now() - cur.loadedAt;
  if (dur > 60000 && dur < 20 * 60000) state.durations = [...state.durations, dur].slice(-20);
  touch(cur, { status: 'done', doneAt: Date.now() });
}

function djAction(id, action, extra = {}) {
  const r = state.requests.find(x => x.id === id);
  const events = [];
  const list = state.requests;
  const moveTo = (r, idx) => { list.splice(list.indexOf(r), 1); list.splice(idx, 0, r); };
  const act = active();
  switch (action) {
    case 'accept':
      if (!r || r.status !== 'pending') break;
      touch(r, { status: 'queued', acceptedAt: Date.now() });
      events.push({ device: r.device, ticket: r.id, kind: 'accepted', text: `${r.title} is in the queue!` });
      break;
    case 'reject':
      if (!r || !ACTIVE.has(r.status)) break;
      touch(r, { status: 'rejected', note: String(extra.note || '').slice(0, 120) });
      events.push({ device: r.device, ticket: r.id, kind: 'rejected', text: `Sorry — the DJ couldn't take ${r.title}.${r.note ? ' ' + r.note : ''}` });
      break;
    case 'load': {
      if (!r || !(ACTIVE.has(r.status))) break;
      finishCurrent();
      touch(r, { status: 'up', loadedAt: Date.now(), acceptedAt: r.acceptedAt || Date.now() });
      events.push({ device: r.device, ticket: r.id, kind: 'up', text: `${r.title} is loaded — head to the stage!` });
      if (extra.open) openFile(r, 'open');
      break;
    }
    case 'done':
      if (r && r.status === 'up') finishCurrent();
      break;
    case 'requeue':
      if (!r || !['up', 'done', 'rejected'].includes(r.status)) break;
      touch(r, { status: 'queued', loadedAt: null });
      moveTo(r, list.indexOf(act[0] || r));
      break;
    case 'top': if (r && ACTIVE.has(r.status) && act[0] !== r) moveTo(r, list.indexOf(act[0])); break;
    case 'up': {
      const i = act.indexOf(r); if (i > 0) moveTo(r, list.indexOf(act[i - 1])); break;
    }
    case 'down': {
      const i = act.indexOf(r); if (r && i >= 0 && i < act.length - 1) moveTo(r, list.indexOf(act[i + 1])); break;
    }
    case 'remove':
      if (r) state.requests = list.filter(x => x !== r);
      break;
    default: return { error: 'unknown action' };
  }
  // Heads-up for whoever is now next in line.
  const next = active()[0];
  if (next && next.status === 'queued' && next.notifiedNext !== true && current()) {
    next.notifiedNext = true;
    events.push({ device: next.device, ticket: next.id, kind: 'next', text: `You're next! Get ready to sing ${next.title}.` });
  }
  broadcast(events);
  return { ok: true };
}

function hostPath(p) {
  if (!p || !CONFIG.hostSongsPath || !CONFIG.containerSongsPath || !p.startsWith(CONFIG.containerSongsPath)) return p;
  const rest = p.slice(CONFIG.containerSongsPath.length);
  const winHost = /^[A-Za-z]:\\|\\/.test(CONFIG.hostSongsPath);
  return CONFIG.hostSongsPath.replace(/[\\/]$/, '') + (winHost ? rest.replace(/\//g, '\\') : rest);
}

// The desktop app replaces these with its own (Electron shell) versions.
const hooks = { openPath: null, revealPath: null };

function openFile(r, mode) {
  if (CONFIG.inDocker) return { error: 'Open/Finder are not available in Docker — use Copy path' };
  const file = CONFIG.openWhich === 'audio' && r.audio ? r.audio : r.file;
  if (!fs.existsSync(file)) return { error: 'File not found — is the drive connected?' };
  const done = err => err && console.warn('open failed:', err.message);
  if (mode === 'reveal' && hooks.revealPath) { hooks.revealPath(file); return { ok: true }; }
  if (mode !== 'reveal' && hooks.openPath && !CONFIG.karaokeApp) { hooks.openPath(file); return { ok: true }; }
  if (process.platform === 'darwin') {
    execFile('open', mode === 'reveal' ? ['-R', file] : CONFIG.karaokeApp ? ['-a', CONFIG.karaokeApp, file] : [file], done);
  } else if (process.platform === 'win32') {
    if (mode === 'reveal') execFile('explorer.exe', [`/select,${file}`], () => {});
    else if (CONFIG.karaokeApp) execFile(CONFIG.karaokeApp, [file], done);
    else execFile('explorer.exe', [file], () => {});
  } else {
    execFile('xdg-open', [mode === 'reveal' ? path.dirname(file) : file], done);
  }
  return { ok: true };
}

// ---------- http ----------
const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

function json(req, res, code, obj) {
  const body = JSON.stringify(obj);
  const gz = /gzip/.test(req.headers['accept-encoding'] || '') && body.length > 2048;
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
  res.end(gz ? zlib.gzipSync(body) : body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } });
  });
}

function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > max) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

// Folder browser for the DJ console: subfolders of a path, plus drives and home as shortcuts.
function listDirs(dir) {
  const shortcuts = [];
  if (process.platform === 'win32') {
    for (const l of 'CDEFGHIJKLMNOPQRSTUVWXYZ') { const d = l + ':\\'; try { fs.accessSync(d); shortcuts.push({ name: `Drive ${l}:`, path: d }); } catch {} }
  } else if (process.platform === 'darwin') {
    try { for (const v of fs.readdirSync('/Volumes')) if (!v.startsWith('.')) shortcuts.push({ name: v, path: path.join('/Volumes', v) }); } catch {}
  } else {
    for (const base of ['/songs', '/media', '/mnt']) {
      try { if (fs.statSync(base).isDirectory()) shortcuts.push({ name: base, path: base }); } catch {}
    }
  }
  for (const r of CONFIG.roots) if (!shortcuts.some(s => s.path === r)) shortcuts.push({ name: path.basename(r) || r, path: r });
  if (!CONFIG.inDocker) shortcuts.push({ name: 'Home', path: os.homedir() });
  dir = path.resolve(dir || (shortcuts[0] && shortcuts[0].path) || os.homedir());
  let dirs = [], files = 0;
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || /^\$RECYCLE\.BIN$|^System Volume Information$/i.test(e.name)) continue;
      if (e.isDirectory()) dirs.push({ name: e.name, path: path.join(dir, e.name) });
      else if (/\.(cdg|mcg|zip|mp4|mkv|avi|kar)$/i.test(e.name)) files++;
    }
  } catch (err) { return { path: dir, parent: path.dirname(dir), dirs: [], karaokeFiles: 0, shortcuts, error: 'Cannot open this folder' }; }
  dirs.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }));
  return { path: dir, parent: path.dirname(dir) === dir ? null : path.dirname(dir), dirs, karaokeFiles: files, shortcuts };
}

const djAuthed = (req, url) => (req.headers['x-dj-pin'] || url.searchParams.get('pin')) === CONFIG.pin;
const recentRequests = new Map(); // device -> [timestamps], light flood control

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/logo') {
      const f = saved.logo && path.join(DATA, saved.logo);
      if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': saved.logo.endsWith('.png') ? 'image/png' : 'image/jpeg', 'Cache-Control': 'public, max-age=86400' });
      return fs.createReadStream(f).pipe(res);
    }

    // --- pages ---
    if (req.method === 'GET' && !p.startsWith('/api/')) {
      const file = p === '/' ? 'index.html' : p === '/dj' ? 'dj.html' : p === '/poster' ? 'poster.html' : p.slice(1);
      const full = path.join(PUB, path.normalize(file));
      if (!full.startsWith(PUB) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      return fs.createReadStream(full).pipe(res);
    }

    // --- singer API ---
    if (p === '/api/info') {
      const w = saved.wifi || {};
      return json(req, res, 200, { songs: index.songs.length, urls: lanUrls(), ...publicSummary(computeEtas()),
        wifi: w.ssid ? { ssid: w.ssid, password: w.password, security: w.security, hidden: !!w.hidden } : null,
        display: saved.display });
    }

    if (p === '/api/search') {
      const limit = Math.min(200, Number(url.searchParams.get('limit')) || 60);
      return json(req, res, 200, search(url.searchParams.get('q') || '', url.searchParams.get('artist') || '', limit, Number(url.searchParams.get('offset')) || 0));
    }

    if (p === '/api/events') {
      const device = String(url.searchParams.get('device') || '').slice(0, 64);
      if (!device) { res.writeHead(400); return res.end(); }
      sse(res);
      const c = { res, device };
      singerClients.add(c);
      send(res, singerPayload(device, computeEtas()));
      req.on('close', () => { singerClients.delete(c); broadcastDjOnly(); });
      broadcastDjOnly();
      return;
    }

    if (p === '/api/request' && req.method === 'POST') {
      const b = await readBody(req);
      const song = byId.get(String(b.songId));
      const name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 30);
      const device = String(b.device || '').slice(0, 64);
      if (!song) return json(req, res, 400, { error: 'Song not found' });
      if (!name) return json(req, res, 400, { error: 'Please enter your name' });
      if (!device) return json(req, res, 400, { error: 'Missing device id' });
      if (!state.settings.open) return json(req, res, 403, { error: 'Requests are closed right now' });
      const mine = state.requests.filter(r => r.device === device && (ACTIVE.has(r.status) || r.status === 'up'));
      if (mine.length >= CONFIG.maxPerSinger) return json(req, res, 429, { error: `You can have up to ${CONFIG.maxPerSinger} songs in the queue at once` });
      if (mine.some(r => r.songId === song.id)) return json(req, res, 409, { error: 'You already requested that song' });
      const times = (recentRequests.get(device) || []).filter(t => Date.now() - t < 60000);
      if (times.length >= 5) return json(req, res, 429, { error: 'Slow down a little!' });
      recentRequests.set(device, [...times, Date.now()]);
      const r = {
        id: crypto.randomBytes(5).toString('hex'), device, name,
        songId: song.id, title: song.title, artist: song.artist, format: song.format, disc: song.disc,
        file: song.file, audio: song.audio, folder: song.folder,
        status: 'pending', createdAt: Date.now(), updatedAt: Date.now(),
      };
      state.requests.push(r);
      broadcast([]);
      return json(req, res, 200, { ok: true, ticket: ticketView(r, computeEtas()) });
    }

    const cancel = p.match(/^\/api\/ticket\/(\w+)\/cancel$/);
    if (cancel && req.method === 'POST') {
      const b = await readBody(req);
      const r = state.requests.find(x => x.id === cancel[1]);
      if (!r || r.device !== b.device) return json(req, res, 404, { error: 'Not found' });
      if (ACTIVE.has(r.status)) touch(r, { status: 'cancelled' });
      broadcast([]);
      return json(req, res, 200, { ok: true });
    }

    // --- DJ API ---
    if (p.startsWith('/api/dj/')) {
      if (!djAuthed(req, url)) return json(req, res, 401, { error: 'Wrong PIN' });
      if (p === '/api/dj/events') {
        sse(res); djClients.add(res);
        send(res, djPayload(computeEtas()));
        req.on('close', () => djClients.delete(res));
        return;
      }
      if (p === '/api/dj/dirs') return json(req, res, 200, listDirs(url.searchParams.get('path')));
      if (p === '/api/dj/pin' && req.method === 'POST') {
        const b = await readBody(req);
        if (env.DJ_PIN) return json(req, res, 400, { error: 'The PIN is fixed by the DJ_PIN setting' });
        if (!/^\d{4,8}$/.test(String(b.pin || ''))) return json(req, res, 400, { error: 'PIN must be 4–8 digits' });
        CONFIG.pin = saved.pin = String(b.pin); saveConfig();
        return json(req, res, 200, { ok: true });
      }
      if (p === '/api/dj/config') return json(req, res, 200, { inDocker: CONFIG.inDocker, platform: process.platform, roots: CONFIG.roots, venueName: saved.venueName, wifi: saved.wifi, joinUrl: saved.joinUrl, display: saved.display, displayDefaults: DISPLAY_DEFAULTS, autoUrls: lanUrls(true), logo: saved.logo ? `/logo?v=${saved.logoVersion}` : null, urls: lanUrls() });
      if (req.method !== 'POST') return json(req, res, 405, { error: 'POST only' });
      if (p === '/api/dj/logo') {
        const ext = LOGO_TYPES[String(req.headers['content-type'] || '').split(';')[0].trim()];
        if (!ext) return json(req, res, 400, { error: 'Logo must be a PNG or JPG' });
        let buf;
        try { buf = await readRaw(req, 5 * 1024 * 1024); } catch { return json(req, res, 413, { error: 'Logo must be under 5 MB' }); }
        const isPng = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
        if (!(isPng || isJpg)) return json(req, res, 400, { error: 'That file is not a valid PNG or JPG' });
        for (const old of ['logo.png', 'logo.jpg']) fs.rmSync(path.join(DATA, old), { force: true });
        saved.logo = isPng ? 'logo.png' : 'logo.jpg';
        fs.writeFileSync(path.join(DATA, saved.logo), buf);
        saved.logoVersion = Date.now(); saveConfig(); broadcast([]);
        return json(req, res, 200, { ok: true, logo: `/logo?v=${saved.logoVersion}` });
      }
      const b = await readBody(req);
      if (p === '/api/dj/logo/remove') {
        for (const old of ['logo.png', 'logo.jpg']) fs.rmSync(path.join(DATA, old), { force: true });
        saved.logo = null; saveConfig(); broadcast([]);
        return json(req, res, 200, { ok: true });
      }
      if (p === '/api/dj/branding') {
        if (typeof b.venueName === 'string') saved.venueName = b.venueName.trim().slice(0, 60);
        if (b.wifi && typeof b.wifi === 'object') {
          saved.wifi = {
            ssid: String(b.wifi.ssid || '').slice(0, 64),
            password: String(b.wifi.password || '').slice(0, 64),
            security: ['WPA', 'WEP', 'nopass'].includes(b.wifi.security) ? b.wifi.security : 'WPA',
            hidden: !!b.wifi.hidden,
          };
        }
        if (typeof b.joinUrl === 'string') {
          let u = b.joinUrl.trim().slice(0, 200);
          if (u && !/^https?:\/\//i.test(u)) u = 'http://' + u;
          if (u) { try { new URL(u); } catch { return json(req, res, 400, { error: 'That request page address is not a valid web address' }); } }
          saved.joinUrl = u;
        }
        if (b.display && typeof b.display === 'object') {
          for (const k of Object.keys(DISPLAY_DEFAULTS)) {
            if (typeof b.display[k] === 'string') saved.display[k] = b.display[k].slice(0, 200);
          }
        }
        saveConfig(); broadcast([]);
        return json(req, res, 200, { ok: true });
      }
      if (p === '/api/dj/roots') {
        const roots = (Array.isArray(b.roots) ? b.roots : []).map(r => path.resolve(String(r))).filter((r, i, a) => r && a.indexOf(r) === i);
        if (!roots.length) return json(req, res, 400, { error: 'Pick at least one folder' });
        const missing = roots.filter(r => !fs.existsSync(r));
        if (missing.length === roots.length) return json(req, res, 400, { error: 'None of those folders can be found' });
        CONFIG.roots = roots; saveConfig();
        const ok = rescan();
        broadcast([]);
        return json(req, res, 200, { ok, count: index.songs.length, missing });
      }
      if (p === '/api/dj/login') return json(req, res, 200, { ok: true, urls: lanUrls() });
      if (p === '/api/dj/action') return json(req, res, 200, djAction(String(b.id || ''), String(b.action || ''), b));
      if (p === '/api/dj/file') {
        const r = state.requests.find(x => x.id === b.id);
        return json(req, res, 200, r ? openFile(r, b.mode === 'reveal' ? 'reveal' : 'open') : { error: 'Not found' });
      }
      if (p === '/api/dj/settings') {
        if (typeof b.open === 'boolean') state.settings.open = b.open;
        if (b.avgSlotMin) { state.settings.avgSlotMin = Math.min(15, Math.max(1, Number(b.avgSlotMin))); state.durations = []; }
        if (typeof b.message === 'string') state.settings.message = b.message.slice(0, 140);
        broadcast([]);
        return json(req, res, 200, { ok: true });
      }
      if (p === '/api/dj/clear') {
        state.requests = state.requests.filter(r => ACTIVE.has(r.status) || r.status === 'up');
        broadcast([]);
        return json(req, res, 200, { ok: true });
      }
      if (p === '/api/dj/rescan') {
        const ok = rescan();
        broadcast([]);
        return json(req, res, ok ? 200 : 503, ok ? { ok: true, count: index.songs.length } : { error: 'Song folder not found — is the drive connected?' });
      }
      if (p === '/api/dj/add') { // DJ adds a walk-up request
        const song = byId.get(String(b.songId));
        const name = String(b.name || '').trim().slice(0, 30);
        if (!song || !name) return json(req, res, 400, { error: 'Need song and name' });
        state.requests.push({ id: crypto.randomBytes(5).toString('hex'), device: 'dj-' + crypto.randomBytes(4).toString('hex'), name,
          songId: song.id, title: song.title, artist: song.artist, format: song.format, disc: song.disc,
          file: song.file, audio: song.audio, folder: song.folder,
          status: 'queued', createdAt: Date.now(), updatedAt: Date.now(), acceptedAt: Date.now() });
        broadcast([]);
        return json(req, res, 200, { ok: true });
      }
      return json(req, res, 404, { error: 'Unknown' });
    }
    json(req, res, 404, { error: 'Not found' });
  } catch (e) {
    console.error(e);
    if (!res.headersSent) json(req, res, 500, { error: 'Server error' });
  }
}

let djOnlyTimer = null;
function broadcastDjOnly() {
  clearTimeout(djOnlyTimer);
  djOnlyTimer = setTimeout(() => { const d = djPayload(computeEtas()); for (const r of djClients) send(r, d); }, 250);
}

function lanUrls(autoOnly) {
  if (!autoOnly && saved.joinUrl) return [saved.joinUrl, ...lanUrls(true)];
  if (CONFIG.publicUrl) return [CONFIG.publicUrl];
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  const urls = ips.map(ip => `http://${ip}:${CONFIG.port}`);
  if (CONFIG.httpsPort) urls.unshift(...ips.map(ip => `https://${ip}:${CONFIG.httpsPort}`));
  return urls;
}

// Self-signed certificate so phones get a "secure context" (needed for the screen wake lock).
function ensureCert() {
  const key = path.join(DATA, 'key.pem'), cert = path.join(DATA, 'cert.pem');
  if (!fs.existsSync(key) || !fs.existsSync(cert)) {
    const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4').map(i => 'IP:' + i.address);
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '825',
      '-subj', '/CN=karaoke.local', '-addext', `subjectAltName=DNS:localhost,${ips.join(',')}`], { stdio: 'ignore' });
  }
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

// ---------- start ----------
try { setIndex(JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'))); } catch { /* no cache yet */ }
const rootsChanged = JSON.stringify(index.roots) !== JSON.stringify(CONFIG.roots.filter(r => fs.existsSync(r)));
if (!index.songs.length || env.RESCAN === '1' || rootsChanged) rescan();
else console.log(`Loaded ${index.songs.length} songs from cache (scanned ${index.scannedAt}). Use "Rescan" on the DJ page after adding songs.`);

const server = http.createServer(handle);
server.on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${CONFIG.port} is already in use — is the karaoke server already running? Set PORT to use another.` : e.message);
  if (require.main === module) process.exit(1);
});
const ready = new Promise(resolve => server.listen(CONFIG.port, () => {
  resolve();
  if (CONFIG.httpsPort) {
    try { https.createServer(ensureCert(), handle).listen(CONFIG.httpsPort); }
    catch (e) { console.warn('HTTPS disabled:', e.message); CONFIG.httpsPort = null; }
  }
  console.log('\n🎤 Karaoke queue running');
  console.log('   Singers join at:', lanUrls().join('  or  ') || `http://localhost:${CONFIG.port}`);
  const djUrl = CONFIG.inDocker && CONFIG.publicUrl ? `${CONFIG.publicUrl.replace(/\/$/, '')}/dj` : `http://localhost:${CONFIG.port}/dj`;
  console.log(`   DJ console:       ${djUrl}    PIN: ${CONFIG.pin}\n`);
}));

module.exports = { CONFIG, hooks, ready, server, lanUrls, addRoot: dir => { if (!CONFIG.roots.includes(dir)) { CONFIG.roots = [...CONFIG.roots, dir]; saveConfig(); rescan(); broadcast([]); } } };
