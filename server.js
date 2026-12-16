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
const { scan, logSafe, VERSION: INDEX_VERSION } = require('./indexer');

// ---------- config ----------
const env = process.env;
const CONFIG = {
  roots: (env.KARAOKE_ROOTS || '').split(';').map(s => s.trim()).filter(Boolean),
  port: Number(env.PORT || 8080),
  httpsPort: env.HTTPS_PORT ? Number(env.HTTPS_PORT) : null,
  pin: env.DJ_PIN || '',                      // empty: a PIN is generated once and remembered
  avgSlotMin: Number(env.AVG_SLOT_MIN || 4.5),
  maxPerSinger: Number(env.MAX_PER_SINGER || 2),
  phoneTimeoutMin: Number(env.PHONE_TIMEOUT_MIN ?? 30), // phones with nothing queued disconnect after this long (0 = never)
  karaokeApp: env.KARAOKE_APP || '',          // e.g. "KaraFun" — used by the DJ "Open" button
  openWhich: env.OPEN_FILE || 'lyrics',       // 'lyrics' (.cdg/.mcg/.zip) or 'audio' (.mp3)
  publicUrl: env.PUBLIC_URL || '',            // address phones use, when it can't be detected (e.g. in Docker)
  inDocker: env.IN_DOCKER === '1',
  // Mac App Store build: sandboxed, so only folders picked in the app can be read and no other app can be started.
  sandboxed: env.KQ_SANDBOXED === '1',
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
  if (!/^\d{4,8}$/.test(saved.pin || '')) { saved.pin = String(crypto.randomInt(100000, 1000000)); fs.writeFileSync(CONFIG_FILE, JSON.stringify({ ...saved, roots: CONFIG.roots }, null, 1)); }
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
  if (!mounted.length) { console.warn(`! No song folders found (${CONFIG.roots.map(logSafe).join(', ')}). Is the drive plugged in?`); return false; }
  console.log('Scanning', mounted.map(logSafe).join(', '), '...');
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
if (!Number.isFinite(state.settings.phoneTimeoutMin)) state.settings.phoneTimeoutMin = CONFIG.phoneTimeoutMin;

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
    createdAt: r.createdAt, updatedAt: r.updatedAt, note: r.note || '',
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
const singerClients = new Set(); // { res, device, since, idleSince }
// Phones put to sleep (timed out or dropped by the DJ). They stay asleep until the singer taps
// Reconnect or sends a request, so an open page can't keep a phone's battery busy all night.
const asleep = new Set();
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
  return { type: 'state', tickets: mine, ...publicSummary(etas), phoneTimeoutMin: state.settings.phoneTimeoutMin || 0, now: Date.now() };
}

function djPayload(etas) {
  const extra = typeof playerView === 'function' ? { player: playerView() } : {};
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
    ...extra,
    mediaKinds: Object.fromEntries([current(), ...active()].filter(Boolean).map(r => [r.id, mediaKindCached(r)])),
    singersOnline: new Set([...singerClients].map(c => c.device).filter(d => !d.startsWith('display-'))).size,
    phones: phonesView(),
  };
}
const isOnline = device => [...singerClients].some(c => c.device === device);
const isDisplay = device => device.startsWith('display-');
const hasLive = device => state.requests.some(r => r.device === device && (ACTIVE.has(r.status) || r.status === 'up'));

// Tell a phone to go to sleep and close its connection. The long retry stops older pages
// from reconnecting straight away.
function sleepClient(c, reason) {
  try { c.res.write('retry: 86400000\n\n'); send(c.res, { type: 'sleep', reason }); c.res.end(); } catch {}
  singerClients.delete(c);
}
function sleepDevice(device, reason) {
  asleep.add(device);
  let n = 0;
  for (const c of [...singerClients]) if (c.device === device) { sleepClient(c, reason); n++; }
  broadcastDjOnly();
  return n;
}
function phonesView() {
  const now = Date.now(), byDevice = new Map();
  for (const c of singerClients) {
    if (isDisplay(c.device)) continue;
    const prev = byDevice.get(c.device);
    if (!prev || c.since < prev.since) byDevice.set(c.device, c);
  }
  return [...byDevice.values()].map(c => {
    const mine = state.requests.filter(r => r.device === c.device);
    const last = mine.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
    return { device: c.device, name: last ? last.name : '', live: mine.filter(r => ACTIVE.has(r.status) || r.status === 'up').length,
      connectedMin: Math.floor((now - c.since) / 60000), idleMin: hasLive(c.device) ? 0 : Math.floor((now - c.idleSince) / 60000) };
  }).sort((a, b) => b.live - a.live || b.idleMin - a.idleMin);
}

