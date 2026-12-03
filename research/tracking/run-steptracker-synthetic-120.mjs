import {createHash} from "node:crypto";
import {cpus} from "node:os";
import {performance} from "node:perf_hooks";
import {join, resolve} from "node:path";
import {readFile, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {hashRgba, makeSyntheticHumanSeed, runOpenLoopSequence} from "./multiframe-runner.mjs";

const frameCount = 120;
const width = 256;
const height = 192;
const seed = 46046;
const stride = 1;
const sourceFrameStart = 3900;
const sequenceId = "synthetic-vf046-steptracker-120";
const options = Object.freeze({
  windowSize: 15,
  maxLevel: 2,
  maxIterations: 30,
  epsilon: 0.01,
  minEigenvalue: 0.00001,
  fbThreshold: 2,
  coarseSearchEnabled: false,
});
const methodSpecs = [
  {name: "M0", method: "M0"},
  {name: "M1", method: "M1"},
  {name: "M2", method: "M2"},
  {name: "M1-pyramid-reuse", method: "M1", pyramidReuseEnabled: true},
  {name: "M2-pyramid-reuse", method: "M2", pyramidReuseEnabled: true},
];

export function summarize(values) {
  if (!values.length) {
    return {count: 0, mean_px: null, median_px: null, p95_px: null, max_px: null};
  }
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: sorted.length,
    mean_px: values.reduce((sum, value) => sum + value, 0) / values.length,
    median_px: sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]
      : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2,
    p95_px: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)],
    max_px: sorted[sorted.length - 1],
  };
}

export function summarizeMilliseconds(values) {
  if (!values.length) {
    return {count: 0, mean_ms: null, median_ms: null, p95_ms: null, max_ms: null};
  }
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: sorted.length,
    mean_ms: values.reduce((sum, value) => sum + value, 0) / values.length,
    median_ms: sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]
      : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2,
    p95_ms: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)],
    max_ms: sorted[sorted.length - 1],
  };
}

export function scorePredictions(predictions, truthByFrame, thresholdPx = 5) {
  const frameCoverage = [];
  const errorsOnProposed = [];
  let totalSlots = 0;
  let eligible = 0;
  let eligibleProposed = 0;
  let proposed = 0;
  let lost = 0;
  let correctWithinThreshold = 0;
  let wrongOverThreshold = 0;
  let lostEligible = 0;
  let proposedOnUnobservable = 0;

  for (const prediction of predictions) {
    const frameIndex = prediction.frame.key.frameIndex;
    const truth = truthByFrame[frameIndex];
    if (!truth) throw new Error(`Missing synthetic scoring data for frame ${frameIndex}`);
    const expectedById = new Map(truth.expected.map(point => [point.semanticId, point.position]));
    const eligibleIds = new Set(truth.eligible);
    const unobservableIds = new Set(truth.unobservable);
    let frameEligible = 0;
    let frameProposed = 0;
    let frameCorrect = 0;
    let frameLost = 0;

    for (const face of prediction.frame.faces) {
      for (const point of face.points) {
        totalSlots++;
        const isEligible = eligibleIds.has(point.semanticId);
        const expected = expectedById.get(point.semanticId);
        if (isEligible) {
          eligible++;
          frameEligible++;
        }
        if (point.position === null) {
          lost++;
          if (isEligible) {
            lostEligible++;
            frameLost++;
          }
          continue;
        }

        proposed++;
        if (isEligible) {
          frameProposed++;
          eligibleProposed++;
        }
        if (unobservableIds.has(point.semanticId)) proposedOnUnobservable++;
        if (!expected) continue;

        const error = Math.hypot(
          point.position.x - expected.x,
          point.position.y - expected.y,
        );
        errorsOnProposed.push(error);
        if (isEligible) {
          if (error <= thresholdPx) {
            correctWithinThreshold++;
            frameCorrect++;
          } else {
            wrongOverThreshold++;
          }
        }
      }
    }

    frameCoverage.push({
      frame_index: frameIndex,
      eligible: frameEligible,
      proposed: frameProposed,
      lost: frameLost,
      correct_within_threshold: frameCorrect,
      coverage: frameEligible ? frameProposed / frameEligible : null,
      correct_per_eligible: frameEligible ? frameCorrect / frameEligible : null,
    });
  }

  return {
    total_slots: totalSlots,
    eligible,
    proposed,
    proposed_eligible: eligibleProposed,
    lost,
    correct_within_5px_per_eligible: {
      count: correctWithinThreshold,
      denominator: eligible,
      rate: eligible ? correctWithinThreshold / eligible : null,
    },
    wrong_over_5px_on_eligible_proposals: wrongOverThreshold,
    lost_eligible: lostEligible,
    proposed_on_unobservable: proposedOnUnobservable,
    coverage: eligible ? eligibleProposed / eligible : null,
    error_px_on_all_proposed_with_known_truth: summarize(errorsOnProposed),
    frame_coverage: frameCoverage,
  };
}

