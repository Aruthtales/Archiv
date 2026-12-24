#!/usr/bin/env node
// Derive the macOS menu-bar *template* tray icons from the app icon.
//
// macOS menu-bar items are expected to be template images: a single-colour
// silhouette in the alpha channel that AppKit tints black on a light menu bar
// and white on a dark one. A full-colour icon (our green app mark) is the one
// thing that looks out of place up there, so macOS gets its own pair of assets:
//
//   icons/tray-macos-template.png         plain silhouette
//   icons/tray-macos-template-unread.png  silhouette + unread badge dot
//
// Both are 36x36 px = 18pt @2x, which is exactly the height tray-icon renders a
// status-item image at, so the bitmap lands 1:1 on a Retina menu bar.
//
// Input is `icons/icon.png` (the 512px render of icons/app-icon.png), so the
// PNG stays the single source of truth for every icon in the repo. The mark is
// a cream speech bubble on a navy rounded square; the silhouette we want is the
// filled bubble shape, with the interior artwork swallowed by a flood fill that
// starts at the transparent/navy border and stops at the cream bubble wall.
//
// Zero dependencies — PNG in/out via node:zlib, matching the other scripts here.
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync, inflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src-tauri/icons/icon.png");
const OUT_NORMAL = join(ROOT, "src-tauri/icons/tray-macos-template.png");
const OUT_UNREAD = join(ROOT, "src-tauri/icons/tray-macos-template-unread.png");

const OUT_SIZE = 36; // 18pt @2x — tray-icon renders status-item images at 18pt tall
const CONTENT = 32; // glyph box inside OUT_SIZE, leaving a 2px breathing margin
const SS = 9; // supersampling factor for the badge / downscale grid

// --- minimal PNG codec (8-bit RGBA, non-interlaced) --------------------------

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function decodePng(file) {
  const buf = readFileSync(file);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const [depth, colorType, , , interlace] = [buf[24], buf[25], buf[26], buf[27], buf[28]];
  if (depth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error(`${file}: expected 8-bit RGBA, non-interlaced (got depth=${depth} type=${colorType} interlace=${interlace})`);
  }

  const idat = [];
  for (let off = 8; off + 8 <= buf.length; ) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    if (type === "IDAT") idat.push(buf.subarray(off + 8, off + 8 + len));
    if (type === "IEND") break;
    off += 12 + len;
  }

  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = w * bpp;
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
      let v;
      switch (filter) {
        case 0: v = line[x]; break;
        case 1: v = line[x] + a; break;
        case 2: v = line[x] + b; break;
        case 3: v = line[x] + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          v = line[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: throw new Error(`unsupported PNG filter ${filter}`);
      }
      px[y * stride + x] = v & 0xff;
    }
  }
  return { w, h, px };
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** Encode an alpha-only (black) RGBA PNG from a Float32 coverage buffer in [0,1]. */
function encodeAlphaPng(size, alpha) {
  const stride = size * 4;
  const raw = Buffer.alloc(size * (stride + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const o = y * (stride + 1) + 1 + x * 4;
      raw[o] = raw[o + 1] = raw[o + 2] = 0; // black; AppKit repaints template pixels anyway
      raw[o + 3] = Math.max(0, Math.min(255, Math.round(alpha[y * size + x] * 255)));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // colour type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- silhouette extraction ---------------------------------------------------

/** Cream bubble pixels (interior artwork and navy background are excluded). */
function isCream(px, i) {
  if (px[i + 3] < 128) return false;
  return px[i] > 190 && px[i + 1] > 185 && px[i + 2] > 160;
}

function extractSilhouette({ w, h, px }) {
  const cream = new Uint8Array(w * h);
  for (let i = 0, p = 0; p < w * h; p++, i += 4) cream[p] = isCream(px, i) ? 1 : 0;

  // Flood the non-cream pixels inward from the border. Everything it cannot
  // reach is the front bubble, including the artwork painted inside it.
  const outside = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop();
    if (outside[p] || cream[p]) continue;
    outside[p] = 1;
    const x = p % w, y = (p - x) / w;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }

  const mask = new Uint8Array(w * h);
  const box = { x0: w, y0: h, x1: -1, y1: -1 };
  for (let p = 0; p < w * h; p++) {
    if (outside[p]) continue;
    mask[p] = 1;
    const x = p % w, y = (p - x) / w;
    if (x < box.x0) box.x0 = x;
    if (x > box.x1) box.x1 = x;
    if (y < box.y0) box.y0 = y;
    if (y > box.y1) box.y1 = y;
  }
  if (box.x1 < 0) throw new Error("no cream bubble found in icon.png");
  return { mask, box };
}

// --- resampling --------------------------------------------------------------

/** Box-filter a binary mask region down to size x size floats in [0,1]. */
function downsample(mask, w, box, size) {
  const side = Math.max(box.x1 - box.x0 + 1, box.y1 - box.y0 + 1);
  const cx = (box.x0 + box.x1 + 1) / 2, cy = (box.y0 + box.y1 + 1) / 2;
  const left = cx - side / 2, top = cy - side / 2; // square crop, glyph centred
  const step = side / size;
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0, n = 0;
      const sx0 = Math.round(left + x * step), sx1 = Math.round(left + (x + 1) * step);
      const sy0 = Math.round(top + y * step), sy1 = Math.round(top + (y + 1) * step);
      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++, n++) {
          sum += mask[sy * w + sx] || 0;
        }
      }
      out[y * size + x] = n ? sum / n : 0;
    }
  }
  return out;
}

