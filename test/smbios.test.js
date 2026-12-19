const test = require('node:test');
const assert = require('node:assert');
const { memorySlots, slotName } = require('../lib/smbios');

// Builds one SMBIOS type 17 (memory device) structure, 0x28 bytes, followed by its strings.
function dimm({ sizeMB = 0, locator, bank, maker = '', part = '', rated = 0, configured = 0, rank = 0, mv = 0, type = 0x1a }) {
  const f = Buffer.alloc(0x28);
  f[0] = 17; f[1] = 0x28;
  f.writeUInt16LE(sizeMB, 0x0c);
  const strings = [locator, bank, maker, part].filter(Boolean);
  const idx = (s) => (s ? strings.indexOf(s) + 1 : 0);
  f[0x10] = idx(locator); f[0x11] = idx(bank); f[0x12] = type;
  f.writeUInt16LE(rated, 0x15); f[0x17] = idx(maker); f[0x1a] = idx(part); f[0x1b] = rank;
  f.writeUInt16LE(configured, 0x20); f.writeUInt16LE(mv, 0x26);
  const tail = strings.length ? Buffer.from(strings.join('\0') + '\0\0', 'latin1') : Buffer.from([0, 0]);
  return Buffer.concat([f, tail]);
}

test('lists filled and empty slots in firmware order', () => {
  const buf = Buffer.concat([
    dimm({ locator: 'DIMM_A1', bank: 'BANK 0' }),
    dimm({ sizeMB: 16384, locator: 'DIMM_A2', bank: 'BANK 1', maker: 'ExampleRAM', part: 'EX16G-3200', rated: 2133, configured: 3200, rank: 2, mv: 1200 }),
    Buffer.from([127, 4, 0, 0, 0, 0]),
  ]);
  const s = memorySlots(buf);
  assert.equal(s.length, 2);
  assert.equal(s[0].filled, false);
  assert.deepEqual({ ...s[1], serial: undefined }, {
    locator: 'DIMM_A2', bank: 'BANK 1', size: 16 * 1024 ** 3, filled: true, type: 'DDR4', ratedMTs: 2133, configuredMTs: 3200,
    maker: 'ExampleRAM', serial: undefined, part: 'EX16G-3200', rank: 2, voltage: 1.2,
  });
});

test('slot names from common firmware formats', () => {
  assert.deepEqual(slotName('Controller1-ChannelA-DIMM1', 'BANK 0'), { channel: 'B', slot: 2 });
  assert.deepEqual(slotName('DIMM_B1', ''), { channel: 'B', slot: 1 });
  assert.deepEqual(slotName('DIMM 0', 'P0 CHANNEL A'), { channel: 'A', slot: 1 });
  assert.equal(slotName('ChannelA-DIMM0'.replace('Channel', 'X'), ''), null);
});
