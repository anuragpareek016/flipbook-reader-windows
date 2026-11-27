import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('flipbookWin', {
  platform: process.platform,
  pickFile: () => ipcRenderer.invoke('flipbook:pick-file'),
  copyText: (text) => ipcRenderer.invoke('flipbook:copy-text', String(text ?? '')),
  copyPng: (dataUrl) => ipcRenderer.invoke('flipbook:copy-png', String(dataUrl ?? '')),
  saveFile: (payload) => ipcRenderer.invoke('flipbook:save-file', payload),
  toggleFullscreen: () => ipcRenderer.invoke('flipbook:toggle-fullscreen'),
  openExternal: (url) => ipcRenderer.invoke('flipbook:open-external', String(url ?? '')),
  openAbout: () => ipcRenderer.invoke('flipbook:open-about'),
  onOpenBook: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_ev, bookId) => cb(bookId);
    ipcRenderer.on('flipbook:open-book', handler);
    return () => ipcRenderer.removeListener('flipbook:open-book', handler);
  },
  onFullscreenChanged: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_ev, isFull) => cb(Boolean(isFull));
    ipcRenderer.on('flipbook:fullscreen-changed', handler);
    return () => ipcRenderer.removeListener('flipbook:fullscreen-changed', handler);
  },
});
