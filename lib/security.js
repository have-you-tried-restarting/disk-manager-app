const { execFile, spawn } = require('child_process');
const path = require('path');
const { ps, psJson } = require('./ps');
const { pupReason, suspicionReason } = require('./guard');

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

// MpCmdRun works without admin rights. Exit code 2 means threats were found.
function runDefender(args) {
  return new Promise((resolve) => {
    execFile(MPCMD, args, { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
      const code = err ? err.code : 0;
      resolve({ code, threatsFound: code === 2, ok: code === 0 || code === 2, output: (stdout || '').trim().split(/\r?\n/).slice(-8).join('\n') });
    });
  });
}
const quickScan = () => runDefender(['-Scan', '-ScanType', '1']);
const scanFile = (file) => runDefender(['-Scan', '-ScanType', '3', '-File', file]);

const startupApps = () => psJson(`Get-CimInstance Win32_StartupCommand | ForEach-Object {
  [pscustomobject]@{ name=$_.Name; command=$_.Command; location=$_.Location; user=$_.User } }`);

let programCache = [];
async function installedPrograms() {
  const rows = await psJson(`Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ParentKeyName } | ForEach-Object {
    [pscustomobject]@{ name=$_.DisplayName; publisher=$_.Publisher; version=$_.DisplayVersion; installed=$_.InstallDate;
      sizeKB=$_.EstimatedSize; uninstall=$_.UninstallString } }`);
  const seen = new Map();
  for (const r of rows) if (!seen.has(r.name)) seen.set(r.name, { ...r, flag: pupReason(r.name) || pupReason(r.publisher) });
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

// Checks signatures of running programs that live outside Windows / Program Files.
// selfExe: this app's own program file, which is unsigned and lives in a user folder, so it would flag itself.
async function suspiciousProcesses(processes, selfExe = '') {
  const sys = /^[a-z]:\\(windows|program files|program files \(x86\))\\/i;
  const self = selfExe.toLowerCase();
  const paths = [...new Set(processes.map((p) => p.path).filter((p) => p && /\.exe$/i.test(p) && !sys.test(p) && p.toLowerCase() !== self))];
  if (!paths.length) return [];
  const sigs = await psJson(`($env:DM_PATHS | ConvertFrom-Json) | ForEach-Object {
    $s=Get-AuthenticodeSignature -LiteralPath $_ -ErrorAction SilentlyContinue
    [pscustomobject]@{ path=$_; status=$(if($s){$s.Status.ToString()}else{'Unknown'}); signer=$(if($s.SignerCertificate){$s.SignerCertificate.GetNameInfo('SimpleName',$false)}) } }`,
  { DM_PATHS: JSON.stringify(paths) });
  const out = [];
  for (const s of sigs) {
    const reason = suspicionReason(s.path, s.status);
    if (!reason) continue;
    const procs = processes.filter((p) => p.path === s.path);
    out.push({ path: s.path, name: path.basename(s.path), signer: s.signer || null, status: s.status, reason, pids: procs.map((p) => p.pid) });
  }
  return out;
}

const recycleBinSize = async () => Number((await ps(`$b=(New-Object -ComObject Shell.Application).NameSpace(10).Items(); ($b | Measure-Object -Property Size -Sum).Sum`)).trim()) || 0;
const emptyRecycleBin = () => ps('Clear-RecycleBin -Force -ErrorAction SilentlyContinue');

module.exports = { defenderStatus, quickScan, scanFile, startupApps, installedPrograms, uninstall, suspiciousProcesses, recycleBinSize, emptyRecycleBin };
