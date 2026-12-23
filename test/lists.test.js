const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { matches, order } = require('../src/lists');
const { Scanner } = require('../lib/scan');
const { isoDate } = require('../lib/security');
const { isProtected } = require('../lib/guard');

const names = (rows, sort) => order([...rows], sort).map((r) => r.name).join();

test('search needs every word, in any order and any field', () => {
  assert.ok(matches('', 'Steam'));
  assert.ok(matches('valve STEAM ', 'Steam', 'Valve Corporation'));
  assert.ok(!matches('steam google', 'Steam', 'Valve Corporation'));
  assert.ok(matches('120', 'chrome', 1204));
});

test('sort goes both ways, keeps unknown values last and breaks ties by name', () => {
  const rows = [{ name: 'b', size: 5 }, { name: 'none', size: null }, { name: 'a', size: 5 }, { name: 'c', size: 90 }, { name: 'zero', size: 0 }];
  assert.equal(names(rows, { key: 'size', dir: -1 }), 'c,a,b,zero,none');
  assert.equal(names(rows, { key: 'size', dir: 1 }), 'zero,a,b,c,none');
  assert.equal(names([{ name: 'App 10' }, { name: 'app 2' }], { key: 'name', dir: 1 }), 'app 2,App 10');
});

test('install dates: real ones are read, junk is dropped', () => {
  assert.equal(isoDate('20260302'), '2026-03-02');
  assert.equal(isoDate('2026-03-02'), '2026-03-02');
  for (const junk of [null, '', '20261399', '3/2/2026']) assert.equal(isoDate(junk), null);
});

test('deleting updates every folder above it, without scanning again', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dm-'));
  t.after(() => fs.rmSync(root, { recursive: true }));
  fs.mkdirSync(path.join(root, 'a', 'b'), { recursive: true });
  fs.mkdirSync(path.join(root, 'a', 'bb'));
  for (const [f, n] of [['a/b/x', 100], ['a/bb/y', 20], ['a/z', 3]]) fs.writeFileSync(path.join(root, f), Buffer.alloc(n));
  const s = new Scanner();
  await s.scan(root);
  s.bigFiles = [{ path: path.join(root, 'a', 'b', 'x'), size: 100 }, { path: path.join(root, 'a', 'z'), size: 3 }];

  s.forget(path.join(root, 'a', 'b'));
  assert.equal(s.get(path.join(root, 'a', 'b')), null);
  assert.deepEqual([s.get(root).size, s.get(root).files, s.get(root).subdirs[0].size], [23, 2, 23]);
  assert.deepEqual(s.get(path.join(root, 'a')).subdirs.map((d) => d.name), ['bb']);
  assert.equal(s.bigFiles.length, 1);

  s.forget(path.join(root, 'a', 'z'));
  const a = s.get(path.join(root, 'a'));
  assert.deepEqual([a.size, a.looseSize, a.looseCount, s.get(root).size, s.bigFiles.length], [20, 0, 0, 20, 0]);
  s.forget(path.join(root, 'nope'));
  assert.equal(s.get(root).size, 20);
});

test('Windows memory files can not be deleted', () => {
  assert.ok(isProtected((process.env.SystemDrive || 'C:') + '\\pagefile.sys'));
  assert.ok(isProtected('D:\\pagefile.sys'));
  assert.ok(!isProtected('D:\\movies\\pagefile.sys.mp4'));
});

test('scan progress only goes up and ends at 100%, and cancel stops it', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dm-'));
  t.after(() => fs.rmSync(root, { recursive: true }));
  for (let i = 0; i < 30; i++) { fs.mkdirSync(path.join(root, `d${i}`, 'in'), { recursive: true }); fs.writeFileSync(path.join(root, `d${i}`, 'in', 'f'), 'x'); }
  let clock = 0;
  t.mock.method(Date, 'now', () => (clock += 1000)); // report every folder
  const s = new Scanner(), seen = [];
  await s.scan(root, (p) => seen.push(p.done));
  assert.ok(seen.every((v, i) => !i || v >= seen[i - 1]));
  assert.ok(Math.abs(seen.at(-1) - 1) < 1e-9);
  const cut = new Scanner();
  const r = await cut.scan(root, () => cut.cancel());
  assert.ok(r.cancelled && r.files < 30);
});
