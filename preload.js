const { contextBridge, ipcRenderer } = require('electron');

const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
const names = ['sys:disks', 'hw:static', 'hw:live', 'clip:write', 'app:info', 'proc:list', 'proc:kill', 'scan:start', 'scan:cancel', 'scan:dir', 'scan:bigFiles',
  'fs:reveal', 'fs:trash', 'clean:sizes', 'clean:temp', 'clean:recycle', 'sec:defender', 'sec:quickScan', 'sec:scanFile',
  'sec:programs', 'sec:uninstall', 'sec:check', 'watch:set', 'watch:trap', 'open:settings'];

const api = Object.fromEntries(names.map((n) => [n.replace(/:(\w)/, (_, c) => c.toUpperCase()), call(n)]));
api.onScanProgress = (fn) => ipcRenderer.on('scan:progress', (_e, p) => fn(p));
api.onWatchState = (fn) => ipcRenderer.on('watch:state', (_e, s) => fn(s));
api.onWatchEvent = (fn) => ipcRenderer.on('watch:event', (_e, e) => fn(e));
contextBridge.exposeInMainWorld('api', api);
