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
  const d = Math.round(m / 1440);
  return d === 1 ? '1 day ago' : d + ' days ago';
}
const fmtUptime = (s) => (s > 86400 ? Math.floor(s / 86400) + 'd ' : '') + Math.floor((s % 86400) / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm';
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const roughly = (s) => (s < 50 ? `About ${Math.max(5, Math.ceil(s / 5) * 5)} seconds left` : `About ${Math.round(s / 60) || 1} minute${s < 90 ? '' : 's'} left`);
// For work that can't report how far it is: a moving bar and the time so far. Stops by itself once `el` is redrawn.
function waiting(el, title, note) {
  const start = Date.now();
  el.innerHTML = `<div class="waiting"><div class="p-top"><b>${esc(title)}</b><span class="p-big">0:00</span></div><div class="meter wait"><i></i></div><div class="muted">${esc(note)}</div></div>`;
  const t = el.querySelector('.p-big');
  const timer = setInterval(() => (t.isConnected ? (t.textContent = clock((Date.now() - start) / 1000)) : clearInterval(timer)), 500);
}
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
const behind = (off) => { $('main').inert = $('.sidebar').inert = off; }; // the page under a dialog can't be clicked or tabbed to
function confirmBox(title, body, okText = 'OK', danger = true) {
  $('#m-title').textContent = title;
  $('#m-body').textContent = body;
  $('#m-yes').textContent = okText;
  $('#m-yes').classList.toggle('danger', danger);
  const back = document.activeElement;
  behind(true);
  $('#modal').classList.remove('hidden');
  play('open');
  $('#m-no').focus(); // Enter should never confirm a delete by accident
  return new Promise((res) => {
    const done = (v) => { $('#modal').classList.add('hidden'); $('#m-yes').onclick = $('#m-no').onclick = null; behind(false); back.focus(); res(v); };
    $('#m-yes').onclick = () => done(true);
    $('#m-no').onclick = () => done(false);
  });
}
let toastTimer;
function toast(msg, sound = 'done') {
  play(sound);
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 4000);
}
document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey && !e.altKey && !e.shiftKey, dialog = $('.modal:not(.hidden)');
  if (dialog) { if (e.key === 'Escape') dialog.querySelector('#m-no, #privacy-ok').click(); return; }
  const act = mod && $(`.nav:nth-of-type(${+e.key || 0})[data-page]`) ? () => go($(`.nav:nth-of-type(${e.key})`).dataset.page)
    : mod && e.key === 'f' ? () => { const s = [...document.querySelectorAll('.page.active input[type=search]')].find((x) => x.offsetParent); if (s) s.select(); }
    : e.key === 'F5' || (mod && e.key === 'r') ? refreshPage
    : e.key === 'Backspace' && page === 'storage' && e.target.type !== 'search' ? () => { const up = [...$('#st-crumbs').querySelectorAll('[data-go]')].at(-2); if (up) up.click(); } : null;
  if (act) { e.preventDefault(); act(); }
});
const refreshPage = () => ({ overview: () => { loadDisks(); loadCleanup(); }, storage: () => $('#st-again').click(), processes: refreshProcs, security: () => { loadDefender(); loadPrograms(); $('#sec-check').click(); } }[page] || (() => {}))();

// Navigation
let page = 'overview';
const loaded = new Set();
function go(name) {
  page = name;
  document.querySelectorAll('.nav').forEach((b) => b.classList.toggle('active', b.dataset.page === name));
  document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === name));
  if (!loaded.has(name)) { loaded.add(name); ({ processes: refreshProcs, security: initSecurity, system: renderSystem }[name] || (() => {}))(); }
  if (name === 'processes') refreshProcs();
  if (name === 'storage' || name === 'overview') loadDisks(); // sizes change, and drives come and go
}
document.querySelectorAll('.nav').forEach((b) => (b.onclick = () => go(b.dataset.page)));
document.querySelectorAll('[data-settings]').forEach((b) => (b.onclick = () => api.openSettings(b.dataset.settings)));

/* ---------- Overview ---------- */
let disks = [];
async function loadDisks() {
  disks = await api.sysDisks();
  const full = disks.filter((d) => Math.round((d.used / d.size) * 100) >= 90).map((d) => d.mount);
  $('#ov-sub').textContent = full.length ? `${full.join(', ')} ${full.length > 1 ? 'are' : 'is'} almost full` : `${disks.length} drive${disks.length === 1 ? '' : 's'}, none almost full`;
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
  drawDrives();
}
async function loadCleanup() {
  const c = await api.cleanSizes();
  const before = c.temp;
  const items = [
    { key: 'recycle', title: 'Recycle Bin', sub: 'Files you deleted earlier. They still take up space until the bin is emptied', size: c.recycleBin, btn: 'Empty' },
    { key: 'temp', title: 'Temporary files', sub: 'Leftovers from installers and apps. Files in use are skipped', size: c.temp, btn: 'Clean' },
  ];
  $('#ov-clean').innerHTML = items.map((i) => `<div class="row-item"><div><div class="title">${i.title}</div><div class="sub">${i.sub}</div></div>
    <div class="actions"><span class="size">${fmtBytes(i.size)}</span><button class="btn small" data-clean="${i.key}" ${i.size ? '' : 'disabled'}>${i.btn}</button></div></div>`).join('');
  document.querySelectorAll('[data-clean]').forEach((b) => (b.onclick = async () => {
    const recycle = b.dataset.clean === 'recycle';
    if (!(await confirmBox(recycle ? 'Empty the Recycle Bin?' : 'Clean temporary files?', recycle ? `${b.closest('.row-item').querySelector('.size').textContent} of files in the Recycle Bin will be deleted for good. This can't be undone.` : `${b.closest('.row-item').querySelector('.size').textContent} of temporary files will be deleted for good. Files that apps are using are skipped. This can't be undone.`, recycle ? 'Empty' : 'Clean'))) return;
    b.disabled = true; b.innerHTML = '<span class="spin"></span>Working';
    const r = recycle ? await api.cleanRecycle() : await api.cleanTemp();
    loadDisks();
    const freed = recycle ? c.recycleBin : before - (await loadCleanup()).temp;
    toast(`${freed > 0 ? `Freed ${fmtBytes(freed)}` : 'Done'}${!recycle && r.skipped ? `. ${r.skipped} items are in use, so they were skipped` : ''}`);
    if (recycle) loadCleanup();
  }));
  return c;
}

