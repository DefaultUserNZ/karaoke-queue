// Desktop app (Mac + Windows): runs the karaoke server inside the app and opens the DJ console.
'use strict';
const { app, BrowserWindow, dialog, shell, ipcMain, screen, Menu, powerSaveBlocker, clipboard, session, nativeImage } = require('electron');
const path = require('path');
const net = require('net');
const fs = require('fs');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

// Mac App Store build: the app is sandboxed, so it can only read song folders the DJ picked in the
// folder dialog. Each pick is saved as a security-scoped bookmark and reopened at every launch.
const MAS = process.mas === true;
const accessFile = () => path.join(app.getPath('userData'), 'folder-access.json');
function readAccess() { try { return JSON.parse(fs.readFileSync(accessFile(), 'utf8')) || {}; } catch { return {}; } }
function startAccess(bookmark) {
  try { app.startAccessingSecurityScopedResource(bookmark); } catch (e) { console.warn('folder access failed:', e.message); }
}
function rememberFolder(dir, bookmark) {
  const saved = readAccess();
  saved[dir] = bookmark;
  fs.writeFileSync(accessFile(), JSON.stringify(saved, null, 1));
  startAccess(bookmark);
}

let kq = null;          // the karaoke server module
let base = '';          // http://localhost:PORT
let djWin = null, displayWin = null;
let quitting = false;

// First free port from 8080 upwards, on all interfaces (phones connect over Wi-Fi).
function freePort(start) {
  return new Promise(resolve => {
    const tryPort = p => {
      const s = net.createServer();
      s.once('error', () => (p < start + 30 ? tryPort(p + 1) : resolve(start)));
      s.once('listening', () => s.close(() => resolve(p)));
      s.listen(p, '0.0.0.0');
    };
    tryPort(start);
  });
}

const singerUrl = () => (kq.lanUrls()[0] || base);

function isLocal(url) { try { return new URL(url).origin === base; } catch { return false; } }

function guardNavigation(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isLocal(url)) {
      if (url.includes('/poster') && !url.includes('print=1')) { openDisplay(false); return { action: 'deny' }; }
      return { action: 'allow', overrideBrowserWindowOptions: { width: 1000, height: 800, autoHideMenuBar: true } };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!isLocal(url)) { e.preventDefault(); shell.openExternal(url); } });
}

