const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmtBytes(n) {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), u.length - 1);
  return (n / 1024 ** i).toFixed(i >= 3 ? 1 : 0) + ' ' + u[i];
}
function ago(iso) {
  if (!iso) return 'never';
  const m = (Date.now() - new Date(iso)) / 60000;
  if (m < 60) return Math.round(m) + ' min ago';
  if (m < 1440) return Math.round(m / 60) + ' h ago';
  return Math.round(m / 1440) + ' days ago';
}
const fmtUptime = (s) => (s > 86400 ? Math.floor(s / 86400) + 'd ' : '') + Math.floor((s % 86400) / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm';
const level = (pct) => (pct >= 90 ? 'bad' : pct >= 75 ? 'warn' : 'ok');

const ICON = {
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  reveal: '<svg viewBox="0 0 24 24"><path d="M14 3h7v7M10 14 21 3M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><path d="M12 3 2 20h20zM12 10v4M12 17v.5"/></svg>',
};

// One-line explanations for folders people usually wonder about.
const HINTS = [
  [/\\appdata\\local\\temp$/, 'Temporary files. Safe to clean', 'ok'],
  [/\\(npm-cache|\.gradle|\.nuget|pip\\cache|yarn\\cache|\.cargo\\registry)$/, 'Developer package cache. Safe to delete, rebuilt when needed', 'ok'],
  [/\\(cache|code cache|gpucache|shadercache|dxcache|cache2)$/, 'Cache. Safe to delete, the app rebuilds it', 'ok'],
  [/\\\$recycle\.bin$/, 'Recycle Bin. Empty it from Overview', 'ok'],
  [/\\downloads$/, 'Your downloads. Often full of old installers'],
  [/\\appdata$/, 'Hidden app data: settings, caches and saves'],
  [/\\appdata\\local$/, 'App caches and local data'],
  [/\\appdata\\roaming$/, 'App settings and saves'],
  [/\\\.android$/, 'Android emulator images'],
  [/\\android\\sdk$/, 'Android SDK for app development'],
  [/\\(curseforge|\.minecraft|\.technic)$/, 'Minecraft installs and modpacks'],
  [/\\roblox$/, 'Roblox and its asset cache'],
  [/\\vortex\w*$/, 'Mod manager downloads and staging'],
  [/\\steamapps$/, 'Steam games'],
  [/\\onedrive[^\\]*$/, 'Files synced with OneDrive'],
  [/\\nvidia corporation$/, 'NVIDIA drivers and installers'],
  [/\\package cache$/, 'Installer cache, used to repair or uninstall programs', 'warn'],
  [/^[a-z]:\\windows$/, 'Windows itself. Do not delete', 'bad'],
  [/\\winsxs$/, 'Windows components. Clean with Disk Cleanup, not by hand', 'bad'],
  [/^[a-z]:\\program files( \(x86\))?$/, 'Installed programs. Remove them by uninstalling', 'warn'],
  [/^[a-z]:\\programdata$/, 'Data shared by installed apps', 'warn'],
  [/^[a-z]:\\users$/, 'Everyone\'s personal folders'],
  [/\\(desktop|documents|pictures|videos|music)$/, 'Your personal files'],
  [/\\system volume information$/, 'System restore points', 'bad'],
];
const hintFor = (p) => HINTS.find(([re]) => re.test(p.toLowerCase())) || null;

// Modal + toast
function confirmBox(title, body, okText = 'OK') {
  $('#m-title').textContent = title;
  $('#m-body').textContent = body;
  $('#m-yes').textContent = okText;
  $('#modal').classList.remove('hidden');
  $('#m-yes').focus();
  return new Promise((res) => {
    const done = (v) => { $('#modal').classList.add('hidden'); $('#m-yes').onclick = $('#m-no').onclick = null; res(v); };
    $('#m-yes').onclick = () => done(true);
    $('#m-no').onclick = () => done(false);
  });
}
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 4000);
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#modal').classList.contains('hidden')) $('#m-no').click();
  else $('#privacy').classList.add('hidden');
});

// Navigation
let page = 'overview';
const loaded = new Set();
function go(name) {
  page = name;
  document.querySelectorAll('.nav').forEach((b) => b.classList.toggle('active', b.dataset.page === name));
  document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === name));
  if (!loaded.has(name)) { loaded.add(name); ({ storage: initStorage, processes: refreshProcs, security: initSecurity, system: renderSystem }[name] || (() => {}))(); }
  if (name === 'processes') refreshProcs();
}
document.querySelectorAll('.nav').forEach((b) => (b.onclick = () => go(b.dataset.page)));
document.querySelectorAll('[data-settings]').forEach((b) => (b.onclick = () => api.openSettings(b.dataset.settings)));

