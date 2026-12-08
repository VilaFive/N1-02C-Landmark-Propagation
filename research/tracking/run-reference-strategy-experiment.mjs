import {execFileSync} from "node:child_process";
import {access, writeFile} from "node:fs/promises";
import {performance} from "node:perf_hooks";
import {createStepTracker, trackReferencePairForResearch} from "../../dist/packages/qc-core/src/tracking/index.js";
import {hashRgba} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {transformTexture} from "./synthetic-fixtures.mjs";

const SEEDS = [46401, 46407];
const FRAME_COUNT = 60;
const WIDTH = 256;
const HEIGHT = 192;
const DX = 1;
const DY = 0.35;
const SWITCH_POLICY = Object.freeze({minimumAnchorAge: 8, minimumCoverage: 0.8, maximumMedianFbError: 0.75});
const CONFIG = Object.freeze({windowSize: 21, maxLevel: 3, maxIterations: 30, epsilon: 0.01,
  minEigenvalue: 1e-5, fbThreshold: 2, coarseSearchEnabled: true, coarseSearchRadius: 4,
  coarseSearchMinMargin: 1e-5, pyramidReuseEnabled: false});

function sourceHead() { return execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim(); }
function makePixels(base, sequenceId, frameIndex) {
  const rgba = transformTexture(base, WIDTH, HEIGHT, {dx: frameIndex * DX, dy: frameIndex * DY});
  const revision = frameIndex === 0 ? "reference-seed-v1" : `reference-frame-${frameIndex}`;
  return {key: {sequenceId, frameIndex, revision}, sourceFrameIndex: frameIndex,
    imageId: `${sequenceId}:image-${frameIndex}`, width: WIDTH, height: HEIGHT, rgba,
    expectedRgbaSha256: hashRgba(rgba)};
}
function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
}
function filteredReference(frame, lostIds) {
  if (!lostIds.size) return frame;
  return {...frame, faces: frame.faces.map(face => ({...face, points: face.points.map(point =>
    lostIds.has(`${face.faceId}:${point.semanticId}`)
      ? {...point, position: null, visibility: "unknown", state: "lost"}
      : point)}))};
}

