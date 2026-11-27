import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [16, 24, 32, 48, 64, 128, 256];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPixel(buf, size, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= size || y >= size || a <= 0) return;
  const idx = (y * size + x) * 4;
  const srcA = Math.min(1, a);
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function renderFlipBookIconRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const s = size;
  const pad = s * 0.08;
  const rad = s * 0.2;
  const innerMin = pad + rad;
  const innerMax = s - pad - rad;

  // Background rounded squircle + subtle top-down charcoal gradient
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const cx = Math.max(innerMin, Math.min(innerMax, px));
      const cy = Math.max(innerMin, Math.min(innerMax, py));
      const dist = Math.hypot(px - cx, py - cy);
      const cov = Math.max(0, Math.min(1, rad - dist + 0.5));
      if (cov <= 0) continue;

      const tY = py / s;
      const baseR = 56 - tY * 22;
      const baseG = 57 - tY * 22;
      const baseB = 62 - tY * 22;
      blendPixel(rgba, size, x, y, baseR, baseG, baseB, cov);

      // Subtle rim highlight
      const rim = Math.max(0, 1 - Math.abs(rad - dist) / Math.max(1, s * 0.015));
      if (rim > 0) {
        blendPixel(rgba, size, x, y, 255, 255, 255, rim * 0.14 * cov);
      }
    }
  }

  // Open stylized 3D book geometry rendered with crisp AA coverage
  const bx = s * 0.19;
  const bw = s * 0.62;
  const midX = bx + bw * 0.5;
  const topBaseY = s * 0.27;
  const botBaseY = s * 0.76;

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      if (px < bx || px > bx + bw) continue;

      const u = Math.abs(px - midX) / (bw * 0.5); // 0 center .. 1 outer
      const isRight = px >= midX;
      const archTop = topBaseY + (1 - u * u) * (s * 0.032) - Math.sin(u * Math.PI) * (s * 0.035);
      const archBot = botBaseY - u * (s * 0.025);

      const covTop = Math.max(0, Math.min(1, py - archTop + 0.5));
      const covBot = Math.max(0, Math.min(1, archBot - py + 0.5));
      const cov = Math.min(covTop, covBot);
      if (cov <= 0) continue;

      const shade = isRight ? (250 - (1 - u) * 18) : (239 - (1 - u) * 16);
      blendPixel(rgba, size, x, y, shade, shade, Math.min(255, shade + 3), cov);

      // Center binding spine shadow
      const spineDist = Math.abs(px - midX);
      if (spineDist < s * 0.03) {
        const sAlpha = (1 - spineDist / (s * 0.03)) * 0.24;
        blendPixel(rgba, size, x, y, 16, 18, 26, sAlpha * cov);
      }

      // Turning curved page flap near upper-right quadrant
      if (isRight) {
        const flapRight = midX + bw * (0.28 - 0.12 * ((py - archTop) / Math.max(1, archBot - archTop)));
        if (px >= midX + s * 0.004 && px <= flapRight) {
          const edgeFade = Math.max(0, Math.min(1, flapRight - px + 0.5));
          blendPixel(rgba, size, x, y, 218, 226, 244, 0.92 * Math.min(cov, edgeFade));
        }
      }
    }
  }
  return rgba;
}

export function buildIcoBuffer() {
  const images = SIZES.map((sz) => ({
    sz,
    png: encodePngRgba(sz, sz, renderFlipBookIconRgba(sz)),
  }));

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  const dirEntries = [];
  let offset = 6 + images.length * 16;
  for (const item of images) {
    const entry = Buffer.alloc(16);
    entry[0] = item.sz >= 256 ? 0 : item.sz;
    entry[1] = item.sz >= 256 ? 0 : item.sz;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(item.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += item.png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...images.map((i) => i.png)]);
}

const outPath = path.resolve(process.argv[2] || 'build/icon.ico');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, buildIcoBuffer());
console.log(`Generated ${outPath} (${SIZES.join(', ')} px)`);
