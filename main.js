const { app, BrowserWindow, ipcMain, shell, clipboard, screen, Notification } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs/promises');
const si = require('systeminformation');
const { Scanner, driveItems } = require('./lib/scan');
const { isProtected } = require('./lib/guard');
const sec = require('./lib/security');
const hw = require('./lib/hardware');
const { Watcher } = require('./lib/watch');

let win;
const scanner = new Scanner();
let scanning = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 760, minHeight: 560,
    backgroundColor: '#0d0f16',
    icon: path.join(__dirname, 'build', 'icon.png'),
    title: 'Disk Manager',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.on('focus', () => win.flashFrame(false));
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

app.setAppUserModelId('com.diskmanager.app');
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { hw.stopCounters(); watcher.stop(); });

const handle = (name, fn) => ipcMain.handle(name, (_e, ...args) => fn(...args));

// System
handle('sys:disks', async () => {
  const [sizes, blocks] = await Promise.all([si.fsSize(), si.blockDevices().catch(() => [])]);
  return sizes.filter((d) => /^[A-Z]:$/.test(d.mount) && d.size > 0).map((d) => {
    const b = blocks.find((x) => x.mount === d.mount || x.name === d.mount);
    return { mount: d.mount, label: (b && b.label) || '', type: d.type, size: d.size, used: d.used, free: d.available, removable: !!(b && b.removable) };
  });
});
handle('hw:static', () => {
  const primary = screen.getPrimaryDisplay().id;
  // Electron knows the real (unscaled) resolution, scaling and refresh rate of each screen.
  return hw.hardware(screen.getAllDisplays().map((d) => ({
    name: d.label || 'Display', width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor),
    scale: Math.round(d.scaleFactor * 100), hz: Math.round(d.displayFrequency) || null, depth: d.colorDepth, main: d.id === primary, internal: d.internal,
  })));
});
handle('hw:live', (opts) => hw.live(opts));
handle('clip:write', (text) => clipboard.writeText(String(text)));
handle('app:info', () => ({ version: app.getVersion(), electron: process.versions.electron }));

// Processes
handle('proc:list', async () => {
  const p = await si.processes();
  return p.list.filter((x) => x.pid > 4).map(({ pid, name, cpu, memRss, path: exe, started, user }) => ({ pid, name, cpu, mem: memRss * 1024, path: exe, started, user }));
});
handle('proc:kill', (pids) => {
  const failed = [];
  for (const pid of [].concat(pids)) {
    try { process.kill(Number(pid)); } catch (e) { failed.push({ pid, error: e.code === 'EPERM' ? 'Needs administrator rights' : e.message }); }
  }
  return { failed };
});

// Storage
handle('scan:start', async (root) => {
  if (scanning) return { busy: true };
  let total; // undefined until Windows has answered, null if this drive can't say
  driveItems(root).catch(() => null).then((n) => { total = n; });
  scanning = scanner.scan(root, (p) => {
    const done = total === undefined ? 0 : Math.min(0.99, total ? p.items / total : p.done);
    send('scan:progress', { ...p, done, counted: !!total });
    if (win && !win.isDestroyed()) win.setProgressBar(done);
  });
  try { return await scanning; } finally { scanning = null; if (win && !win.isDestroyed()) win.setProgressBar(-1); }
});
handle('scan:cancel', () => scanner.cancel());
handle('scan:dir', (dir) => scanner.get(dir));
handle('scan:bigFiles', () => scanner.bigFiles.slice(0, 50));
handle('fs:reveal', (p) => shell.showItemInFolder(p));
handle('fs:trash', async (p) => {
  if (isProtected(p)) throw new Error('This folder is protected because Windows or your profile needs it.');
  await shell.trashItem(p);
  scanner.forget(p);
  return true;
});
handle('clean:sizes', async () => {
  const tmp = new Scanner();
  const [t, bin] = await Promise.all([tmp.scan(os.tmpdir()), sec.recycleBinSize().catch(() => 0)]);
  return { temp: t.size || 0, tempPath: os.tmpdir(), recycleBin: bin };
});
handle('clean:temp', async () => {
  const dir = os.tmpdir();
  let removed = 0, skipped = 0;
  for (const name of await fs.readdir(dir)) {
    try { await fs.rm(path.join(dir, name), { recursive: true, force: true }); removed++; } catch { skipped++; } // in use by a running app
  }
  return { removed, skipped };
});
handle('clean:recycle', () => sec.emptyRecycleBin());

// Security
handle('sec:defender', sec.defenderStatus);
handle('sec:quickScan', sec.quickScan);
handle('sec:scanFile', (p) => sec.scanFile(String(p)));
handle('sec:programs', sec.installedPrograms);
handle('sec:uninstall', (name) => sec.uninstall(String(name)));
handle('sec:check', () => sec.securityCheck(process.execPath));
const send = (channel, data) => { if (win && !win.isDestroyed()) win.webContents.send(channel, data); };
let lastTrap = null;
const watcher = new Watcher({
  selfExe: process.execPath,
  onState: (s) => {
    send('watch:state', s);
    if (s.trap !== lastTrap && ['close', 'clean', 'caught', 'short'].includes(s.trap) && win && !win.isDestroyed() && !win.isFocused()) win.flashFrame(true); // Task Manager covers the app
    lastTrap = s.trap;
  },
  onEvent: (e) => {
    send('watch:event', e);
    if (!['high', 'medium'].includes(e.level) || (win && !win.isDestroyed() && win.isFocused())) return; // the app shows it itself when it is in front
    const n = new Notification({ title: e.level === 'high' ? 'High risk activity' : 'Suspicious activity', body: `${e.title}: ${e.reasons[0]}` });
    n.on('click', () => { if (win && !win.isDestroyed()) { win.show(); win.focus(); } });
    n.show();
  },
});
handle('watch:set', (on) => { if (on) watcher.start(); else watcher.stop(); return { ...watcher.state, events: watcher.events }; });
// Task Manager test: opens the real Task Manager once enough "before" samples are in. The watcher judges what happens next.
handle('watch:trap', async (on) => {
  if (!on) { watcher.trap = null; return 'stopped'; }
  watcher.start();
  if (['open', 'closed'].includes(watcher.tracker.phase)) return 'busy';
  watcher.trap = 'warming';
  while (watcher.trap && watcher.tracker && watcher.tracker.phase === 'warming') await new Promise((r) => setTimeout(r, 500));
  if (!watcher.tracker || !watcher.trap) return 'stopped';
  const err = await shell.openPath(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'Taskmgr.exe'));
  watcher.opened = Date.now();
  watcher.trap = err ? null : 'opening';
  return err ? 'failed' : 'opened';
});
handle('open:settings', (page) => {
  const allowed = { startup: 'ms-settings:startupapps', apps: 'ms-settings:appsfeatures', security: 'windowsdefender:', storage: 'ms-settings:storagesense' };
  if (allowed[page]) shell.openExternal(allowed[page]);
});
