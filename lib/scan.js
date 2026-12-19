const fs = require('fs/promises');
const path = require('path');

// Small concurrency gate so a full-drive walk doesn't run out of file handles.
function limiter(max) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= max || !queue.length) return;
    active++;
    const { fn, resolve, reject } = queue.shift();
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
    let dirCount = 0, bytes = 0, last = 0;

    const trackBig = (p, size) => {
      if (size < 50 * 1024 * 1024) return;
      this.bigFiles.push({ path: p, size });
      if (this.bigFiles.length > 200) this.bigFiles = this.bigFiles.sort((a, b) => b.size - a.size).slice(0, 100);
    };

    const walk = async (dir) => {
      if (this.cancelled) return { size: 0, files: 0 };
      let entries;
      try { entries = await limit(() => fs.readdir(dir, { withFileTypes: true })); }
      catch { return { size: 0, files: 0 }; } // no access: count as empty
      let looseSize = 0, looseCount = 0;
      const subdirs = [];
      const jobs = [];
      for (const e of entries) {
        const p = path.join(dir, e.name);
        // Junctions and symlinks report as neither file nor directory here, so they are skipped (no double counting).
        if (e.isFile()) {
          jobs.push(limit(() => fs.stat(p)).then((s) => { looseSize += s.size; looseCount++; trackBig(p, s.size); }, () => {}));
        } else if (e.isDirectory()) {
          jobs.push(walk(p).then((r) => subdirs.push({ name: e.name, path: p, size: r.size, files: r.files })));
        }
      }
      await Promise.all(jobs);
      subdirs.sort((a, b) => b.size - a.size);
      const size = looseSize + subdirs.reduce((t, d) => t + d.size, 0);
      const files = looseCount + subdirs.reduce((t, d) => t + d.files, 0);
      this.dirs.set(dir, { size, files, looseSize, looseCount, subdirs });
      dirCount++;
      bytes += looseSize;
      const now = Date.now();
      if (now - last > 250) { last = now; onProgress({ dirs: dirCount, bytes, current: dir }); }
      return { size, files };
    };

    await walk(this.root);
    this.bigFiles.sort((a, b) => b.size - a.size).splice(100);
    return { root: this.root, cancelled: this.cancelled, ...this.dirs.get(this.root) };
  }

  get(dir) {
    const d = this.dirs.get(path.resolve(dir));
    return d ? { path: path.resolve(dir), ...d } : null;
  }
}

module.exports = { Scanner };
