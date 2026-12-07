// Desktop app (Mac + Windows): runs the karaoke server inside the app and opens the DJ console.
'use strict';
const { app, BrowserWindow, dialog, shell, ipcMain, screen, Menu, powerSaveBlocker, clipboard } = require('electron');
const path = require('path');
const net = require('net');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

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
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(djWin, { title: 'Choose the folder or drive with your karaoke songs', properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('open-display', (_e, second) => openDisplay(second));

app.on('second-instance', () => openDj());
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => app.quit());
app.on('activate', () => openDj());

app.whenReady().then(async () => {
  process.env.DATA_DIR = path.join(app.getPath('userData'), 'data');
  process.env.PORT = String(await freePort(Number(process.env.PORT) || 8080));
  kq = require(path.join(__dirname, '..', 'server.js'));
  kq.hooks.openPath = f => shell.openPath(f);
  kq.hooks.revealPath = f => shell.showItemInFolder(f);
  await kq.ready;
  base = `http://localhost:${kq.CONFIG.port}`;
  powerSaveBlocker.start('prevent-app-suspension'); // keep serving phones while the Mac/PC is idle
  buildMenu();
  openDj();
});
