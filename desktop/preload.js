// Gives the DJ console a native folder picker and second-screen display inside the desktop app.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('karaokeDesktop', {
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  openDisplay: second => ipcRenderer.invoke('open-display', !!second),
  openPlayer: role => ipcRenderer.invoke('open-player', role === 'main' ? 'main' : 'screen'),
});