/* ---------- Overview ---------- */
let disks = [];
async function loadDisks() {
  disks = await api.sysDisks();
  const full = disks.filter((d) => Math.round((d.used / d.size) * 100) >= 90).map((d) => d.mount);
  $('#ov-sub').textContent = full.length ? `${full.join(', ')} ${full.length > 1 ? 'are' : 'is'} almost full` : `${disks.length} drives, all with room to spare`;
  $('#ov-disks').innerHTML = disks.map((d) => {
    const pct = Math.round((d.used / d.size) * 100);
    const lv = level(pct);
    const note = { bad: 'Almost full. Clean up soon', warn: 'Getting full', ok: 'Plenty of space' }[lv];
    return `<button class="card disk" data-mount="${esc(d.mount)}">
      <div class="top"><span class="letter">${esc(d.mount)}</span><span class="muted">${esc(d.label || (d.removable ? 'Removable' : 'Local disk'))}</span><span class="spacer"></span><span class="tag ${lv}">${pct.toFixed(0)}%</span></div>
      <div class="bar lvl-${lv}"><i style="width:${pct}%"></i></div>
      <div class="muted">${fmtBytes(d.free)} free of ${fmtBytes(d.size)}</div>
      <div class="note"><span>${note}</span><span class="go">Explore →</span></div></button>`;
  }).join('');
  document.querySelectorAll('.disk').forEach((el) => (el.onclick = () => { go('storage'); startScan(el.dataset.mount); }));
}
async function loadCleanup() {
  const c = await api.cleanSizes();
  const items = [
    { key: 'recycle', title: 'Recycle Bin', sub: 'Files you deleted earlier. They still take up space until the bin is emptied', size: c.recycleBin, btn: 'Empty' },
    { key: 'temp', title: 'Temporary files', sub: 'Leftovers from installers and apps. Files in use are skipped', size: c.temp, btn: 'Clean' },
  ];
  $('#ov-clean').innerHTML = items.map((i) => `<div class="row-item"><div><div class="title">${i.title}</div><div class="sub">${i.sub}</div></div>
    <div class="actions"><span class="size">${fmtBytes(i.size)}</span><button class="btn small" data-clean="${i.key}" ${i.size ? '' : 'disabled'}>${i.btn}</button></div></div>`).join('');
  document.querySelectorAll('[data-clean]').forEach((b) => (b.onclick = async () => {
    const recycle = b.dataset.clean === 'recycle';
    if (!(await confirmBox(recycle ? 'Empty the Recycle Bin?' : 'Clean temporary files?', recycle ? 'Everything in the Recycle Bin is deleted for good.' : 'Temporary files are deleted for good. Files that apps are using are left alone.', recycle ? 'Empty' : 'Clean'))) return;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>Working';
    const r = recycle ? await api.cleanRecycle() : await api.cleanTemp();
    toast(recycle ? 'Recycle Bin emptied' : `Removed ${r.removed} items${r.skipped ? `, skipped ${r.skipped} in use` : ''}`);
    loadCleanup(); loadDisks();
  }));
}

/* ---------- Storage ---------- */
let scanRoot = null, scanDisk = null, current = null;
const removed = new Set();
function initStorage() {
  $('#st-drives').innerHTML = disks.map((d) => `<button class="chip" data-mount="${esc(d.mount)}">${esc(d.mount)} ${esc(d.label)}</button>`).join('');
  document.querySelectorAll('.chip').forEach((c) => (c.onclick = () => startScan(c.dataset.mount)));
}
api.onScanProgress((p) => { $('#st-progress').textContent = `${p.dirs.toLocaleString()} folders · ${fmtBytes(p.bytes)} · ${p.current}`; });
$('#st-cancel').onclick = () => api.scanCancel();

async function startScan(mount) {
  if (!loaded.has('storage')) { loaded.add('storage'); initStorage(); }
  document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.mount === mount));
  if (scanDisk && scanDisk.mount === mount) return; // already scanned, keep the results
  scanDisk = disks.find((d) => d.mount === mount);
  scanRoot = mount + '\\';
  removed.clear();
  $('#st-list').innerHTML = '<div class="empty"><span class="spin"></span>Scanning ' + esc(mount) + '. This can take a minute or two.</div>';
  $('#st-crumbs').innerHTML = '';
  $('#st-files').innerHTML = '<div class="empty">Shows up after a scan</div>';
  $('#st-cancel').classList.remove('hidden');
  const r = await api.scanStart(scanRoot);
  $('#st-cancel').classList.add('hidden');
  $('#st-progress').textContent = r.cancelled ? 'Scan cancelled. Showing partial results' : '';
  if (r.busy) return toast('A scan is already running');
  $('#st-sub').textContent = `${mount} scanned: ${fmtBytes(r.size)} in ${r.files.toLocaleString()} files`;
  showDir(scanRoot);
  const files = await api.scanBigFiles();
  $('#st-files').innerHTML = files.length ? files.slice(0, 25).map((f) => `<div class="row-item" title="${esc(f.path)}">
      <div><div class="title">${esc(f.path.split('\\').pop())}</div><div class="sub">${esc(f.path)}</div></div>
      <div class="actions"><span class="size">${fmtBytes(f.size)}</span><button class="icon-btn" data-reveal="${esc(f.path)}" title="Show in Explorer">${ICON.reveal}</button></div></div>`).join('')
    : '<div class="empty">No files over 50 MB</div>';
  bindRowButtons($('#st-files'));
}