/* ---------- Storage ---------- */
let scanRoot = null, scanDisk = null, current = null, files = [], otherSize = 0, scanning = false;
function drawDrives() {
  $('#st-drives').innerHTML = disks.map((d) => {
    const pct = Math.round((d.used / d.size) * 100);
    return `<button class="card drive-pick ${scanDisk && scanDisk.mount === d.mount ? 'active' : ''}" data-mount="${esc(d.mount)}"><div class="top"><b>${esc(d.mount)}</b><span class="muted">${esc(d.label || 'Local disk')}</span><span class="spacer"></span><span class="muted">${pct}%</span></div>
      <div class="meter lvl-${level(pct)}"><i style="width:${pct}%"></i></div><div class="muted small">${fmtBytes(d.free)} free of ${fmtBytes(d.size)}</div></button>`;
  }).join('');
  document.querySelectorAll('.drive-pick').forEach((c) => (c.onclick = () => startScan(c.dataset.mount)));
}
api.onScanProgress((p) => { 
  const part = p.done, spent = (Date.now() - scanStart) / 1000;
  scanBar(part);
  $('#st-progress').textContent = `${fmtBytes(p.bytes)} found in ${p.dirs.toLocaleString()} folders`;
  $('#st-left').textContent = part >= 0.98 ? 'Finishing up' : spent < 6 ? 'Working out the time left' : p.counted && part > 0.02 ? roughly((spent * (1 - part)) / part) : `${clock(spent)} so far`;
  $('#st-path').textContent = p.current;
});
let scanStart = 0;
function scanBar(part) {
  const pct = Math.floor(part * 100);
  $('#st-pct').textContent = pct + '%';
  $('#st-meter i').style.width = part * 100 + '%';
  $('#st-meter').setAttribute('aria-valuenow', pct);
}
$('#st-cancel').onclick = () => api.scanCancel();

async function startScan(mount, again = false) {
  if (scanning) return toast(`Still scanning ${scanDisk.mount}. Cancel it to scan something else`, 'warn');
  document.querySelectorAll('.drive-pick').forEach((c) => c.classList.toggle('active', c.dataset.mount === mount));
  if (!again && scanDisk && scanDisk.mount === mount) return; // already scanned, keep the results
  scanning = true;
  scanDisk = disks.find((d) => d.mount === mount);
  scanRoot = mount + '\\';
  $('#st-again').classList.add('hidden');
  scanStart = Date.now();
  scanBar(0);
  $('#st-title').textContent = `Scanning ${mount}`;
  $('#st-left').textContent = $('#st-path').textContent = '';
  files = []; current = null;
  $('#st-results').classList.add('hidden');
  $('#st-hint').classList.add('hidden');
  $('#st-bar').classList.remove('hidden');
  $('#st-progress').textContent = 'Starting scan…';
  $('#st-crumbs').innerHTML = '';
  const r = await api.scanStart(scanRoot).finally(() => { scanning = false; $('#st-bar').classList.add('hidden'); for (const id of ['#st-again', '#st-results']) $(id).classList.remove('hidden'); });
  if (r.cancelled) toast('Scan cancelled. Showing partial results', 'off'); else play('done');
  otherSize = r.cancelled ? 0 : scanDisk.used - r.size;
  $('#st-sub').textContent = `${mount} scanned${r.cancelled ? ' in part' : ''}: ${fmtBytes(r.size)} in ${r.files.toLocaleString()} files, took ${clock((Date.now() - scanStart) / 1000)}`;
  await showDir(scanRoot);
  reveal($('#st-files'));
}
$('#st-again').onclick = () => { if (scanDisk) startScan(scanDisk.mount, true); };

function drawFiles() {
  const shown = files.filter((f) => matches($('#st-fsearch').value, f.path));
  $('#st-files').innerHTML = shown.length ? shown.map((f) => `<div class="row-item" title="${esc(f.path)}">
      <div><div class="title">${esc(f.path.split('\\').pop())}</div><div class="sub">${esc(f.path)}</div></div>
      <div class="actions"><span class="size">${fmtBytes(f.size)}</span><button class="icon-btn" data-reveal="${esc(f.path)}" title="Show in Explorer">${ICON.reveal}</button><button class="icon-btn del" data-trash="${esc(f.path)}" title="Move to Recycle Bin">${ICON.trash}</button></div></div>`).join('')
    : `<div class="empty">${files.length ? 'No matching files' : 'No files over 50 MB'}</div>`;
  bindRowButtons($('#st-files'));
}
$('#st-fsearch').oninput = drawFiles;

async function showDir(dir, animate = true) {
  const d = await api.scanDir(dir);
  files = await api.scanBigFiles();
  drawFiles();
  if (!d) { $('#st-list').innerHTML = '<div class="empty">Nothing to show for this folder. Try scanning again.</div>'; return; }
  if (!current || current.path !== d.path) $('#st-search').value = '';
  current = d;
  drawDir();
  if (animate) reveal($('#st-list'));
}
const stSort = sortable('#st-head', 'size', () => { if (current) drawDir(); });
$('#st-search').oninput = () => { if (current) drawDir(); };

function drawDir() {
  const d = current, q = $('#st-search').value;
  const parts = d.path.replace(/\\$/, '').split('\\');
  $('#st-crumbs').innerHTML = parts.map((p, i) => `<button data-go="${esc(parts.slice(0, i + 1).join('\\') + (i === 0 ? '\\' : ''))}">${esc(p)}</button>`).join('<span class="muted">›</span>');
  $('#st-crumbs').querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => showDir(b.dataset.go)));

  const rows = d.subdirs.map((s) => ({ ...s, dir: true }));
  if (d.looseSize) rows.push({ name: `Files in this folder (${d.looseCount.toLocaleString()})`, size: d.looseSize, files: d.looseCount, loose: true });
  const isRoot = d.path === scanRoot;
  let total = d.size;
  if (isRoot && otherSize > 1024 ** 3) { rows.push({ name: 'System and protected files', size: otherSize, other: true }); total += otherSize; }
  order(rows, { key: 'size', dir: -1 });
  const top = rows.filter((r) => r.dir).slice(0, 3).map((r) => `${r.name} (${fmtBytes(r.size)})`).join(', ');
  $('#st-summary').innerHTML = `<b>${esc(isRoot ? scanDisk.mount : parts.at(-1))}</b> uses ${fmtBytes(total)}${top ? `. Biggest: ${esc(top)}` : ''}.`;

  const shown = order(rows.filter((r) => matches(q, r.name)), stSort);
  $('#st-list').innerHTML = shown.length ? shown.map((r) => {
    const pct = total ? (r.size / total) * 100 : 0;
    const h = r.dir ? hintFor(r.path) : r.other ? [null, 'Page file, hibernation, restore points and folders Windows would not let us read', 'bad'] : null;
    return `<div class="row-item ${r.dir ? 'click' : ''}" ${r.dir ? `data-open="${esc(r.path)}" tabindex="0"` : ''}>
      <div><div class="title">${r.dir ? ICON.folder.replace('<svg', '<svg style="vertical-align:-4px;margin-right:8px;color:var(--muted)"') : ''}${esc(r.name)}${h && h[2] ? `<span class="tag ${h[2]}">${{ ok: 'Safe to clean', warn: 'Careful', bad: 'Leave alone' }[h[2]]}</span>` : ''}</div>
        ${h ? `<div class="sub">${esc(h[1])}</div>` : ''}
        <div class="fbar"><i style="width:${pct}%"></i></div></div>
      <span class="num muted">${r.files == null ? '' : r.files.toLocaleString()}</span><span class="num size">${fmtBytes(r.size)}<small>${pct.toFixed(pct < 1 ? 1 : 0)}%</small></span>
      <div class="actions">${r.dir ? `<button class="icon-btn hover-only" data-reveal="${esc(r.path)}" title="Show in Explorer">${ICON.reveal}</button>
        <button class="icon-btn del hover-only" data-trash="${esc(r.path)}" title="Move to Recycle Bin">${ICON.trash}</button>` : ''}</div></div>`;
  }).join('') : `<div class="empty">${q ? 'No matching folders here' : 'This folder is empty'}</div>`;
  $('#st-list').querySelectorAll('[data-open]').forEach((el) => {
    el.onclick = (e) => { if (!e.target.closest('button')) showDir(el.dataset.open); };
    el.onkeydown = (e) => { if (e.key === 'Enter' && e.target === el) showDir(el.dataset.open); };
  });
  bindRowButtons($('#st-list'));
}

