import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, shell } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { startFlipBookServer } from '../server.mjs';

const isPackaged = app.isPackaged;
const accessToken = crypto.randomBytes(24).toString('hex');

let mainWindow = null;
let serverHandle = null;
let pendingPdfPath = extractPdfPathFromArgv(process.argv);
let isWebReady = false;

function extractPdfPathFromArgv(argv) {
  if (!Array.isArray(argv)) return null;
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg || arg.startsWith('-')) continue;
    if (arg.toLowerCase().endsWith('.pdf') && fs.existsSync(arg)) {
      return path.resolve(arg);
    }
  }
  return null;
}

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const pdfPath = extractPdfPathFromArgv(commandLine);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    if (pdfPath) {
      openPdfPathInWindow(pdfPath);
    }
  });
}

function getBundlePaths() {
  const baseDir = path.resolve(__dirname, '..');
  const publicDir = fs.existsSync(path.join(baseDir, 'public', 'index.html'))
    ? path.join(baseDir, 'public')
    : path.join(process.resourcesPath, 'app.asar', 'dist-app', 'public');
  const pdfjsDir = fs.existsSync(path.join(baseDir, 'vendor', 'pdfjs', 'build', 'pdf.min.mjs'))
    ? path.join(baseDir, 'vendor', 'pdfjs')
    : path.join(process.cwd(), 'node_modules', 'pdfjs-dist');
  const preloadPath = path.join(__dirname, 'preload.cjs');
  const iconCandidates = [
    path.join(baseDir, 'icon.ico'),
    path.join(process.cwd(), 'build', 'icon.ico'),
    path.join(baseDir, '..', 'build', 'icon.ico'),
    path.join(process.resourcesPath || '', 'icon.ico'),
  ];
  const iconPath = iconCandidates.find((p) => p && fs.existsSync(p)) || undefined;
  return { publicDir, pdfjsDir, preloadPath, iconPath };
}

async function openPdfPathInWindow(pdfPath) {
  if (!serverHandle || !pdfPath) return;
  try {
    const book = serverHandle.registerLocalPdf(pdfPath);
    if (mainWindow && isWebReady) {
      mainWindow.webContents.send('flipbook:open-book', book.id);
    } else if (mainWindow) {
      mainWindow.loadURL(`${serverHandle.url}?book=${encodeURIComponent(book.id)}&token=${accessToken}`);
    }
  } catch (err) {
    if (mainWindow) {
      dialog.showErrorBox('Could Not Open PDF', `${path.basename(pdfPath)}: ${err.message}`);
    }
  }
}

function showNativeAboutDialog() {
  const { publicDir } = getBundlePaths();
  const badgePath = path.join(publicDir, 'openfrontier-badge.png');
  const brandIcon = fs.existsSync(badgePath) ? nativeImage.createFromPath(badgePath) : undefined;
  dialog.showMessageBox(mainWindow || undefined, {
    type: 'info',
    ...(brandIcon && !brandIcon.isEmpty() ? { icon: brandIcon } : {}),
    title: 'About FlipBook Reader',
    message: 'FlipBook Reader — OpenFrontier Labs',
    detail: [
      `Version ${app.getVersion()}`,
      '',
      'OpenFrontier Labs · Developed by Anurag Pareek',
      '',
      'Tactile PDF book reading with realistic 3D page-flip physics, continuous scroll, highlights, sticky tabs, margin notes, pinned pages, and offline focus sounds.',
      '',
      '© 2026 OpenFrontier Labs.',
    ].join('\n'),
    buttons: ['OK'],
  });
}

async function promptOpenPdfDialog() {
  const res = await dialog.showOpenDialog(mainWindow || undefined, {
    title: 'Open PDF Book — FlipBook Reader',
    filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
    properties: ['openFile'],
  });
  if (res.canceled || !res.filePaths?.length) {
    return { cancelled: true, path: null, error: null };
  }
  return { cancelled: false, path: res.filePaths[0], error: null };
}

function buildAppMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Open PDF File…',
          accelerator: 'Ctrl+O',
          click: async () => {
            const picked = await promptOpenPdfDialog();
            if (!picked.cancelled && picked.path) {
              openPdfPathInWindow(picked.path);
            }
          },
        },
        {
          label: 'Recent Books Library',
          accelerator: 'L',
          click: () => mainWindow?.webContents?.executeJavaScript('document.getElementById("menuLibrary")?.click()', true).catch(() => {}),
        },
        { type: 'separator' },
        { role: 'close', label: 'Close Window' },
        { role: 'quit', label: 'Exit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'copy' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Zoom In',
          accelerator: 'Ctrl+=',
          click: () => mainWindow?.webContents?.executeJavaScript('window.dispatchEvent(new KeyboardEvent("keydown",{key:"+",bubbles:true}))', true).catch(() => {}),
        },
        {
          label: 'Zoom Out',
          accelerator: 'Ctrl+-',
          click: () => mainWindow?.webContents?.executeJavaScript('window.dispatchEvent(new KeyboardEvent("keydown",{key:"-",bubbles:true}))', true).catch(() => {}),
        },
        {
          label: 'Actual Size',
          accelerator: 'Ctrl+0',
          click: () => mainWindow?.webContents?.executeJavaScript('window.dispatchEvent(new KeyboardEvent("keydown",{key:"0",bubbles:true}))', true).catch(() => {}),
        },
        { type: 'separator' },
        {
          label: 'Toggle Full Screen',
          accelerator: 'F11',
          click: () => {
            if (mainWindow) mainWindow.setFullScreen(!mainWindow.isFullScreen());
          },
        },
        ...(!isPackaged ? [{ type: 'separator' }, { role: 'toggleDevTools' }] : []),
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Keyboard & Gesture Shortcuts',
          click: () => mainWindow?.webContents?.executeJavaScript('document.getElementById("btnShortcutsApp")?.click()', true).catch(() => {}),
        },
        { type: 'separator' },
        {
          label: 'About FlipBook Reader',
          click: showNativeAboutDialog,
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerIpcHandlers() {
  ipcMain.handle('flipbook:pick-file', async () => {
    const picked = await promptOpenPdfDialog();
    if (picked.cancelled || !picked.path || !serverHandle) {
      return { cancelled: true };
    }
    const book = serverHandle.registerLocalPdf(picked.path);
    return {
      cancelled: false,
      ...book,
      url: `/api/book/${book.id}.pdf`,
    };
  });

  ipcMain.handle('flipbook:copy-text', (_ev, text) => {
    try {
      clipboard.writeText(String(text || ''));
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('flipbook:copy-png', (_ev, dataUrl) => {
    try {
      const b64 = String(dataUrl || '').replace(/^data:image\/png;base64,/i, '');
      const img = nativeImage.createFromBuffer(Buffer.from(b64, 'base64'));
      if (img.isEmpty()) return false;
      clipboard.writeImage(img);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('flipbook:save-file', async (_ev, payload) => {
    try {
      const filename = String(payload?.filename || 'FlipBookExport');
      const ext = String(payload?.ext || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'png';
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow || undefined, {
        title: 'Save Export — FlipBook Reader',
        defaultPath: filename.endsWith(`.${ext}`) ? filename : `${filename}.${ext}`,
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
      });
      if (canceled || !filePath) return false;

      if (payload?.dataBase64) {
        const b64 = String(payload.dataBase64).replace(/^data:[^;]+;base64,/i, '');
        fs.writeFileSync(filePath, Buffer.from(b64, 'base64'));
      } else {
        fs.writeFileSync(filePath, String(payload?.text || ''), 'utf8');
      }
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('flipbook:toggle-fullscreen', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('flipbook:open-external', (_ev, rawUrl) => {
    try {
      const parsed = new URL(String(rawUrl || ''));
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(parsed.toString());
        return true;
      }
    } catch {}
    return false;
  });

  ipcMain.handle('flipbook:open-about', () => {
    showNativeAboutDialog();
    return true;
  });
}

async function createMainWindow() {
  const { publicDir, pdfjsDir, preloadPath, iconPath } = getBundlePaths();
  serverHandle = await startFlipBookServer({
    publicDir,
    pdfjsDir,
    dataDir: path.join(app.getPath('userData'), 'FlipBookData'),
    port: 0,
    initialFile: pendingPdfPath,
    accessToken,
    onPickFile: promptOpenPdfDialog,
  });

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 720,
    minHeight: 520,
    backgroundColor: '#191a1d',
    autoHideMenuBar: true,
    icon: iconPath,
    title: 'FlipBook Reader',
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !isPackaged,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents?.send('flipbook:fullscreen-changed', true);
  });
  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents?.send('flipbook:fullscreen-changed', false);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
          shell.openExternal(url);
        }
      }
    } catch {}
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (e, targetUrl) => {
    if (!targetUrl.startsWith(serverHandle.url)) {
      e.preventDefault();
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    isWebReady = true;
    mainWindow?.webContents?.setZoomLevel(0);
    mainWindow?.webContents?.setVisualZoomLevelLimits(1, 1).catch(() => {});
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (isPackaged && input.type === 'keyDown') {
      const keyLower = (input.key || '').toLowerCase();
      if (keyLower === 'f12' || ((input.control || input.meta) && input.shift && ['i', 'j', 'c'].includes(keyLower))) {
        event.preventDefault();
      }
    }
  });

  await mainWindow.loadURL(`${serverHandle.url}?token=${accessToken}`);
}

app.whenReady().then(async () => {
  buildAppMenu();
  registerIpcHandlers();
  await createMainWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('will-quit', async () => {
  try {
    await serverHandle?.close();
  } catch {}
});