// Every 30s: phones with nothing in the queue for longer than the timeout are put to sleep.
setInterval(() => {
  const now = Date.now(), limit = (state.settings.phoneTimeoutMin || 0) * 60000;
  for (const c of [...singerClients]) {
    if (isDisplay(c.device)) continue;
    if (hasLive(c.device)) { c.idleSince = now; continue; }
    if (limit && now - c.idleSince >= limit) sleepDevice(c.device, 'idle');
  }
}, 30000);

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
      if (saved.player.onLoad === 'builtin') loadIntoPlayer(r);
      else if (saved.player.onLoad === 'external') launchExternal(r);
      break;
    }
    case 'done':
      if (r && r.status === 'up') finishCurrent();
      if (r && player.requestId === r.id) stopPlayer();
      break;
    case 'requeue':
      if (!r || !['up', 'done', 'rejected'].includes(r.status)) break;
      if (player.requestId === r.id) stopPlayer();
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
const hooks = { openPath: null, revealPath: null, ensurePlayer: null }; // ensurePlayer: desktop app opens the player window when a song is loaded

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


// ---------- built-in karaoke player ----------
// One "main" player window plays the audio; any number of "screen" windows show the lyrics in sync.
// The main player reports its position; screens follow that clock.
const PLAYER_DEFAULTS = { onLoad: 'builtin', app: 'default', customPath: '', customArgs: '{file}', autoFinish: true, fullscreen: true, autoPlay: true, countdown: 10,
  audioDevice: '', audioDeviceLabel: '', autoOpenPlayer: true };
saved.player = { ...PLAYER_DEFAULTS, ...(saved.player || {}) };
// v1.3: loading a song now shows the singer's name, counts down and plays. Turn that on once for older setups.
if (!saved.player.countdownV13) { saved.player.autoPlay = true; saved.player.countdownV13 = true; }

const playerClients = new Set(); // { res, role, id }
let player = { loadId: 0, startAt: 0, requestId: null, kind: null, title: '', artist: '', singer: '', status: 'idle', position: 0, duration: 0, at: Date.now(), volume: 1, error: '', notice: '',
  outputs: [], sink: { ok: true, label: '', error: '' } }; // outputs/sink: the main player window's sound devices

const MEDIA_TYPES = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.mkv': 'video/x-matroska', '.webm': 'video/webm', '.mov': 'video/quicktime', '.cdg': 'application/octet-stream' };
const VIDEO_EXT = /\.(mp4|mkv|webm|mov|avi|mpg|mpeg|wmv|vob)$/i;

// Minimal ZIP reader (stored + deflate), for MP3+G .zip songs. Extracted once into data/cache.
function extractZip(file) {
  const dir = path.join(DATA, 'cache', crypto.createHash('sha1').update(file).digest('hex').slice(0, 16));
  if (fs.existsSync(path.join(dir, '.done'))) return dir;
  const b = fs.readFileSync(file);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 70000); i--) if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Not a zip file');
  let p = b.readUInt32LE(eocd + 16);
  const count = b.readUInt16LE(eocd + 10);
  fs.mkdirSync(dir, { recursive: true });
  for (let n = 0; n < count && b.readUInt32LE(p) === 0x02014b50; n++) {
    const method = b.readUInt16LE(p + 10), csize = b.readUInt32LE(p + 20);
    const nameLen = b.readUInt16LE(p + 28), extraLen = b.readUInt16LE(p + 30), commentLen = b.readUInt16LE(p + 32);
    const local = b.readUInt32LE(p + 42);
    const name = b.toString('latin1', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    const ext = path.extname(name).toLowerCase();
    if (!['.mp3', '.cdg', '.ogg', '.wav', '.m4a'].includes(ext) || name.includes('__MACOSX')) continue;
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const raw = b.subarray(start, start + csize);
    const data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null;
    if (data) fs.writeFileSync(path.join(dir, 'song' + ext), data);
  }
  fs.writeFileSync(path.join(dir, '.done'), '');
  return dir;
}

