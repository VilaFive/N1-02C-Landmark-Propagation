import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {access, readFile, writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {fileURLToPath} from "node:url";
import {performance} from "node:perf_hooks";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";
import {hashRgba, makeSyntheticHumanSeed} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {transformTexture} from "./synthetic-fixtures.mjs";

const WARMUP_SEED = 8612029;
const SEEDS = [8612031, 8612037, 8612039, 8612043];
const FRAME_COUNT = 120;
const WIDTH = 128;
const HEIGHT = 96;
const CONFIG = Object.freeze({windowSize: 21, maxLevel: 2, maxIterations: 30, epsilon: 0.01,
  minEigenvalue: 1e-5, fbThreshold: 2, coarseSearchEnabled: true, coarseSearchRadius: 4,
  coarseSearchMinMargin: 1e-5, pyramidReuseEnabled: false});

function sourceHead() {
  return execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim();
}
function sampleMemory() {
  const {rss, heapUsed, external, arrayBuffers} = process.memoryUsage();
  return {rss_bytes: rss, heap_used_bytes: heapUsed, external_bytes: external, array_buffers_bytes: arrayBuffers};
}
function collectGarbage() {
  if (typeof globalThis.gc === "function") globalThis.gc();
}
function makeFrame(base, sequenceId, frameIndex) {
  const rgba = transformTexture(base, WIDTH, HEIGHT, {dx: frameIndex * 0.06, dy: frameIndex * 0.025});
  return {key: {sequenceId, frameIndex, revision: frameIndex === 0 ? "synthetic-memory-seed" : `memory-synth-${frameIndex}`}, sourceFrameIndex: frameIndex,
    imageId: `${sequenceId}:${frameIndex}`, width: WIDTH, height: HEIGHT, rgba,
    expectedRgbaSha256: hashRgba(rgba)};
}

async function runSequence(seed, warmup) {
  const fixture = makeValidationPair({name: `q7-memory-${seed}`, width: WIDTH, height: HEIGHT,
    texture: "random", transform: {dx: 0, dy: 0}}, seed);
  const sequenceId = `synthetic-q7-memory-${seed}`;
  const seedFrame = {...fixture.input.seed, key: {sequenceId, frameIndex: 0, revision: "synthetic-memory-seed"}};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, 0);
  const tracker = await createStepTracker("m1", CONFIG);
  const base = fixture.input.previous.rgba;
  let previous = makeFrame(base, sequenceId, 0);
  let reference = seedFrame;
  let peak = sampleMemory();
  const frameSamples = [];
  const started = performance.now();
  for (let frameIndex = 1; frameIndex < FRAME_COUNT; frameIndex++) {
    const next = makeFrame(base, sequenceId, frameIndex);
    const result = await tracker.track({previous, next, reference, humanSeed: humanSeed.ref}, new AbortController().signal);
    if (result.status !== "available") throw new Error(`${seed}/${frameIndex}: ${result.reason}`);
    reference = result.frame;
    previous = next;
    const sample = sampleMemory();
    for (const key of Object.keys(sample)) peak[key] = Math.max(peak[key], sample[key]);
    frameSamples.push({frame_index: frameIndex, ...sample});
    if (sample.rss_bytes > 2 * 1024 ** 3) throw new Error("Q7 memory protocol RSS budget exceeded");
  }
  const runtimeMs = performance.now() - started;
  const beforeRelease = sampleMemory();
  return {seed, warmup, algorithm: tracker.algorithm, config_hash: tracker.configHash,
    frames: FRAME_COUNT, runtime_ms: runtimeMs, before_release: beforeRelease, sampled_peak: peak, frame_samples: frameSamples};
}

collectGarbage();
const processStart = sampleMemory();
await runSequence(WARMUP_SEED, true);
collectGarbage();
const afterWarmupGc = sampleMemory();
const results = [];
for (const seed of SEEDS) {
  const result = await runSequence(seed, false);
  results.push(result);
  // Sequence-local images and predictions become unreachable before this sample.
  collectGarbage();
  result.after_release_gc = sampleMemory();
  if (result.after_release_gc.rss_bytes > 2 * 1024 ** 3) throw new Error("Q7 memory protocol RSS budget exceeded");
}
const runnerBytes = await readFile(fileURLToPath(import.meta.url));
const report = {experiment_id: "Q7-MEMORY-SYNTH-LONG-02", evidence_class: "synthetic-development",
  source_head: sourceHead(), runner_sha256: createHash("sha256").update(runnerBytes).digest("hex"),
  node: process.version, platform: process.platform, architecture: process.arch, cpu_model: cpus()[0]?.model ?? "unknown",
  gc_available: typeof globalThis.gc === "function",
  gc_policy: "one explicit GC before process baseline, one after warmup, one after each complete measured sequence; no forced per-frame GC",
  warmup_policy: "one unmeasured 120-frame synthetic sequence before four measured sequences",
  warmup_seed: WARMUP_SEED, measured_seeds: SEEDS,
  frame_count: FRAME_COUNT, tracking_steps_per_sequence: FRAME_COUNT - 1,
  total_measured_tracking_steps: SEEDS.length * (FRAME_COUNT - 1),
  image_size: [WIDTH, HEIGHT], per_frame_motion_px: [0.06, 0.025], effective_config: CONFIG,
  process_start: processStart, after_warmup_gc: afterWarmupGc, results};
const serialized = `${JSON.stringify(report, null, 2)}\n`;
if (process.argv[2]) {
  try { await access(process.argv[2]); throw new Error(`Refusing to overwrite ${process.argv[2]}`); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  await writeFile(process.argv[2], serialized, {flag: "wx"});
}
console.log(JSON.stringify({experiment_id: report.experiment_id, source_head: report.source_head,
  runner_sha256: report.runner_sha256, node: report.node, frame_count: FRAME_COUNT,
  measured_sequences: results.length, samples: results.map(({seed, runtime_ms, before_release, sampled_peak, after_release_gc}) =>
    ({seed, runtime_ms, before_release, sampled_peak, after_release_gc}))}, null, 2));
