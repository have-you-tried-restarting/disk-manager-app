const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { ps, psJson } = require('./ps');
const { pupReason } = require('./guard');
const { assessProcess, assessAutostart, assessSettings, exeOf } = require('./detect');

const MPCMD = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Windows Defender', 'MpCmdRun.exe');

async function defenderStatus() {
  try {
    const [s] = await psJson(`$s=Get-MpComputerStatus; [pscustomobject]@{
      enabled=$s.AntivirusEnabled; realtime=$s.RealTimeProtectionEnabled; sigAge=$s.AntivirusSignatureAge;
      sigUpdated=$s.AntivirusSignatureLastUpdated.ToString('o');
      lastQuick=$(if($s.QuickScanEndTime){$s.QuickScanEndTime.ToString('o')}) }`);
    const threats = await psJson(`Get-MpThreat -ErrorAction SilentlyContinue | ForEach-Object {
      [pscustomobject]@{ name=$_.ThreatName; severity=$_.SeverityID; active=$_.IsActive; resources=@($_.Resources) } }`);
    return { available: true, ...s, threats };
  } catch (e) {
    return { available: false, error: e.message }; // e.g. another antivirus has replaced Defender
  }
}

// MpCmdRun works without admin rights. Its exit code alone is not enough: 2 means "threat left" or "scan error",
// and 0 can mean "threat found and already removed". So Defender's own detection list has the last word.
async function runDefender(args, file) {
  const since = new Date().toISOString();
  const { code, output } = await new Promise((resolve) => {
    execFile(MPCMD, args, { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => resolve({ code: err ? err.code : 0, output: (stdout || '').trim() }));
  });
  const found = await psJson(`$t=[datetime]::Parse($env:DM_SINCE).ToLocalTime(); Get-MpThreatDetection -ErrorAction SilentlyContinue |
    Where-Object { $_.InitialDetectionTime -ge $t -or $_.LastThreatStatusChangeTime -ge $t } | ForEach-Object { [pscustomobject]@{ resources=@($_.Resources) } }`, { DM_SINCE: since }).catch(() => []);
  return scanResult(code, output, found.map((d) => d.resources), file);
}
function scanResult(code, output, detections, file) {
  const failed = (code !== 0 && code !== 2) || /hr = 0x/i.test(output);
  const detected = detections.some((r) => !file || [].concat(r || []).some((x) => String(x).toLowerCase().includes(file.toLowerCase())));
  const threatsFound = detected || (code === 2 && !failed);
  return { code, threatsFound, ok: threatsFound || !failed, output: output.split(/\r?\n/).slice(-8).join('\n') };
}
const quickScan = () => runDefender(['-Scan', '-ScanType', '1']);
const scanFile = (file) => runDefender(['-Scan', '-ScanType', '3', '-File', file], file);

let programCache = [];
// Installers write this by hand, mostly as 20260302. Anything that is not a real date is dropped.
function isoDate(text) {
  const m = /^(\d{4})-?(\d\d)-?(\d\d)$/.exec(text || '');
  const iso = m && m.slice(1).join('-');
  return iso && !isNaN(new Date(iso)) ? iso : null;
}

async function installedPrograms() {
  const rows = await psJson(`Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ParentKeyName } | ForEach-Object {
    [pscustomobject]@{ name=$_.DisplayName; publisher=$_.Publisher; version=$_.DisplayVersion; installed=$_.InstallDate;
      sizeKB=$_.EstimatedSize; uninstall=$_.UninstallString } }`);
  const seen = new Map();
  for (const r of rows) if (!seen.has(r.name)) seen.set(r.name, { ...r, installed: isoDate(r.installed), flag: pupReason(r.name) || pupReason(r.publisher) });
  programCache = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  return programCache.map(({ uninstall, ...rest }) => ({ ...rest, canUninstall: !!uninstall }));
}

// The renderer only sends a name; the command itself comes from the registry list read above.
function uninstall(name) {
  const p = programCache.find((x) => x.name === name);
  if (!p || !p.uninstall) throw new Error('No uninstaller found for ' + name);
  spawn(p.uninstall, { shell: true, detached: true, stdio: 'ignore', windowsHide: false }).unref();
  return true;
}

// Looks each process number up directly in Windows, instead of asking for the list. That gives the file of programs the list
// keeps back without admin rights, and finds running programs that something has removed from the list.
const NATIVE = `Add-Type -ErrorAction Stop -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class DmPids {
  [StructLayout(LayoutKind.Sequential)] struct Str { public ushort Len, Max; public IntPtr Buf; }
  [StructLayout(LayoutKind.Sequential)] struct Info { public IntPtr Pid; public Str Name; }
  [DllImport("ntdll.dll")] static extern int NtQuerySystemInformation(int c, ref Info i, int len, IntPtr ret);
  [DllImport("kernel32.dll")] static extern uint QueryDosDevice(string d, StringBuilder s, int n);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out uint code);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  static readonly IntPtr buf = Marshal.AllocHGlobal(4096);
  static readonly Dictionary<string, string> drives = Drives();
  static Dictionary<string, string> Drives() {
    var d = new Dictionary<string, string>();
    for (char c = 'A'; c <= 'Z'; c++) { var s = new StringBuilder(500); if (QueryDosDevice(c + ":", s, 500) > 0) d[s + "\\\\"] = c + ":\\\\"; }
    return d; }
  static string Raw(int pid) {
    var i = new Info(); i.Pid = (IntPtr)pid; i.Name.Max = 4094; i.Name.Buf = buf;
    return NtQuerySystemInformation(88, ref i, Marshal.SizeOf(typeof(Info)), IntPtr.Zero) == 0 && i.Name.Len > 0 ? Marshal.PtrToStringUni(buf, i.Name.Len / 2) : null; }
  public static string PathOf(int pid) {
    var n = Raw(pid);
    if (n != null) foreach (var d in drives) if (n.StartsWith(d.Key, StringComparison.OrdinalIgnoreCase)) return d.Value + n.Substring(d.Key.Length);
    return null; }
  // Finished programs can linger with a number, so only count ones Windows confirms are still running (code 259).
  public static bool Alive(int pid) {
    var h = OpenProcess(0x1000, false, pid); if (h == IntPtr.Zero) return false;
    uint code; bool ok = GetExitCodeProcess(h, out code); CloseHandle(h); return ok && code == 259; }
  public static int[] Find() { var l = new List<int>(); for (int p = 8; p < 1000000; p += 4) if (Raw(p) != null && Alive(p)) l.Add(p); return l.ToArray(); }
}
'@
`;

const cleanPath = (p) => p && path.normalize(p.replace(/^\\\\\?\\/, '')); // Windows reports some paths as \\?\C:\... or with .. inside
const readProcesses = async () => (await psJson(`& { ${NATIVE}
  $online=@{}; Get-NetTCPConnection -State Established -ErrorAction SilentlyContinue | Where-Object RemoteAddress -notmatch '^(127\\.|::1$|::ffff:127\\.)' | ForEach-Object { $online[[int]$_.OwningProcess]=$true }
  $found=[DmPids]::Find(); $listed=@{}
  $list=Get-CimInstance Win32_Process; $list | ForEach-Object { $listed[[int]$_.ProcessId]=1 }
  $list | Where-Object ProcessId -gt 4 | ForEach-Object {
    [pscustomobject]@{ pid=$_.ProcessId; ppid=$_.ParentProcessId; name=$_.Name; path=[string]$(if($_.ExecutablePath){$_.ExecutablePath}else{[DmPids]::PathOf([int]$_.ProcessId)}); cmd=$_.CommandLine; online=[bool]$online[[int]$_.ProcessId]; started=[int64]$(if($_.CreationDate){$_.CreationDate.Ticks}) } }
  $found | Where-Object { -not $listed[$_] -and [DmPids]::Alive($_) } | ForEach-Object { $f=[DmPids]::PathOf($_); [pscustomobject]@{ pid=$_; ppid=0; name=[IO.Path]::GetFileName($f); path=$f; hidden=$true } } }`))
  .map((p) => ({ ...p, path: cleanPath(p.path) }));

// Everything that can start on its own: Run keys, Startup folders, scheduled tasks and services.
const readAutostarts = () => psJson(`& {
  $sh=New-Object -ComObject WScript.Shell
  Get-CimInstance Win32_StartupCommand | Where-Object Location -notin 'Startup','Common Startup' | ForEach-Object { [pscustomobject]@{ kind='startup'; name=$_.Name; command=$_.Command; location=$_.Location } }
  foreach ($d in 'Startup','CommonStartup') { Get-ChildItem -LiteralPath ([Environment]::GetFolderPath($d)) -File -Force -ErrorAction SilentlyContinue | Where-Object Name -ne 'desktop.ini' | ForEach-Object {
    $c='"'+$_.FullName+'"'; if ($_.Extension -eq '.lnk') { $l=$sh.CreateShortcut($_.FullName); if ($l.TargetPath) { $c=('"'+$l.TargetPath+'" '+$l.Arguments).Trim() } }
    [pscustomobject]@{ kind='startup'; name=$_.BaseName; command=$c; location=$d } } }
  foreach ($k in 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce',
    'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\RunOnce',
    'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer\\Run','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer\\Run') {
    $r=Get-Item $k -ErrorAction SilentlyContinue; foreach ($n in $r.Property) { [pscustomobject]@{ kind='startup'; name=$n; command=[string]$r.GetValue($n); location=$k -replace ':','' } } }
  $l=(Get-ItemProperty 'HKCU:\\Environment' -ErrorAction SilentlyContinue).UserInitMprLogonScript; if ($l) { [pscustomobject]@{ kind='startup'; name='Sign-in script'; command=$l; location='HKCU' } }
  $v=(Get-ItemProperty 'HKCU:\\Control Panel\\Desktop').'SCRNSAVE.EXE'; if ($v) { [pscustomobject]@{ kind='screensaver'; name='Screen saver'; command=$v; location='HKCU' } }
  Get-ChildItem 'HKCU:\\Software\\Classes\\CLSID' -ErrorAction SilentlyContinue | ForEach-Object { $id=$_.PSChildName; foreach ($n in 'InprocServer32','LocalServer32') { $q=$_.OpenSubKey($n); if ($q) { $c=[string]$q.GetValue(''); if ($c) { [pscustomobject]@{ kind='component'; name="Windows component $id"; command=$c; location='HKCU' } } } } }
  Get-ScheduledTask -ErrorAction SilentlyContinue | ForEach-Object { $t=$_; $t.Actions | Where-Object Execute | ForEach-Object {
    [pscustomobject]@{ kind='task'; name=$t.TaskName; command=($(if($_.Execute -match '\\s' -and $_.Execute -notmatch '^"'){'"'+$_.Execute+'"'}else{$_.Execute})+' '+$_.Arguments).Trim(); location=$t.TaskPath; hidden=[bool]$t.Settings.Hidden } } }
  Get-CimInstance Win32_Service | Where-Object PathName | ForEach-Object { [pscustomobject]@{ kind='service'; name=$_.DisplayName; command=$_.PathName; location=$_.StartMode } } }`);

const readSettings = async () => (await psJson(`& {
  $nt='SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'; $w=Get-ItemProperty "HKLM:\\$nt\\Winlogon"; $a=Get-ItemProperty "HKLM:\\$nt\\Windows"
  $mru=Get-Item 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU' -ErrorAction SilentlyContinue
  $mp=Get-MpComputerStatus -ErrorAction SilentlyContinue
  [pscustomobject]@{
    shell=$w.Shell; userinit=$w.Userinit; userShell=(Get-ItemProperty "HKCU:\\$nt\\Winlogon" -ErrorAction SilentlyContinue).Shell
    appInit=$a.AppInit_DLLs; appInitOn=[bool]$a.LoadAppInit_DLLs
    noTaskMgr=[bool]@('HKCU:','HKLM:' | ForEach-Object { (Get-ItemProperty "$_\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -ErrorAction SilentlyContinue).DisableTaskMgr } | Where-Object { $_ }).Count
    noRegedit=[bool]@('HKCU:','HKLM:' | ForEach-Object { (Get-ItemProperty "$_\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -ErrorAction SilentlyContinue).DisableRegistryTools } | Where-Object { $_ }).Count
    proxy=[string]$(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' | ForEach-Object { if ($_.AutoConfigURL) { $_.AutoConfigURL } elseif ($_.ProxyEnable) { [string]$_.ProxyServer } })
    extensions=@(foreach ($h in 'HKLM:','HKCU:') { foreach ($b in 'Google\\Chrome','Microsoft\\Edge','BraveSoftware\\Brave') { $k=Get-Item "$h\\Software\\Policies\\$b\\ExtensionInstallForcelist" -ErrorAction SilentlyContinue; foreach ($n in $k.Property) { ($b -split '\\\\')[-1]+': '+$k.GetValue($n) } } })
    uac=(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System').EnableLUA
    debuggers=@(Get-ChildItem "HKLM:\\$nt\\Image File Execution Options" -ErrorAction SilentlyContinue | Where-Object { $_.GetValue('Debugger') } | ForEach-Object { [pscustomobject]@{ name=$_.PSChildName; command=[string]$_.GetValue('Debugger') } })
    wmi=@(Get-CimInstance -Namespace root/subscription -ClassName __EventConsumer -ErrorAction SilentlyContinue | Where-Object { $_.CimClass.CimClassName -in 'CommandLineEventConsumer','ActiveScriptEventConsumer' } |
      ForEach-Object { [pscustomobject]@{ name=$_.Name; command=[string]$(if($_.CommandLineTemplate){$_.CommandLineTemplate}elseif($_.ExecutablePath){$_.ExecutablePath}elseif($_.ScriptText){$_.ScriptText}else{$_.ScriptFileName}) } })
    hosts=[string](Get-Content "$env:SystemRoot\\System32\\drivers\\etc\\hosts" -Raw -ErrorAction SilentlyContinue)
    runHistory=@($mru.Property | Where-Object { $_ -ne 'MRUList' } | ForEach-Object { [string]$mru.GetValue($_) })
    defender=$(if($mp -and $mp.AMRunningMode -eq 'Normal'){[pscustomobject]@{ realtime=$mp.RealTimeProtectionEnabled; tamper=$mp.IsTamperProtected; behaviour=$mp.BehaviorMonitorEnabled }}) } }`))[0];

// Signature, original name, size and hidden flag of each file. Remembered until the file changes, because checking is slow.
const sigCache = new Map();
async function signatures(files) {
  const out = new Map(), todo = [], stamps = new Map();
  for (const f of files) {
    let stamp;
    try { const st = fs.statSync(f); stamp = `${st.mtimeMs}|${st.size}`; } catch (e) { if (e.code === 'ENOENT') { out.set(f.toLowerCase(), { status: 'Missing' }); continue; } }
    const hit = sigCache.get(f.toLowerCase());
    if (hit && stamp && hit.stamp === stamp) out.set(f.toLowerCase(), hit.sig); else { todo.push(f); stamps.set(f.toLowerCase(), stamp); }
  }
  const chunks = [];
  for (let i = 0; i < todo.length; i += 60) chunks.push(todo.slice(i, i + 60)); // an environment variable holds at most 32K characters
  const rows = (await Promise.all(chunks.map((c) => psJson(`($env:DM_PATHS | ConvertFrom-Json) | ForEach-Object { if (Test-Path -LiteralPath $_) {
    $s=Get-AuthenticodeSignature -LiteralPath $_ -ErrorAction SilentlyContinue; $i=Get-Item -LiteralPath $_ -Force
    if ($s) { [pscustomobject]@{ path=$_; status=$s.Status.ToString(); original=[string]$i.VersionInfo.OriginalFilename; hidden=[bool]($i.Attributes -band 2); size=$i.Length } } } }`,
  { DM_PATHS: JSON.stringify(c) })))).flat();
  for (const { path: p, ...sig } of rows) { const k = p.toLowerCase(); out.set(k, sig); sigCache.set(k, { stamp: stamps.get(k), sig }); }
  return out;
}

// Startup commands may name a program without its folder; Windows looks in these places.
function findExe(command) {
  const exe = exeOf(command);
  if (!exe || path.isAbsolute(exe)) return exe;
  const root = process.env.SystemRoot || 'C:\\Windows';
  const name = path.extname(exe) ? exe : exe + '.exe';
  return ['System32', 'System32\\WindowsPowerShell\\v1.0', ''].map((d) => path.join(root, d, name)).find((f) => fs.existsSync(f)) || exe;
}

const byRisk = (a, b) => b.score - a.score;

const sigOf = (sigs, f) => sigs.get((f || '').toLowerCase());
const absolute = (files) => [...new Set(files.filter((f) => f && path.isAbsolute(f)))];

// Scores processes. byPid holds every running process, so parents can be looked up.
// selfExe: this app's own program file, which is unsigned and would flag itself.
async function assessNew(procs, byPid, selfExe = '') {
  const self = selfExe.toLowerCase();
  const list = procs.map((p) => ({ ...p, path: cleanPath(p.path) }))
    .filter((p) => !(p.ppid === process.pid && p.name === 'powershell.exe') && (p.path || '').toLowerCase() !== self);
  const sigs = await signatures(absolute(list.map((p) => p.path)));
  return list.map((p) => {
    const parent = byPid.get(p.ppid);
    return { p, v: assessProcess(p, parent && parent.started <= p.started ? parent : null, sigOf(sigs, p.path)) }; // a newer "parent" just reused the number
  });
}

async function startupAndSettings() {
  const [autostarts, settings] = await Promise.all([readAutostarts(), readSettings()]);
  const starts = autostarts.map((a) => ({ ...a, exe: findExe(a.command) }));
  const sigs = await signatures(absolute(starts.map((a) => a.exe)));
  return {
    starts: starts.map((a) => { const sig = sigOf(sigs, a.exe); return { ...a, ...assessAutostart(a, a.exe, sig && sig.status !== 'Missing' ? sig : undefined) }; }), // a leftover entry for a removed file cannot run
    settings: assessSettings(settings || {}),
  };
}

// The full check.
async function securityCheck(selfExe = '') {
  const [procs, { starts, settings }] = await Promise.all([readProcesses(), startupAndSettings()]);
  const groups = new Map(); // same program and same reasons: one row
  for (const { p, v } of await assessNew(procs, new Map(procs.map((p) => [p.pid, p])), selfExe)) {
    if (!v.level) continue;
    const key = (p.path || p.name) + v.reasons.join();
    const row = groups.get(key) || { name: p.name, path: p.path, cmd: p.cmd, pids: [], ...v };
    row.pids.push(p.pid);
    groups.set(key, row);
  }
  return {
    processes: { checked: procs.filter((p) => p.path).length, hidden: procs.filter((p) => !p.path).length, flagged: [...groups.values()].sort(byRisk) },
    autostarts: starts.filter((a) => a.level || a.kind === 'startup').sort(byRisk),
    tasks: starts.filter((a) => a.kind === 'task').length, services: starts.filter((a) => a.kind === 'service').length,
    settings,
  };
}

const recycleBinSize = async () => Number((await ps(`$b=(New-Object -ComObject Shell.Application).NameSpace(10).Items(); ($b | Measure-Object -Property Size -Sum).Sum`)).trim()) || 0;
const emptyRecycleBin = () => ps('Clear-RecycleBin -Force -ErrorAction SilentlyContinue');

module.exports = { defenderStatus, quickScan, scanFile, scanResult, installedPrograms, isoDate, uninstall, securityCheck, assessNew, startupAndSettings, NATIVE, recycleBinSize, emptyRecycleBin };