function bindRowButtons(root) {
  root.querySelectorAll('[data-reveal]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); api.fsReveal(b.dataset.reveal); }));
  root.querySelectorAll('[data-trash]').forEach((b) => (b.onclick = async (e) => {
    e.stopPropagation();
    const p = b.dataset.trash;
    if (!(await confirmBox('Move to Recycle Bin?', `${p}\n\n${/^[a-z]:\\program(data| files)/i.test(p) ? 'This belongs to an installed program, which may stop working. Uninstalling is safer.\n\n' : ''}You can restore it from the Recycle Bin. The space is freed once you empty it.`, 'Move to Recycle Bin'))) return;
    try { await api.fsTrash(p); toast('Moved to Recycle Bin', 'remove'); await leave(b.closest('.row-item')); showDir(current.path, false); loadDisks(); }
    catch (err) { toast(String(err.message).replace(/^.*Error: /, ''), 'warn'); }
  }));
}

/* ---------- Processes ---------- */
let procs = [], procBusy = false, procOrder = [];
const expanded = new Set();
async function refreshProcs() {
  if (procBusy) return;
  procBusy = true;
  const first = !procs.length;
  try { procs = await api.procList(); renderProcs($('#pr-list').matches(':hover, :focus-within')); if (first) reveal($('#pr-list')); } finally { procBusy = false; }
}
function renderProcs(hold = false) {
  const q = $('#pr-search').value;
  const groups = new Map();
  for (const p of procs) {
    if (!matches(q, p.name, p.pid)) continue;
    const k = p.name.toLowerCase();
    const g = groups.get(k) || { name: p.name.replace(/\.exe$/i, ''), items: [], cpu: 0, mem: 0, path: p.path };
    g.items.push(p); g.cpu += p.cpu; g.mem += p.mem;
    groups.set(k, g);
  }
  const list = [...groups.values()].map((g) => ({ ...g, count: g.items.length }));
  order(list, prSort);
  // While you point at a row, rows stay where they are, so End task can't land on a different program.
  if (hold) { const at = (g) => { const i = procOrder.indexOf(g.name); return i < 0 ? Infinity : i; }; list.sort((a, b) => at(a) - at(b) || 0); }
  procOrder = list.map((g) => g.name);
  const cpu = procs.reduce((t, p) => t + p.cpu, 0), mem = procs.reduce((t, p) => t + p.mem, 0);
  $('#pr-totals').textContent = `${procs.length} processes · CPU ${cpu.toFixed(0)}% · ${fmtBytes(mem)} memory`;
  $('#pr-sub').textContent = `${list.length} ${q ? 'matching ' : ''}apps and background tasks`;
  const row = (name, count, c, m, attrs, kill, cls = '', file = '') => `<div class="row-item ${cls}" ${attrs}>
    <div class="title">${name}</div><span class="muted">${count}</span><span class="num ${c >= 10 ? 'hot' : ''}">${c.toFixed(1)}%</span><span class="num">${fmtBytes(m)}</span>
    <div class="actions">${file ? `<button class="icon-btn hover-only" data-reveal="${esc(file)}" title="Show in Explorer">${ICON.reveal}</button>` : ''}<button class="btn small ghost hover-only" data-kill="${kill}">End task</button></div></div>`;
  const f = document.activeElement, focused = $('#pr-list').contains(f) && ['group', 'kill', 'reveal'].find((k) => k in f.dataset), was = focused && f.dataset[focused];
  $('#pr-list').innerHTML = list.length ? list.map((g) => {
    const open = expanded.has(g.name);
    const caret = g.count > 1 ? `<span class="caret">${open ? '▾' : '▸'}</span>` : '<span class="caret"></span>';
    let html = row(caret + esc(g.name), g.count, g.cpu, g.mem, `data-group="${esc(g.name)}" title="${esc(g.path || '')}"${g.count > 1 ? ` tabindex="0" role="button" aria-expanded="${open}"` : ''}`, g.items.map((p) => p.pid).join(','), g.count > 1 ? 'click' : '', g.path);
    if (open) html += g.items.sort((a, b) => b.cpu - a.cpu).map((p) => row(`PID ${p.pid}`, '', p.cpu, p.mem, '', p.pid, 'child')).join('');
    return html;
  }).join('') : '<div class="empty">No matching processes</div>';
  if (focused) { const el = [...$('#pr-list').querySelectorAll(`[data-${focused}]`)].find((x) => x.dataset[focused] === was); if (el) el.focus({ preventScroll: true }); } // the refresh must not lose your place
  $('#pr-list').querySelectorAll('[data-reveal]').forEach((b) => (b.onclick = () => api.fsReveal(b.dataset.reveal)));
  $('#pr-list').querySelectorAll('[data-group].click').forEach((el) => { el.onkeydown = (e) => { if (e.key === 'Enter' && e.target === el) el.click(); }; });
  $('#pr-list').querySelectorAll('[data-group]').forEach((el) => (el.onclick = (e) => {
    if (e.target.closest('button') || !el.classList.contains('click')) return;
    const n = el.dataset.group;
    expanded.has(n) ? expanded.delete(n) : expanded.add(n);
    renderProcs(true);
  }));
  $('#pr-list').querySelectorAll('[data-kill]').forEach((b) => (b.onclick = async () => {
    const pids = b.dataset.kill.split(',');
    const name = b.closest('.row-item').querySelector('.title').textContent.replace(/^[▸▾]/, '');
    if (!(await confirmBox(`End ${name}?`, pids.length > 1 ? `This closes all ${pids.length} of its processes. Any unsaved work in them is lost.` : 'Any unsaved work in it is lost.', 'End task'))) return;
    const r = await api.procKill(pids);
    toast(r.failed.length ? `Could not end ${r.failed.length} of ${pids.length}: ${r.failed[0].error}` : `Ended ${name}`, r.failed.length ? 'warn' : 'remove');
    setTimeout(refreshProcs, 600);
  }));
}
$('#pr-search').oninput = () => renderProcs();
const prSort = sortable('#pr-head', 'cpu', () => renderProcs());

/* ---------- Security ---------- */
function initSecurity() { loadDefender(); loadPrograms(); $('#sec-check').click(); }
document.querySelectorAll('#sec-tabs button').forEach((b) => (b.onclick = () => {
  document.querySelectorAll('#sec-tabs button').forEach((x) => x.classList.toggle('active', x === b));
  document.querySelectorAll('.sec-pane').forEach((p) => p.classList.toggle('hidden', p.dataset.pane !== b.dataset.pane));
}));
const setCount = (id, n, cls = '') => { const t = $(id); t.textContent = n; t.className = 'tag ' + cls; };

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
      if (!(await confirmBox('Run a quick scan?', 'Windows Defender checks the places threats usually hide. It takes a few minutes. If it finds a threat, Defender quarantines it, and you can restore it from Windows Security.', 'Start scan', false))) return;
      waiting(el, 'Defender quick scan is running', 'Checks the places threats usually hide. Takes a few minutes, and you can keep using your PC.');
      const r = await api.secQuickScan();
      toast(r.threatsFound ? 'Threats found. Windows Security is handling them' : r.ok ? 'Quick scan finished. Nothing found' : 'Scan could not run: ' + r.output, r.threatsFound ? 'alert' : r.ok ? 'done' : 'warn');
      loadDefender();
    };
  }
  el.querySelectorAll('[data-settings]').forEach((b) => (b.onclick = () => api.openSettings(b.dataset.settings)));
}

