// Generates PWA icons (PNG) procedurally: no external tools needed. Run: node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; for (let x = 0; x < size; x++) { const [r, g, b, a] = px(x / size, y / size); const o = y * (size * 4 + 1) + 1 + x * 4; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// Mark: a floating crate (amber) with dashed cyan brackets beneath it, on deep teal.
function art(inset) {
  return (u, v) => {
    const s = (t) => (t - inset) / (1 - 2 * inset);
    const x = s(u), y = s(v);
    let c = [13, 26, 32, 255];
    const g = 1 - Math.hypot(u - 0.5, v - 0.35) * 0.9; c = [13 + 25 * g, 26 + 30 * g, 32 + 28 * g, 255].map(Math.round);
    // crate
    if (x > 0.3 && x < 0.7 && y > 0.2 && y < 0.56) {
      c = [232, 176, 74, 255];
      const bx = Math.min(x - 0.3, 0.7 - x), by = Math.min(y - 0.2, 0.56 - y);
      if (bx < 0.035 || by < 0.035) c = [120, 82, 30, 255];
      if (Math.abs((x - 0.3) - (y - 0.2) * (0.4 / 0.36)) < 0.03) c = [120, 82, 30, 255];
    }
    // dashed brackets (weightless marker)
    const bracket = (cx, cy, dx, dy) => {
      const L = 0.1, w = 0.022;
      const onH = Math.abs(y - cy) < w && (x - cx) * dx >= 0 && (x - cx) * dx < L;
      const onV = Math.abs(x - cx) < w && (y - cy) * dy >= 0 && (y - cy) * dy < L;
      return onH || onV;
    };
    if (bracket(0.25, 0.15, 1, 1) || bracket(0.75, 0.15, -1, 1) || bracket(0.25, 0.61, 1, -1) || bracket(0.75, 0.61, -1, -1)) c = [159, 227, 230, 255];
    // ground line with gap (the drop)
    if (y > 0.78 && y < 0.81 && (x < 0.38 || x > 0.62) && x > 0.12 && x < 0.88) c = [236, 230, 216, 255];
    return c;
  };
}
writeFileSync('assets/icons/icon-192.png', png(192, art(0.02)));
writeFileSync('assets/icons/icon-512.png', png(512, art(0.02)));
writeFileSync('assets/icons/icon-maskable-512.png', png(512, art(0.12)));
console.log('icons written');
