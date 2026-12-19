// Parses the raw SMBIOS table Windows exposes, to list every memory slot (type 17), empty ones included.

const MEMORY_TYPES = { 0x12: 'DDR', 0x13: 'DDR2', 0x18: 'DDR3', 0x1a: 'DDR4', 0x1b: 'LPDDR', 0x1c: 'LPDDR2', 0x1d: 'LPDDR3', 0x1e: 'LPDDR4', 0x22: 'DDR5', 0x23: 'LPDDR5' };

function structures(buf) {
  const out = [];
  let i = 0;
  while (i + 4 <= buf.length) {
    const type = buf[i], len = buf[i + 1];
    if (len < 4 || i + len > buf.length) break;
    const formatted = buf.subarray(i, i + len);
    // Strings follow the formatted area, each null-terminated, the set ending with an extra null.
    const strings = [];
    let j = i + len;
    if (buf[j] === 0 && buf[j + 1] === 0) j += 2;
    else {
      while (j < buf.length) {
        const end = buf.indexOf(0, j);
        if (end < 0) { j = buf.length; break; }
        strings.push(buf.toString('latin1', j, end).trim());
        j = end + 1;
        if (buf[j] === 0) { j++; break; }
      }
    }
    out.push({ type, formatted, strings });
    if (type === 127) break; // end-of-table marker
    i = j;
  }
  return out;
}

function memorySlots(buf) {
  return structures(buf).filter((s) => s.type === 17).map(({ formatted: f, strings }) => {
    const len = f.length;
    const word = (o) => (o + 2 <= len ? f.readUInt16LE(o) : 0);
    const str = (o) => (o < len && f[o] ? strings[f[o] - 1] || '' : '');
    let size = word(0x0c);
    let bytes = 0;
    if (size === 0x7fff && len >= 0x20) bytes = f.readUInt32LE(0x1c) * 1024 * 1024;
    else if (size && size !== 0xffff) bytes = size & 0x8000 ? (size & 0x7fff) * 1024 : size * 1024 * 1024;
    const clean = (s) => (/^(unknown|not specified|none|0+)$/i.test(s) ? '' : s);
    return {
      locator: str(0x10), bank: str(0x11), size: bytes, filled: bytes > 0,
      type: MEMORY_TYPES[f[0x12]] || null,
      ratedMTs: word(0x15) || null, configuredMTs: len >= 0x22 ? word(0x20) || null : null,
      maker: clean(str(0x17)), serial: clean(str(0x18)), part: clean(str(0x1a)),
      rank: len > 0x1b ? f[0x1b] & 0x0f || null : null,
      voltage: len >= 0x28 && f.readUInt16LE(0x26) ? f.readUInt16LE(0x26) / 1000 : null,
    };
  });
}

// "Controller0-ChannelA-DIMM1" (Intel), "DIMM_A2" (ASUS/MSI), "P0 CHANNEL A" + "DIMM 1" (AMD) -> channel A, slot 2.
function slotName(locator, bank) {
  const s = `${bank || ''} ${locator || ''}`;
  let m = s.match(/Controller(\d+)-Channel([A-Z])-DIMM(\d+)/i);
  if (m) {
    // Intel DDR4: each controller is one channel (A, B). DDR5 splits each controller into sub-channels, so keep the controller letter.
    return { channel: String.fromCharCode(65 + Number(m[1])), slot: Number(m[3]) + 1 };
  }
  m = s.match(/DIMM[_\s-]?([A-H])(\d)/i);
  if (m) return { channel: m[1].toUpperCase(), slot: Number(m[2]) };
  m = s.match(/CHANNEL\s*([A-H]).*DIMM\s*(\d)/i);
  if (m) return { channel: m[1].toUpperCase(), slot: Number(m[2]) + 1 }; // AMD numbers DIMMs from 0
  return null;
}

module.exports = { structures, memorySlots, slotName };