const RISK = { high: ['High risk', 'bad'], medium: ['Suspicious', 'warn'], low: ['Worth a look', 'info'], info: ['New', ''] };
const riskTag = (l) => (l ? `<span class="tag ${RISK[l][1]}">${RISK[l][0]}</span>` : '');
const riskCount = (id, flagged, none) => setCount(id, flagged.length ? `${flagged.length} flagged` : none, flagged.some((f) => f.level === 'high') ? 'bad' : flagged.length ? 'warn' : '');
const fileButtons = (p) => (p ? `<button class="icon-btn" data-reveal="${esc(p)}" title="Show in Explorer">${ICON.reveal}</button>
      <button class="btn small ghost" data-scanfile="${esc(p)}">Scan with Defender</button>` : '');

$('#sec-check').onclick = async (e) => {
  const b = e.currentTarget;
  b.disabled = true; b.innerHTML = '<span class="spin"></span>Checking';
  waiting($('#sec-procs'), 'Checking your PC', 'Programs, startup items and Windows settings. Usually takes about 10 seconds.');
  try {
    const r = await api.secCheck();
    renderFlagged(r.processes); renderStartup(r); renderSettings(r.settings);
    for (const id of ['#sec-procs', '#sec-startup', '#sec-settings']) reveal($(id));
    if (e.isTrusted) play([...r.processes.flagged, ...r.autostarts, ...r.settings].some((x) => x.level === 'high') ? 'alert' : 'done'); // silent for the check that runs by itself
  } catch (err) {
    for (const id of ['#sec-procs', '#sec-startup', '#sec-settings']) $(id).innerHTML = `<div class="empty">The check could not finish, so nothing here has been cleared. ${esc(err.message)}</div>`;
    for (const id of ['#sec-n-procs', '#sec-n-startup', '#sec-n-settings']) setCount(id, '?', 'warn');
  } finally { b.disabled = false; b.textContent = 'Check again'; }
};

const reasonLines = (s) => s.reasons.map((x) => `<div class="sub">${esc(x)}</div>`).join('');
function renderFlagged({ flagged, checked, hidden }) {
  const el = $('#sec-procs');
  riskCount('#sec-n-procs', flagged, 'none flagged');
  el.innerHTML = `<div class="summary">${flagged.length ? '' : 'Nothing suspicious found. '}${checked} running programs checked.${hidden ? ` ${hidden} more have no readable file, so they could not be checked.` : ''}</div>`
    + flagged.map((s) => `<div class="row-item"><div><div class="title">${esc(s.name)}${riskTag(s.level)}</div>
      ${reasonLines(s)}<div class="sub" title="${esc(s.cmd)}">${esc(s.path)}</div></div>
      <div class="actions">${fileButtons(s.path)}
      <button class="btn small ghost" data-kill="${s.pids.join(',')}">End</button></div></div>`).join('');
  bindSecurityRows(el);
}

function renderStartup({ autostarts, tasks, services }) {
  const el = $('#sec-startup'), flagged = autostarts.filter((a) => a.level);
  const WHERE = { task: 'Scheduled task', service: 'Service', screensaver: 'Screen saver', component: 'Component' };
  riskCount('#sec-n-startup', flagged, autostarts.length);
  el.innerHTML = `<div class="summary">${tasks} scheduled tasks and ${services} services also checked.</div>` + autostarts.map((s) => `<div class="row-item"><div><div class="title">${esc(s.name)}${riskTag(s.level)}</div>
      ${s.level ? reasonLines(s) : ''}<div class="sub" title="${esc(s.command)}">${esc(s.command)}</div></div>
      <div class="actions">${s.level ? fileButtons(s.exe) : ''}<span class="tag">${WHERE[s.kind] || (/^HKLM|^HKU\\S-1-5-18|common/i.test(s.location) ? 'All users' : 'You')}</span></div></div>`).join('');
  bindSecurityRows(el);
}

function renderSettings(list) {
  riskCount('#sec-n-settings', list, 'OK');
  $('#sec-settings').innerHTML = list.length ? list.map((s) => `<div class="row-item"><div><div class="title">${esc(s.title)}${riskTag(s.level)}</div><div class="sub">${esc(s.detail)}</div></div></div>`).join('')
    : '<div class="empty">No tampering found in sign-in programs, the hosts file, Run box history, or the protection settings this app can read.</div>';
}

function bindSecurityRows(el) {
  bindRowButtons(el);
  el.querySelectorAll('[data-scanfile]').forEach((btn) => (btn.onclick = async () => {
    if (!(await confirmBox('Scan this file with Defender?', `${btn.dataset.scanfile}\n\nIf Defender finds a threat, it quarantines the file, and you can restore it from Windows Security.`, 'Scan', false))) return;
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Scanning';
    const r = await api.secScanFile(btn.dataset.scanfile);
    btn.textContent = r.threatsFound ? 'Threat found' : r.ok ? 'No known threat' : 'Scan failed';
    play(r.threatsFound ? 'alert' : r.ok ? 'done' : 'warn');
    if (r.threatsFound) { btn.classList.add('danger'); loadDefender(); }
  }));
  el.querySelectorAll('[data-kill]').forEach((btn) => (btn.onclick = async () => {
    if (!(await confirmBox('End this program?', 'Any unsaved work in it is lost.', 'End'))) return;
    const r = await api.procKill(btn.dataset.kill.split(','));
    toast(r.failed.length ? r.failed[0].error : 'Ended', r.failed.length ? 'warn' : 'remove');
  }));
}

