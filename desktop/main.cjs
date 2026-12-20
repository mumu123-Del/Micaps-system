const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const { fork } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const title = 'Micaps system4.0';
const root = path.resolve(__dirname, '..');
const icon = path.join(root, 'src', 'app', 'favicon.ico');
const userDir = path.join(process.env.LOCALAPPDATA || app.getPath('userData'), 'MicapsDesktop');
fs.mkdirSync(userDir, { recursive: true });
app.setName(title);
app.setPath('userData', userDir);
app.setAppUserModelId('local.micaps.workstation');
let child;
let main;
let closing = false;
let origin;

function openOutside(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) || url.protocol === 'mailto:') {
      void shell.openExternal(url.href).catch(() => {});
    }
  } catch { /* ignore malformed URLs */ }
}

function createWindow(url) {
  const win = new BrowserWindow({
    title, icon, width: 1440, height: 900, minWidth: 780, minHeight: 520,
    show: false, backgroundColor: '#0b1222',
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.on('will-navigate', (event, target) => {
    if (new URL(target).origin === origin) return;
    event.preventDefault();
    openOutside(target);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (new URL(url).origin === origin) createWindow(url);
    else openOutside(url);
    return { action: 'deny' };
  });
  void win.loadURL(url).catch(() => {
    if (!closing && !win.isDestroyed()) {
      dialog.showMessageBoxSync(win, { type: 'error', message: '无法打开 MICAPS 页面。' });
      win.close();
    }
  });
  return win;
}

function startService(logPath) {
  return new Promise((resolve, reject) => {
    const fd = fs.openSync(logPath, 'a');
    try {
      child = fork(path.join(__dirname, 'server.cjs'), [], {
        cwd: root, windowsHide: true, stdio: ['ignore', fd, fd, 'ipc'],
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' },
      });
    } finally { fs.closeSync(fd); }
    const timer = setTimeout(() => reject(new Error('本地服务启动超时。')), 30000);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', () => {
      clearTimeout(timer);
      if (!origin) reject(new Error('本地服务启动失败。'));
      else if (!closing) {
        dialog.showErrorBox(title, `本地服务已退出。日志：${logPath}`);
        app.quit();
      }
    });
    child.once('message', message => {
      clearTimeout(timer);
      if (message && Number.isInteger(message.port)) resolve(message);
      else reject(new Error('本地服务未返回端口。'));
    });
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = main && !main.isDestroyed() ? main : BrowserWindow.getAllWindows()[0];
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.on('before-quit', () => { closing = true; child?.kill(); });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(async () => {
    const logPath = path.join(userDir, 'server.log');
    try {
      if (!fs.existsSync(path.join(root, '.next', 'BUILD_ID'))) throw new Error('缺少生产构建，请在项目目录执行 npm run build。');
      const { port, databaseConfigured } = await startService(logPath);
      origin = `http://127.0.0.1:${port}`;
      Menu.setApplicationMenu(Menu.buildFromTemplate([
        { label: '工作台', submenu: [
          { label: '主工作台', click: () => createWindow(origin) },
          { label: 'IDV 7.1 产品与说明书', click: () => createWindow(`${origin}/idv`) },
          { type: 'separator' }, { role: 'reload', label: '刷新页面' }, { role: 'quit', label: '退出' },
        ] },
        require('./native.cjs').nativeMenu({dialog,shell}),
        { label: '状态', submenu: [
          { label: databaseConfigured ? '已配置 PostgreSQL（未检查连通性）' : '未配置 PostgreSQL：业务记录不可用', enabled: false },
          { label: '打开本地日志目录', click: () => { void shell.openPath(userDir); } },
        ] },
      ]));
      main = createWindow(origin);
    } catch (error) {
      dialog.showErrorBox(title, `${error.message}\n日志：${logPath}`);
      app.quit();
    }
  });
}
