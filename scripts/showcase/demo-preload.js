// Fake data for README screenshots. Every name, number and path here is made up; nothing is read from this PC.
const { contextBridge } = require('electron');

const GB = 1024 ** 3, MB = 1024 ** 2;
const now = Date.now();
let t = 0;
const wave = (base, amp, speed, phase = 0) => Math.max(0, base + amp * Math.sin(t * speed + phase) + amp * 0.4 * Math.sin(t * speed * 2.7 + phase));

const disks = [
  { mount: 'C:', label: 'Windows', type: 'NTFS', size: 953 * GB, used: 812 * GB, free: 141 * GB, removable: false },
  { mount: 'D:', label: 'Games', type: 'NTFS', size: 1863 * GB, used: 1104 * GB, free: 759 * GB, removable: false },
  { mount: 'F:', label: 'Backup', type: 'exFAT', size: 3726 * GB, used: 1490 * GB, free: 2236 * GB, removable: true },
];

// Folder tree for the Storage page: [name, size in GB or children, files]
const TREE = ['C:\\', [
  ['Users', [['alex', [
    ['AppData', [['Local', [['Temp', 4.2, 18211], ['npm-cache', 3.1, 40122], ['Discord', 1.4, 2210], ['Spotify', 2.8, 911], ['Google', 6.9, 15530]]], ['Roaming', [['.minecraft', 7.4, 22100], ['Code', 1.1, 5400]]]]],
    ['Videos', 96.3, 412], ['Downloads', 48.7, 1290], ['Documents', 22.5, 8120], ['Pictures', 31.2, 14880], ['Desktop', 3.9, 210], ['OneDrive', 12.4, 6120],
  ]], ['Public', 0.4, 30]]],
  ['Windows', [['WinSxS', 11.8, 81000], ['System32', 9.6, 22000], ['Installer', 7.9, 410], ['SoftwareDistribution', 4.4, 1900]]],
  ['Program Files', [['NVIDIA Corporation', 3.8, 1200], ['Adobe', 14.6, 21000], ['Microsoft Office', 4.7, 9800], ['Blender Foundation', 1.3, 4100]]],
  ['Program Files (x86)', [['Steam', 210.4, 98000], ['Epic Games', 88.2, 30120]]],
  ['ProgramData', [['Package Cache', 3.4, 910], ['NVIDIA Corporation', 2.1, 300]]],
  ['$Recycle.Bin', 6.4, 820],
]];
const dirs = new Map();
function build(path, children) {
  const subdirs = [];
  for (const [name, val, files] of children) {
    const p = path.endsWith('\\') ? path + name : `${path}\\${name}`;
    if (Array.isArray(val)) { const r = build(p, val); subdirs.push({ name, path: p, size: r.size, files: r.files }); }
    else { subdirs.push({ name, path: p, size: val * GB, files }); dirs.set(p, { size: val * GB, files, looseSize: val * GB, looseCount: files, subdirs: [] }); }
  }
  subdirs.sort((a, b) => b.size - a.size);
  const looseSize = 0.6 * GB, looseCount = 14;
  const size = subdirs.reduce((s, d) => s + d.size, looseSize), files = subdirs.reduce((s, d) => s + d.files, looseCount);
  dirs.set(path, { size, files, looseSize, looseCount, subdirs });
  return { size, files };
}
build(TREE[0], TREE[1]);
let onProgress = () => {};

const procs = [
  ['chrome.exe', 31, 4.1, 3.2 * GB], ['Discord.exe', 7, 1.2, 640 * MB], ['Spotify.exe', 6, 0.8, 410 * MB], ['Code.exe', 14, 2.7, 1.6 * GB],
  ['steam.exe', 1, 0.3, 210 * MB], ['steamwebhelper.exe', 6, 0.4, 520 * MB], ['explorer.exe', 1, 0.6, 180 * MB], ['dwm.exe', 1, 1.9, 140 * MB],
  ['blender.exe', 1, 18.4, 2.4 * GB], ['MsMpEng.exe', 1, 0.9, 310 * MB], ['svchost.exe', 74, 0.7, 1.2 * GB], ['OneDrive.exe', 1, 0.2, 120 * MB],
  ['obs64.exe', 1, 3.6, 380 * MB], ['NVIDIA Overlay.exe', 2, 0.3, 160 * MB], ['Taskmgr.exe', 1, 0.4, 60 * MB], ['RuntimeBroker.exe', 6, 0.1, 90 * MB],
];