async function runSequence(seed, strategy) {
  const fixture = makeValidationPair({name: `reference-strategy-${seed}`, width: WIDTH, height: HEIGHT,
    texture: "random", transform: {dx: 0, dy: 0}}, seed);
  const sequenceId = `synthetic-reference-${seed}`;
  const seedFrame = {...fixture.input.seed, key: {sequenceId, frameIndex: 0, revision: "reference-seed-v1"}};
  const configIdentity = await createStepTracker("m2", CONFIG);
  const basePixels = fixture.input.previous.rgba;
  const seedPixels = makePixels(basePixels, sequenceId, 0);
  let previousPixels = seedPixels;
  let previousDraft = seedFrame;
  let anchorPixels = seedPixels;
  let anchorFrame = seedFrame;
  let anchorFrameIndex = 0;
  const lostIds = new Set();
  const expectedById = new Map(seedFrame.faces[0].points.map(point => [point.semanticId, point.position]));
  const errors = [];
  const errorsBySlot = [];
  const perFrame = [];
  const runtimes = [];
  let eligibleTotal = 0;
  let proposedTotal = 0;
  let pckTotal = 0;
  let grossErrors = 0;
  let firstLosses = 0;
  let carriedLosses = 0;
  let switches = 0;
  let maxAnchorAge = 0;
  let finalFrame = seedFrame;
  for (let frameIndex = 1; frameIndex < FRAME_COUNT; frameIndex++) {
    const nextPixels = makePixels(basePixels, sequenceId, frameIndex);
    let result;
    let diagnostics = [];
    const started = performance.now();
    const reference = strategy === "consecutive" ? filteredReference(previousDraft, lostIds)
      : strategy === "fixed-seed" ? filteredReference(seedFrame, lostIds) : filteredReference(anchorFrame, lostIds);
    const referencePixels = strategy === "consecutive" ? previousPixels
      : strategy === "fixed-seed" ? seedPixels : anchorPixels;
    const trackingRun = await trackReferencePairForResearch({previous: referencePixels, next: nextPixels, seed: reference},
      new AbortController().signal, "m2", CONFIG);
    if (trackingRun.result.status === "available") {
      result = trackingRun.result;
      diagnostics = trackingRun.diagnostics;
    } else result = trackingRun.result;
    runtimes.push(performance.now() - started);
    if (result.status !== "available") throw new Error(`${seed}/${strategy}/${frameIndex}: ${result.reason}`);
    const newlyLostThisStep = new Set();
    const normalized = {...result.frame, faces: result.frame.faces.map(face => ({...face, points: face.points.map(point => {
      const key = `${face.faceId}:${point.semanticId}`;
      const position = point.position;
      if (lostIds.has(key) || (position && (position.x < 0 || position.x >= WIDTH || position.y < 0 || position.y >= HEIGHT))) {
        if (!lostIds.has(key)) {
          lostIds.add(key);
          newlyLostThisStep.add(key);
        }
        return {...point, position: null, visibility: "unknown", state: "lost"};
      }
      if (!position) {
        lostIds.add(key);
        newlyLostThisStep.add(key);
      }
      return point;
    })}))};
    let eligibleFrame = 0;
    let proposedFrame = 0;
    let correctFrame = 0;
    const frameErrors = [];
    for (const point of normalized.faces[0].points) {
      const start = expectedById.get(point.semanticId);
      if (!start) continue;
      const truth = {x: start.x + frameIndex * DX, y: start.y + frameIndex * DY};
      if (truth.x < 0 || truth.x >= WIDTH || truth.y < 0 || truth.y >= HEIGHT) continue;
      eligibleTotal++;
      eligibleFrame++;
      if (!point.position) {
        const key = `${normalized.faces[0].faceId}:${point.semanticId}`;
        if (newlyLostThisStep.has(key)) firstLosses++;
        else carriedLosses++;
        continue;
      }
      proposedTotal++;
      proposedFrame++;
      const error = Math.hypot(point.position.x - truth.x, point.position.y - truth.y);
      errors.push(error);
      errorsBySlot.push({frame_index: frameIndex, semantic_id: point.semanticId, error_px: error});
      frameErrors.push(error);
      if (error <= 5) { pckTotal++; correctFrame++; }
      if (error > 5) grossErrors++;
    }
    const age = strategy === "consecutive" ? 1 : frameIndex - anchorFrameIndex;
    maxAnchorAge = Math.max(maxAnchorAge, age);
    perFrame.push({frame_index: frameIndex, eligible: eligibleFrame, proposed: proposedFrame,
      coverage: eligibleFrame ? proposedFrame / eligibleFrame : null,
      mean_error_px: frameErrors.length ? frameErrors.reduce((sum, value) => sum + value, 0) / frameErrors.length : null,
      p95_error_px: percentile(frameErrors, 0.95),
      median_fb_error_px: median(diagnostics.map(item => item.fbError).filter(Number.isFinite))});
    finalFrame = normalized;
    if (strategy === "adaptive-keyframe" && age >= SWITCH_POLICY.minimumAnchorAge && eligibleFrame &&
        proposedFrame / eligibleFrame >= SWITCH_POLICY.minimumCoverage &&
        perFrame.at(-1).median_fb_error_px !== null &&
        perFrame.at(-1).median_fb_error_px <= SWITCH_POLICY.maximumMedianFbError) {
      anchorFrame = normalized;
      anchorPixels = nextPixels;
      anchorFrameIndex = frameIndex;
      switches++;
    }
    previousDraft = normalized;
    previousPixels = nextPixels;
    if (strategy === "consecutive") { anchorFrame = normalized; anchorPixels = nextPixels; anchorFrameIndex = frameIndex; }
  }
  const finalRow = perFrame.at(-1);
  const finalErrorsById = {};
  for (const point of finalFrame.faces[0].points) {
    const start = expectedById.get(point.semanticId);
    if (!start || !point.position) continue;
    const truth = {x: start.x + (FRAME_COUNT - 1) * DX, y: start.y + (FRAME_COUNT - 1) * DY};
    if (truth.x < 0 || truth.x >= WIDTH || truth.y < 0 || truth.y >= HEIGHT) continue;
    finalErrorsById[point.semanticId] = Math.hypot(point.position.x - truth.x, point.position.y - truth.y);
  }
  return {seed, strategy, algorithm: strategy === "consecutive" ? "lucas-kanade-pyramidal-fb-v2" : "lucas-kanade-reference-research-v1",
    config_hash: configIdentity.configHash,
    effective_config: CONFIG, frame_count: FRAME_COUNT, eligible: eligibleTotal, proposed: proposedTotal,
    coverage: eligibleTotal ? proposedTotal / eligibleTotal : null,
    mean_pixel_error_on_proposed: errors.length ? errors.reduce((sum, value) => sum + value, 0) / errors.length : null,
    p95_pixel_error: percentile(errors, 0.95), pck_at_5: eligibleTotal ? pckTotal / eligibleTotal : null,
    gross_errors_over_5px: grossErrors, first_loss: firstLosses, carried_loss: carriedLosses,
    final_frame_mean_error_px: finalRow.mean_error_px, final_frame_coverage: finalRow.coverage,
    final_frame_errors_by_id: finalErrorsById,
    anchor_switches: switches, maximum_anchor_age_frames: maxAnchorAge,
    runtime_median_ms: median(runtimes), runtime_p95_ms: percentile(runtimes, 0.95),
    per_frame: perFrame, errors_by_slot: errorsBySlot};
}

