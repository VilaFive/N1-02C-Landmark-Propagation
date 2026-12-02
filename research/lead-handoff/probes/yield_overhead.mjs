// Per-pixel performance.now() yield checks vs chunked checks (same math). Synthetic 1280x720.
import path from "node:path"; import {pathToFileURL} from "node:url";
const I = await import(pathToFileURL(path.join(process.argv[2], "dist/packages/qc-core/src/tracking/image.js")).href);
const W = 1280, H = 720, rgba = new Uint8ClampedArray(W * H * 4).map((_, i) => (i * 2654435761) >>> 24), sig = new AbortController().signal;
const med = xs => xs.sort((a, b) => a - b)[xs.length >> 1];
async function chunked() { // check abort/yield once per row instead of once per pixel
  const d = new Float32Array(W * H); let last = performance.now();
  for (let y = 0; y < H; y++) {
    if (sig.aborted) return null;
    if (performance.now() - last >= 8) { await new Promise(r => setTimeout(r, 0)); last = performance.now(); }
    for (let x = 0, i = y * W; x < W; x++, i++) { const o = i * 4; d[i] = (0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]) / 255; }
  }
  return d;
}
const a = [], b = [], p = [];
for (let r = 0; r < 9; r++) {
  let t = performance.now(); const g = await I.rgbaToGray(rgba, W, H, sig); a.push(performance.now() - t);
  t = performance.now(); await chunked(); b.push(performance.now() - t);
  t = performance.now(); await I.buildPyramid(g, 3, 21, sig); p.push(performance.now() - t);
}
console.log(JSON.stringify({rgbaToGray_per_pixel_checks_ms: +med(a).toFixed(1), same_math_row_checks_ms: +med(b).toFixed(1), buildPyramid_ms: +med(p).toFixed(1)}));
