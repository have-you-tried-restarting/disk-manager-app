const { execFile } = require('child_process');

// Runs a PowerShell snippet. Values from outside go in through env vars, never into the script text.
function ps(script, env = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', "$ProgressPreference='SilentlyContinue';" + script],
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
