const { execFile } = require('child_process');

// Runs a PowerShell snippet. Output is UTF-8, or non-English file names would arrive garbled.
// Values from outside go in through env vars, never into the script text.
function ps(script, env = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', "$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false;" + script],
      { env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => (err ? reject(new Error((stderr || err.message).trim())) : resolve(stdout))
    );
  });
}

// Same, but the script's output is piped to JSON and always returned as an array.
async function psJson(script, env) {
  const out = (await ps(`@(${script}) | ConvertTo-Json -Depth 4 -Compress`, env)).trim();
  if (!out) return [];
  const v = JSON.parse(out);
  return Array.isArray(v) ? v : [v];
}

module.exports = { ps, psJson };

// Keeps one PowerShell running a loop that prints one JSON line per sample.
function psStream(script, onJson) {
  const { spawn } = require('child_process');
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', "$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false;" + script], { windowsHide: true });
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) try { onJson(JSON.parse(line)); } catch { /* skip partial or non-JSON lines */ }
    }
  });
  child.on('error', () => {});
  return child;
}

module.exports.psStream = psStream;