/* Live watch */
let watchEvents = [];
// Task Manager test: [step it belongs to, title, explanation]
const TRAP = {
  idle: [null, 'Task Manager test', 'Some hidden programs quit when Task Manager opens and return when it closes. This test catches them. It takes about a minute.'],
  warming: [0, 'Learning what is normal', 'Noting which programs run all the time. Task Manager opens after this.'],
  opening: [1, 'Opening Task Manager', 'It appears in a moment. Leave it open.'],
  open: [1, 'Task Manager is open. Leave it open', 'Watching for programs that quit or go quiet.'],
  close: [2, 'Close Task Manager now', 'This part is done. Windows does not let apps close Task Manager here, so please close it yourself.'],
  closed: [3, 'Watching what comes back', 'Task Manager is closed. Programs that were hiding return about now.'],
  clean: [4, 'Nothing hid from Task Manager', 'Every program behaved the same with Task Manager open. You can run the test again any time.'],
  caught: [4, 'Something reacted to Task Manager', 'See the list below.'],
  short: [null, 'Task Manager closed too soon', 'Try again and leave it open until the app tells you to close it.'],
  failed: [null, 'Task Manager did not open', 'Something may be blocking it. Some malware does that. Try opening it yourself with Ctrl+Shift+Esc.'],
  busy: [null, 'Task Manager is already open', 'Close it, wait 30 seconds, then start the test.'],
};
const COUNTS = ['warming', 'open', 'closed'];
function renderWatch() {
  const alerts = watchEvents.filter((e) => e.level !== 'info');
  if ($('#w-on').checked) riskCount('#sec-n-watch', alerts, 'on'); else setCount('#sec-n-watch', 'off');
  $('#w-list').innerHTML = watchEvents.length ? watchEvents.map((e) => `<div class="row-item"><div><div class="title">${esc(e.title)}${riskTag(e.level)}</div>
      ${reasonLines(e)}<div class="sub" title="${esc(e.cmd)}">${new Date(e.time).toLocaleTimeString()}${e.path ? ' · ' + esc(e.path) : ''}</div></div>
      <div class="actions">${fileButtons(e.path)}${(e.pids || []).length ? `<button class="btn small ghost" data-kill="${e.pids.join(',')}">End</button>` : ''}</div></div>`).join('')
    : `<div class="empty">${$('#w-on').checked ? 'Nothing suspicious since watching started.' : 'Live watch is off.'}</div>`;
  bindSecurityRows($('#w-list'));
}
let trapStep = null, trapEnds = 0, trapTotal = 1;
function showTrap(step, left, total) {
  const [at, title, text] = TRAP[step];
  if (step !== trapStep) {
    if (trapStep) play({ clean: 'done', short: 'warn', failed: 'warn', close: 'warn' }[step]); // a catch already sounds its own alert
    trapEnds = 0;
    $('#w-title').textContent = title; $('#w-trap').textContent = text;
    const good = step === 'clean', bad = step === 'caught', run = at !== null && at < 4;
    $('#w-badge').className = `badge ${good ? 'ok' : bad ? 'bad' : ''}`;
    $('#w-badge').innerHTML = bad ? ICON.alert : ICON.shield;
    $('#w-card').classList.toggle('act', step === 'close');
    $('#w-run').classList.toggle('hidden', !run);
    document.querySelectorAll('.steps li').forEach((li, i) => { li.className = i < at ? 'done' : i === at ? 'now' : ''; if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    $('#w-test').textContent = run ? 'Stop test' : at === 4 ? 'Test again' : 'Start test';
    $('#w-test').classList.toggle('ghost', run);
    trapStep = step;
  }
  const ends = COUNTS.includes(step) ? Date.now() + left : 0;
  if (!ends || !trapEnds || Math.abs(ends - trapEnds) > 2500) { trapEnds = ends; trapTotal = total; } // small corrections would make the countdown stutter
  tickTrap();
}
function tickTrap() {
  const left = Math.max(0, trapEnds - Date.now());
  $('#w-time').textContent = trapEnds ? `${Math.max(1, Math.ceil(left / 1000))} s` : '';
  const part = trapEnds ? 1 - left / trapTotal : trapStep === 'close' ? 1 : 0;
  $('#w-bar').style.width = Math.min(1, part) * 100 + '%';
}
setInterval(() => { if (trapEnds) tickTrap(); }, 250);
function showWatchState(s) {
  if ($('#w-on').checked !== s.on) { $('#w-on').checked = s.on; renderWatch(); }
  if (s.trap || trapStep !== 'busy') showTrap(s.trap || 'idle', s.left, s.total);
}
$('#w-on').onchange = async (e) => { const s = await api.watchSet(e.currentTarget.checked); watchEvents = s.events; showWatchState(s); renderWatch(); };
$('#w-test').onclick = async () => {
  if (!$('#w-run').classList.contains('hidden')) { await api.watchTrap(false); showTrap('idle'); return; }
  if (!(await confirmBox('Start the Task Manager test?', 'Task Manager opens by itself and may cover this app. Leave it open until this app closes it or asks you to. The whole test takes about a minute.', 'Start', false))) return;
  const r = await api.watchTrap(true);
  if (r === 'busy' || r === 'failed') showTrap(r);
};
api.onWatchState(showWatchState);
api.onWatchEvent((e) => { watchEvents.unshift(e); renderWatch(); reveal($('#w-list'), 1); if (e.level === 'high' || e.level === 'medium') toast(`${RISK[e.level][0]}: ${e.title}`, !document.hasFocus() ? null : e.level === 'high' ? 'alert' : 'warn'); }); // in the background, the Windows notification has its own sound
api.watchSet(true).then((s) => { watchEvents = s.events; showWatchState(s); renderWatch(); });

let programs = [], uninstalling = false;
async function loadPrograms() { programs = (await api.secPrograms()).map((p) => ({ ...p, size: p.sizeKB ? p.sizeKB * 1024 : null, flagged: p.flag ? 1 : null })); renderPrograms(); }
const secSort = sortable('#sec-head', 'flagged', () => renderPrograms()); // possibly unwanted ones first, then A to Z
function renderPrograms() {
  const flagged = programs.filter((p) => p.flag);
  setCount('#sec-n-programs', flagged.length ? `${flagged.length} flagged` : programs.length, flagged.length ? 'warn' : '');
  const shown = order(($('#sec-flagged').checked ? flagged : programs).filter((p) => matches($('#sec-search').value, p.name, p.publisher)), secSort);
  const el = $('#sec-programs'), size = shown.reduce((t, p) => t + p.size, 0);
  $('#sec-found').textContent = `${shown.length === programs.length ? '' : `${shown.length} of `}${programs.length} programs${size ? ` · ${fmtBytes(size)}` : ''}`;
  el.innerHTML = shown.length ? shown.map((p) => `<div class="row-item"><div><div class="title">${esc(p.name)}${p.flag ? '<span class="tag warn">Possibly unwanted</span>' : ''}</div>
      <div class="sub">${esc(p.flag || p.version)}</div></div><span class="muted pub">${esc(p.publisher)}</span>
      <span class="num muted">${p.installed ? new Date(p.installed + 'T00:00').toLocaleDateString() : '–'}</span><span class="num size">${p.size ? fmtBytes(p.size) : '–'}</span>
      <div class="actions">${p.canUninstall ? `<button class="btn small ghost ${p.flag ? '' : 'hover-only'}" data-uninstall="${esc(p.name)}">Uninstall</button>` : ''}</div></div>`).join('')
    : `<div class="empty">${flagged.length || $('#sec-search').value ? 'No matching programs' : 'No known unwanted programs found'}</div>`;
  el.querySelectorAll('[data-uninstall]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox(`Uninstall ${b.dataset.uninstall}?`, 'Its own uninstaller opens next, and nothing is removed until you go through its steps.', 'Uninstall'))) return;
    try { await api.secUninstall(b.dataset.uninstall); uninstalling = true; toast('Uninstaller opened'); } catch (err) { toast(String(err.message).replace(/^.*Error: /, ''), 'warn'); }
  }));
}
$('#sec-flagged').onchange = () => { renderPrograms(); reveal($('#sec-programs')); };
$('#sec-search').oninput = () => renderPrograms();
window.addEventListener('focus', () => { if (uninstalling) loadPrograms(); }); // back from an uninstaller: show what is left

