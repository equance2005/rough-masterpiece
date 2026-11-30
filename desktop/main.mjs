import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGameServer } from '../server/index.js';

const directory = dirname(fileURLToPath(import.meta.url));
const testing = process.argv.includes('--smoke-test');
// 分发的 EXE 默认直连这个云端地址；带 sharecode 同源打开，平台访问码 Cookie 会自动生效。
const DEFAULT_CLOUD = 'https://rough-masterpiece-room.app.workbuddy.host/?sharecode=4EBBRP52R5';
if (process.env.ROUGH_TEST_DATA) app.setPath('userData', process.env.ROUGH_TEST_DATA);
let game, window, localUrl, exiting = false;
const ownsLock = app.requestSingleInstanceLock();
if (!ownsLock) app.quit();
else {
  app.on('second-instance', () => { if (window?.isMinimized()) window.restore(); window?.show(); window?.focus(); });
  app.whenReady().then(async () => {
    const userData = app.getPath('userData'); mkdirSync(userData, { recursive: true });
    const configFile = join(userData, 'connection.json');
    let cloud = '';
    try { cloud = JSON.parse(readFileSync(configFile, 'utf8')).serverUrl || ''; } catch { /* First launch uses the bundled local game. */ }
    game = createGameServer({ port: 0, host: '127.0.0.1', dataDir: join(userData, 'artworks') });
    const address = await game.listen(); localUrl = `http://127.0.0.1:${address.port}`;
    window = new BrowserWindow({
      width: 1440, height: 1000, minWidth: 780, minHeight: 640, title: '潦草赝作', backgroundColor: '#f6f5ef', show: false,
      icon: join(directory, 'icon.ico'), autoHideMenuBar: true,
      webPreferences: { preload: join(directory, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    ipcMain.handle('rough:save-server', (event, value) => {
      if (event.sender.id !== window.webContents.id) throw new Error('Unknown window');
      const address = new URL(value);
      if (!['http:', 'https:'].includes(address.protocol) || address.username || address.password || address.pathname !== '/' || address.search || address.hash) throw new Error('Invalid server address');
      writeFileSync(configFile, JSON.stringify({ serverUrl: address.origin === localUrl ? '' : address.origin }));
    });
    window.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    const allowed = new Set([localUrl, new URL(DEFAULT_CLOUD).origin]);
    if (cloud) allowed.add(new URL(cloud).origin);
    window.webContents.on('will-navigate', (event, url) => { if (!allowed.has(new URL(url).origin)) event.preventDefault(); });
    if (!testing) window.once('ready-to-show', () => window.show());
    let fallback = false;
    const localEntry = `${localUrl}/${cloud ? `?server=${encodeURIComponent(cloud)}` : ''}`;
    // 冒烟测试固定走本机；分发版默认同源打开云端页面（带 sharecode），断网则回退本机单人。
    const defaultOrigin = new URL(DEFAULT_CLOUD).origin;
    const cloudEntry = !cloud || new URL(cloud).origin === defaultOrigin ? DEFAULT_CLOUD : `${cloud}/`;
    const launchUrl = testing ? localEntry : cloudEntry;
    window.webContents.on('did-fail-load', (event, code, description, url, isMainFrame) => {
      if (isMainFrame && !testing && !fallback && !url.startsWith(localUrl)) {
        fallback = true;
        window.loadURL(localEntry);
      }
    });
    await window.loadURL(launchUrl);
    if (testing) writeFileSync(join(userData, 'test-runtime.json'), JSON.stringify({ pid: process.pid, origin: localUrl }));
  }).catch(error => {
    console.error(error);
    if (!testing) dialog.showErrorBox('潦草赝作启动失败', error.message);
    app.exit(1);
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', event => {
    if (exiting || !game) return;
    event.preventDefault(); exiting = true;
    game.close().finally(() => app.exit(0));
  });
}
