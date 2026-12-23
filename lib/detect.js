// Behaviour checks: scores a program from where it lives, who signed it, what it pretends to be and what it was told to run.
// Pure functions, no Windows calls. The tricks covered come from public reports (MITRE ATT&CK, Microsoft, Sysinternals Autoruns).
const path = require('path').win32;

const RISKY_DIR = /\\appdata\\local\\temp\\|\\downloads\\|\\users\\public\\|\\windows\\temp\\|\\\$recycle\.bin\\|\\perflogs\\/i;
const USER_DIR = /^[a-z]:\\(users|programdata)\\/i;
const WINDOWS_DIR = /^[a-z]:\\windows\\/i;
const PROGRAM_DIR = /^[a-z]:\\program files( \(x86\))?\\/i;
const STORE_DIR = /^[a-z]:\\program files\\windowsapps\\/i; // Store apps are signed as a package, not per .exe

// Windows programs malware likes to impersonate. They only ever run from System32, SysWOW64 or WinSxS (Explorer: C:\Windows).
const SYSTEM_NAMES = ['svchost', 'lsass', 'csrss', 'smss', 'winlogon', 'wininit', 'services', 'explorer', 'dwm', 'taskhostw', 'spoolsv',
  'conhost', 'dllhost', 'rundll32', 'regsvr32', 'runtimebroker', 'sihost', 'ctfmon', 'fontdrvhost', 'audiodg', 'taskmgr'];
const LOOKALIKE_OF = ['svchost', 'lsass', 'csrss', 'winlogon', 'explorer', 'spoolsv', 'conhost', 'dllhost', 'rundll32', 'runtimebroker'];
// Trusted Windows tools that attackers use to run their own code.
const HOSTS = ['powershell', 'pwsh', 'cmd', 'mshta', 'wscript', 'cscript', 'rundll32', 'regsvr32', 'certutil', 'bitsadmin', 'msiexec',
  'schtasks', 'wmic', 'vssadmin', 'wbadmin', 'bcdedit', 'conhost', 'reg', 'sc', 'net', 'curl', 'forfiles', 'installutil', 'regasm', 'msbuild'];
const SCRIPT_HOSTS = ['powershell', 'pwsh', 'cmd', 'mshta', 'wscript', 'cscript', 'rundll32', 'regsvr32'];
// Harmless tools that malware starts empty and fills with its own code (process hollowing). Real use always passes arguments.
const HOLLOW = ['rundll32', 'regsvr32', 'dllhost', 'regasm', 'regsvcs', 'installutil', 'applaunch', 'vbc'];
// Programs with no business on the internet.
const OFFLINE = ['notepad', 'calc', 'mspaint', 'wuapp', 'mshta', 'wscript', 'cscript', 'regasm', 'regsvcs', 'regsvr32', 'installutil', 'applaunch', 'vbc', 'certutil', 'conhost'];
const OFFICE = ['winword', 'excel', 'powerpnt', 'outlook', 'onenote', 'msaccess', 'mspub', 'acrord32', 'acrobat'];

const DOWNLOAD = /\b(iwr|irm|invoke-webrequest|invoke-restmethod|start-bitstransfer|curl(\.exe)?|wget)\b|download(string|file|data)/i;
const EXECUTE = /\b(iex|invoke-expression|start-process)\b|\|\s*(powershell|cmd|bash)\b/i;

