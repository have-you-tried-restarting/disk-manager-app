const { contextBridge, ipcRenderer } = require('electron');

const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
const names = ['sys:disks', 'hw:static', 'hw:live', 'clip:write', 'app:info', 'proc:list', 'proc:kill', 'scan:start', 'scan:cancel', 'scan:dir', 'scan:bigFiles',
  'fs:reveal', 'fs:trash', 'clean:sizes', 'clean:temp', 'clean:recycle', 'sec:defender', 'sec:quickScan', 'sec:scanFile',
  'sec:startup', 'sec:programs', 'sec:uninstall', 'sec:suspicious', 'open:settings'];

const api = Object.fromEntries(names.map((n) => [n.replace(/:(\w)/, (_, c) => c.toUpperCase()), call(n)]));
api.onScanProgress = (fn) => ipcRenderer.on('scan:progress', (_e, p) => fn(p));
contextBridge.exposeInMainWorld('api', api);
