import {execFileSync} from "node:child_process";
import {access, writeFile} from "node:fs/promises";
import {performance} from "node:perf_hooks";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";
import {hashRgba, makeSyntheticHumanSeed} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {transformTexture} from "./synthetic-fixtures.mjs";

const SEEDS = [46201, 46207];
const FRAME_COUNT = 20;
const WIDTH = 256;
const HEIGHT = 192;
const DX_PER_FRAME = 1.4;
const DY_PER_FRAME = 0.6;
const CONFIG = Object.freeze({windowSize: 21, maxLevel: 3, maxIterations: 30, epsilon: 0.01,
  minEigenvalue: 1e-5, fbThreshold: 2, coarseSearchEnabled: true, coarseSearchRadius: 4,
  coarseSearchMinMargin: 1e-5});

function sourceHead() {
  return execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim();
}

function makePixels(base, sequenceId, frameIndex) {
  const rgba = transformTexture(base, WIDTH, HEIGHT, {dx: frameIndex * DX_PER_FRAME, dy: frameIndex * DY_PER_FRAME});
  return {key: {sequenceId, frameIndex, revision: frameIndex === 0 ? "synthetic-seed-v1" : `motion-prior-v1-frame-${frameIndex}`},
    sourceFrameIndex: frameIndex, imageId: `${sequenceId}:image-${frameIndex}`, width: WIDTH, height: HEIGHT,
    rgba, expectedRgbaSha256: hashRgba(rgba)};
}

async function runSequence(seed, motionPriorEnabled) {
  const fixture = makeValidationPair({name: `motion-prior-${seed}`, width: WIDTH, height: HEIGHT,
    texture: "random", transform: {dx: 0, dy: 0}}, seed);
  const sequenceId = `synthetic-motion-prior-${seed}`;
  const seedFrame = {...fixture.input.seed, key: {sequenceId, frameIndex: 0, revision: "synthetic-seed-v1"}};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, 0);
  const tracker = await createStepTracker("m1", {...CONFIG, motionPriorEnabled});
  let reference = seedFrame;
  let previous = makePixels(fixture.input.previous.rgba, sequenceId, 0);
  const expectedById = new Map(seedFrame.faces[0].points.map(point => [point.semanticId, point.position]));
  let eligible = 0;
  let proposed = 0;
  let correctWithin5 = 0;
  let grossErrors = 0;
  let firstLoss = 0;
  let carriedLoss = 0;
  const errors = [];
  const errorsBySlot = [];
  const runtimes = [];
  for (let frameIndex = 1; frameIndex < FRAME_COUNT; frameIndex++) {
    const next = makePixels(fixture.input.previous.rgba, sequenceId, frameIndex);
    const input = {previous, next, reference, humanSeed: humanSeed.ref};
    const started = performance.now();
    const result = await tracker.track(input, new AbortController().signal);
    runtimes.push(performance.now() - started);
    if (result.status !== "available") throw new Error(`${seed}/${frameIndex}: ${result.reason}`);
    for (const point of result.frame.faces[0].points) {
      const initial = expectedById.get(point.semanticId);
      if (!initial) continue;
      const expected = {x: initial.x + frameIndex * DX_PER_FRAME, y: initial.y + frameIndex * DY_PER_FRAME};
      if (expected.x < 0 || expected.x >= WIDTH || expected.y < 0 || expected.y >= HEIGHT) continue;
      eligible++;
      if (!point.position) {
        if (frameIndex === 1) firstLoss++;
        else carriedLoss++;
        continue;
      }
      proposed++;
      const error = Math.hypot(point.position.x - expected.x, point.position.y - expected.y);
      errors.push(error);
      errorsBySlot.push({frame_index: frameIndex, semantic_id: point.semanticId, error_px: error});
      if (error <= 5) correctWithin5++;
      if (error > 5) grossErrors++;
    }
    reference = result.frame;
    previous = next;
  }
  const sorted = [...runtimes].sort((a, b) => a - b);
  const percentile = p => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
  return {seed, method: motionPriorEnabled ? "motion-prior-v1" : "M1", algorithm: tracker.algorithm,
    config_hash: tracker.configHash, effective_config: tracker.effectiveConfig, frame_count: FRAME_COUNT,
    eligible, proposed, lost: eligible - proposed, coverage: eligible ? proposed / eligible : null,
    mean_pixel_error: errors.length ? errors.reduce((sum, value) => sum + value, 0) / errors.length : null,
    p95_pixel_error: errors.length ? [...errors].sort((a, b) => a - b)[Math.ceil(errors.length * .95) - 1] : null,
    pck_at_5: eligible ? correctWithin5 / eligible : null, gross_errors_over_5px: grossErrors,
    first_loss: firstLoss, carried_loss: carriedLoss, runtime_median_ms: percentile(.5), runtime_p95_ms: percentile(.95),
    errors_by_slot: errorsBySlot};
}

const sourceSha = sourceHead();
const results = [];
for (const seed of SEEDS) {
  results.push(await runSequence(seed, false));
  results.push(await runSequence(seed, true));
}
const pairedComparisons = SEEDS.map(seed => {
  const baseline = results.find(result => result.seed === seed && result.method === "M1");
  const candidate = results.find(result => result.seed === seed && result.method === "motion-prior-v1");
  const candidateBySlot = new Map(candidate.errors_by_slot.map(row => [`${row.frame_index}:${row.semantic_id}`, row.error_px]));
  const commonErrors = baseline.errors_by_slot.flatMap(row => {
    const paired = candidateBySlot.get(`${row.frame_index}:${row.semantic_id}`);
    return paired === undefined ? [] : [{baseline_px: row.error_px, candidate_px: paired}];
  });
  const mean = key => commonErrors.length ? commonErrors.reduce((sum, row) => sum + row[key], 0) / commonErrors.length : null;
  return {seed, common_support_slots: commonErrors.length, baseline_common_mean_px: mean("baseline_px"),
    candidate_common_mean_px: mean("candidate_px")};
});
const report = {experiment_id: "Q3-MOTION-PRIOR-DEV-01", evidence_class: "synthetic-development",
  source_sha: sourceSha, seeds: SEEDS, frame_count: FRAME_COUNT, changed_factor: "robust motion prior for coarse-search center",
  baseline: "M1 with default effective config", results, paired_comparisons: pairedComparisons};
const serialized = `${JSON.stringify(report, null, 2)}\n`;
if (process.argv[2]) {
  try { await access(process.argv[2]); throw new Error(`Refusing to overwrite ${process.argv[2]}`); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  await writeFile(process.argv[2], serialized, {flag: "wx"});
}
console.log(serialized);
