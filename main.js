const { app, BrowserWindow, Menu, session, shell } = require('electron');
const path = require('path');

if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId('dz.shop.pos'); // keeps the paw icon on the Windows taskbar

let win;
function create() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 360, minHeight: 560,
    backgroundColor: '#0e3b29', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true }
  });
  Menu.setApplicationMenu(null);
  win.setTitle('Animal Shop POS');
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.maximize();
  // F11 = full screen
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  // external links open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  // allow camera (phone/USB webcam scanner) and full screen
  const ok = p => ['media', 'fullscreen', 'clipboard-sanitized-write'].includes(p);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(ok(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ok(perm));
  create();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) create(); });
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
