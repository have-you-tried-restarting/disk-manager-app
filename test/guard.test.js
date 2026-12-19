const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const { isProtected, pupReason, suspicionReason } = require('../lib/guard');

test('system and profile roots are protected', () => {
  for (const p of ['C:\\', 'D:', 'C:\\Windows', 'C:\\Windows\\System32\\drivers', 'C:\\Program Files', os.homedir(), path.join(os.homedir(), 'AppData', 'Local'), 'c:\\users\\']) {
    assert.ok(isProtected(p), p);
  }
});

test('ordinary folders can be deleted', () => {
  for (const p of [path.join(os.homedir(), 'Downloads', 'old'), path.join(os.homedir(), 'AppData', 'Local', 'Temp'), 'C:\\Program Files\\SomeApp', 'C:\\WindowsApps-not-really']) {
    assert.ok(!isProtected(p), p);
  }
});

test('PUP names are flagged, normal ones are not', () => {
  assert.ok(pupReason('Driver Booster 11'));
  assert.ok(pupReason('McAfee WebAdvisor'));
  assert.equal(pupReason('Google Chrome'), null);
  assert.equal(pupReason('Microsoft Visual C++ 2022'), null);
});

test('process suspicion', () => {
  assert.match(suspicionReason('C:\\Users\\a\\AppData\\Local\\Temp\\x.exe', 'NotSigned'), /Unsigned.*temporary/);
  assert.match(suspicionReason('C:\\Users\\a\\AppData\\Local\\App\\x.exe', 'NotSigned'), /user folder/);
  assert.equal(suspicionReason('C:\\Users\\a\\AppData\\Local\\Discord\\Discord.exe', 'Valid'), null);
});
