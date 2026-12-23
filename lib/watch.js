// Live watching while the app is open: new programs, new startup items, changed settings,
// and programs that hide when Task Manager opens (they quit or go quiet, then come back once it closes).
const { psStream } = require('./ps');
const { NATIVE, assessNew, startupAndSettings } = require('./security');

const MONITORS = ['taskmgr.exe', 'procexp.exe', 'procexp64.exe', 'processhacker.exe', 'systeminformer.exe', 'perfmon.exe', 'resmon.exe'];
const SETTLE = 6000;    // time a program gets to react to Task Manager opening
const COMEBACK = 30000; // how long to wait for it to return
const MIN_SAMPLES = 6;  // samples needed before Task Manager opens, about 20 seconds
const OPEN_FOR = 15000; // about how long Task Manager must stay open to get two samples after SETTLE

// Pure logic. Feed it samples: time in ms and rows of { pid, name, cpu } where cpu is total CPU time in ms.
class HideTracker {
  constructor() { this.before = []; this.round = null; this.last = null; this.started = false; }

  // CPU use per program name since the last sample, as a percentage of one core. Programs that are present but idle get 0.
  usage(t, rows) {
    const use = new Map(), prev = this.last;
    for (const r of rows) {
      const old = prev && prev.cpu.get(r.pid);
      const pct = old && old.name === r.name && t > prev.t ? (Math.max(0, r.cpu - old.cpu) / (t - prev.t)) * 100 : 0;
      use.set(r.name, (use.get(r.name) || 0) + pct);
    }
    this.last = { t, cpu: new Map(rows.map((r) => [r.pid, r])) };
    return use;
  }

  get phase() {
    if (this.round) return this.round.closed ? 'closed' : 'open';
    return this.before.length >= MIN_SAMPLES ? 'ready' : 'warming';
  }

  get enough() { return !!this.round && !this.round.closed && this.round.during.length >= 2; }

  // Countdown for the current phase in ms: { left, total }. An estimate, except for the wait after closing.
  clock(t) {
    const until = (end, total) => ({ left: Math.max(1000, Math.min(total, end - t)), total });
    if (!this.round) return until(t + (MIN_SAMPLES - this.before.length) * 3500, MIN_SAMPLES * 3500);
    return this.round.closed ? until(this.round.closed + COMEBACK, COMEBACK) : until(this.round.t + OPEN_FOR, OPEN_FOR);
  }

  // Returns null, or { findings, tooShort } when a Task Manager visit has been fully judged.
  sample(t, rows) {
    const use = this.usage(t, rows);
    const open = rows.some((r) => MONITORS.includes(r.name.toLowerCase()));
    if (open && this.round && this.round.closed) { const r = this.finish(); this.begin(t); return r; }
    if (open && !this.round) this.begin(t);
    if (!this.round) { this.before.push(use); if (this.before.length > 10) this.before.shift(); return null; }
    const r = this.round;
    if (open) { if (t - r.t >= SETTLE) r.during.push(use); return null; }
    if (!r.closed) r.closed = t;
    r.after.push(use);
    return t - r.closed >= COMEBACK ? this.finish() : null;
  }

  begin(t) {
    // Only programs that ran the whole time before count, so ordinary short-lived helpers are ignored.
    const steady = this.before.length >= MIN_SAMPLES ? [...this.before[0].keys()].filter((n) => this.before.every((s) => s.has(n))) : [];
    this.round = { t, closed: 0, during: [], after: [], base: new Map(steady.map((n) => [n, average(this.before, n)])) };
    this.before = [];
  }

  finish() {
    const { base, during, after } = this.round;
    this.round = null;
    if (!base.size || during.length < 2) return { findings: [], tooShort: true };
    const findings = [];
    for (const [name, was] of base) {
      if (MONITORS.includes(name.toLowerCase())) continue;
      const back = after.some((s) => s.has(name));
      if (during.every((s) => !s.has(name))) { if (back) findings.push({ name, level: 'high', reason: 'Closed itself when Task Manager opened and came back after it closed' }); }
      else if (was >= 20 && average(during, name) < was * 0.2 && average(after.slice(1), name) > was * 0.6) {
        findings.push({ name, level: 'low', reason: `Went quiet while Task Manager was open (${Math.round(was)}% of a core before, ${Math.round(average(during, name))}% during). Hidden miners do this, but so do games and videos that pause` });
      }
    }
    return { findings, tooShort: false };
  }
}
const average = (samples, name) => samples.reduce((t, s) => t + (s.get(name) || 0), 0) / (samples.length || 1);

// One PowerShell loop for everything. Each round sends a short row per process, and full details only for new ones.
const LOOP = `${NATIVE}
$known=@{}; $first=$true
while ($true) {
  $now=@{}; $rows=New-Object Collections.Generic.List[string]; $fresh=@()
  foreach ($p in Get-CimInstance Win32_Process) {
    if ($p.ProcessId -le 4) { continue }
    $ticks=[string]$(if($p.CreationDate){$p.CreationDate.Ticks}else{0}); $k="$($p.ProcessId):$ticks"; $now[$k]=1
    $rows.Add("$($p.ProcessId)|$([int64](($p.KernelModeTime+$p.UserModeTime)/10000))|$($p.Name)")
    if (-not $known.ContainsKey($k)) { $fresh+=[pscustomobject]@{ pid=$p.ProcessId; ppid=$p.ParentProcessId; name=$p.Name; path=[string]$(if($p.ExecutablePath){$p.ExecutablePath}else{[DmPids]::PathOf([int]$p.ProcessId)}); cmd=$p.CommandLine; started=[int64]$ticks } }
  }
  $known=$now
  [pscustomobject]@{ first=$first; rows=($rows -join [char]10); fresh=@($fresh) } | ConvertTo-Json -Compress -Depth 3
  $first=$false; Start-Sleep -Seconds 3
}`;

