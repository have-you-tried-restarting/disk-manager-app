const fs = require('fs/promises');
const path = require('path');
const { ps } = require('./ps');

// Small concurrency gate so a full-drive walk doesn't run out of file handles.
function limiter(max) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= max || !queue.length) return;
    active++;
    const { fn, resolve, reject } = queue.pop(); // newest first: shift() gets very slow on a long queue, and this finishes folders one by one
    fn().then(resolve, reject).finally(() => { active--; next(); });
  };
  return (fn) => new Promise((resolve, reject) => { queue.push({ fn, resolve, reject }); next(); });
}

// Walks a folder tree once and remembers every folder's total, so drilling down afterwards is instant.
class Scanner {
  constructor() {
    this.dirs = new Map(); // path -> { size, files, looseSize, looseCount, subdirs: [{ name, path, size, files }] }
    this.bigFiles = [];
    this.cancelled = false;
    this.root = null;
  }

  cancel() { this.cancelled = true; }

  async scan(root, onProgress = () => {}) {
    this.root = path.resolve(root);
    this.dirs.clear();
    this.bigFiles = [];
    this.cancelled = false;
    const limit = limiter(64);
    let dirCount = 0, fileCount = 0, bytes = 0, last = 0, done = 0;

    const trackBig = (p, size) => {
      if (size < 50 * 1024 * 1024) return;
      this.bigFiles.push({ path: p, size });
      if (this.bigFiles.length > 200) this.bigFiles = this.bigFiles.sort((a, b) => b.size - a.size).slice(0, 100);
    };

    // share: how much of the whole scan this folder stands for. It is split evenly between the folder's own files and its
    // subfolders, so `done` only goes up and ends at 1. It is a rough guide, for drives where driveItems() has no answer.
    const walk = async (dir, share) => {
      let entries;
      try { entries = await limit(async () => (this.cancelled ? [] : fs.readdir(dir, { withFileTypes: true }))); }
      catch { done += share; return { size: 0, files: 0 }; } // no access: count as empty
      let looseSize = 0, looseCount = 0;
      const subdirs = [];
      const jobs = [];
      const part = share / (entries.filter((e) => e.isDirectory()).length + 1);
      for (const e of entries) {
        const p = path.join(dir, e.name);
        // Junctions and symlinks report as neither file nor directory here, so they are skipped (no double counting).
        if (e.isFile()) {
          jobs.push(limit(async () => (this.cancelled ? null : fs.stat(p))).then((s) => { if (!s) return; looseSize += s.size; bytes += s.size; looseCount++; fileCount++; trackBig(p, s.size); }, () => {}));
        } else if (e.isDirectory()) {
          jobs.push(walk(p, part).then((r) => subdirs.push({ name: e.name, path: p, size: r.size, files: r.files })));
        }
      }
      await Promise.all(jobs);
      subdirs.sort((a, b) => b.size - a.size);
      const size = looseSize + subdirs.reduce((t, d) => t + d.size, 0);
      const files = looseCount + subdirs.reduce((t, d) => t + d.files, 0);
      this.dirs.set(dir, { size, files, looseSize, looseCount, subdirs });
      dirCount++;
      done += part;
      const now = Date.now();
      if (now - last > 250) { last = now; onProgress({ dirs: dirCount, items: dirCount + fileCount, bytes, done, current: dir }); }
      return { size, files };
    };

    await walk(this.root, 1);
    this.bigFiles.sort((a, b) => b.size - a.size).splice(100);
    return { root: this.root, cancelled: this.cancelled, ...this.dirs.get(this.root) };
  }

  // Takes a deleted file or folder out of the totals, so nothing has to be scanned again.
  forget(target) {
    const p = path.resolve(target), dir = this.dirs.get(p), file = this.bigFiles.find((f) => f.path === p);
    if (!dir && !file) return;
    const gone = dir || { size: file.size, files: 1 };
    const inside = (x) => x === p || x.startsWith(p + path.sep);
    this.bigFiles = this.bigFiles.filter((f) => !inside(f.path));
    for (const k of [...this.dirs.keys()]) if (inside(k)) this.dirs.delete(k);
    for (let child = p, up = path.dirname(p); this.dirs.has(up) && up !== child; child = up, up = path.dirname(up)) {
      const d = this.dirs.get(up), row = d.subdirs.find((s) => s.path === child);
      d.size -= gone.size; d.files -= gone.files;
      if (child !== p) { row.size -= gone.size; row.files -= gone.files; }
      else if (dir) d.subdirs = d.subdirs.filter((s) => s !== row);
      else { d.looseSize -= gone.size; d.looseCount--; }
    }
  }

  get(dir) {
    const d = this.dirs.get(path.resolve(dir));
    return d ? { path: path.resolve(dir), ...d } : null;
  }
}

// About how many files and folders a drive holds, from the size of its NTFS file table. Null if the drive has none.
// It is asked through the root folder, because that needs no admin rights.
async function driveItems(root) {
  const out = await ps(`Add-Type -ErrorAction Stop -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class DmVol {
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern IntPtr CreateFile(string n, uint access, uint share, IntPtr sec, uint how, uint flags, IntPtr t);
  [DllImport("kernel32.dll")] static extern bool DeviceIoControl(IntPtr h, uint code, IntPtr i, int il, byte[] o, int ol, out int got, IntPtr ov);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  public static long Items(string root) {
    var h = CreateFile(root, 0x80, 7, IntPtr.Zero, 3, 0x02000000, IntPtr.Zero); if (h == (IntPtr)(-1)) return 0;
    var b = new byte[96]; int got; var ok = DeviceIoControl(h, 0x90064, IntPtr.Zero, 0, b, 96, out got, IntPtr.Zero); CloseHandle(h);
    return ok ? BitConverter.ToInt64(b, 56) / BitConverter.ToInt32(b, 48) : 0; }
}
'@
[DmVol]::Items($env:DM_ROOT)`, { DM_ROOT: root });
  return Number(out) || null;
}

module.exports = { Scanner, driveItems };
