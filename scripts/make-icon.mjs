/**
 * Generates `build-resources/icon.ico` (multi-resolution 256x256, 64x64, 48x48, 32x32, 16x16 PNG-in-ICO)
 * using pure Node.js (`zlib` + `Buffer`), so no native image libraries are required.
 * The icon matches the app's Fluent blue clipboard/checklist logo.
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outDir = path.resolve(__dirname, '..', 'build-resources');
fs.mkdirSync(outDir, { recursive: true });

// Precompute CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter: None
    rgba.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function sdfRoundRect(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - hw + r;
  const dy = Math.abs(y - cy) - hh + r;
  return (
    Math.min(Math.max(dx, dy), 0) +
    Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) -
    r
  );
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const b = c1 / c2;
  return Math.hypot(px - (ax + b * vx), py - (ay + b * vy));
}

function renderIconRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const aa = 1.25 / size;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      // Normalized coordinates [0..1]
      const u = (px + 0.5) / size;
      const v = (py + 0.5) / size;

      // 1. Rounded square background (#0284c7 -> #0369a1 gradient)
      const bgDist = sdfRoundRect(u, v, 0.5, 0.5, 0.44, 0.44, 0.2);
      const bgAlpha = clamp(0.5 - bgDist / aa);
      if (bgAlpha <= 0) continue;

      const gradT = clamp((u * 0.4 + v * 0.8));
      let r = mix(14, 3, gradT);
      let g = mix(165, 105, gradT);
      let b = mix(233, 161, gradT);

      // 2. White document sheet in center
      const docDist = sdfRoundRect(u, v, 0.5, 0.53, 0.26, 0.3, 0.05);
      const docAlpha = clamp(0.5 - docDist / aa);
      r = mix(r, 255, docAlpha);
      g = mix(g, 255, docAlpha);
      b = mix(b, 255, docAlpha);

      // 3. Top clipboard clip (#bae6fd)
      const clipDist = sdfRoundRect(u, v, 0.5, 0.22, 0.13, 0.045, 0.025);
      const clipAlpha = clamp(0.5 - clipDist / aa);
      r = mix(r, 224, clipAlpha);
      g = mix(g, 242, clipAlpha);
      b = mix(b, 254, clipAlpha);

      // 4. Three instruction rows inside document
      const rows = [0.39, 0.53, 0.67];
      for (let i = 0; i < rows.length; i++) {
        const ry = rows[i];
        // Green check circle on left
        const cDist = Math.hypot(u - 0.34, v - ry) - 0.036;
        const cAlpha = clamp(0.5 - cDist / aa);
        r = mix(r, 16, cAlpha);
        g = mix(g, 185, cAlpha);
        b = mix(b, 129, cAlpha);

        // Horizontal blue bar on right
        const barDist = sdfRoundRect(u, v, 0.55, ry, 0.12, 0.018, 0.009);
        const barAlpha = clamp(0.5 - barDist / aa);
        r = mix(r, 2, barAlpha);
        g = mix(g, 132, barAlpha);
        b = mix(b, 199, barAlpha);
      }

      // Subtle inner border on background
      const strokeDist = Math.abs(bgDist + 0.01) - 0.006;
      const strokeAlpha = clamp(0.5 - strokeDist / aa) * 0.18;
      r = mix(r, 255, strokeAlpha);
      g = mix(g, 255, strokeAlpha);
      b = mix(b, 255, strokeAlpha);

      const idx = (py * size + px) * 4;
      buf[idx] = Math.round(r);
      buf[idx + 1] = Math.round(g);
      buf[idx + 2] = Math.round(b);
      buf[idx + 3] = Math.round(bgAlpha * 255);
    }
  }
  return buf;
}

function buildIco(sizes) {
  const pngs = sizes.map((s) => ({ size: s, data: encodePng(s, renderIconRgba(s)) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(pngs.length, 4);

  const dirEntries = [];
  let offset = 6 + pngs.length * 16;

  for (const item of pngs) {
    const entry = Buffer.alloc(16);
    entry[0] = item.size >= 256 ? 0 : item.size;
    entry[1] = item.size >= 256 ? 0 : item.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(item.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += item.data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngs.map((p) => p.data)]);
}

const icoBuffer = buildIco([256, 64, 48, 32, 16]);
const icoPath = path.join(outDir, 'icon.ico');
fs.writeFileSync(icoPath, icoBuffer);

const png256 = encodePng(256, renderIconRgba(256));
fs.writeFileSync(path.join(outDir, 'icon.png'), png256);

console.log(`Generated ${icoPath} (${icoBuffer.length} bytes)`);