// [points, test, reason, applies to any program and not only Windows tools]
const COMMAND_RULES = [
  [90, /vssadmin.*(delete|resize)\s+shadow|shadowcopy.*delete|wbadmin.*delete\s+(catalog|systemstatebackup)|bcdedit.*recoveryenabled\s+no/i, 'Deletes Windows backups or recovery, which ransomware does before locking files'],
  [80, /(add|set)-mppreference.*-(exclusion|disable)|\b(sc|net)(\.exe)?\s+(stop|delete|config)\s+(windefend|wdnissvc|sense)\b/i, 'Tries to weaken or switch off Windows Defender'],
  [80, /stratum\+(tcp|ssl|tls):\/\/|--donate-level|--coin[= ]monero|\brandomx\b/i, 'Looks like a hidden crypto miner', true],
  [70, /mshta(\.exe)?["']?\s.*(https?:|javascript:|vbscript:|\\\\)/i, 'Runs a web page as a program (mshta), a common malware delivery trick'],
  [70, /regsvr32.*(\/i:\s*["']?https?:|scrobj)/i, 'Loads a script from the internet through regsvr32'],
  [70, /@ssl|davwwwroot/i, 'Runs something from a remote web folder (WebDAV)'],
  [70, /amsi(utils|initfailed|scanbuffer)/i, 'Tries to blind antivirus script scanning'],
  [60, /rundll32.*(javascript:|https?:|\\appdata\\local\\temp\\|\\downloads\\|\\users\\public\\)/i, 'Loads code from a web address or a temporary folder through rundll32'],
  [60, /\\(login data|web data|local state)\b/i, 'A script is reading saved browser passwords or cookies'],
  [50, (t) => DOWNLOAD.test(t) && EXECUTE.test(t), 'Downloads something and runs it straight away'],
  [50, /certutil.*-(urlcache|decode)|bitsadmin.*\/transfer/i, 'Uses a Windows tool to quietly download or unpack a file'],
  [50, /frombase64string.*(invoke|iex|load)|(invoke|iex|load).*frombase64string/i, 'Unpacks hidden code and runs it'],
  [40, /msiexec.*https?:/i, 'Installs a program straight from a web address'],
  [40, (t) => (t.match(/\^[a-z]/gi) || []).length >= 5, 'Command is scrambled to hide what it does'],
  [40, /schtasks.*\/create.*(powershell|mshta|wscript|cscript|\\temp\\|\\appdata\\)/i, 'Sets up a script to keep running later'],
  [30, /conhost(\.exe)?["']?\s+--headless\s+(?!--)/i, 'Hides its window through conhost'], // terminals use --headless too, but follow it with more -- options
  [30, /(powershell|pwsh|wscript|cscript|cmd)(\.exe)?["']?\s.*(\\appdata\\local\\temp\\|\\downloads\\|\\users\\public\\)[^"']*\.(ps1|vbs|vbe|js|jse|wsf|hta|bat|cmd)\b/i, 'Runs a script from a temporary or download folder'],
  [20, /--remote-debugging-port=\d/i, 'Opens a browser that other programs on this PC can control, including your signed-in sites', true],
  [15, /-w(in(dowstyle)?)?\s+(hidden|1)\b/i, 'Runs with a hidden window'],
];

const ENCODED = /\s-e(?:c|nc|ncodedcommand)?\s+["']?([a-z0-9+/=]{24,})/i;
const decode = (b64) => Buffer.from(b64, 'base64').toString('utf16le');

// What a command line gives away. host=false keeps only the rules that make sense for any program.
function commandReasons(text, host = true) {
  if (!text) return [];
  const enc = host && ENCODED.exec(text);
  const full = enc ? text + '\n' + decode(enc[1]) : text;
  const out = COMMAND_RULES.filter(([, test, , any]) => (host || any) && (typeof test === 'function' ? test(full) : test.test(full))).map(([points, , reason]) => ({ points, reason }));
  if (enc) out.push({ points: 30, reason: 'Command is encoded so people cannot read it' });
  return out;
}

const base = (p) => path.basename(p || '').replace(/\.(exe|com|scr)(\.mui)?$/i, '').toLowerCase();

// True when one typo (a changed, added, missing or swapped letter) turns a into b.
function oneTypo(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

// Folder, signature and name. sig is { status, original, hidden, size } or undefined when the file could not be checked.
function fileReasons(exe, sig) {
  if (!exe) return [];
  const out = [];
  const add = (points, reason) => out.push({ points, reason });
  const name = base(exe), valid = !!sig && sig.status === 'Valid';

  if (/^\$77/.test(name)) add(80, 'Name starts with $77, the mark of a known hiding tool (r77 rootkit)');
  if (/^[a-z]:\\.*:/i.test(exe)) add(70, 'Runs from a hidden stream attached to another file');
  if (/\u202e/.test(exe)) add(80, 'File name uses a hidden character to fake its file type');
  if (/\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|mp[34]|txt|zip)\s*\.(exe|scr|com|pif|bat|cmd)$/i.test(exe)) add(60, 'Program pretending to be a document or picture');

  const inWindows = /^[a-z]:\\windows\\(system32|syswow64|winsxs)\\/i.test(exe) || (name === 'explorer' && /^[a-z]:\\windows\\explorer\.exe$/i.test(exe));
  if (SYSTEM_NAMES.includes(name) && !inWindows) add(valid ? 40 : 70, 'Uses the name of a Windows program but runs from the wrong folder');
  else if (!valid && LOOKALIKE_OF.some((n) => oneTypo(name, n))) add(60, 'Name is one letter away from a Windows program');

  const original = base(sig && sig.original);
  if (original !== name && HOSTS.includes(original)) add(60, `This is really ${original}.exe with a different name`);

  if (sig && sig.status === 'Missing') {
    if (USER_DIR.test(exe)) add(20, 'Running, but its file has been deleted');
    return out;
  }
  if (sig && sig.hidden && USER_DIR.test(exe)) add(20, 'Program file is hidden');
  if (sig && !valid && sig.size > 300 * 1024 ** 2 && USER_DIR.test(exe)) add(20, 'Unusually large unsigned program. Some malware is padded so antivirus skips it');

  if (sig && sig.status === 'HashMismatch') add(70, 'File was changed after it was signed');
  else if (sig && !valid && !STORE_DIR.test(exe)) {
    if (RISKY_DIR.test(exe)) add(40, 'Unsigned program in a temporary or download folder');
    else if (USER_DIR.test(exe)) add(20, 'Unsigned program in a user folder');
    else if (WINDOWS_DIR.test(exe)) add(30, 'Unsigned program inside the Windows folder');
    else if (PROGRAM_DIR.test(exe)) add(10, 'Unsigned program'); // common for open source apps, so too weak to show alone
    else add(20, 'Unsigned program outside the normal program folders');
  } else if (RISKY_DIR.test(exe)) add(20, 'Running from a temporary or download folder');
  return out;
}

const LEVELS = [[70, 'high'], [40, 'medium'], [20, 'low']];
function verdict(reasons) {
  const score = Math.min(100, reasons.reduce((t, r) => t + r.points, 0));
  const hit = LEVELS.find(([min]) => score >= min);
  return { score, level: hit ? hit[1] : null, reasons: [...reasons].sort((a, b) => b.points - a.points).map((r) => r.reason) };
}

const isHost = (exe, sig) => HOSTS.includes(base(exe)) || HOSTS.includes(base(sig && sig.original));

function assessProcess(p, parent, sig) {
  const reasons = [...fileReasons(p.path, sig), ...commandReasons(p.cmd, isHost(p.path || p.name, sig))];
  const me = base(p.path || p.name), from = base(parent && parent.name);
  if (SCRIPT_HOSTS.includes(me) && OFFICE.includes(from)) reasons.push({ points: 60, reason: `A document app (${parent.name}) started a script tool` });
  if (['powershell', 'pwsh', 'cmd', 'rundll32'].includes(me) && ['mshta', 'wscript', 'cscript'].includes(from)) reasons.push({ points: 40, reason: `Started by a script (${parent.name})` });
  if (me === 'svchost' && from && from !== 'services') reasons.push({ points: 70, reason: `Started by ${parent.name}, but Windows only starts svchost from services.exe` });
  if (HOLLOW.includes(me) && p.cmd && /^\s*("[^"]*"|\S+)\s*$/.test(p.cmd)) reasons.push({ points: 40, reason: 'Running with no instructions, which can mean other code is hiding inside it' });
  if (p.online && OFFLINE.includes(me)) reasons.push({ points: 50, reason: 'Is connected to the internet, which this program normally never does' });
  if (p.hidden) reasons.push({ points: 80, reason: 'Is running but missing from the normal Windows program list' });
  return verdict(reasons);
}

// The program file inside a startup command, with or without quotes and with %VARIABLES% filled in.
function exeOf(command) {
  const c = String(command || '').trim().replace(/%([^%]+)%/g, (m, v) => process.env[v] || m)
    .replace(/^\\\?\?\\/, '').replace(/^\\systemroot\\/i, `${process.env.SystemRoot || 'C:\\Windows'}\\`);
  const quoted = /^"([^"]+)"/.exec(c);
  if (quoted) return quoted[1];
  const bare = /^(.+?\.(exe|com|scr|pif|bat|cmd|vbs|vbe|js|jse|wsf|hta|ps1|dll))(?=[\s,]|$)/i.exec(c);
  return bare ? bare[1] : c.split(/\s/)[0];
}

function assessAutostart(item, exe, sig) {
  const reasons = [...fileReasons(exe, sig), ...commandReasons(item.command, isHost(exe, sig))];
  if (/\.(vbs|vbe|js|jse|wsf|hta|ps1)\b/i.test(item.command) && (USER_DIR.test(exe) || /[a-z]:\\(users|programdata)\\/i.test(item.command))) reasons.push({ points: 20, reason: 'Starts a script from a user folder' });
  if (item.hidden && reasons.length) reasons.push({ points: 10, reason: 'The scheduled task is hidden' });
  return verdict(reasons);
}

const SECURITY_SITES = /microsoft\.com|windowsupdate|defender|malwarebytes|kaspersky|bitdefender|avast|avg\.com|eset|norton|mcafee|sophos|virustotal/i;

// Windows settings malware changes to survive, hide or switch off protection. s comes from readSettings in security.js.
function assessSettings(s) {
  const out = [];
  const add = (level, title, detail) => out.push({ level, title, detail });
  if (s.shell && !/^explorer\.exe$/i.test(s.shell.trim())) add('high', 'Windows starts a different desktop program', `Winlogon Shell: ${s.shell}`);
  if (s.userShell) add('high', 'Your account starts a different desktop program', `Winlogon Shell: ${s.userShell}`);
  if (s.userinit && !/^([a-z]:\\windows\\system32\\)?userinit\.exe,?$/i.test(s.userinit.trim())) add('high', 'Something extra runs at every sign-in', `Winlogon Userinit: ${s.userinit}`);
  if (s.appInit && s.appInitOn) add('high', 'A file is loaded into almost every program', `AppInit_DLLs: ${s.appInit}`);
  for (const d of s.debuggers || []) add(/^(taskmgr|procexp|procexp64|regedit|msmpeng|sethc|utilman|osk|magnify|narrator|displayswitch|atbroker)\.exe$/i.test(d.name) ? 'high' : 'medium', `Opening ${d.name} runs something else instead`, `Debugger: ${d.command}`);
  for (const w of s.wmi || []) add('high', 'A hidden WMI trigger runs a command', `${w.name}: ${w.command}`);
  if (s.noTaskMgr) add('high', 'Task Manager is blocked', 'A policy stops Task Manager from opening. Malware sets this so you cannot see or stop it.');
  if (s.noRegedit) add('medium', 'The Registry Editor is blocked', 'Work and school PCs do this on purpose. On your own PC it is a warning sign.');
  if (s.proxy) add('low', 'Web traffic goes through a proxy', `${s.proxy}. Fine if you or your VPN set it up, otherwise something may be reading it.`);
  for (const x of s.extensions || []) add('low', 'A browser extension is forced on', `${x}. Work and school PCs do this too.`);
  if (s.uac === 0) add('high', 'User Account Control is off', 'Programs can get administrator rights without asking you.');
  for (const line of String(s.hosts || '').split(/\r?\n/)) {
    const l = line.replace(/#.*/, '').trim();
    if (SECURITY_SITES.test(l)) add('high', 'A security website is blocked or redirected', `hosts file: ${l}`);
  }
  for (const cmd of s.runHistory || []) {
    const v = verdict(commandReasons(cmd.replace(/\\1$/, '')));
    if (v.level) add(v.level, 'A risky command was pasted into the Run box', `${v.reasons[0]}: ${cmd.replace(/\\1$/, '')}`);
  }
  const d = s.defender;
  if (d) {
    if (d.realtime === false) add('high', 'Defender real-time protection is off', 'New files are not checked as they arrive.');
    if (d.tamper === false) add('medium', 'Tamper protection is off', 'Other programs can switch Defender off. Turn it on in Windows Security.');
    if (d.behaviour === false) add('medium', 'Defender behaviour monitoring is off', 'Defender is not watching what programs do.');
  }
  return out;
}

module.exports = { assessProcess, assessAutostart, assessSettings, exeOf };