class Watcher {
  // onEvent gets each finding. onState gets the state below whenever something changes.
  // trap is the Task Manager test: warming, opening, open, close (the user must close it), closed, then clean, caught, short or failed.
  constructor({ selfExe, onEvent, onState }) {
    Object.assign(this, { selfExe, onEvent, onState, events: [], checked: 0, trap: null, seen: new Set() });
  }
  get state() { return { on: !!this.child, phase: this.tracker ? this.tracker.phase : 'off', checked: this.checked, trap: this.trap, ...(this.tracker ? this.tracker.clock(Date.now()) : {}) }; }

  start() {
    if (this.child) return;
    this.tracker = new HideTracker();
    this.byPid = new Map();
    this.known = null;
    const child = this.child = psStream(LOOP, (s) => { if (this.child === child) this.sample(s).catch(() => {}); });
    child.on('exit', () => { if (this.child === child) this.stop(); }); // never claim to be watching when the loop has died
    this.timer = setInterval(() => this.compareStartup(), 120000);
    this.compareStartup();
    this.onState(this.state);
  }
  stop() {
    clearInterval(this.timer);
    const c = this.child;
    this.child = this.tracker = this.trap = null;
    if (c) c.kill();
    this.onState(this.state);
  }

  emit(e, key) {
    if (this.seen.has(key)) return; // one alert per program and reason
    this.seen.add(key);
    const event = { time: Date.now(), ...e };
    this.events.unshift(event);
    this.events.length = Math.min(this.events.length, 100);
    this.onEvent(event);
  }

  // Moves the test along. Closing Task Manager works if it runs without admin rights. If Windows refuses, the user is asked to.
  stepTrap(t, list) {
    const { phase, enough } = this.tracker;
    if (phase === 'closed') this.trap = 'closed';
    else if (phase !== 'open') { if (t - this.opened > 20000) this.trap = 'failed'; }
    else if (!enough) this.trap = 'open';
    else if (this.trap === 'open') {
      try { for (const r of list) if (r.name.toLowerCase() === 'taskmgr.exe') process.kill(r.pid); } catch { this.trap = 'close'; }
    }
  }

  async sample({ first, rows, fresh }) {
    const t = Date.now();
    const list = rows.split('\n').map((l) => { const [pid, cpu, ...name] = l.split('|'); return { pid: +pid, cpu: +cpu, name: name.join('|') }; });
    const ids = new Set(list.map((r) => r.pid));
    for (const pid of this.byPid.keys()) if (!ids.has(pid)) this.byPid.delete(pid);
    const paths = this.paths = this.paths || new Map(); // outlives the process, to name one that has just hidden
    for (const p of fresh) { this.byPid.set(p.pid, p); if (p.path) paths.set(p.name, p.path); }

    const round = this.tracker.sample(t, list);
    if (round) {
      for (const f of round.findings) this.emit({ kind: 'hide', title: f.name, level: f.level, reasons: [f.reason], path: paths.get(f.name), pids: list.filter((r) => r.name === f.name).map((r) => r.pid) }, 'hide' + f.name + f.level);
      if (this.trap) this.trap = round.tooShort ? 'short' : round.findings.length ? 'caught' : 'clean';
    } else if (['opening', 'open', 'close'].includes(this.trap)) this.stepTrap(t, list);
    this.onState(this.state);
    if (first || !fresh.length) return; // programs already running are covered by the full check

    const parents = new Map(this.byPid);
    for (const { p, v } of await assessNew(fresh, parents, this.selfExe)) {
      this.checked++;
      if (v.level) this.emit({ kind: 'program', title: p.name, level: v.level, reasons: v.reasons, path: p.path, cmd: p.cmd, pids: [p.pid] }, (p.path || p.name) + v.reasons.join());
    }
  }

  async compareStartup() {
    if (this.comparing) return;
    this.comparing = true;
    try {
      const { starts, settings } = await startupAndSettings();
      const now = new Map([
        ...starts.filter((s) => s.level || s.kind === 'startup').map((s) => [`${s.kind}|${s.name}|${s.command}`, { kind: 'startup', title: `New startup item: ${s.name}`, level: s.level || 'info', reasons: s.reasons.length ? s.reasons : ['Will now open when you sign in'], path: s.exe, cmd: s.command }]),
        ...settings.map((s) => [`setting|${s.title}|${s.detail}`, { kind: 'setting', title: s.title, level: s.level, reasons: [s.detail] }]),
      ]);
      if (this.known) for (const [key, e] of now) if (!this.known.has(key)) this.emit(e, key);
      if (this.child) this.known = now;
    } catch { /* keep the last good list and try again next time */ } finally { this.comparing = false; }
  }
}

module.exports = { HideTracker, Watcher };
