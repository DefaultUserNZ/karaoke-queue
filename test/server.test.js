// Starts the real server on a free port with throwaway songs and data. Run with: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const PIN = '2468';
let base, child, tmp;

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); }).on('error', reject);
});
const get = (p, headers = {}) => fetch(base + p, { headers });
const post = (p, body, headers = {}) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const dj = { 'x-dj-pin': PIN };

// The first message a phone receives on its live-updates stream.
async function firstEvent(device) {
  const ac = new AbortController();
  const res = await fetch(`${base}/api/events?device=${device}`, { signal: ac.signal });
  const reader = res.body.getReader();
  let text = '', m;
  while (!(m = text.match(/^data: (.*)\n\n/m))) text += new TextDecoder().decode((await reader.read()).value);
  ac.abort();
  return JSON.parse(m[1]);
}

test.before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-server-'));
  const songs = path.join(tmp, 'songs');
  fs.mkdirSync(songs);
  for (const n of ['Adele - Hello', 'Abba - Waterloo', 'Oasis - Wonderwall']) {
    fs.writeFileSync(path.join(songs, `${n}.mp3`), n);
    fs.writeFileSync(path.join(songs, `${n}.cdg`), 'x');
  }
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: path.join(tmp, 'data'), KARAOKE_ROOTS: songs, DJ_PIN: PIN, HTTPS_PORT: '', MAX_PER_SINGER: '2' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await get('/api/info')).ok) return; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});

test.after(() => {
  child?.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('serves the phone, DJ and player pages', async () => {
  for (const p of ['/', '/dj', '/player', '/poster']) {
    const res = await get(p);
    assert.equal(res.status, 200, p);
    assert.match(res.headers.get('content-type'), /text\/html/, p);
  }
});

test('never serves files from outside the public folder', async () => {
  for (const p of ['/server.js', '/../server.js', '/%2e%2e/server.js', '/..%2fserver.js', '/public/../package.json', '/data/config.json']) {
    const res = await get(p);
    assert.equal(res.status, 404, p);
    assert.doesNotMatch(await res.text(), /require\(|"version"|"pin"/, p);
  }
});

test('songbook: info and search', async () => {
  assert.equal((await (await get('/api/info')).json()).songs, 3);
  const found = await (await get('/api/search?q=hello')).json();
  const songs = found.songs || found.results || found;
  assert.equal(songs[0].artist, 'Adele');
  assert.equal(songs[0].title, 'Hello');
  assert.equal(songs[0].file, undefined, 'phones must not see file paths');
});

test('DJ endpoints need the PIN', async () => {
  assert.equal((await post('/api/dj/action', { id: 'x', action: 'accept' })).status, 401);
  assert.equal((await post('/api/dj/action', { id: 'x', action: 'accept' }, { 'x-dj-pin': '0000' })).status, 401);
  assert.equal((await get('/api/dj/config')).status, 401);
  assert.equal((await get('/api/dj/config', dj)).status, 200);
  assert.equal((await get('/media/abc/audio')).status, 401);
});

test('a singer requests songs and the DJ declines one with a note', async () => {
  const songs = (await (await get('/api/search?q=')).json());
  const list = songs.songs || songs.results || songs;
  const id = t => list.find(s => s.title === t).id;
  const device = 'test-phone-1';

  assert.equal((await post('/api/request', { songId: id('Hello'), name: '', device })).status, 400, 'name is required');
  assert.equal((await post('/api/request', { songId: 'nope', name: 'Sam', device })).status, 400, 'song must exist');

  const first = await (await post('/api/request', { songId: id('Hello'), name: 'Sam', device })).json();
  assert.equal(first.ok, true);
  assert.equal((await post('/api/request', { songId: id('Hello'), name: 'Sam', device })).status, 409, 'no double requests');
  assert.equal((await post('/api/request', { songId: id('Waterloo'), name: 'Sam', device })).status, 200);
  assert.equal((await post('/api/request', { songId: id('Wonderwall'), name: 'Sam', device })).status, 429, 'limit per singer');

  const decline = await post('/api/dj/action', { id: first.ticket.id, action: 'reject', note: 'Not tonight' }, dj);
  assert.equal(decline.status, 200);

  const view = await firstEvent(device);
  const declined = view.tickets.find(t => t.id === first.ticket.id);
  assert.equal(declined.status, 'rejected');
  assert.equal(declined.note, 'Not tonight');
  assert.ok(view.tickets.some(t => t.title === 'Waterloo' && t.status !== 'rejected'));
});

// Keep last: it locks this test machine out of the DJ console.
test('repeated wrong PINs lock the address out, even with the right PIN', async () => {
  let res;
  for (let i = 0; i < 10; i++) res = await get('/api/dj/config', { 'x-dj-pin': String(1000 + i) });
  assert.equal(res.status, 429);
  const locked = await get('/api/dj/config', dj);
  assert.equal(locked.status, 429);
  assert.match((await locked.json()).error, /Too many wrong PINs/);
  assert.equal((await get('/api/player/events', dj)).status, 401);
  // singers are not affected
  assert.equal((await get('/api/info')).status, 200);
});
