// Minimal OFFLINE pipeline: reviewed seed JSON + ordered PNG batch (mapping.csv) -> M0/M1/M2 open-loop
// with draft lineage -> strict normalized predictions + lineage sidecar + timing/memory.
// Research only (Node). Uses the UNCHANGED VF-046 trackers from a built checkout.
//   node run_offline.mjs --repo <checkout> --batch <dir> --seq SYN01 --out <dir> [--methods M0,M1,M2] [--abort-after-ms N]
import {readFile, writeFile, mkdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {decodePng} from "./png.mjs";
import {makeHumanSeed, propagate, toNormalized, lineageRecord} from "./lineage.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith("--") ? a.push([v.slice(2), all[i + 1]]) : 0, a), []));
const T = await import(pathToFileURL(path.join(args.repo, "dist/packages/qc-core/src/tracking/index.js")).href);
const methods = (args.methods ?? "M0,M1,M2").split(",");
const rows = (await readFile(path.join(args.batch, "mapping.csv"), "utf8")).trim().split(/\r?\n/).map(l => l.split(","));
const head = rows.shift(), col = n => head.indexOf(n);
const seqRows = rows.filter(r => r[col("sequence_id")] === args.seq).sort((a, b) => Number(a[col("cvat_frame_index")]) - Number(b[col("cvat_frame_index")]));
// Ordering/gap checks happen BEFORE any tracking (never skip frames silently).
seqRows.forEach((r, i) => { if (i && Number(r[col("original_frame")]) !== Number(seqRows[i - 1][col("original_frame")]) + 1) throw new Error(`Gap at ${r[col("original_frame")]}`); });

const seedObj = JSON.parse(await readFile(path.join(args.batch, "seed.json"), "utf8")).find(o => o.sequence_id === args.seq);
if (seedObj.review_status !== "reviewed") throw new Error("Seed is not reviewed (pending_review is never used as a seed)");
const seedRow = seqRows.findIndex(r => Number(r[col("original_frame")]) === seedObj.frame_index);
if (seedRow !== 0) throw new Error("Prototype propagates forward from the first mapped frame only");
const seedFrame = {key: {sequenceId: args.seq, frameIndex: 0, revision: "seed"}, source: "offline", profile: "vf50", width: seedObj.width, height: seedObj.height,
  algorithm: "human", faces: [{faceId: seedObj.object_id, points: seedObj.points.map((p, i) => ({semanticId: i, position: p.x === null ? null : {x: p.x, y: p.y}, visibility: p.visibility, state: "seed"}))}]};
const seed = makeHumanSeed(seedFrame, {originalFrame: seedObj.frame_index, cvatFrame: 0});

let decodeMs = 0, sha = 0;
const readFrame = async i => {
  const r = seqRows[i], buf = await readFile(path.join(args.batch, "input", args.seq, r[col("filename")]));
  if (createHash("sha256").update(buf).digest("hex") !== r[col("png_sha256")]) throw new Error(`Hash mismatch ${r[col("filename")]}`); sha++;
  const t0 = performance.now(), img = decodePng(buf); decodeMs += performance.now() - t0;
  if (img.width !== Number(r[col("width")]) || img.height !== Number(r[col("height")])) throw new Error("Size mismatch");
  return {originalFrame: Number(r[col("original_frame")]), cvatFrame: Number(r[col("cvat_frame_index")]), ...img};
};
const trackers = {M0: () => T.createCopyTracker(), M1: () => T.createLucasKanadeTracker(), M2: () => T.createForwardBackwardTracker()};
await mkdir(args.out, {recursive: true});
const summary = {evidence: "synthetic-or-authorized-local; offline Node runner, not CVAT/browser", node: process.version, seq: args.seq, frames: seqRows.length, methods: {}};
for (const m of methods) {
  const tracker = trackers[m](), configHash = createHash("sha256").update(JSON.stringify({m, algorithm: tracker.algorithm})).digest("hex").slice(0, 12);
  const ctrl = new AbortController(); let abortAt = null, settledAt = null;
  if (args["abort-after-ms"]) setTimeout(() => { abortAt = performance.now(); ctrl.abort(); }, Number(args["abort-after-ms"]));
  const preds = [], lineage = [], stepMs = []; let peakRss = 0, peakAB = 0; decodeMs = 0;
  const t0 = performance.now(); let last = t0, status = "complete";
  try {
    for await (const d of propagate({seed, tracker, method: m, configHash, frames: seqRows.length, readFrame, signal: ctrl.signal})) {
      const now = performance.now(); stepMs.push(now - last); last = now;
      preds.push(toNormalized(d, {imageId: seqRows[d.cvatFrame][col("filename")], width: seedObj.width, height: seedObj.height, faceId: seedObj.object_id}));
      lineage.push(lineageRecord(d));
      const mu = process.memoryUsage(); peakRss = Math.max(peakRss, mu.rss); peakAB = Math.max(peakAB, mu.arrayBuffers);
    }
  } catch (e) { if (e.name !== "AbortError") throw e; status = "aborted"; settledAt = performance.now(); }
  const total = performance.now() - t0, sorted = [...stepMs].sort((a, b) => a - b);
  const lostFinal = lineage.at(-1)?.lost ?? [];
  summary.methods[m] = {status, algorithm: tracker.algorithm, config_hash: configHash, frames_out: preds.length, total_ms: Math.round(total),
    step_ms_median: sorted.length ? +sorted[sorted.length >> 1].toFixed(1) : null, step_ms_p95: sorted.length ? +sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * .95) - 1)].toFixed(1) : null,
    decode_ms_total: Math.round(decodeMs), peak_rss_mb: +(peakRss / 2 ** 20).toFixed(0), peak_array_buffers_mb: +(peakAB / 2 ** 20).toFixed(0),
    abort_latency_ms: abortAt && settledAt ? +(settledAt - abortAt).toFixed(1) : null,
    lost_at_end: lostFinal.length, lost_reasons: lostFinal.reduce((a, l) => (a[l.reason] = (a[l.reason] ?? 0) + 1, a), {})};
  await writeFile(path.join(args.out, `pred_${args.seq}_${m}.json`), JSON.stringify(preds));
  await writeFile(path.join(args.out, `pred_${args.seq}_${m}.lineage.json`), JSON.stringify(lineage));
  console.log(m, JSON.stringify(summary.methods[m]));
}
await writeFile(path.join(args.out, `run_${args.seq}.json`), JSON.stringify(summary, null, 1));
