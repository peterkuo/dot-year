// Original minimal MUJI-style 4x4 ink-dot icon for Dot Year (zero dependencies).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function hex(c) {
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
}

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

const bg = hex(0xf4f1ea);
const border = hex(0xe0dad0);
const dots = [
  0xd0cabd, 0xaba496, 0x7c7568, 0x504b43,
  0xaba496, 0x292622, 0x7c7568, 0xd0cabd,
  0x7c7568, 0x504b43, 0x292622, 0x7c7568,
  0xece7dc, 0xd0cabd, 0x504b43, 0x292622
].map(hex);

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const stride = n * 3 + 1;
  const data = Buffer.alloc(stride * n);
  const pad = n * 0.16;
  const span = n - pad * 2;
  const step = span / 4;
  const radius = step * 0.34;
  const borderPad = n * 0.04;

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let rgb = bg;
      const inOuter = x >= borderPad && x < n - borderPad && y >= borderPad && y < n - borderPad;
      const nearEdge = inOuter && (
        x < borderPad + Math.max(1.5, n * 0.01) || x > n - borderPad - Math.max(1.5, n * 0.01) ||
        y < borderPad + Math.max(1.5, n * 0.01) || y > n - borderPad - Math.max(1.5, n * 0.01)
      );
      if (nearEdge) rgb = border;

      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const cx = pad + step * (c + 0.5);
          const cy = pad + step * (r + 0.5);
          const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (dist < radius + 1.0) {
            const cov = Math.max(0, Math.min(1, radius + 0.5 - dist));
            rgb = mix(rgb, dots[r * 4 + c], cov);
          }
        }
      }
      const off = y * stride + 1 + x * 3;
      data[off] = rgb[0];
      data[off + 1] = rgb[1];
      data[off + 2] = rgb[2];
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(`icons/app-${n}.png`, png);
}
console.log('Generated dot-year icons (180, 192, 512)');
