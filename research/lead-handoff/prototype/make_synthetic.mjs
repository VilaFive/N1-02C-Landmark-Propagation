// Synthetic 120-frame sequence in the SAME layout as a real batch (mapping.csv + input/<SEQ>/*.png + seed JSON),
// plus sparse gold (4 frames, annotator noise) and dense ground truth (synthetic only, for sparsity analysis).
// NOT DMD. Usage: node make_synthetic.mjs <repo> <outDir> [frames=120] [width=1280] [height=720]
import {mkdir, writeFile, readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {encodePngRgb} from "./png.mjs";

const [repo, out, F = "120", Wa = "1280", Ha = "720"] = process.argv.slice(2);
const N = Number(F), W = Number(Wa), H = Number(Ha);
const {makeTexture} = await import(pathToFileURL(path.join(repo, "research/tracking/synthetic-fixtures.mjs")).href);
const units = JSON.parse(await readFile(new URL("./vf50_template_units.json", import.meta.url), "utf8"));
const SEQ = "SYN01", ORIG0 = 3900, D = 105, C = {x: W * 0.5, y: H * 0.42};
let rng = 12345; const gauss = () => { let u = 0, v = 0; while (!u) { rng = (rng * 1103515245 + 12345) & 0x7fffffff; u = rng / 0x7fffffff; } rng = (rng * 1103515245 + 12345) & 0x7fffffff; v = rng / 0x7fffffff; return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

const base = Array.from({length: 50}, (_, i) => ({x: C.x + D * units[i][0], y: C.y - D * 0.35 + D * units[i][1]}));
const motion = t => ({dx: 34 * Math.sin(2 * Math.PI * t / 120), dy: 14 * Math.sin(2 * Math.PI * t / 60),
  angle: 0.06 * Math.sin(2 * Math.PI * t / 90), scale: 1 + 0.05 * Math.sin(2 * Math.PI * t / 120),
  gain: t >= 60 && t < 80 ? 1 + 0.25 * (t - 60) / 20 : t >= 80 ? 1.25 : 1});
const fwd = (p, m) => { const c = Math.cos(m.angle), s = Math.sin(m.angle), x = p.x - C.x, y = p.y - C.y;
  return {x: C.x + m.scale * (c * x - s * y) + m.dx, y: C.y + m.scale * (s * x + c * y) + m.dy}; };
// Occluder ("hand") over driver-left eye region (image right) for frames 70..84 -> those points occluded in truth.
const occ = t => t >= 70 && t < 85 ? {x0: C.x + 0.25 * D, x1: C.x + 0.95 * D, y0: C.y - 0.75 * D, y1: C.y - 0.05 * D} : null;

const tex = makeTexture(W, H, 7);
function frame(t) {
  const m = motion(t), o = occ(t), out = new Uint8ClampedArray(W * H * 4), c = Math.cos(m.angle), s = Math.sin(m.angle);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ux = (x - C.x - m.dx) / m.scale, uy = (y - C.y - m.dy) / m.scale;
    const sx = c * ux + s * uy + C.x, sy = -s * ux + c * uy + C.y, i = (y * W + x) * 4;
    if (o && x >= o.x0 && x < o.x1 && y >= o.y0 && y < o.y1) { out[i] = 180; out[i + 1] = 150; out[i + 2] = 130; out[i + 3] = 255; continue; }
    const x0 = Math.max(0, Math.min(W - 2, Math.floor(sx))), y0 = Math.max(0, Math.min(H - 2, Math.floor(sy))), fx = Math.min(1, Math.max(0, sx - x0)), fy = Math.min(1, Math.max(0, sy - y0));
    for (let k = 0; k < 3; k++) {
      const a = tex[(y0 * W + x0) * 4 + k], b = tex[(y0 * W + x0 + 1) * 4 + k], cc = tex[((y0 + 1) * W + x0) * 4 + k], d = tex[((y0 + 1) * W + x0 + 1) * 4 + k];
      out[i + k] = ((a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy) * m.gain;
    }
    out[i + 3] = 255;
  }
  return out;
}
const truth = t => { const m = motion(t), o = occ(t); return base.map(p => { const q = fwd(p, m);
  const inside = q.x >= 0 && q.x < W && q.y >= 0 && q.y < H, hidden = o && q.x >= o.x0 && q.x < o.x1 && q.y >= o.y0 && q.y < o.y1;
  return {x: q.x, y: q.y, visibility: !inside ? "outside" : hidden ? "occluded" : "visible"}; }); };
const obj = (t, pts) => ({schema: "vf50", sequence_id: SEQ, frame_index: ORIG0 + t, image_id: `frame_${String(ORIG0 + t).padStart(6, "0")}.png`,
  object_id: "driver", width: W, height: H, points: pts.map(p => p.visibility === "outside" ? {x: null, y: null, visibility: "outside"} : p)});
const noisy = (pts, sigma) => pts.map(p => p.visibility === "outside" ? p : {...p, x: Math.min(W - 1, Math.max(0, p.x + sigma * gauss())), y: Math.min(H - 1, Math.max(0, p.y + sigma * gauss()))});
const eyeD = pts => { const L = {x: (pts[14].x + pts[18].x) / 2, y: (pts[14].y + pts[18].y) / 2}, R = {x: (pts[22].x + pts[26].x) / 2, y: (pts[22].y + pts[26].y) / 2}; return Math.hypot(L.x - R.x, L.y - R.y); };

await mkdir(path.join(out, "input", SEQ), {recursive: true});
const rows = ["sequence_id,cvat_frame_index,original_frame,filename,png_sha256,width,height"], dense = [];
for (let t = 0; t < N; t++) {
  const png = encodePngRgb(frame(t), W, H, 1), name = `frame_${String(ORIG0 + t).padStart(6, "0")}.png`;
  await writeFile(path.join(out, "input", SEQ, name), png);
  rows.push([SEQ, t, ORIG0 + t, name, createHash("sha256").update(png).digest("hex"), W, H].join(","));
  dense.push(obj(t, truth(t)));
  if (t % 20 === 0) process.stdout.write(`frame ${t}\n`);
}
await writeFile(path.join(out, "mapping.csv"), rows.join("\n") + "\n");
const seed = obj(0, noisy(truth(0), 1.0));
await writeFile(path.join(out, "seed.json"), JSON.stringify([{...seed, review_status: "reviewed", guideline: "VF50-BP1"}], null, 1));
const goldFrames = [30, 60, 90, N - 1].filter(t => t < N);
const gold = goldFrames.map(t => { const g = obj(t, noisy(truth(t), 1.0)); g.normalizer_px = eyeD(truth(t)); return g; });
await writeFile(path.join(out, "gold_sparse.json"), JSON.stringify(gold, null, 1));
await writeFile(path.join(out, "truth_dense.json"), JSON.stringify(dense.map((g, t) => ({...g, normalizer_px: eyeD(truth(t))}))));
console.log(`wrote ${N} frames ${W}x${H}, seed frame ${ORIG0}, gold ${goldFrames.map(t => ORIG0 + t)}`);