const api = {
  sysDisks: async () => disks,
  hwLive: async ({ gpu } = {}) => {
    t += 1;
    const cores = Array.from({ length: 16 }, (_, i) => Math.min(100, wave(i % 2 ? 18 : 42, 22, 0.35, i)));
    return {
      cpu: wave(34, 14, 0.3), cores, ghz: 4.6 + wave(0.3, 0.25, 0.5), peakGHz: 5.02,
      memUsed: (17.8 + wave(1.2, 0.8, 0.2)) * GB, memTotal: 31.8 * GB, swapUsed: 0.4 * GB, swapTotal: 8 * GB,
      netRx: wave(1.6, 1.4, 0.45) * MB, netTx: wave(0.22, 0.18, 0.6) * MB, uptime: 3 * 86400 + 5 * 3600 + 42 * 60,
      disks: [{ name: '0 C:', read: wave(12, 10, 0.5) * MB, write: wave(4, 3, 0.7) * MB, busy: wave(6, 5, 0.5) }, { name: '1 D:', read: wave(40, 30, 0.4) * MB, write: 0.2 * MB, busy: wave(14, 9, 0.4) }, { name: '2 F:', read: 0, write: 0, busy: 0 }],
      gpus: gpu ? [{ util: Math.round(wave(71, 18, 0.4)), memUtil: Math.round(wave(32, 10, 0.4)), memUsed: 7480, memTotal: 12282, temp: 64, power: wave(168, 25, 0.4), powerLimit: 220, core: 2610, memClock: 10501, fan: 46, pstate: 'P0', pcie: 'PCIe 4.0 x16' }] : null,
    };
  },
  hwStatic: async () => ({
    cpu: { name: 'AMD Ryzen 7 7800X3D 8-Core Processor', vendor: 'AuthenticAMD', socket: 'AM5', family: '25', model: '97', stepping: '2', cores: 8, threads: 16, pCores: null, eCores: null,
      baseGHz: 4.2, cache: { l1d: 256 * 1024, l1i: 256 * 1024, l2: 8 * MB, l3: 96 * MB }, virtualization: true, features: ['SSE3', 'SSSE3', 'SSE4.1', 'SSE4.2', 'AVX', 'AVX2', 'AVX-512', 'RDRAND'], id: { private: 'DEMO' } },
    memory: { usable: 31.8 * GB, installed: 32 * GB, slotCount: 4, maxSupported: 192 * GB, channels: 2, slots: [
      { locator: 'DIMM_A1', bank: 'P0 CHANNEL A', size: 0, filled: false, name: { channel: 'A', slot: 1 }, serial: { private: null } },
      { locator: 'DIMM_A2', bank: 'P0 CHANNEL A', size: 16 * GB, filled: true, type: 'DDR5', ratedMTs: 4800, configuredMTs: 6000, maker: 'G.Skill', part: 'F5-6000J3038F16G', rank: 1, voltage: 1.35, name: { channel: 'A', slot: 2 }, serial: { private: null } },
      { locator: 'DIMM_B1', bank: 'P0 CHANNEL B', size: 0, filled: false, name: { channel: 'B', slot: 1 }, serial: { private: null } },
      { locator: 'DIMM_B2', bank: 'P0 CHANNEL B', size: 16 * GB, filled: true, type: 'DDR5', ratedMTs: 4800, configuredMTs: 6000, maker: 'G.Skill', part: 'F5-6000J3038F16G', rank: 1, voltage: 1.35, name: { channel: 'B', slot: 2 }, serial: { private: null } },
    ] },
    gpus: [{ model: 'NVIDIA GeForce RTX 4070 SUPER', vendor: 'NVIDIA', vramMB: 12282, driver: 566.36, bus: 'PCI', vbios: '95.04.5e.00.81', pcieMax: 'PCIe 4.0 x16', maxCore: 3105, maxMem: 10501, maxPower: 220, nvidia: true }],
    displays: [{ name: 'Gaming monitor', width: 2560, height: 1440, scale: 100, hz: 165, main: true }, { name: 'Side monitor', width: 1920, height: 1080, scale: 100, hz: 60, main: false }],
    board: { maker: 'Example Boards Inc.', model: 'B650 GAMING WIFI', version: 'Rev 1.0', serial: { private: 'DEMO' } },
    bios: { vendor: 'Example BIOS Co.', version: '1.42', date: '2026-08-14' },
    system: { maker: 'Custom build', model: 'Desktop', chassis: 'Desktop', virtual: false, uuid: { private: 'DEMO' } },
    drives: [
      { number: 0, name: 'Example NVMe SSD 1TB', type: 'SSD', bus: 'NVMe', style: 'GPT', health: 'Healthy', size: 1000 * 1e9, firmware: '1B2QEXM7', boot: true, letters: ['C:'], serial: { private: 'DEMO' } },
      { number: 1, name: 'Example NVMe SSD 2TB', type: 'SSD', bus: 'NVMe', style: 'GPT', health: 'Healthy', size: 2000 * 1e9, firmware: '4B2QGXA7', boot: false, letters: ['D:'], serial: { private: 'DEMO' } },
      { number: 2, name: 'Example Portable Drive 4TB', type: 'External', bus: 'USB', style: 'GPT', health: 'Healthy', size: 4000 * 1e9, firmware: '0102', boot: false, letters: ['F:'], serial: { private: 'DEMO' } },
    ],
    network: [{ name: 'Ethernet', adapter: 'Example 2.5GbE Controller', type: 'wired', speedMbps: 2500, dhcp: true, default: true, mtu: 1500, ip4: { private: 'DEMO' }, ip6: { private: 'DEMO' }, gateway: { private: 'DEMO' }, mac: { private: 'DEMO' } }],
    os: { name: 'Microsoft Windows 11 Pro', version: '25H2', build: '26200.7462', arch: 'x64', uefi: true, secureBoot: true, installed: '2026-03-02T10:00:00Z', lastBoot: new Date(now - 3.24 * 86400000).toISOString(), hypervisor: false, gpuApis: ['dx12', 'vulkan', 'opencl'], hostname: { private: 'DEMO' } },
    battery: null,
  }),
  clipWrite: async () => true,
  appInfo: async () => ({ version: require('../../package.json').version }),
  procList: async () => {
    t += 0.3;
    let pid = 1200;
    return procs.flatMap(([name, n, cpu, mem]) => Array.from({ length: n }, (_, i) => ({ pid: pid += 37, name, cpu: (i ? cpu * 0.15 : cpu * 0.7) * (0.8 + 0.4 * Math.abs(Math.sin(t + pid))), mem: mem / n, path: `C:\\Program Files\\Example\\${name}` })));
  },
  procKill: async () => ({ failed: [] }),
  scanStart: async (root) => {
    for (let i = 1; i <= 3; i++) { onProgress({ dirs: i * 21000, bytes: i * 220 * GB, done: i / 4, counted: true, current: 'C:\\Users\\alex\\AppData\\Local' }); await new Promise((r) => setTimeout(r, 150)); }
    return { root, cancelled: false, ...dirs.get(root) };
  },
  scanCancel: async () => {},
  scanDir: async (p) => { const d = dirs.get(p); return d ? { path: p, ...d } : null; },
  scanBigFiles: async () => [
    ['C:\\Users\\alex\\Videos\\Holiday 2026 (4K).mp4', 38.2], ['C:\\Users\\alex\\Downloads\\ubuntu-26.04-desktop-amd64.iso', 6.1], ['C:\\Users\\alex\\Videos\\Recording 2026-11-03.mkv', 5.4],
    ['C:\\Users\\alex\\Downloads\\game-installer.zip', 4.8], ['C:\\Users\\alex\\Documents\\Projects\\render-final.blend', 2.2], ['C:\\pagefile-backup.vhdx', 1.9],
  ].map(([path, g]) => ({ path, size: g * GB })),
  fsReveal: async () => {}, fsTrash: async () => true,
  cleanSizes: async () => ({ temp: 4.2 * GB, recycleBin: 6.4 * GB }), cleanTemp: async () => ({ removed: 0, skipped: 0 }), cleanRecycle: async () => {},
  secDefender: async () => ({ available: true, enabled: true, realtime: true, sigAge: 0, sigUpdated: new Date(now - 2 * 3600000).toISOString(), lastQuick: new Date(now - 26 * 3600000).toISOString(), threats: [] }),
  secQuickScan: async () => ({ ok: true, threatsFound: false }), secScanFile: async () => ({ ok: true, threatsFound: false }),
  secCheck: async () => ({
    processes: { checked: 277, hidden: 3, flagged: [{ path: 'C:\\Users\\alex\\Downloads\\free-fps-booster.exe', name: 'free-fps-booster.exe', cmd: 'free-fps-booster.exe', level: 'medium', reasons: ['Unsigned program in a temporary or download folder'], pids: [9120] }] },
    tasks: 84, services: 290, settings: [], autostarts: [
    ['Discord', 'C:\\Users\\alex\\AppData\\Local\\Discord\\Update.exe --processStart Discord.exe', 'HKU\\...\\Run'], ['Steam', '"C:\\Program Files (x86)\\Steam\\steam.exe" -silent', 'HKU\\...\\Run'],
    ['Spotify', 'C:\\Users\\alex\\AppData\\Roaming\\Spotify\\Spotify.exe --autostart', 'HKU\\...\\Run'], ['OneDrive', '"C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe" /background', 'HKU\\...\\Run'],
    ['NVIDIA Overlay', '"C:\\Program Files\\NVIDIA Corporation\\NVIDIA app\\CEF\\NVIDIA Overlay.exe"', 'HKLM\\...\\Run'], ['SecurityHealth', '%windir%\\system32\\SecurityHealthSystray.exe', 'HKLM\\...\\Run'],
  ].map(([name, command, location]) => ({ kind: 'startup', name, command, location, level: null, reasons: [] })),
  }),
  secPrograms: async () => [
    ['PC Speed Optimizer Pro', 'Example Utilities', '3.2', 'System "optimizer": usually unnecessary and often pushy'], ['Browser Search Helper', 'Example Toolbar Co.', '1.0', 'Browser add-on that can change your search or homepage'],
    ['7-Zip 25.01', 'Igor Pavlov', '25.01'], ['Blender', 'Blender Foundation', '5.0'], ['Discord', 'Discord Inc.', '1.0.9200'], ['Google Chrome', 'Google LLC', '143.0'], ['OBS Studio', 'OBS Project', '32.0'],
    ['Spotify', 'Spotify AB', '1.2.80'], ['Steam', 'Valve Corporation', '2.10'], ['Visual Studio Code', 'Microsoft Corporation', '1.107'], ['VLC media player', 'VideoLAN', '3.0.22'],
  ].map(([name, publisher, version, flag], i) => ({ name, publisher, version, flag: flag || null, canUninstall: true, installed: `2026-0${(i * 5) % 9 + 1}-1${i % 10}`, sizeKB: [48, 12, 6, 1190, 410, 690, 540, 320, null, 460, 180][i] * 1024 })),
  secUninstall: async () => true,
  watchSet: async (on) => ({ on, phase: 'ready', checked: 41, trap: 'caught', events: [{ time: new Date(2026, 0, 1, 10, 30), kind: 'hide', title: 'sys-helper.exe', level: 'high', reasons: ['Closed itself when Task Manager opened and came back after it closed'], path: 'C:\\Users\\alex\\AppData\\Roaming\\SysHelper\\sys-helper.exe', pids: [7344] }] }), watchTrap: async () => 'opened', onWatchState: () => {}, onWatchEvent: () => {},
  openSettings: async () => {},
  onScanProgress: (fn) => { onProgress = fn; },
};
contextBridge.exposeInMainWorld('api', api);