function makeFixture(frameIndex) {
  return makeValidationPair({
    name: `steptracker-120-${frameIndex}`,
    group: "synthetic-translation",
    width,
    height,
    texture: "face-proxy",
    points: "face-proxy",
    transform: {dx: frameIndex * 0.2, dy: frameIndex * 0.1},
  }, seed);
}

async function main() {
  const args = process.argv.slice(2);
  const fullOutput = args.includes("--full");
  const positionalArgs = args.filter(argument => argument !== "--full");
  if (positionalArgs.length > 1) {
    throw new Error("Usage: node run-steptracker-synthetic-120.mjs [output.json] [--full]");
  }
  const firstFixture = makeFixture(0);
  const seedFrame = structuredClone(firstFixture.input.seed);
  seedFrame.key = {
    sequenceId,
    frameIndex: 0,
    revision: "synthetic-bp1-v1",
  };
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, sourceFrameStart);
  const truthByFrame = Array(frameCount);
  const pixelHashByFrame = Array(frameCount);
  const methodResults = [];

  for (const spec of methodSpecs) {
    const memoryBefore = process.memoryUsage().arrayBuffers;
    let peakArrayBuffers = memoryBefore;
    let fixtureBuildMs = 0;
    const pyramidReuseStats = {cacheHits: 0, cacheMisses: 0, contentHashMs: 0};
    const started = performance.now();
    const run = await runOpenLoopSequence({
      frameCount,
      getFramePixels: async frameIndex => {
        const fixtureStarted = performance.now();
        const fixture = makeFixture(frameIndex);
        fixtureBuildMs += performance.now() - fixtureStarted;
        const rgba = fixture.input.next.rgba;
        const pixelHash = hashRgba(rgba);
        if (pixelHashByFrame[frameIndex] && pixelHashByFrame[frameIndex] !== pixelHash) {
          throw new Error(`Pixels changed between methods at frame ${frameIndex}`);
        }
        pixelHashByFrame[frameIndex] = pixelHash;

        const truth = {
          expected: fixture.expected,
          eligible: fixture.eligible,
          unobservable: fixture.unobservable,
        };
        const previousTruth = truthByFrame[frameIndex];
        if (previousTruth && JSON.stringify(previousTruth) !== JSON.stringify(truth)) {
          throw new Error(`Synthetic scoring targets changed between methods at frame ${frameIndex}`);
        }
        truthByFrame[frameIndex] = truth;
        peakArrayBuffers = Math.max(peakArrayBuffers, process.memoryUsage().arrayBuffers);
        return {
          key: {sequenceId, frameIndex, revision: "synthetic-bp1-v1"},
          sourceFrameIndex: sourceFrameStart + frameIndex * stride,
          imageId: `${sequenceId}:frame-${frameIndex}`,
          width,
          height,
          rgba,
          expectedRgbaSha256: pixelHash,
        };
      },
      humanSeed,
      reviewStatus: "synthetic_fixture",
      method: spec.method,
      options: {
        ...options,
        pyramidReuseEnabled: spec.pyramidReuseEnabled ?? false,
        pyramidReuseStats,
      },
    });
    const wallMs = performance.now() - started;
    const scored = scorePredictions(run.predictions, truthByFrame);
    const runtimeValues = run.predictions.map(prediction => prediction.runtimeMs);
    methodResults.push({
      name: spec.name,
      algorithm: run.algorithmVersion,
      config_hash: run.configHash,
      metrics: scored,
      timing_ms: {
        tracker_step: summarizeMilliseconds(runtimeValues),
        sequence_wall: wallMs,
        fixture_generation_total: fixtureBuildMs,
      },
      memory: {
        node_array_buffers_before: memoryBefore,
        node_array_buffers_peak_sampled: Math.max(peakArrayBuffers, run.sampledPeakArrayBuffers),
        bounded_cached_rgba_bytes: run.peakCachedRgbaBytes,
      },
      pyramid_reuse: {
        enabled: spec.pyramidReuseEnabled ?? false,
        cache_hits: pyramidReuseStats.cacheHits,
        cache_misses: pyramidReuseStats.cacheMisses,
        content_hash_ms: pyramidReuseStats.contentHashMs,
      },
      human_seed: run.lineage.humanSeed,
      predictions: run.predictions.map(prediction => ({
        frame_key: prediction.frame.key,
        source_draft_key: prediction.sourceDraftKey,
        source_frame_index: prediction.sourceFrameIndex,
        image_id: prediction.imageId,
        runtime_ms: prediction.runtimeMs,
        lineage: prediction.lineage,
        points: prediction.frame.faces.flatMap(face => face.points.map(point => ({
          face_id: face.faceId,
          semantic_id: point.semanticId,
          x: point.position?.x ?? null,
          y: point.position?.y ?? null,
          visibility: point.visibility,
          state: point.state,
        }))),
        original_prediction: prediction.originalPrediction.faces.flatMap(face => face.points.map(point => ({
          face_id: face.faceId,
          semantic_id: point.semanticId,
          x: point.position?.x ?? null,
          y: point.position?.y ?? null,
        }))),
        loss_reasons: prediction.diagnostics,
      })),
    });
  }

  const outputPath = resolve(positionalArgs[0] ?? join(
    tmpdir(),
    `vf046-steptracker-synthetic-120-${process.pid}.json`,
  ));
  const implementationHash = createHash("sha256");
  for (const name of [
    "run-steptracker-synthetic-120.mjs",
    "multiframe-runner.mjs",
    "validation-fixtures.mjs",
    "../../packages/qc-core/src/tracking/image.ts",
    "../../packages/qc-core/src/tracking/pairwise.ts",
  ]) {
    implementationHash.update(name).update("\0");
    implementationHash.update(await readFile(new URL(`./${name}`, import.meta.url)));
    implementationHash.update("\0");
  }
  const report = {
    evidence: "synthetic-only; offline StepTracker lineage regression, not DMD or reviewed human annotations",
    protocol: {
      frames: frameCount,
      tracked_steps: frameCount - 1,
      target_frames: [1, frameCount - 1],
      image_size: [width, height],
      seed,
      stride,
      source_frame_start: sourceFrameStart,
      texture: "face-proxy",
      point_layout: "VF50-BP1 synthetic face proxy",
      methods: methodSpecs.map(spec => spec.name),
      options,
      threshold_px: 5,
      target_ground_truth_access: "scorer only; never passed to tracker",
      seed_status: "synthetic fixture; no human approval",
      fixture_pixel_sha256: pixelHashByFrame,
      implementation_sha256: implementationHash.digest("hex"),
      source_head: execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim(),
    },
    environment: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      cpu: cpus()[0]?.model ?? "unknown",
      array_buffers_gc_available: typeof global.gc === "function",
    },
    methods: methodResults,
  };
  const compactReport = {
    evidence: report.evidence,
    report_format: "vf046-steptracker-summary-v1",
    protocol: report.protocol,
    environment: report.environment,
    methods: report.methods.map(method => ({
      name: method.name,
      algorithm: method.algorithm,
      config_hash: method.config_hash,
      metrics: method.metrics,
      timing_ms: method.timing_ms,
      memory: method.memory,
      pyramid_reuse: method.pyramid_reuse,
      human_seed: method.human_seed,
      frame_lineage: method.predictions.map(prediction => ({
        frame_key: prediction.frame_key,
        source_draft_key: prediction.source_draft_key,
        source_frame_index: prediction.source_frame_index,
        image_id: prediction.image_id,
        runtime_ms: prediction.runtime_ms,
        lineage: prediction.lineage,
      })),
    })),
  };
  const outputReport = fullOutput ? report : compactReport;
  const outputBytes = `${JSON.stringify(outputReport, null, 2)}\n`;
  await writeFile(outputPath, outputBytes, {flag: "wx"});
  console.log(JSON.stringify({
    outputPath,
    reportFormat: fullOutput ? "full-predictions-v1" : compactReport.report_format,
    reportBytes: Buffer.byteLength(outputBytes),
    reportSha256: createHash("sha256").update(outputBytes).digest("hex"),
    frames: frameCount,
    trackedSteps: frameCount - 1,
    methods: methodResults.map(result => ({
      method: result.name,
      correctWithin5Px: result.metrics.correct_within_5px_per_eligible,
      eligible: result.metrics.eligible,
      proposed: result.metrics.proposed,
      lost: result.metrics.lost,
      wrongOver5Px: result.metrics.wrong_over_5px_on_eligible_proposals,
    })),
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