// What can be played for a request: { kind: 'cdg' | 'video' | 'mcg' | 'missing', audio, graphics, video }
function resolveMedia(r) {
  const f = r.file;
  if (!f || !fs.existsSync(f)) return { kind: 'missing' };
  if (/\.zip$/i.test(f)) {
    try {
      const dir = extractZip(f);
      const pick = re => { const n = fs.readdirSync(dir).find(x => re.test(x)); return n ? path.join(dir, n) : null; };
      const audio = pick(/\.(mp3|ogg|wav|m4a)$/i), graphics = pick(/\.cdg$/i);
      return audio && graphics ? { kind: 'cdg', audio, graphics } : { kind: 'missing' };
    } catch { return { kind: 'missing' }; }
  }
  if (VIDEO_EXT.test(f)) return { kind: 'video', video: f };
  // Paired audio + graphics: prefer a standard .cdg next to it even if the index points at a .mcg
  const base = f.replace(/\.[^.]+$/, '');
  const dir = path.dirname(f), stem = path.basename(base).toLowerCase();
  let names = [];
  try { names = fs.readdirSync(dir).filter(n => n.replace(/\.[^.]+$/, '').replace(/\.(cdg|mcg)$/i, '').toLowerCase() === stem); } catch {}
  const cdg = names.find(n => /\.cdg$/i.test(n));
  const audioName = names.find(n => /\.(mp3|ogg|wav|m4a)$/i.test(n));
  const audio = r.audio && fs.existsSync(r.audio) ? r.audio : audioName ? path.join(dir, audioName) : null;
  if (cdg && audio) return { kind: 'cdg', audio, graphics: path.join(dir, cdg) };
  if (names.some(n => /\.mcg$/i.test(n))) return { kind: 'mcg', audio };
  return { kind: 'missing' };
}