async function showDir(dir) {
  const d = await api.scanDir(dir);
  if (!d) { $('#st-list').innerHTML = '<div class="empty">Nothing to show for this folder. Try scanning again.</div>'; return; }
  current = d;
  const parts = d.path.replace(/\\$/, '').split('\\');
  $('#st-crumbs').innerHTML = parts.map((p, i) => `<button data-go="${esc(parts.slice(0, i + 1).join('\\') + (i === 0 ? '\\' : ''))}">${esc(p)}</button>`).join('<span class="muted">›</span>');
  $('#st-crumbs').querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => showDir(b.dataset.go)));

  const rows = d.subdirs.filter((s) => !removed.has(s.path)).map((s) => ({ ...s, dir: true }));
  if (d.looseSize) rows.push({ name: `Files in this folder (${d.looseCount.toLocaleString()})`, size: d.looseSize, loose: true });
  const isRoot = d.path === scanRoot;
  let total = d.size;
  if (isRoot && scanDisk) {
    const other = scanDisk.used - d.size;
    if (other > 1024 ** 3) { rows.push({ name: 'System and protected files', size: other, other: true }); total = scanDisk.used; }
  }
  rows.sort((a, b) => b.size - a.size);
  const top = rows.filter((r) => r.dir).slice(0, 3).map((r) => `${r.name} (${fmtBytes(r.size)})`).join(', ');
  const summary = `<div class="summary"><b>${esc(isRoot ? scanDisk.mount : parts.at(-1))}</b> uses ${fmtBytes(total)}${top ? `. Biggest: ${esc(top)}` : ''}.</div>`;

  $('#st-list').innerHTML = summary + rows.map((r) => {
    const pct = total ? (r.size / total) * 100 : 0;
    const h = r.dir ? hintFor(r.path) : r.other ? [null, 'Page file, hibernation, restore points and folders Windows would not let us read', 'bad'] : null;
    return `<div class="row-item ${r.dir ? 'click' : ''}" ${r.dir ? `data-open="${esc(r.path)}" tabindex="0"` : ''}>
      <div><div class="title">${r.dir ? ICON.folder.replace('<svg', '<svg style="vertical-align:-4px;margin-right:8px;color:var(--muted)"') : ''}${esc(r.name)}${h && h[2] ? `<span class="tag ${h[2]}">${{ ok: 'Safe to clean', warn: 'Careful', bad: 'Leave alone' }[h[2]]}</span>` : ''}</div>
        <div class="sub">${h ? esc(h[1]) : r.dir ? `${r.files.toLocaleString()} files` : ''}</div>
        <div class="fbar"><i style="width:${pct}%"></i></div></div>
      <div class="actions"><span class="muted">${pct.toFixed(pct < 1 ? 1 : 0)}%</span><span class="size">${fmtBytes(r.size)}</span>
        ${r.dir ? `<button class="icon-btn hover-only" data-reveal="${esc(r.path)}" title="Show in Explorer">${ICON.reveal}</button>
        <button class="icon-btn del hover-only" data-trash="${esc(r.path)}" title="Move to Recycle Bin">${ICON.trash}</button>` : '<span style="width:56px"></span>'}</div></div>`;
  }).join('');
  $('#st-list').querySelectorAll('[data-open]').forEach((el) => {
    el.onclick = (e) => { if (!e.target.closest('button')) showDir(el.dataset.open); };
    el.onkeydown = (e) => { if (e.key === 'Enter') showDir(el.dataset.open); };
  });
  bindRowButtons($('#st-list'));
}