/** Unread badge: a filled dot in the top-right corner, ringed by a transparent
 *  gap so it still reads as a separate mark once AppKit flattens the image to a
 *  single colour (a template icon has no second colour to spend on it). Drawn on
 *  the supersampled grid, in units of the content box. */
const BADGE_SHRINK = 0.84; // glyph is scaled down to free up the corner
function stampBadge(buf, size) {
  const rDot = 0.165 * size, rGap = 0.225 * size;
  const cx = size - rDot, cy = rDot;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= rDot) buf[y * size + x] = 1;
      else if (d <= rGap) buf[y * size + x] = 0;
    }
  }
}

/** Blit a smaller square grid into the bottom-left of a `size` x `size` grid. */
function anchorBottomLeft(small, n, size) {
  const out = new Float32Array(size * size);
  const dy = size - n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) out[(y + dy) * size + x] = small[y * n + x];
  }
  return out;
}

/** Average an SS x SS block grid down to its final resolution. */
function boxDown(buf, size, factor) {
  const out = new Float32Array((size / factor) * (size / factor));
  const n = size / factor;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let sum = 0;
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) sum += buf[(y * factor + dy) * size + x * factor + dx];
      }
      out[y * n + x] = sum / (factor * factor);
    }
  }
  return out;
}

/** Centre a CONTENT x CONTENT glyph in an OUT_SIZE x OUT_SIZE canvas. */
function pad(content) {
  const out = new Float32Array(OUT_SIZE * OUT_SIZE);
  const off = (OUT_SIZE - CONTENT) / 2;
  for (let y = 0; y < CONTENT; y++) {
    for (let x = 0; x < CONTENT; x++) out[(y + off) * OUT_SIZE + x + off] = content[y * CONTENT + x];
  }
  return out;
}

// --- main --------------------------------------------------------------------

const src = decodePng(SRC);
const { mask, box } = extractSilhouette(src);
const N = CONTENT * SS;

writeFileSync(OUT_NORMAL, encodeAlphaPng(OUT_SIZE, pad(boxDown(downsample(mask, src.w, box, N), N, SS))));

const small = Math.round((N * BADGE_SHRINK) / SS) * SS; // keep the SS grid aligned
const badged = anchorBottomLeft(downsample(mask, src.w, box, small), small, N);
stampBadge(badged, N);
writeFileSync(OUT_UNREAD, encodeAlphaPng(OUT_SIZE, pad(boxDown(badged, N, SS))));

console.log(`Wrote ${OUT_NORMAL} and ${OUT_UNREAD} (${OUT_SIZE}x${OUT_SIZE}, template)`);