/* ---------- Live graphs ---------- */
const HIST = 60;
const hist = { cpu: [], mem: [], rx: [], tx: [] };
let liveNow = null, liveBusy = false;
const push = (arr, v) => { arr.push(v); if (arr.length > HIST) arr.shift(); };
const fmtRate = (b) => fmtBytes(b) + '/s';
// Draws for about a third of a second after each new sample, then stops, so it costs next to nothing.
function glide(draw) {
  if (calm.matches || document.hidden) return draw(0);
  const start = performance.now();
  const step = (now) => { const p = Math.min(1, Math.max(0, now - start) / 350); draw((1 - p) ** 3); if (p < 1 && page === 'overview') requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const cssVar = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();

function drawGraph(canvas, series, max, slide = 0) {
  const dpr = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w) return;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.strokeStyle = cssVar(document.body, '--line'); ctx.lineWidth = 1;
  for (const y of [0.25, 0.5, 0.75]) { ctx.beginPath(); ctx.moveTo(0, h * y); ctx.lineTo(w, h * y); ctx.stroke(); }
  for (const { data, color } of series) {
    if (data.length < 2) continue;
    const x = (i) => (w * (i + slide + HIST - data.length)) / (HIST - 1);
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
    $('#foot-cpu-v').textContent = l.cpu.toFixed(0) + '%';
    $('#foot-mem-v').textContent = ((l.memUsed / l.memTotal) * 100).toFixed(0) + '%';
    if (page === 'overview') glide((slide) => {
      const b = document.body;
      drawGraph($('#c-cpu'), [{ data: hist.cpu, color: cssVar(b, '--c-cpu') }], 100, slide);
      drawGraph($('#c-mem'), [{ data: hist.mem, color: cssVar(b, '--c-mem') }], 100, slide);
      drawGraph($('#c-net'), [{ data: hist.rx, color: cssVar(b, '--c-rx') }, { data: hist.tx, color: cssVar(b, '--c-tx') }], Math.max(64 * 1024, ...hist.rx, ...hist.tx) * 1.15, slide);
    });
    if (page === 'system' && hwInfo && getSelection().isCollapsed) renderSystem(); // redrawing would drop text you are selecting to copy
  } catch { /* a missed sample is fine */ } finally { liveBusy = false; }
}

/* ---------- Hardware ---------- */
let hwInfo = null, sysTab = 'cpu';
const P = (v) => v && typeof v === 'object' && 'private' in v;
async function loadHardware() {
  hwInfo = await api.hwStatic();
  const h = hwInfo, ram = h.memory.slots.find((x) => x.filled);
  const lines = [
    ['Processor', `${h.cpu.name}`],
    ['Graphics', h.gpus.map((g) => g.model).join(', ') || 'Unknown'],
    ['Memory', `${fmtBytes(h.memory.installed)}${ram ? ` ${ram.type || ''} at ${ram.configuredMTs} MT/s` : ''}`],
    ['Motherboard', [h.board.maker, h.board.model].filter(Boolean).join(' ')],
    ['Windows', `${h.os.name} ${h.os.version || ''} (build ${h.os.build})`],
  ];
  $('#ov-pc').innerHTML = kv(lines);
  $('#sy-sub').textContent = `${h.cpu.name} · ${fmtBytes(h.memory.installed)} RAM · ${h.gpus[0] ? h.gpus[0].model : ''}`;
  if (page === 'system') renderSystem();
}

const showPrivate = () => $('#sy-private').checked;
const yesNo = (b) => (b === true ? 'Yes' : b === false ? 'No' : null);
const meter = (pct, cls) => `<div class="meter"><i class="${cls}" style="width:${Math.max(0, Math.min(100, pct || 0))}%"></i></div>`;
const has = (v) => !(v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length));

// Spec sheet: rows of [label, value]. Empty values are dropped; private values are masked unless the toggle is on.
function kv(rows) {
  const html = rows.filter(([, v]) => (P(v) ? has(v.private) : has(v))).map(([k, v]) => {
    const masked = P(v) && !showPrivate();
    return `<div class="k">${esc(k)}</div><div class="v${masked ? ' secret' : ''}">${masked ? '••••••••' : esc(P(v) ? v.private : v)}</div>`;
  }).join('');
  return html ? `<div class="kv">${html}</div>` : '';
}
const panel = (title, inner, note = '') => (inner ? `<div class="card panel"><div class="panel-h">${esc(title)}${note ? `<span class="muted">${esc(note)}</span>` : ''}</div>${inner}</div>` : '');
const titleRow = (name, sub) => `<div class="sys-title"><span class="name">${esc(name)}</span><span class="muted">${esc(sub)}</span></div>`;
const layout = (left, right) => `<div class="sys-grid${right ? '' : ' single'}"><div class="sys-col">${left}</div>${right ? `<div class="sys-col">${right}</div>` : ''}</div>`;
const metrics = (rows) => `<div class="metrics">${rows.filter((r) => has(r[1])).map(([k, v, pct, cls]) =>
  `<div class="metric"><span class="k">${esc(k)}</span>${pct != null ? meter(pct, cls) : '<span></span>'}<span class="v">${esc(v)}</span></div>`).join('')}</div>`;
const graphBox = (id) => `<div class="canvas-wrap"><canvas id="${id}"></canvas></div>`;
const mhz = (v) => (v ? `${v} MHz` : null);

const onOff = (b) => (b === true ? 'On' : b === false ? 'Off' : null);
const slotLabel = (s) => (s.name ? `${s.name.channel}${s.name.slot}` : s.locator || 'Slot');
const rankName = (r) => ({ 1: 'Single rank', 2: 'Dual rank', 4: 'Quad rank' }[r] || null);
const mts = (v) => (v ? `${v} MT/s` : null);
const ghzText = (v) => (v ? v.toFixed(2) + ' GHz' : null);