function bindRowButtons(root) {
  root.querySelectorAll('[data-reveal]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); api.fsReveal(b.dataset.reveal); }));
  root.querySelectorAll('[data-trash]').forEach((b) => (b.onclick = async (e) => {
    e.stopPropagation();
    const p = b.dataset.trash;
    if (!(await confirmBox('Move to Recycle Bin?', `${p}\n\nYou can restore it from the Recycle Bin. The space is freed once you empty it.`, 'Move to Recycle Bin'))) return;
    try { await api.fsTrash(p); removed.add(p); toast('Moved to Recycle Bin'); showDir(current.path); loadDisks(); }
    catch (err) { toast(String(err.message).replace(/^.*Error: /, '')); }
  }));
}

/* ---------- Processes ---------- */
let procs = [], sortKey = 'cpu', sortDir = -1, procBusy = false;
const expanded = new Set();
async function refreshProcs() {
  if (procBusy) return;
  procBusy = true;
  try { procs = await api.procList(); renderProcs(); } finally { procBusy = false; }
}
function renderProcs() {
  const q = $('#pr-search').value.trim().toLowerCase();
  const groups = new Map();
  for (const p of procs) {
    if (q && !p.name.toLowerCase().includes(q) && !String(p.pid).includes(q)) continue;
    const k = p.name.toLowerCase();
    const g = groups.get(k) || { name: p.name.replace(/\.exe$/i, ''), items: [], cpu: 0, mem: 0, path: p.path };
    g.items.push(p); g.cpu += p.cpu; g.mem += p.mem;
    groups.set(k, g);
  }
  const list = [...groups.values()].map((g) => ({ ...g, count: g.items.length }));
  list.sort((a, b) => (sortKey === 'name' ? a.name.localeCompare(b.name) : a[sortKey] - b[sortKey]) * (sortKey === 'name' ? -sortDir : sortDir));
  const cpu = procs.reduce((t, p) => t + p.cpu, 0), mem = procs.reduce((t, p) => t + p.mem, 0);
  $('#pr-totals').textContent = `${procs.length} processes · CPU ${cpu.toFixed(0)}% · ${fmtBytes(mem)} memory`;
  $('#pr-sub').textContent = `${list.length} apps and background tasks`;
  document.querySelectorAll('#pr-head [data-sort]').forEach((s) => s.classList.toggle('sorted', s.dataset.sort === sortKey));
  const row = (name, count, c, m, attrs, kill, cls = '') => `<div class="row-item ${cls}" ${attrs}>
    <div class="title">${name}</div><span class="muted">${count}</span><span class="num ${c >= 10 ? 'hot' : ''}">${c.toFixed(1)}%</span><span class="num">${fmtBytes(m)}</span>
    <div class="actions" style="justify-content:flex-end"><button class="btn small ghost hover-only" data-kill="${kill}">End task</button></div></div>`;
  $('#pr-list').innerHTML = list.length ? list.map((g) => {
    const open = expanded.has(g.name);
    const caret = g.count > 1 ? `<span class="caret">${open ? '▾' : '▸'}</span>` : '<span class="caret"></span>';
    let html = row(caret + esc(g.name), g.count, g.cpu, g.mem, `data-group="${esc(g.name)}" title="${esc(g.path || '')}"`, g.items.map((p) => p.pid).join(','), g.count > 1 ? 'click' : '');
    if (open) html += g.items.sort((a, b) => b.cpu - a.cpu).map((p) => row(`PID ${p.pid}`, '', p.cpu, p.mem, '', p.pid, 'child')).join('');
    return html;
  }).join('') : '<div class="empty">No matching processes</div>';
  $('#pr-list').querySelectorAll('[data-group]').forEach((el) => (el.onclick = (e) => {
    if (e.target.closest('button') || !el.classList.contains('click')) return;
    const n = el.dataset.group;
    expanded.has(n) ? expanded.delete(n) : expanded.add(n);
    renderProcs();
  }));
  $('#pr-list').querySelectorAll('[data-kill]').forEach((b) => (b.onclick = async () => {
    const pids = b.dataset.kill.split(',');
    const name = b.closest('.row-item').querySelector('.title').textContent.replace(/^[▸▾]/, '');
    if (!(await confirmBox(`End ${name}?`, pids.length > 1 ? `This closes all ${pids.length} of its processes. Unsaved work in them is lost.` : 'Unsaved work in this process is lost.', 'End task'))) return;
    const r = await api.procKill(pids);
    toast(r.failed.length ? `Could not end ${r.failed.length} of ${pids.length}: ${r.failed[0].error}` : `Ended ${name}`);
    setTimeout(refreshProcs, 600);
  }));
}
$('#pr-search').oninput = renderProcs;
document.querySelectorAll('#pr-head [data-sort]').forEach((s) => (s.onclick = () => {
  if (sortKey === s.dataset.sort) sortDir *= -1; else { sortKey = s.dataset.sort; sortDir = -1; }
  renderProcs();
}));

/* ---------- Security ---------- */
function initSecurity() { loadDefender(); loadPrograms(); loadStartup(); }

async function loadDefender() {
  const d = await api.secDefender();
  const el = $('#sec-defender');
  if (!d.available) {
    el.innerHTML = `<div class="badge bad">${ICON.alert}</div><div class="info"><b>Windows Security is not reporting</b><div class="muted">Another antivirus may be in charge, or Defender is turned off.</div></div><button class="btn ghost" data-settings="security">Open Windows Security</button>`;
  } else {
    const good = d.enabled && d.realtime;
    const threats = (d.threats || []).filter((t) => t.name);
    el.innerHTML = `<div class="badge ${good ? 'ok' : 'bad'}">${good ? ICON.shield : ICON.alert}</div>
      <div class="info"><b>${good ? 'You are protected' : 'Real-time protection is off'}</b>
        <div class="muted">Virus definitions updated ${ago(d.sigUpdated)} · Last quick scan ${ago(d.lastQuick)}</div>
        ${threats.length ? (() => { const act = threats.filter((t) => t.active).length; return `<div class="muted" style="margin-top:6px" title="${esc(threats.map((t) => t.name).join('\n'))}">${threats.length} past detection${threats.length > 1 ? 's' : ''}<span class="tag ${act ? 'bad' : 'ok'}">${act ? act + ' still active' : 'all handled'}</span></div>`; })() : ''}</div>
      <button class="btn ghost" data-settings="security">Open Windows Security</button><button class="btn" id="sec-quick">Quick scan</button>`;
    $('#sec-quick').onclick = async (e) => {
      const b = e.currentTarget;
      b.disabled = true; b.innerHTML = '<span class="spin"></span>Scanning, a few minutes';
      const r = await api.secQuickScan();
      toast(r.threatsFound ? 'Threats found. Windows Security is handling them' : r.ok ? 'Quick scan finished. Nothing found' : 'Scan could not run: ' + r.output);
      loadDefender();
    };
  }
  el.querySelectorAll('[data-settings]').forEach((b) => (b.onclick = () => api.openSettings(b.dataset.settings)));
}

$('#sec-check').onclick = async (e) => {
  const b = e.currentTarget;
  b.disabled = true; b.innerHTML = '<span class="spin"></span>Checking';
  if (!procs.length) procs = await api.procList();
  const list = await api.secSuspicious();
  b.disabled = false; b.textContent = 'Check again';
  const el = $('#sec-procs');
  if (!list.length) { el.innerHTML = `<div class="empty">Nothing unusual. Every running program is signed or installed in a normal place.</div>`; return; }
  el.innerHTML = list.map((s) => `<div class="row-item"><div><div class="title">${esc(s.name)}<span class="tag warn">${esc(s.status)}</span></div>
      <div class="sub">${esc(s.reason)} · ${esc(s.path)}</div></div>
      <div class="actions"><button class="icon-btn" data-reveal="${esc(s.path)}" title="Show in Explorer">${ICON.reveal}</button>
      <button class="btn small ghost" data-scanfile="${esc(s.path)}">Scan with Defender</button>
      <button class="btn small ghost" data-kill="${s.pids.join(',')}">End</button></div></div>`).join('');
  bindRowButtons(el);
  el.querySelectorAll('[data-scanfile]').forEach((btn) => (btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Scanning';
    const r = await api.secScanFile(btn.dataset.scanfile);
    btn.textContent = r.threatsFound ? 'Threat found' : r.ok ? 'Clean' : 'Scan failed';
    if (r.threatsFound) { btn.classList.add('danger'); loadDefender(); }
  }));
  el.querySelectorAll('[data-kill]').forEach((btn) => (btn.onclick = async () => {
    if (!(await confirmBox('End this program?', 'Unsaved work in it is lost.', 'End'))) return;
    const r = await api.procKill(btn.dataset.kill.split(','));
    toast(r.failed.length ? r.failed[0].error : 'Ended');
  }));
};

