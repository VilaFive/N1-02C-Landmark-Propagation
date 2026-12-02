// Minimal PNG codec for the offline research runner. No dependency: node:zlib only.
// Decode supports 8-bit, non-interlaced Gray(0)/RGB(2)/Gray+A(4)/RGBA(6) — what CVAT/ffmpeg exports use.
// Output is RGBA Uint8ClampedArray at ORIGINAL size (same layout as FramePixels.rgba).
import {inflateSync, deflateSync} from "node:zlib";

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = {0: 1, 2: 3, 4: 2, 6: 4};

export function decodePng(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(SIG)) throw new Error("Not a PNG");
  let off = 8, width = 0, height = 0, type = -1;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off), kind = buf.toString("latin1", off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      const depth = data[8]; type = data[9];
      if (depth !== 8 || !(type in CHANNELS) || data[12] !== 0) throw new Error(`Unsupported PNG (depth ${depth}, type ${type}, interlace ${data[12]})`);
    } else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    off += 12 + len;
  }
  if (!width || !height || !idat.length) throw new Error("Incomplete PNG");
  const ch = CHANNELS[type], stride = width * ch, raw = inflateSync(Buffer.concat(idat));
  if (raw.length !== (stride + 1) * height) throw new Error("PNG data length mismatch");
  const cur = new Uint8Array(stride), prev = new Uint8Array(stride), out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = row[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else if (f !== 0) throw new Error(`Bad PNG filter ${f}`);
      cur[i] = v & 255;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4, s = x * ch;
      if (ch === 1 || ch === 2) { out[o] = out[o + 1] = out[o + 2] = cur[s]; out[o + 3] = ch === 2 ? cur[s + 1] : 255; }
      else { out[o] = cur[s]; out[o + 1] = cur[s + 1]; out[o + 2] = cur[s + 2]; out[o + 3] = ch === 4 ? cur[s + 3] : 255; }
    }
    prev.set(cur);
  }
  return {width, height, rgba: out};
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (kind, data) => { const h = Buffer.alloc(8); h.writeUInt32BE(data.length); h.write(kind, 4, "latin1"); const t = Buffer.alloc(4); t.writeUInt32BE(crc32(Buffer.concat([h.subarray(4), data]))); return Buffer.concat([h, data, t]); };

/** RGB PNG (filter 0). Synthetic fixtures only. */
export function encodePngRgb(rgba, width, height, level = 3) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const o = (y * width + x) * 4, r = y * (width * 3 + 1) + 1 + x * 3;
    raw[r] = rgba[o]; raw[r + 1] = rgba[o + 1]; raw[r + 2] = rgba[o + 2];
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([SIG, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, {level})), chunk("IEND", Buffer.alloc(0))]);
}