function sendFileRanged(req, res, file) {
  let stat;
  try { stat = fs.statSync(file); } catch { res.writeHead(404); return res.end(); }
  const type = MEDIA_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m) {
    const start = m[1] ? Number(m[1]) : Math.max(0, stat.size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
    if (start >= stat.size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); return res.end(); }
    res.writeHead(206, { 'Content-Type': type, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

const kindCache = new Map();
function mediaKindCached(r) {
  if (!kindCache.has(r.id)) { let k = 'missing'; try { k = resolveMedia(r).kind; } catch {} kindCache.set(r.id, k); }
  return kindCache.get(r.id);
}
const playerCounts = () => {
  const c = { main: 0, screen: 0 };
  for (const x of playerClients) c[x.role === 'main' ? 'main' : 'screen']++;
  return c;
};
function playerView() { return { ...player, screens: playerCounts(), settings: saved.player }; }
function playerPayload() {
  const etas = computeEtas();
  return { type: 'state', now: Date.now(), player: playerView(), ...publicSummary(etas), joinUrl: lanUrls()[0] || '' };
}
function broadcastPlayer(extra) {
  const msg = playerPayload();
  for (const c of playerClients) send(c.res, msg);
  if (extra) for (const c of playerClients) if (c.role === 'main') send(c.res, extra);
  const d = { type: 'player', now: Date.now(), player: playerView() };
  for (const res of djClients) send(res, d);
}

function loadIntoPlayer(r, { autoPlay = saved.player.autoPlay } = {}) {
  const media = resolveMedia(r);
  player = { ...player, loadId: player.loadId + 1, requestId: r.id, kind: media.kind, title: r.title, artist: r.artist, singer: r.name,
    status: media.kind === 'cdg' || media.kind === 'video' || (media.kind === 'mcg' && media.audio) ? 'loaded' : 'error', position: 0, duration: 0, at: Date.now(),
    // CAVS .mcg lyrics are a closed format: play the music and show the song title instead of lyrics.
    notice: media.kind === 'mcg' ? 'Lyrics for this song are in a CAVS .mcg file, which can’t be shown — music only' : '',
    error: media.kind === 'mcg' && !media.audio ? 'This song has no MP3 next to its .mcg file' : media.kind === 'missing' ? 'Song file not found — is the drive connected?' : '' };
  // Every screen counts down to the same moment; the main player starts the song when it's reached.
  player.startAt = autoPlay && player.status === 'loaded' ? Date.now() + saved.player.countdown * 1000 : 0;
  if (!playerCounts().main && saved.player.autoOpenPlayer && hooks.ensurePlayer) hooks.ensurePlayer();
  broadcastPlayer();
}
function stopPlayer() {
  player = { ...player, startAt: 0, requestId: null, kind: null, status: 'idle', position: 0, duration: 0, at: Date.now(), error: '', loadId: player.loadId + 1 };
  broadcastPlayer({ type: 'cmd', cmd: 'stop' });
}
function playerCommand(cmd, value) {
  if (!player.requestId && cmd !== 'volume') return { error: 'Nothing loaded — press Load on a request first' };
  if (cmd === 'volume') player.volume = Math.min(1, Math.max(0, Number(value)));
  if (!playerCounts().main && cmd !== 'volume') return { error: 'No player window is open — open the Player screen first' };
  if (cmd !== 'volume') player.startAt = 0; // the DJ took over: cancel the countdown
  broadcastPlayer({ type: 'cmd', cmd, value });
  return { ok: true };
}
function playerReport(b) {
  if (b.loadId !== player.loadId) return; // report for an older song
  const prev = player.status;
  player.status = ['loaded', 'playing', 'paused', 'ended', 'error'].includes(b.status) ? b.status : player.status;
  if (player.status !== 'loaded') player.startAt = 0;
  player.position = Number(b.position) || 0;
  player.duration = Number(b.duration) || player.duration;
  player.at = Date.now();
  if (b.error) player.error = String(b.error).slice(0, 200);
  // Only a song that actually played counts as finished (guards against a stray 'ended' right after loading).
  if (b.sink) player.sink = { ok: !!b.sink.ok, label: String(b.sink.label || '').slice(0, 120), error: String(b.sink.error || '').slice(0, 200) };
  if (player.status === 'ended' && prev !== 'ended' && saved.player.autoFinish && player.position > 5) {
    const cur = current();
    if (cur && cur.id === player.requestId) { finishCurrent(); broadcast([]); }
    stopPlayer(); // back to the "coming up" screen
    return;
  }
  broadcastPlayer();
}

// External karaoke apps
function knownApps() {
  const plat = process.platform, la = env.LOCALAPPDATA || '', pf = env.ProgramFiles || 'C:\\Program Files', pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  // Only apps that load a song handed to them on the command line. OpenKJ and KaraFun ignore files
  // passed this way (they only load from their own song lists), so they are not offered.
  const cands = plat === 'darwin' ? { vlc: ['/Applications/VLC.app'] }
    : plat === 'win32' ? { vlc: [`${pf}\\VideoLAN\\VLC\\vlc.exe`, `${pf86}\\VideoLAN\\VLC\\vlc.exe`] }
    : { vlc: ['/usr/bin/vlc', '/snap/bin/vlc'] };
  const names = { vlc: 'VLC' };
  const out = [{ id: 'default', name: 'System default app', found: true }];
  if (CONFIG.sandboxed) return out;
  for (const [id, paths] of Object.entries(cands)) {
    const p = paths.find(x => { try { return fs.existsSync(x); } catch { return false; } });
    out.push({ id, name: names[id], found: !!p, path: p || '' });
  }
  out.push({ id: 'custom', name: 'Other app…', found: true });
  return out;
}

function launchExternal(r) {
  if (CONFIG.inDocker) return { error: 'External apps are not available in Docker — use the built-in player or Copy path' };
  const media = resolveMedia(r);
  const lyrics = media.graphics || r.file, audio = media.audio || r.audio || '', video = media.video || '';
  const file = video || lyrics;
  if (!file || !fs.existsSync(file)) return { error: 'File not found — is the drive connected?' };
  const s = saved.player, done = err => err && console.warn('launch failed:', err.message);
  const app = knownApps().find(a => a.id === s.app) || { id: 'default' };
  const mac = process.platform === 'darwin';
  if (app.id === 'vlc' && app.path) {
    const bin = mac ? path.join(app.path, 'Contents/MacOS/VLC') : app.path;
    // Windows/Linux VLC reuses its open window with --one-instance. macOS VLC has no such option,
    // so there we close the VLC we opened for the previous song before starting the next one.
    const args = [...(mac ? [] : ['--one-instance']), ...(s.fullscreen ? ['--fullscreen'] : []), '--no-video-title-show', '--play-and-exit', file];
    if (!video && audio && /\.cdg$/i.test(lyrics)) args.push(`:input-slave=${audio}`);
    if (mac && lastVlc && lastVlc.exitCode === null) { try { lastVlc.kill(); } catch {} }
    const child = spawnDetached(bin, args);
    if (mac) lastVlc = child;
    return { ok: true };
  }
  if (app.id === 'custom' && s.customPath) {
    if (mac && /\.app\/?$/i.test(s.customPath)) { execFile('open', ['-a', s.customPath, file], done); return { ok: true }; }
    const vals = { file, lyrics, audio, video, folder: path.dirname(file) };
    const args = (s.customArgs || '{file}').match(/"[^"]*"|\S+/g).map(a => a.replace(/^"|"$/g, '').replace(/\{(\w+)\}/g, (m, k) => vals[k] ?? m));
    spawnDetached(s.customPath, args);
    return { ok: true };
  }
  return openFile({ ...r, file }, 'open');
}
let lastVlc = null;
function spawnDetached(bin, args) {
  try { const c = require('child_process').spawn(bin, args, { detached: true, stdio: 'ignore' }); c.on('error', e => console.warn('launch failed:', e.message)); c.unref(); return c; }
  catch (e) { console.warn('launch failed:', e.message); return null; }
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
  if (CONFIG.sandboxed) {
    // Only the song folders the DJ picked in the app can be read (added below); new ones come from the app's folder dialog.
  } else if (process.platform === 'win32') {
    for (const l of 'CDEFGHIJKLMNOPQRSTUVWXYZ') { const d = l + ':\\'; try { fs.accessSync(d); shortcuts.push({ name: `Drive ${l}:`, path: d }); } catch {} }
  } else if (process.platform === 'darwin') {
    try { for (const v of fs.readdirSync('/Volumes')) if (!v.startsWith('.')) shortcuts.push({ name: v, path: path.join('/Volumes', v) }); } catch {}
  } else {
    for (const base of ['/songs', '/media', '/mnt']) {
      try { if (fs.statSync(base).isDirectory()) shortcuts.push({ name: base, path: base }); } catch {}
    }
  }
  for (const r of CONFIG.roots) if (!shortcuts.some(s => s.path === r)) shortcuts.push({ name: path.basename(r) || r, path: r });
  if (!CONFIG.inDocker && !CONFIG.sandboxed) shortcuts.push({ name: 'Home', path: os.homedir() });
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

// DJ PIN check. Constant-time compare, and an address that gets the PIN wrong too often is locked out
// for a while, so the PIN can't be guessed by trying every number from another device on the Wi-Fi.
const PIN_MAX_FAILS = 10, PIN_WINDOW_MS = 10 * 60000, PIN_LOCK_MS = 15 * 60000;
const pinFails = new Map(); // address -> { n, first, lockedUntil }
const isLoopback = a => a === '127.0.0.1' || a === '::1';
// Behind a tunnel or reverse proxy on this computer (e.g. Cloudflare Tunnel) every request arrives from
// 127.0.0.1, so use the address the proxy passes on. Forwarded headers are trusted only from loopback.
function clientAddr(req) {
  const sock = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  if (!isLoopback(sock)) return sock;
  const fwd = req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
  return fwd ? 'fwd:' + fwd : sock;
}
const pinLocked = req => { const f = pinFails.get(clientAddr(req)); return !!f && f.lockedUntil > Date.now(); };
function pinMatches(given) {
  const a = Buffer.from(String(given || '')), b = Buffer.from(String(CONFIG.pin));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function djAuthed(req, url) {
  const addr = clientAddr(req), now = Date.now();
  const ok = pinMatches(req.headers['x-dj-pin'] || url.searchParams.get('pin'));
  // This computer itself is never locked out (open player windows retry with an old PIN after a PIN change).
  if (isLoopback(addr)) return ok;
  let f = pinFails.get(addr);
  if (f && f.lockedUntil > now) return false;
  if (ok) { pinFails.delete(addr); return true; }
  if (!f || now - f.first > PIN_WINDOW_MS) f = { n: 0, first: now, lockedUntil: 0 };
  f.n++;
  if (f.n >= PIN_MAX_FAILS) { f.lockedUntil = now + PIN_LOCK_MS; console.warn(`[security] ${logSafe(addr)} locked out of the DJ console for 15 min after ${f.n} wrong PINs`); }
  pinFails.set(addr, f);
  if (pinFails.size > 5000) for (const [k, v] of pinFails) if (v.lockedUntil < now && now - v.first > PIN_WINDOW_MS) pinFails.delete(k);
  return false;
}
const denyDj = (req, res) => json(req, res, pinLocked(req) ? 429 : 401, { error: pinLocked(req) ? 'Too many wrong PINs. Try again in 15 minutes.' : 'Wrong PIN' });
const recentRequests = new Map(); // device -> [timestamps], light flood control

const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'no-referrer' };

async function handle(req, res) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/logo') {
      const f = saved.logo && path.join(DATA, saved.logo);
      if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': saved.logo.endsWith('.png') ? 'image/png' : 'image/jpeg', 'Cache-Control': 'public, max-age=86400' });
      return fs.createReadStream(f).pipe(res);
    }

    // --- player media + events (need the DJ PIN; player windows carry it) ---
    const mm = p.match(/^\/media\/(\w+)\/(audio|graphics|video)$/);
    if (mm) {
      if (!djAuthed(req, url)) { res.writeHead(401); return res.end(); }
      const r = state.requests.find(x => x.id === mm[1]);
      const media = r ? resolveMedia(r) : {};
      const file = media[mm[2]];
      if (!file) { res.writeHead(404); return res.end(); }
      return sendFileRanged(req, res, file);
    }
    if (p === '/api/player/events') {
      if (!djAuthed(req, url)) { res.writeHead(401); return res.end(); }
      sse(res);
      const c = { res, role: url.searchParams.get('role') === 'main' ? 'main' : 'screen' };
      playerClients.add(c);
      send(res, playerPayload());
      req.on('close', () => { playerClients.delete(c); broadcastPlayer(); });
      broadcastPlayer();
      return;
    }
    if (p === '/api/player/outputs' && req.method === 'POST') { // main player lists its sound devices
      if (!djAuthed(req, url)) return denyDj(req, res);
      const b = await readBody(req);
      player.outputs = (Array.isArray(b.outputs) ? b.outputs : []).slice(0, 30).map(o => ({ id: String(o.id || '').slice(0, 200), label: String(o.label || '').slice(0, 120) }));
      if (b.sink) player.sink = { ok: !!b.sink.ok, label: String(b.sink.label || '').slice(0, 120), error: String(b.sink.error || '').slice(0, 200) };
      broadcastPlayer();
      return json(req, res, 200, { ok: true });
    }
    if (p === '/api/player/report' && req.method === 'POST') {
      if (!djAuthed(req, url)) return denyDj(req, res);
      playerReport(await readBody(req));
      return json(req, res, 200, { ok: true });
    }

    // --- pages ---
    if (req.method === 'GET' && !p.startsWith('/api/')) {
      const file = p === '/' ? 'index.html' : p === '/dj' ? 'dj.html' : p === '/poster' ? 'poster.html' : p === '/player' ? 'player.html' : p.slice(1);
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
      if (url.searchParams.get('wake') === '1') asleep.delete(device);
      const c = { res, device, since: Date.now(), idleSince: Date.now() };
      if (asleep.has(device)) { sleepClient(c, 'asleep'); return; }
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
      asleep.delete(device); // sending a request wakes a sleeping phone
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
      if (!djAuthed(req, url)) return denyDj(req, res);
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
      if (p === '/api/dj/apps') return json(req, res, 200, { apps: knownApps(), settings: saved.player });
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
      if (p === '/api/dj/player') {
        const r = b.id ? state.requests.find(x => x.id === b.id) : null;
        if (b.cmd === 'load') return json(req, res, 200, r ? (loadIntoPlayer(r), { ok: true }) : { error: 'Not found' });
        if (b.cmd === 'external') return json(req, res, 200, r ? launchExternal(r) : { error: 'Not found' });
        if (b.cmd === 'stop') { stopPlayer(); return json(req, res, 200, { ok: true }); }
        return json(req, res, 200, playerCommand(String(b.cmd || ''), b.value));
      }
      if (p === '/api/dj/player-settings') {
        const s = saved.player;
        if (['builtin', 'external', 'none'].includes(b.onLoad)) s.onLoad = b.onLoad;
        if (typeof b.app === 'string') s.app = b.app.slice(0, 40);
        if (typeof b.customPath === 'string') s.customPath = b.customPath.slice(0, 500);
        if (typeof b.customArgs === 'string') s.customArgs = b.customArgs.slice(0, 300);
        for (const k of ['autoFinish', 'fullscreen', 'autoPlay', 'autoOpenPlayer']) if (typeof b[k] === 'boolean') s[k] = b[k];
        if (Number.isFinite(Number(b.countdown)) && b.countdown !== '' && b.countdown != null) s.countdown = Math.min(60, Math.max(3, Math.round(Number(b.countdown))));
        if (typeof b.audioDevice === 'string') { s.audioDevice = b.audioDevice.slice(0, 200); s.audioDeviceLabel = String(b.audioDeviceLabel || '').slice(0, 120); }
        saveConfig(); broadcastPlayer();
        return json(req, res, 200, { ok: true });
      }
      if (p === '/api/dj/file') {
        const r = state.requests.find(x => x.id === b.id);
        return json(req, res, 200, r ? (b.mode === 'reveal' ? openFile({ ...r, file: resolveMedia(r).graphics || r.file }, 'reveal') : launchExternal(r)) : { error: 'Not found' });
      }
      if (p === '/api/dj/settings') {
        if (typeof b.open === 'boolean') state.settings.open = b.open;
        if (b.avgSlotMin) { state.settings.avgSlotMin = Math.min(15, Math.max(1, Number(b.avgSlotMin))); state.durations = []; }
        if (typeof b.message === 'string') state.settings.message = b.message.slice(0, 140);
        if (b.phoneTimeoutMin !== undefined && Number.isFinite(Number(b.phoneTimeoutMin))) state.settings.phoneTimeoutMin = Math.min(240, Math.max(0, Math.round(Number(b.phoneTimeoutMin))));
        broadcast([]);
        return json(req, res, 200, { ok: true });
      }
      if (p === '/api/dj/drop') { // disconnect one phone, or every phone with nothing in the queue
        let n = 0;
        if (b.idle) { for (const d of new Set([...singerClients].map(c => c.device))) if (!isDisplay(d) && !hasLive(d)) n += sleepDevice(d, 'dropped'); }
        else if (b.device && !isDisplay(String(b.device))) n = sleepDevice(String(b.device), 'dropped');
        return json(req, res, 200, { ok: true, dropped: n });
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
const oldRules = (index.version || 1) !== INDEX_VERSION; // song names were read with older rules
if (oldRules && index.songs.length) console.log('Song naming rules have changed: rescanning.');
if (!index.songs.length || env.RESCAN === '1' || rootsChanged || oldRules) rescan();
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
  console.log('   Singers join at:', logSafe(lanUrls().join('  or  ') || `http://localhost:${CONFIG.port}`));
  const djUrl = CONFIG.inDocker && CONFIG.publicUrl ? `${CONFIG.publicUrl.replace(/\/$/, '')}/dj` : `http://localhost:${CONFIG.port}/dj`;
  console.log(`   DJ console:       ${logSafe(djUrl)}    PIN: ${logSafe(CONFIG.pin)}\n`);
}));

module.exports = { CONFIG, hooks, ready, server, lanUrls, playerSettings: () => saved.player, addRoot: dir => { if (!CONFIG.roots.includes(dir)) { CONFIG.roots = [...CONFIG.roots, dir]; saveConfig(); rescan(); broadcast([]); } } };