let programs = [];
async function loadPrograms() { programs = await api.secPrograms(); renderPrograms(); }
function renderPrograms() {
  const all = $('#sec-all').checked;
  const flagged = programs.filter((p) => p.flag);
  const shown = all ? programs : flagged;
  const el = $('#sec-programs');
  const head = all ? '' : `<div class="summary">${flagged.length ? `${flagged.length} of ${programs.length} programs may be unwanted.` : `No known unwanted programs among your ${programs.length} installed programs.`}</div>`;
  el.innerHTML = head + shown.map((p) => `<div class="row-item"><div><div class="title">${esc(p.name)}${p.flag ? '<span class="tag warn">Possibly unwanted</span>' : ''}</div>
      <div class="sub">${esc(p.flag || [p.publisher, p.version].filter(Boolean).join(' · '))}</div></div>
      <div class="actions">${p.sizeKB ? `<span class="size">${fmtBytes(p.sizeKB * 1024)}</span>` : ''}
      ${p.canUninstall ? `<button class="btn small ghost ${all ? 'hover-only' : ''}" data-uninstall="${esc(p.name)}">Uninstall</button>` : ''}</div></div>`).join('');
  el.querySelectorAll('[data-uninstall]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox(`Uninstall ${b.dataset.uninstall}?`, 'Its own uninstaller will open. Follow its steps to finish.', 'Uninstall'))) return;
    try { await api.secUninstall(b.dataset.uninstall); toast('Uninstaller opened'); } catch (err) { toast(String(err.message).replace(/^.*Error: /, '')); }
  }));
}
$('#sec-all').onchange = renderPrograms;

async function loadStartup() {
  const items = await api.secStartup();
  $('#sec-startup').innerHTML = items.length ? items.map((s) => `<div class="row-item"><div><div class="title">${esc(s.name)}</div><div class="sub" title="${esc(s.command)}">${esc(s.command)}</div></div>
    <span class="tag">${/^HKLM|^HKU\\S-1-5-18|common/i.test(s.location) ? 'All users' : 'You'}</span></div>`).join('')
    : '<div class="empty">Nothing starts with Windows</div>';
}

/* ---------- Live graphs ---------- */
const HIST = 60;
const hist = { cpu: [], mem: [], rx: [], tx: [] };
let liveNow = null, liveBusy = false;
const push = (arr, v) => { arr.push(v); if (arr.length > HIST) arr.shift(); };
const fmtRate = (b) => fmtBytes(b) + '/s';
const cssVar = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();

function drawGraph(canvas, series, max) {
  const dpr = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w) return;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.strokeStyle = cssVar(document.body, '--line'); ctx.lineWidth = 1;
  for (const y of [0.25, 0.5, 0.75]) { ctx.beginPath(); ctx.moveTo(0, h * y); ctx.lineTo(w, h * y); ctx.stroke(); }
  for (const { data, color } of series) {
    if (data.length < 2) continue;
    const x = (i) => (w * (i + HIST - data.length)) / (HIST - 1);
    const y = (v) => h - 2 - (Math.min(v, max) / max) * (h - 4);
    ctx.beginPath();
    data.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))));
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.lineTo(x(data.length - 1), h); ctx.lineTo(x(0), h); ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, color + '55'); g.addColorStop(1, color + '00');
    ctx.fillStyle = g; ctx.fill();
  }
}