function openDj() {
  if (djWin) { djWin.show(); djWin.focus(); return; }
  djWin = new BrowserWindow({
    width: 1400, height: 900, minWidth: 760, minHeight: 560,
    title: 'Karaoke Queue — DJ Console', backgroundColor: '#0e0b18', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  guardNavigation(djWin);
  djWin.loadURL(`${base}/dj#pin=${kq.CONFIG.pin}`);
  djWin.on('page-title-updated', e => { e.preventDefault(); djWin.setTitle(`Karaoke Queue — DJ Console   ·   Singers: ${singerUrl()}`); });
  djWin.on('close', e => {
    if (quitting) return;
    const choice = dialog.showMessageBoxSync(djWin, {
      type: 'question', buttons: ['Keep running', 'Quit'], defaultId: 0, cancelId: 0,
      message: 'Quit Karaoke Queue?',
      detail: 'Quitting stops the request server — singers’ phones will disconnect. Their queue is saved for next time.',
    });
    if (choice === 0) e.preventDefault(); else { quitting = true; app.quit(); }
  });
  djWin.on('closed', () => { djWin = null; });
}

// Join screen: full screen on the second display when there is one.
function openDisplay(second) {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const other = displays.find(d => d.id !== primary.id);
  const target = second && other ? other : null;
  if (displayWin) displayWin.close();
  displayWin = new BrowserWindow({
    ...(target ? { x: target.bounds.x, y: target.bounds.y, width: target.bounds.width, height: target.bounds.height, fullscreen: true }
      : { width: 1280, height: 760 }),
    title: 'Karaoke Queue — Join Screen', backgroundColor: '#120d1f', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  guardNavigation(displayWin);
  displayWin.loadURL(`${base}/poster?display=1`);
  displayWin.on('closed', () => { displayWin = null; });
  if (second && !other) {
    dialog.showMessageBox({ type: 'info', message: 'Only one screen found',
      detail: 'Connect a TV or second monitor, then choose Karaoke ▸ Join Screen on Second Display again. For now the join screen opened in a window — press F for full screen.' });
  }
}

// Karaoke player: one main window (plays the sound) plus any number of lyrics screens, one per display.
let mainPlayer = null;
const screenPlayers = new Set();
const displayName = (d, i) => `${d.label || `Display ${i + 1}`} (${d.size.width}×${d.size.height})${d.id === screen.getPrimaryDisplay().id ? ' — main screen' : ''}`;
function usedDisplayIds() {
  return new Set([mainPlayer, ...screenPlayers].filter(Boolean).map(w => screen.getDisplayMatching(w.getBounds()).id));
}
function openPlayer(role, displayId, { quiet = false } = {}) {
  role = role === 'main' ? 'main' : 'screen';
  const displays = screen.getAllDisplays(), primary = screen.getPrimaryDisplay();
  let target = displays.find(d => d.id === displayId);
  if (!target && displayId === undefined) {
    // Default: the first external display not already showing a player.
    const used = usedDisplayIds();
    target = displays.find(d => d.id !== primary.id && !used.has(d.id));
  }
  if (role === 'main' && mainPlayer) {
    if (target) { mainPlayer.setFullScreen(false); mainPlayer.setBounds(target.bounds); mainPlayer.setFullScreen(true); }
    mainPlayer.show(); mainPlayer.focus(); return;
  }
  const full = target && target.id !== primary.id;
  const win = new BrowserWindow({
    show: false,
    ...(target ? { x: target.bounds.x + 40, y: target.bounds.y + 40, width: Math.min(1280, target.bounds.width - 80), height: Math.min(760, target.bounds.height - 80) } : { width: 1280, height: 760 }),
    title: role === 'main' ? 'Karaoke Player' : 'Karaoke Lyrics Screen', backgroundColor: '#000000', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false },
  });
  if (full) { win.setBounds(target.bounds); win.setFullScreen(true); }
  // Opened automatically on the DJ's only screen: don't jump in front of the console.
  if (quiet && !full) win.showInactive(); else win.show();
  guardNavigation(win);
  win.loadURL(`${base}/player?role=${role}#pin=${kq.CONFIG.pin}`);
  if (role === 'main') { mainPlayer = win; win.on('closed', () => { mainPlayer = null; }); }
  else { screenPlayers.add(win); win.on('closed', () => screenPlayers.delete(win)); }
}
function playerMenu() {
  const ds = screen.getAllDisplays();
  return [
    { label: 'Open Player (plays sound)', accelerator: 'CmdOrCtrl+4', click: () => openPlayer('main') },
    { label: 'Move Player to', submenu: ds.map((d, i) => ({ label: displayName(d, i), click: () => openPlayer('main', d.id) })) },
    { type: 'separator' },
    { label: 'Add Lyrics Screen', accelerator: 'CmdOrCtrl+5', click: () => openPlayer('screen') },
    { label: 'Add Lyrics Screen on', submenu: ds.map((d, i) => ({ label: displayName(d, i), click: () => openPlayer('screen', d.id) })) },
    { label: 'Close All Lyrics Screens', click: () => [...screenPlayers].forEach(w => w.close()) },
    { type: 'separator' },
    { label: 'Full Screen: press F in a player window', enabled: false },
  ];
}

function printPoster() {
  const w = new BrowserWindow({ width: 900, height: 1100, autoHideMenuBar: true, title: 'Join poster' });
  guardNavigation(w);
  w.loadURL(`${base}/poster?print=1`);
}

function showInfo() {
  const r = dialog.showMessageBoxSync(djWin || undefined, {
    type: 'info', buttons: ['Copy singer address', 'OK'], defaultId: 1,
    message: 'Connection details',
    detail: `Singers open (same Wi-Fi):\n${kq.lanUrls().join('\n') || base}\n\nDJ console from another device:\n${singerUrl().replace(/\/$/, '')}/dj\nDJ PIN: ${kq.CONFIG.pin}`,
  });
  if (r === 0) clipboard.writeText(singerUrl());
}

// About: credits SoundBitch. macOS shows these in its own About panel; Windows gets a Help › About box.
const CREATOR_URL = 'https://soundbitch.nz';
const COPYRIGHT = `© ${new Date().getFullYear()} SoundBitch`;
const CREDITS = 'Created by SoundBitch\nsoundbitch.nz';
function setAbout() {
  app.setAboutPanelOptions({ applicationName: 'Karaoke Queue', applicationVersion: app.getVersion(), version: '', copyright: COPYRIGHT, credits: CREDITS, website: CREATOR_URL });
}
async function showAbout() {
  const { response } = await dialog.showMessageBox({
    type: 'none', title: 'About Karaoke Queue', message: `Karaoke Queue ${app.getVersion()}`,
    detail: `${CREDITS}\n\n${COPYRIGHT}`, buttons: ['Visit soundbitch.nz', 'OK'], defaultId: 1, cancelId: 1,
    icon: nativeImage.createFromPath(path.join(__dirname, '..', 'public', 'img', 'soundbitch.png')),
  });
  if (response === 0) shell.openExternal(CREATOR_URL);
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'Karaoke',
      submenu: [
        { label: 'DJ Console', accelerator: 'CmdOrCtrl+1', click: openDj },
        { label: 'Join Screen', accelerator: 'CmdOrCtrl+2', click: () => openDisplay(false) },
        { label: 'Join Screen on Second Display', accelerator: 'CmdOrCtrl+3', click: () => openDisplay(true) },
        { label: 'Print Join Poster…', accelerator: 'CmdOrCtrl+P', click: printPoster },
        { type: 'separator' },
        { label: 'Singer Address && DJ PIN…', click: showInfo },
        { label: 'Copy Singer Address', click: () => clipboard.writeText(singerUrl()) },
        { label: 'Open in Web Browser', click: () => shell.openExternal(`${base}/dj`) },
        { label: 'Open Data Folder', click: () => shell.openPath(process.env.DATA_DIR) },
        ...(isMac ? [] : [{ type: 'separator' }, { role: 'quit' }]),
      ],
    },
    { label: 'Player', submenu: playerMenu() },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [
      { label: 'SoundBitch Website', click: () => shell.openExternal(CREATOR_URL) },
      ...(isMac ? [] : [{ type: 'separator' }, { label: 'About Karaoke Queue', click: showAbout }]),
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(djWin, { title: 'Choose the folder or drive with your karaoke songs', properties: ['openDirectory'], securityScopedBookmarks: MAS });
  if (r.canceled) return null;
  if (MAS && r.bookmarks && r.bookmarks[0]) rememberFolder(r.filePaths[0], r.bookmarks[0]);
  return r.filePaths[0];
});
ipcMain.handle('open-display', (_e, second) => openDisplay(second));
ipcMain.handle('open-player', (_e, role) => { openPlayer(role); });

app.on('second-instance', () => openDj());
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => app.quit());
app.on('activate', () => openDj());

app.whenReady().then(async () => {
  setAbout();
  process.env.DATA_DIR = path.join(app.getPath('userData'), 'data');
  process.env.PORT = String(await freePort(Number(process.env.PORT) || 8080));
  if (MAS) {
    process.env.KQ_SANDBOXED = '1';
    // Reopen saved song folders before the server loads, as it checks them at start.
    for (const bookmark of Object.values(readAccess())) startAccess(bookmark);
  }
  kq = require(path.join(__dirname, '..', 'server.js'));
  kq.hooks.openPath = f => shell.openPath(f);
  kq.hooks.revealPath = f => shell.showItemInFolder(f);
  await kq.ready;
  base = `http://localhost:${kq.CONFIG.port}`;
  powerSaveBlocker.start('prevent-app-suspension'); // keep serving phones while the Mac/PC is idle
  // Let the player list sound outputs by name and send audio to the chosen one.
  const local = origin => { try { return new URL(origin).origin === base; } catch { return false; } };
  // Only the app's own pages are ever shown in its windows (see guardNavigation).
  session.defaultSession.setPermissionCheckHandler((_wc, _perm, origin) => local(origin));
  session.defaultSession.setPermissionRequestHandler((wc, _perm, cb, details) => cb(local(details.requestingUrl || wc.getURL())));
  kq.hooks.ensurePlayer = () => openPlayer('main', undefined, { quiet: true });
  buildMenu();
  // Lyrics on the second screen from the start, when there is one.
  if (kq.playerSettings().autoOpenPlayer && screen.getAllDisplays().length > 1) openPlayer('main', undefined, { quiet: true });
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, buildMenu);
  openDj();
});