const results = [];
for (const seed of SEEDS) for (const strategy of ["consecutive", "fixed-seed", "adaptive-keyframe"]) {
  results.push(await runSequence(seed, strategy));
}
const paired = SEEDS.map(seed => {
  const baseline = results.find(row => row.seed === seed && row.strategy === "consecutive");
  const fixed = results.find(row => row.seed === seed && row.strategy === "fixed-seed");
  const adaptive = results.find(row => row.seed === seed && row.strategy === "adaptive-keyframe");
  const commonIds = Object.keys(baseline.final_frame_errors_by_id).filter(id =>
    Object.hasOwn(adaptive.final_frame_errors_by_id, id));
  const meanOnCommon = (result, ids) => ids.length
    ? ids.reduce((sum, id) => sum + result.final_frame_errors_by_id[id], 0) / ids.length : null;
  const adaptiveErrors = new Map(adaptive.errors_by_slot.map(row => [`${row.frame_index}:${row.semantic_id}`, row.error_px]));
  const baselineErrors = new Map(baseline.errors_by_slot.map(row => [`${row.frame_index}:${row.semantic_id}`, row.error_px]));
  const temporalCommon = [...baselineErrors.keys()].filter(key => adaptiveErrors.has(key));
  const temporalBaselineMean = temporalCommon.length
    ? temporalCommon.reduce((sum, key) => sum + baselineErrors.get(key), 0) / temporalCommon.length : null;
  const temporalAdaptiveMean = temporalCommon.length
    ? temporalCommon.reduce((sum, key) => sum + adaptiveErrors.get(key), 0) / temporalCommon.length : null;
  return {seed, common_support_ids: commonIds.length,
    consecutive_final_common_error_px: meanOnCommon(baseline, commonIds),
    adaptive_final_common_error_px: meanOnCommon(adaptive, commonIds),
    temporal_common_support_slots: temporalCommon.length,
    consecutive_temporal_common_mean_px: temporalBaselineMean,
    adaptive_temporal_common_mean_px: temporalAdaptiveMean,
    fixed_final_error_px: fixed.final_frame_mean_error_px,
    consecutive_coverage: baseline.coverage, fixed_coverage: fixed.coverage, adaptive_coverage: adaptive.coverage};
});
const adaptiveCandidateEligible = paired.every(row => row.common_support_ids > 0 &&
  row.adaptive_final_common_error_px <= row.consecutive_final_common_error_px * 0.9 &&
  row.adaptive_coverage >= row.consecutive_coverage - 0.01 &&
  results.find(item => item.seed === row.seed && item.strategy === "adaptive-keyframe").gross_errors_over_5px <=
    results.find(item => item.seed === row.seed && item.strategy === "consecutive").gross_errors_over_5px &&
  results.find(item => item.seed === row.seed && item.strategy === "adaptive-keyframe").runtime_median_ms <=
    results.find(item => item.seed === row.seed && item.strategy === "consecutive").runtime_median_ms * 1.25);
const report = {experiment_id: "Q5-REFERENCE-DEV-01", evidence_class: "synthetic-development",
  source_sha: sourceHead(), seeds: SEEDS, frame_count: FRAME_COUNT, motion_per_frame_px: [DX, DY],
  adaptive_policy: SWITCH_POLICY, effective_config: CONFIG, results, paired,
  adaptive_candidate_eligible_on_dev: adaptiveCandidateEligible};
const serialized = `${JSON.stringify(report, null, 2)}\n`;
if (process.argv[2]) {
  try { await access(process.argv[2]); throw new Error(`Refusing to overwrite ${process.argv[2]}`); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  await writeFile(process.argv[2], serialized, {flag: "wx"});
}
console.log(JSON.stringify({experiment_id: report.experiment_id, source_sha: report.source_sha,
  paired, adaptive_candidate_eligible_on_dev: adaptiveCandidateEligible,
  results: results.map(({seed, strategy, coverage, mean_pixel_error_on_proposed, final_frame_mean_error_px,
    final_frame_coverage, pck_at_5, gross_errors_over_5px, first_loss, carried_loss, anchor_switches,
    maximum_anchor_age_frames, runtime_median_ms, runtime_p95_ms}) =>
    ({seed, strategy, coverage, mean_pixel_error_on_proposed, final_frame_mean_error_px, final_frame_coverage,
      pck_at_5, gross_errors_over_5px, first_loss, carried_loss, anchor_switches,
      maximum_anchor_age_frames, runtime_median_ms, runtime_p95_ms}))}, null, 2));