async function liveTick() {
  if (liveBusy || document.hidden) return;
  liveBusy = true;
  try {
    const l = await api.hwLive({ gpu: page === 'system' && sysTab === 'graphics' });
    if (!l.gpus && liveNow) l.gpus = liveNow.gpus;
    liveNow = l;
    push(hist.cpu, l.cpu); push(hist.mem, (l.memUsed / l.memTotal) * 100); push(hist.rx, l.netRx); push(hist.tx, l.netTx);
    $('#g-cpu').textContent = l.cpu.toFixed(0) + '%';
    $('#g-cpu-sub').textContent = l.ghz ? l.ghz.toFixed(2) + ' GHz' : '';
    $('#g-mem').textContent = fmtBytes(l.memUsed);
    $('#g-mem-sub').textContent = 'of ' + fmtBytes(l.memTotal);
    $('#g-net').textContent = '↓ ' + fmtRate(l.netRx);
    $('#g-net-sub').textContent = '↑ ' + fmtRate(l.netTx);
    $('#foot-cpu').style.width = l.cpu + '%';
    $('#foot-mem').style.width = (l.memUsed / l.memTotal) * 100 + '%';
    if (page === 'overview') {
      const b = document.body;
      drawGraph($('#c-cpu'), [{ data: hist.cpu, color: cssVar(b, '--c-cpu') }], 100);
      drawGraph($('#c-mem'), [{ data: hist.mem, color: cssVar(b, '--c-mem') }], 100);
      drawGraph($('#c-net'), [{ data: hist.rx, color: cssVar(b, '--c-rx') }, { data: hist.tx, color: cssVar(b, '--c-tx') }], Math.max(64 * 1024, ...hist.rx, ...hist.tx) * 1.15);
    }
    if (page === 'system' && hwInfo) renderSystem();
  } catch { /* a missed sample is fine */ } finally { liveBusy = false; }
}

/* ---------- Hardware ---------- */
let hwInfo = null, sysTab = 'cpu';
const P = (v) => v && typeof v === 'object' && 'private' in v;
async function loadHardware() {
  hwInfo = await api.hwStatic();
  const h = hwInfo, ram = h.memory.modules[0];
  const lines = [
    ['Processor', `${h.cpu.name}`],
    ['Graphics', h.gpus.map((g) => g.model).join(', ') || 'Unknown'],
    ['Memory', `${fmtBytes(h.memory.total)}${ram ? ` ${ram.type} @ ${ram.mhz} MHz` : ''}`],
    ['Motherboard', [h.board.maker, h.board.model].filter(Boolean).join(' ')],
    ['Windows', `${h.os.name} ${h.os.version || ''} (build ${h.os.build})`],
  ];
  $('#ov-pc').innerHTML = lines.map(([k, v]) => `<div class="line"><span>${k}</span><span>${esc(v)}</span></div>`).join('');
  $('#sy-sub').textContent = `${h.cpu.name} · ${fmtBytes(h.memory.total)} RAM · ${h.gpus[0] ? h.gpus[0].model : ''}`;
  if (page === 'system') renderSystem();
}

const CHIP = '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>';
const TAB_ICON = {
  memory: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="10" rx="1.5"/><path d="M6 7v10M10 7v10M14 7v10M18 7v10M5 17v3M19 17v3"/></svg>',
  graphics: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="9" cy="12" r="3"/><path d="M15 10h3M15 14h3"/></svg>',
  board: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="7" y="7" width="5" height="5"/><path d="M15 7h2M15 10h2M7 16h10"/></svg>',
  drives: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h.01M11 15h6"/></svg>',
  network: '<svg viewBox="0 0 24 24"><path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01"/></svg>',
  windows: '<svg viewBox="0 0 24 24"><path d="M3 5l8-1v8H3zM13 3.8 21 3v9h-8zM3 13h8v7l-8-1zM13 13h8v8l-8-1z"/></svg>',
};
const showPrivate = () => $('#sy-private').checked;
function spec(k, v, live) {
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return '';
  if (P(v)) {
    if (!v.private) return '';
    return `<div class="card spec"><div class="k">${esc(k)}</div><div class="v ${showPrivate() ? '' : 'secret'}">${showPrivate() ? esc(v.private) : '••••••••'}</div></div>`;
  }
  return `<div class="card spec"><div class="k">${esc(k)}</div><div class="v">${esc(v)}${live || ''}</div></div>`;
}
const specs = (...items) => `<div class="specs">${items.join('')}</div>`;
const hero = (icon, name, sub) => `<div class="card hero"><div class="chip-ic">${icon}</div><div><div class="name">${esc(name)}</div><div class="muted">${esc(sub)}</div></div></div>`;
const yesNo = (b) => (b === true ? 'Yes' : b === false ? 'No' : null);
const meter = (pct, cls) => `<div class="meter"><i class="${cls}" style="width:${Math.min(100, pct || 0)}%"></i></div>`;