function renderSystem() {
  if (!hwInfo) return;
  const h = hwInfo, l = liveNow || {};
  const tabs = {
    cpu: () => {
      const c = h.cpu, kb = (n) => (n ? fmtBytes(n) : null);
      const coreText = c.pCores ? `${c.cores} (${c.pCores} performance + ${c.eCores} efficient)` : c.cores;
      return titleRow(c.name, c.pCores ? `${c.pCores}P + ${c.eCores}E cores · ${c.threads} threads` : `${c.cores} cores · ${c.threads} threads`) + layout(
        panel('Processor', kv([['Vendor', c.vendor], ['Socket', c.socket], ['Family / model / stepping', [c.family, c.model, c.stepping].filter(Boolean).join(' / ')],
          ['Instruction sets', c.features.join(', ')], ['Virtualization', h.os.hypervisor ? 'On, used by the Windows hypervisor' : yesNo(c.virtualization)], ['Processor ID', c.id]]))
        + panel('Cores and clocks', kv([['Cores', coreText], ['Threads', c.threads], ['Hyper-Threading', c.threads > c.cores ? (c.pCores ? 'On (performance cores)' : 'On') : 'Off'],
          ['Base clock', ghzText(c.baseGHz)], ['Clock right now', ghzText(l.ghz)], ['Highest this session', ghzText(l.peakGHz)]]))
        + panel('Cache', kv([['L1 data', kb(c.cache && c.cache.l1d)], ['L1 instruction', kb(c.cache && c.cache.l1i)], ['L2', kb(c.cache && c.cache.l2)], ['L3', kb(c.cache && c.cache.l3)]])),
        panel('Live load', `<div class="stat-big"><b>${l.cpu != null ? l.cpu.toFixed(0) + '%' : '–'}</b><span class="muted">${l.ghz ? 'at ' + l.ghz.toFixed(2) + ' GHz' : ''}</span></div>${graphBox('sy-cpu')}`, 'Last 2 minutes')
        + (l.cores ? panel('Load per thread', `<div class="heat">${l.cores.map((v, i) => `<span style="--v:${Math.round(v)}" title="Thread ${i}: ${v.toFixed(0)}%">${v.toFixed(0)}</span>`).join('')}</div><div class="legend"><span>Idle</span><span>Busy</span></div>`, `${l.cores.length} threads`) : ''),
      );
    },
    memory: () => {
      const m = h.memory, filled = m.slots.filter((s) => s.filled), first = filled[0] || {};
      const xmp = first.ratedMTs && first.configuredMTs ? first.configuredMTs > first.ratedMTs : null;
      const chText = m.channels ? ({ 1: 'Single channel', 2: 'Dual channel', 3: 'Triple channel', 4: 'Quad channel' }[m.channels] || `${m.channels} channels`) : null;
      const byChannel = {};
      m.slots.forEach((s) => { const k = s.name ? s.name.channel : '?'; (byChannel[k] = byChannel[k] || []).push(s); });
      const slotRows = Object.keys(byChannel).sort().map((ch) => `<div class="ch-group"><div class="ch-label">${ch === '?' ? 'Slots' : 'Channel ' + esc(ch)}</div>${byChannel[ch].sort((a, b) => ((a.name || {}).slot || 0) - ((b.name || {}).slot || 0)).map((s) => s.filled
        ? `<div class="s full"><span class="pin"></span><span class="slot-id">${esc(slotLabel(s))}</span><div><div class="t">${fmtBytes(s.size)} ${esc(s.type || '')} · ${esc(mts(s.configuredMTs) || '')}</div>
            <div class="muted">${esc([s.maker, s.part, rankName(s.rank)].filter(Boolean).join(' · '))}${showPrivate() && s.serial.private ? ' · SN ' + esc(s.serial.private) : ''}</div><div class="muted small">Firmware name: ${esc(s.locator)}</div></div></div>`
        : `<div class="s"><span class="pin"></span><span class="slot-id">${esc(slotLabel(s))}</span><div><div class="muted">Empty</div><div class="muted small">Firmware name: ${esc(s.locator)}</div></div></div>`).join('')}</div>`).join('');
      const tip = filled.length === 1 && m.slots.length > 1 ? '<div class="slot-tip">Only one stick is fitted, so memory runs in single channel. Adding a matching stick in the other channel roughly doubles memory bandwidth.</div>' : '';
      return titleRow(`${fmtBytes(m.installed)} ${first.type || ''}`, [chText, mts(first.configuredMTs), `${filled.length} of ${m.slots.length} slots used`].filter(Boolean).join(' · ')) + layout(
        panel('Memory', kv([['Installed', fmtBytes(m.installed)], ['Usable by Windows', fmtBytes(m.usable)], ['Type', first.type], ['Channels', chText],
          ['Speed', first.configuredMTs ? `${first.configuredMTs} MT/s (${first.configuredMTs / 2} MHz clock)` : null], ['Stock (JEDEC) speed', mts(first.ratedMTs)],
          ['XMP / EXPO profile', xmp === null ? null : xmp ? 'On' : 'Off, running at stock speed'], ['Configured voltage', first.voltage ? first.voltage + ' V' : null],
          ['Slots used', `${filled.length} of ${m.slots.length}`], ['Max supported', m.maxSupported ? fmtBytes(m.maxSupported) : null]])),
        panel('Slots', `<div class="slotbar">${slotRows}</div>${tip}`, 'Where each stick is plugged in')
        + panel('Usage', l.memUsed ? metrics([
          ['In use', fmtBytes(l.memUsed), (l.memUsed / l.memTotal) * 100, 'mem'],
          ['Available', fmtBytes(l.memTotal - l.memUsed), ((l.memTotal - l.memUsed) / l.memTotal) * 100, 'mem'],
          ['Page file', l.swapTotal ? `${fmtBytes(l.swapUsed)} / ${fmtBytes(l.swapTotal)}` : null, l.swapTotal ? (l.swapUsed / l.swapTotal) * 100 : null, 'mem'],
        ]) : '<div class="empty">Reading…</div>'),
      );
    },
    graphics: () => h.gpus.map((g, i) => {
      const lg = (l.gpus || [])[i] || {};
      const vram = g.vramMB ? fmtBytes(g.vramMB * 1048576) : null;
      return titleRow(g.model, [g.vendor, vram, g.pcieMax].filter(Boolean).join(' · ')) + layout(
        panel('Graphics card', kv([['Model', g.model], ['Vendor', g.vendor], ['Video memory', vram], ['Driver', g.driver], ['vBIOS', g.vbios], ['Slot', g.pcieMax],
          ['Max core clock', mhz(g.maxCore)], ['Max memory clock', mhz(g.maxMem)], ['Max power limit', g.maxPower ? g.maxPower + ' W' : null]]))
        + (i === h.gpus.length - 1 && h.displays.length ? panel('Displays', `<table class="grid"><tr><th>Display</th><th>Resolution</th><th>Scaling</th><th>Refresh</th></tr>${h.displays.map((d) =>
          `<tr><td>${esc(d.name)}${d.main ? '<span class="tag info">Main</span>' : ''}</td><td>${d.width} × ${d.height}</td><td>${d.scale}%</td><td>${d.hz ? d.hz + ' Hz' : '–'}</td></tr>`).join('')}</table>`) : ''),
        panel('Live', l.gpus ? (lg.util != null ? metrics([
          ['Load', lg.util + '%', lg.util, 'gpu'],
          ['Memory controller', lg.memUtil != null ? lg.memUtil + '%' : null, lg.memUtil, 'gpu'],
          ['Video memory', lg.memUsed != null ? `${fmtBytes(lg.memUsed * 1048576)} / ${fmtBytes(lg.memTotal * 1048576)}` : null, lg.memTotal ? (lg.memUsed / lg.memTotal) * 100 : null, 'gpu'],
          ['Temperature', lg.temp != null ? lg.temp + ' °C' : null, lg.temp, lg.temp > 80 ? 'warm' : 'gpu'],
          ['Power', lg.power != null ? `${lg.power.toFixed(0)} W of ${lg.powerLimit ? lg.powerLimit.toFixed(0) : '?'} W` : null, lg.powerLimit ? (lg.power / lg.powerLimit) * 100 : null, 'gpu'],
          ['Fan', lg.fan != null ? lg.fan + '%' : null, lg.fan, 'gpu'],
          ['Core clock', mhz(lg.core), g.maxCore && lg.core ? (lg.core / g.maxCore) * 100 : null, 'gpu'],
          ['Memory clock', mhz(lg.memClock)], ['Performance state', lg.pstate ? `${lg.pstate}${lg.pstate === 'P0' ? ' (full speed)' : ''}` : null], ['PCIe link now', lg.pcie],
        ]) : '<div class="empty">This graphics driver does not report live stats.</div>') : '<div class="empty"><span class="spin"></span>Reading live stats…</div>'),
      );
    }).join(''),
    board: () => titleRow([h.board.maker, h.board.model].filter(Boolean).join(' ') || 'Motherboard', h.system.chassis || '') + layout(
      panel('Motherboard', kv([['Manufacturer', h.board.maker], ['Model', h.board.model], ['Revision', h.board.version], ['Memory slots', h.memory.slots.length || null], ['Max memory', h.memory.maxSupported ? fmtBytes(h.memory.maxSupported) : null], ['Serial number', h.board.serial]]))
      + panel('BIOS', kv([['Vendor', h.bios.vendor], ['Version', h.bios.version], ['Release date', h.bios.date], ['Boot mode', h.os.uefi ? 'UEFI' : 'Legacy'], ['Secure Boot', onOff(h.os.secureBoot)]])),
      panel('System', kv([['Manufacturer', h.system.maker], ['Model', h.system.model], ['Chassis', h.system.chassis], ['Virtual machine', yesNo(h.system.virtual)], ['UUID', h.system.uuid]])),
    ),
    drives: () => {
      const vol = (letter) => disks.find((d) => d.mount === letter);
      return titleRow(`${h.drives.length} physical drive${h.drives.length === 1 ? '' : 's'}`, fmtBytes(h.drives.reduce((t, d) => t + (d.size || 0), 0)) + ' total') + h.drives.map((d) => {
        const io = (l.disks || []).find((x) => String(x.name).split(' ')[0] === String(d.number));
        const vols = d.letters.map((L) => { const v = vol(L); return v ? `${L} ${fmtBytes(v.free)} free of ${fmtBytes(v.size)}` : L; }).join(', ');
        return `<div class="drive-block"><div class="sys-title"><span class="name" style="font-size:15px">${esc(d.name)}</span><span class="tag info">${esc(d.type)}</span><span class="tag ${/healthy/i.test(d.health) ? 'ok' : 'warn'}">${esc(d.health || 'Unknown')}</span>${d.boot ? '<span class="tag">Windows drive</span>' : ''}</div>`
          + layout(panel('Details', kv([['Capacity', fmtBytes(d.size)], ['Connection', d.bus], ['Drive letters', vols || 'None'], ['Partition table', d.style], ['Firmware', d.firmware], ['Disk number', d.number], ['Serial number', d.serial]])),
            panel('Activity', io ? metrics([['Busy', io.busy.toFixed(0) + '%', io.busy, 'cpu'], ['Reading', fmtRate(io.read)], ['Writing', fmtRate(io.write)]]) : '<div class="empty">Measuring…</div>', 'Live')) + '</div>';
      }).join('');
    },
    network: () => titleRow(h.network.length ? (h.network.find((n) => n.default) || h.network[0]).adapter : 'No active network', `${h.network.length} active adapter${h.network.length === 1 ? '' : 's'}`) + layout(
      h.network.map((n) => panel(n.name, kv([['Adapter', n.adapter], ['Type', n.type], ['Link speed', n.speedMbps ? (n.speedMbps >= 1000 ? n.speedMbps / 1000 + ' Gbps' : n.speedMbps + ' Mbps') : null],
        ['DHCP', yesNo(n.dhcp)], ['MTU', n.mtu], ['IPv4 address', n.ip4], ['IPv6 address', n.ip6], ['Gateway', n.gateway], ['MAC address', n.mac]]), n.default ? 'In use' : '')).join('') || '<div class="card empty">No connected adapters</div>',
      panel('Live traffic', `<div class="stat-big"><b>${l.netRx != null ? '↓ ' + fmtRate(l.netRx) : '–'}</b><span class="muted">${l.netTx != null ? '↑ ' + fmtRate(l.netTx) : ''}</span></div>${graphBox('sy-net')}`, 'Last 2 minutes'),
    ),
    windows: () => titleRow(h.os.name || 'Windows', `Version ${h.os.version || ''} · Build ${h.os.build}`) + layout(
      panel('Windows', kv([['Edition', h.os.name], ['Version', h.os.version], ['Build', h.os.build], ['Architecture', h.os.arch], ['Installed', h.os.installed ? new Date(h.os.installed).toLocaleDateString() : null],
        ['Boot mode', h.os.uefi ? 'UEFI' : 'Legacy BIOS'], ['Secure Boot', onOff(h.os.secureBoot)], ['Hypervisor', yesNo(h.os.hypervisor)], ['Graphics APIs', h.os.gpuApis.join(', ').toUpperCase()], ['Computer name', h.os.hostname]])),
      panel('Right now', kv([['Up for', l.uptime ? fmtUptime(l.uptime) : null], ['Last restart', h.os.lastBoot ? new Date(h.os.lastBoot).toLocaleString() : null],
        ['Battery', h.battery ? `${h.battery.percent}%${h.battery.charging ? ', charging' : ''}` : 'No battery'],
        ['Battery health', h.battery && h.battery.health ? h.battery.health + '% of original' : null], ['Battery cycles', h.battery && h.battery.cycles]])),
    ),
  };
  const y = $('main').scrollTop;
  $('#sy-body').innerHTML = tabs[sysTab]();
  $('main').scrollTop = y;
  const b = document.body;
  if ($('#sy-cpu')) drawGraph($('#sy-cpu'), [{ data: hist.cpu, color: cssVar(b, '--c-cpu') }], 100);
  if ($('#sy-net')) drawGraph($('#sy-net'), [{ data: hist.rx, color: cssVar(b, '--c-rx') }, { data: hist.tx, color: cssVar(b, '--c-tx') }], Math.max(64 * 1024, ...hist.rx, ...hist.tx) * 1.15);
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
  const h = hwInfo, sticks = h.memory.slots.filter((x) => x.filled), ram = sticks[0];
  const text = [
    `CPU: ${h.cpu.name} (${h.cpu.pCores ? `${h.cpu.pCores}P + ${h.cpu.eCores}E` : h.cpu.cores} cores / ${h.cpu.threads} threads)`,
    `GPU: ${h.gpus.map((g) => `${g.model}${g.vramMB ? ` ${Math.round(g.vramMB / 1024)} GB` : ''}`).join(', ')}`,
    `RAM: ${fmtBytes(h.memory.installed)}${ram ? ` ${ram.type || ''} ${ram.configuredMTs} MT/s (${sticks.length}x${fmtBytes(ram.size)}${h.memory.channels === 2 ? ', dual channel' : ''})` : ''}`,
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
document.querySelectorAll('[data-privacy]').forEach((b) => (b.onclick = () => { behind(true); $('#privacy').classList.remove('hidden'); $('#privacy-ok').focus(); }));
$('#privacy-ok').onclick = () => { $('#privacy').classList.add('hidden'); behind(false); };
$('#privacy').onclick = (e) => { if (e.target.id === 'privacy') $('#privacy-ok').click(); };
setInterval(() => { if (page === 'processes' && !document.hidden) refreshProcs(); }, 4000);