function renderSystem() {
  if (!hwInfo) return;
  const h = hwInfo, l = liveNow || {};
  const body = {
    cpu: () => {
      const c = h.cpu, kb = (n) => (n ? fmtBytes(n) : null);
      return hero(CHIP, c.name, `${c.cores} cores · ${c.threads} threads${c.socket ? ' · ' + c.socket : ''}`)
        + specs(spec('Load', l.cpu != null ? l.cpu.toFixed(0) + '%' : null, meter(l.cpu, 'cpu')), spec('Current speed', l.ghz ? l.ghz.toFixed(2) + ' GHz' : null),
          spec('Base speed', c.baseGHz ? c.baseGHz.toFixed(2) + ' GHz' : null), spec('Cores / threads', `${c.cores} / ${c.threads}`),
          spec('L1 cache', c.cache && c.cache.l1d ? `${kb(c.cache.l1d)} data + ${kb(c.cache.l1i)} instr.` : null), spec('L2 cache', kb(c.cache && c.cache.l2)),
          spec('L3 cache', kb(c.cache && c.cache.l3)), spec('Socket', c.socket), spec('Vendor', c.vendor),
          spec('Family / model / stepping', [c.family, c.model, c.stepping].filter(Boolean).join(' / ')), spec('Virtualization', yesNo(c.virtualization)))
        + (l.cores ? `<div class="section-title">Load per thread</div><div class="card cores">${l.cores.map((v, i) => `<div class="core"><div class="n">#${i}<b>${v.toFixed(0)}%</b></div>${meter(v, v > 85 ? 'warm' : 'cpu')}</div>`).join('')}</div>` : '');
    },
    memory: () => {
      const m = h.memory, mod = m.modules[0];
      const empty = m.slots ? Math.max(0, m.slots - m.modules.length) : 0;
      return hero(TAB_ICON.memory, `${fmtBytes(m.total)}${mod ? ` ${mod.type}` : ''}`, mod ? `${m.modules.length} stick${m.modules.length > 1 ? 's' : ''} running at ${mod.mhz} MHz` : 'Memory details not reported')
        + specs(spec('In use', l.memUsed ? fmtBytes(l.memUsed) : null, meter((l.memUsed / l.memTotal) * 100, 'mem')), spec('Available', l.memUsed ? fmtBytes(l.memTotal - l.memUsed) : null),
          spec('Page file in use', l.swapTotal ? `${fmtBytes(l.swapUsed)} of ${fmtBytes(l.swapTotal)}` : null), spec('Slots used', m.slots ? `${m.modules.length} of ${m.slots}` : null),
          spec('Max supported', m.maxSupported ? fmtBytes(m.maxSupported) : null), spec('Speed', mod ? `${mod.mhz} MHz` : null), spec('Voltage', mod && mod.voltage ? `${mod.voltage} V` : null))
        + `<div class="section-title">Slots</div><div class="slots">${m.modules.map((x) => `<div class="card slot"><div class="t">${fmtBytes(x.size)} ${esc(x.type)} · ${x.mhz} MHz</div>
            <div class="muted">${esc([x.maker, x.part].filter(Boolean).join(' '))}</div><div class="muted">${esc(x.bank || '')} · ${esc(x.formFactor || '')}${showPrivate() && x.serial.private ? ' · SN ' + esc(x.serial.private) : ''}</div></div>`).join('')}
          ${Array.from({ length: empty }, () => '<div class="card slot emptyslot"><div class="t">Empty slot</div><div class="muted">Room to add more memory</div></div>').join('')}</div>`;
    },
    graphics: () => h.gpus.map((g, i) => {
      const lg = (l.gpus || [])[i] || {};
      const vram = g.vramMB ? fmtBytes(g.vramMB * 1024 * 1024) : null;
      return hero(TAB_ICON.graphics, g.model, [g.vendor, vram && vram + ' video memory'].filter(Boolean).join(' · '))
        + specs(spec('Load', lg.util != null ? lg.util + '%' : null, lg.util != null ? meter(lg.util, 'gpu') : ''),
          spec('Video memory used', lg.memUsed != null ? `${fmtBytes(lg.memUsed * 1048576)} of ${fmtBytes(lg.memTotal * 1048576)}` : null, lg.memUsed != null ? meter((lg.memUsed / lg.memTotal) * 100, 'gpu') : ''),
          spec('Temperature', lg.temp != null ? lg.temp + ' °C' : null), spec('Power draw', lg.power != null ? `${lg.power.toFixed(0)} W${lg.powerLimit ? ' of ' + lg.powerLimit.toFixed(0) + ' W' : ''}` : null),
          spec('Core clock', lg.core ? lg.core + ' MHz' : null), spec('Memory clock', lg.memClock ? lg.memClock + ' MHz' : null), spec('Fan', lg.fan != null ? lg.fan + '%' : null),
          spec('Driver', g.driver), spec('Video memory', vram), spec('Bus', g.bus));
    }).join('') + (l.gpus ? '' : '<div class="muted" style="margin:-6px 0 12px"><span class="spin"></span>Reading live GPU stats…</div>')
      + `<div class="section-title">Displays</div><div class="slots">${h.displays.map((d) => `<div class="card slot" style="border-left-color:var(--c-gpu)"><div class="t">${esc(d.model || 'Display')}${d.main ? '<span class="tag info">Main</span>' : ''}</div>
          <div class="muted">${d.width}×${d.height}${d.hz ? ` · ${d.hz} Hz` : ''}${d.connection ? ' · ' + esc(d.connection) : ''}</div></div>`).join('')}</div>`,
    board: () => hero(TAB_ICON.board, [h.board.maker, h.board.model].filter(Boolean).join(' ') || 'Motherboard', [h.system.chassis, h.system.virtual ? 'Virtual machine' : null].filter(Boolean).join(' · '))
      + specs(spec('Manufacturer', h.board.maker), spec('Model', h.board.model), spec('Revision', h.board.version), spec('BIOS', [h.bios.vendor, h.bios.version].filter(Boolean).join(' ')),
        spec('BIOS date', h.bios.date), spec('System', [h.system.maker, h.system.model].filter(Boolean).join(' ')), spec('Chassis', h.system.chassis),
        spec('Board serial', h.board.serial), spec('System UUID', h.system.uuid)),
    drives: () => h.drives.map((d) => `<div class="card hero" style="padding:16px 20px"><div class="chip-ic" style="width:44px;height:44px">${TAB_ICON.drives}</div>
        <div style="flex:1"><div class="name" style="font-size:16px">${esc(d.name)}<span class="tag info">${esc(d.type === 'Unspecified' ? 'External' : d.type)}</span><span class="tag ${/ok/i.test(d.smart) ? 'ok' : 'warn'}">Health: ${esc(d.smart || 'Unknown')}</span></div>
        <div class="muted">${fmtBytes(d.size)} · ${esc(d.iface || '')}${d.firmware ? ' · Firmware ' + esc(d.firmware) : ''}${d.temp ? ` · ${d.temp} °C` : ''}${showPrivate() && d.serial.private ? ' · SN ' + esc(d.serial.private) : ''}</div></div></div>`).join(''),
    network: () => specs(spec('Download now', l.netRx != null ? fmtRate(l.netRx) : null), spec('Upload now', l.netTx != null ? fmtRate(l.netTx) : null))
      + h.network.map((n) => `<div class="section-title">${esc(n.name)}${n.default ? ' <span class="tag info">In use</span>' : ''}</div>`
        + specs(spec('Adapter', n.adapter), spec('Type', n.type), spec('Link speed', n.speedMbps ? (n.speedMbps >= 1000 ? n.speedMbps / 1000 + ' Gbps' : n.speedMbps + ' Mbps') : null),
          spec('DHCP', yesNo(n.dhcp)), spec('IPv4 address', n.ip4), spec('Gateway', n.gateway), spec('MAC address', n.mac))).join(''),
    windows: () => hero(TAB_ICON.windows, h.os.name || 'Windows', `Version ${h.os.version || ''} · Build ${h.os.build}`)
      + specs(spec('Up for', l.uptime ? fmtUptime(l.uptime) : null), spec('Installed', h.os.installed ? new Date(h.os.installed).toLocaleDateString() : null), spec('Architecture', h.os.arch),
        spec('Boot mode', h.os.uefi ? 'UEFI' : 'Legacy BIOS'), spec('Hypervisor', yesNo(h.os.hypervisor)), spec('Graphics APIs', h.os.gpuApis.join(', ').toUpperCase()),
        spec('Computer name', h.os.hostname), h.battery ? spec('Battery', `${h.battery.percent}%${h.battery.charging ? ' charging' : ''}`) : '',
        h.battery && h.battery.health ? spec('Battery health', h.battery.health + '% of original') : ''),
  }[sysTab];
  const y = $('main').scrollTop;
  $('#sy-body').innerHTML = body();
  $('main').scrollTop = y;
}
document.querySelectorAll('#sy-tabs button').forEach((b) => (b.onclick = () => {
  sysTab = b.dataset.tab;
  document.querySelectorAll('#sy-tabs button').forEach((x) => x.classList.toggle('active', x === b));
  renderSystem();
  if (sysTab === 'graphics') liveTick();
}));
$('#sy-private').onchange = renderSystem;
$('#sy-copy').onclick = async () => {
  if (!hwInfo) return;
  const h = hwInfo, ram = h.memory.modules[0];
  const text = [
    `CPU: ${h.cpu.name} (${h.cpu.cores} cores / ${h.cpu.threads} threads)`,
    `GPU: ${h.gpus.map((g) => `${g.model}${g.vramMB ? ` ${Math.round(g.vramMB / 1024)} GB` : ''}`).join(', ')}`,
    `RAM: ${fmtBytes(h.memory.total)}${ram ? ` ${ram.type} ${ram.mhz} MHz (${h.memory.modules.length}x${fmtBytes(ram.size)})` : ''}`,
    `Motherboard: ${[h.board.maker, h.board.model].filter(Boolean).join(' ')}`,
    `Storage: ${h.drives.map((d) => `${d.name} ${fmtBytes(d.size)}`).join(', ')}`,
    `OS: ${h.os.name} ${h.os.version || ''} build ${h.os.build}`,
  ].join('\n');
  await api.clipWrite(text);
  toast('Specs copied. Serial numbers and addresses are left out');
};

/* ---------- Boot ---------- */
loadDisks().then(loadCleanup);
liveTick();
setInterval(liveTick, 2000);
loadHardware();
api.appInfo().then((i) => ($('#foot-ver').textContent = `Version ${i.version}`));
$('#ov-more').onclick = () => go('system');
document.querySelectorAll('[data-privacy]').forEach((b) => (b.onclick = () => { $('#privacy').classList.remove('hidden'); $('#privacy-ok').focus(); }));
$('#privacy-ok').onclick = () => $('#privacy').classList.add('hidden');
$('#privacy').onclick = (e) => { if (e.target.id === 'privacy') $('#privacy').classList.add('hidden'); };
setInterval(() => { if (page === 'processes' && !document.hidden) refreshProcs(); }, 4000);
