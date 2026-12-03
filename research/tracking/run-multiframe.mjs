import {execFileSync} from "node:child_process";
import {readFile, writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {hashRgba, makeSyntheticHumanSeed, runOpenLoopSequence} from "./multiframe-runner.mjs";

const configBytes = await readFile(new URL("./multiframe-config-bp1-v2.json", import.meta.url));
const config = JSON.parse(configBytes.toString("utf8"));
const configHash = createHash("sha256").update(configBytes).digest("hex");
const implementationHash = createHash("sha256");
for (const name of ["multiframe-runner.mjs", "run-multiframe.mjs", "validation-fixtures.mjs"]) {
  implementationHash.update(name).update("\0");
  implementationHash.update(await readFile(new URL(`./${name}`, import.meta.url)));
  implementationHash.update("\0");
}
const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const positionalArgs = args.filter(argument => argument !== "--verbose");
if (positionalArgs.length > 3) {
  throw new Error("Usage: node run-multiframe.mjs [sequence] [seed] [output.json] [--verbose]");
}
const sequenceFilter = positionalArgs[0] ?? null;
const seedFilter = positionalArgs[1] ? Number(positionalArgs[1]) : null;
const outputPath = positionalArgs[2] ? resolve(positionalArgs[2]) : null;
const sequences = config.sequences.filter(sequence => !sequenceFilter || sequence.name === sequenceFilter);
const seeds = seedFilter === null ? config.seeds : config.seeds.filter(seed => seed === seedFilter);
if (sequenceFilter && sequences.length === 0) throw new RangeError(`Unknown multi-frame sequence: ${sequenceFilter}`);
if (seedFilter !== null && seeds.length === 0) throw new RangeError(`Unknown multi-frame seed: ${seedFilter}`);
const methods = [
  {name: "M0-copy", method: "M0"},
  {name: "M1-open-loop", method: "M1"},
  {name: "M2-open-loop", method: "M2"},
];

function summarize(errors) {
  if (!errors.length) return {count: 0, mean_px: null, median_px: null, max_px: null, p95_px: null};
  const sorted = [...errors].sort((a, b) => a - b);
  return {
    count: errors.length,
    mean_px: errors.reduce((sum, error) => sum + error, 0) / errors.length,
    median_px: sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]
      : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2,
    max_px: sorted[sorted.length - 1],
    p95_px: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)],
  };
}

function cumulativeScenario(sequence, frameIndex) {
  const perFrame = sequence.per_frame ?? {};
  const transform = {
    dx: (perFrame.dx ?? 0) * frameIndex,
    dy: (perFrame.dy ?? 0) * frameIndex,
    angle: (perFrame.angle ?? 0) * frameIndex,
    scale: (perFrame.scale ?? 1) ** frameIndex,
  };
  const deformation = sequence.deformation
    ? {
      ...sequence.deformation,
      amplitude: sequence.deformation.amplitude_per_frame.map(value => value * frameIndex),
    }
    : undefined;
  return [transform, deformation];
}

function cumulativeCase(sequence, frameIndex) {
  const [transform, deformation] = cumulativeScenario(sequence, frameIndex);
  return {
    name: `multiframe-bp1-${sequence.name}-${frameIndex}`,
    group: sequence.group,
    width: 512,
    height: 384,
    texture: "face-proxy",
    points: "face-proxy",
    transform,
    deformation,
  };
}

function frameError(frame, fixture) {
  const pointsById = new Map(frame.faces.flatMap(face =>
    face.points.map(point => [point.semanticId, point.position])));
  const errors = [];
  let predicted = 0;
  let grossErrors = 0;
  for (const id of fixture.eligible) {
    const position = pointsById.get(id);
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
        position.x < 0 || position.x >= fixture.metadata.width ||
        position.y < 0 || position.y >= fixture.metadata.height) {
      continue;
    }
    predicted++;
    const target = fixture.expected.find(point => point.semanticId === id).position;
    const error = Math.hypot(position.x - target.x, position.y - target.y);
    errors.push(error);
    if (error > config.gross_error_threshold_px) grossErrors++;
  }
  return {
    eligible: fixture.eligible.length,
    predicted,
    lost: fixture.eligible.length - predicted,
    coverage: fixture.eligible.length ? predicted / fixture.eligible.length : null,
    errors: summarize(errors),
    gross_localization_errors_over_5px: grossErrors,
    _errors: errors,
  };
}

const results = [];
const overview = new Map(methods.map(method => [method.name, {
  eligible: 0,
  predicted: 0,
  lost: 0,
  grossErrors: 0,
  errors: [],
  totalTrackingMs: 0,
  frameRuns: 0,
  endpointErrors: [],
}]));

for (const seed of seeds) {
  for (const sequence of sequences) {
    const sequenceId = `synthetic-multiframe-bp1-${sequence.name}-${seed}`;
    const fixtures = Array.from({length: config.frames_per_sequence}, (_, frameIndex) =>
      makeValidationPair(cumulativeCase(sequence, frameIndex), seed));
    const images = fixtures.map((fixture, frameIndex) => {
      const rgba = fixture.input.next.rgba;
      return {
        key: {sequenceId, frameIndex, revision: "bp1-research-frame"},
        sourceFrameIndex: frameIndex,
        imageId: `${sequenceId}:frame-${frameIndex}`,
        width: fixture.metadata.width,
        height: fixture.metadata.height,
        rgba,
        expectedRgbaSha256: hashRgba(rgba),
      };
    });
    const imageAt = frameIndex => images[frameIndex];
    const seedFrame = structuredClone(fixtures[0].input.seed);
    seedFrame.key = {...imageAt(0).key};
    const humanSeed = await makeSyntheticHumanSeed(seedFrame, 0);
    const methodResults = [];

    for (const method of methods) {
      const run = await runOpenLoopSequence({
        frameCount: config.frames_per_sequence,
        getFramePixels: async frameIndex => imageAt(frameIndex),
        humanSeed,
        reviewStatus: "synthetic_fixture",
        method: method.method,
        options: config.locked_lk,
        signal: new AbortController().signal,
      });
      const trajectory = run.predictions.map(prediction => {
        const fixture = fixtures[prediction.frame.key.frameIndex];
        const summary = frameError(prediction.frame, fixture);
        summary.frame_index = prediction.frame.key.frameIndex;
        summary.runtime_ms = prediction.runtimeMs;
        summary.diagnostics = prediction.diagnostics;
        summary.source_draft_key = prediction.sourceDraftKey;
        summary.source_frame_index = prediction.sourceFrameIndex;
        summary.image_id = prediction.imageId;
        return summary;
      });
      const eligible = trajectory.reduce((sum, frame) => sum + frame.eligible, 0);
      const predicted = trajectory.reduce((sum, frame) => sum + frame.predicted, 0);
      const lost = trajectory.reduce((sum, frame) => sum + frame.lost, 0);
      const grossErrors = trajectory.reduce((sum, frame) => sum + frame.gross_localization_errors_over_5px, 0);
      const allErrors = trajectory.flatMap(frame => frame._errors);
      const methodSummary = {
        name: method.name,
        algorithm_version: run.algorithmVersion,
        config_sha256: run.configHash,
        human_seed: run.lineage.humanSeed,
        tracked_pairs: trajectory.length,
        eligible_observations: eligible,
        predictions: predicted,
        lost,
        coverage: eligible ? predicted / eligible : null,
        gross_localization_errors_over_5px: grossErrors,
        endpoint_mean_error_px: trajectory.at(-1)?.errors.mean_px ?? null,
        endpoint_max_error_px: trajectory.at(-1)?.errors.max_px ?? null,
        frame_runtime_ms_mean: trajectory.reduce((sum, frame) => sum + frame.runtime_ms, 0) / trajectory.length,
        frame_runtime_ms_max: Math.max(...trajectory.map(frame => frame.runtime_ms)),
        point_error_summary: summarize(allErrors),
        frame_trajectory: trajectory.map(({_errors, ...frame}) => frame),
        frame_predictions: run.predictions.map(prediction => ({
          frame_key: prediction.frame.key,
          source_frame_key: prediction.sourceDraftKey,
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
      };
      methodResults.push(methodSummary);

      const aggregate = overview.get(method.name);
      aggregate.eligible += eligible;
      aggregate.predicted += predicted;
      aggregate.lost += lost;
      aggregate.grossErrors += grossErrors;
      aggregate.errors.push(...allErrors);
      aggregate.totalTrackingMs += trajectory.reduce((sum, frame) => sum + frame.runtime_ms, 0);
      aggregate.frameRuns += trajectory.length;
      if (Number.isFinite(methodSummary.endpoint_mean_error_px)) {
        aggregate.endpointErrors.push(methodSummary.endpoint_mean_error_px);
      }
    }

    results.push({
      sequence: sequence.name,
      group: sequence.group,
      seed,
      frames: config.frames_per_sequence,
      tracked_pairs_per_method: config.frames_per_sequence - 1,
      human_seed: {
        ref: humanSeed.ref,
        key: {...humanSeed.frame.key},
        profile: humanSeed.frame.profile,
        faces: humanSeed.frame.faces.map(face => ({
          face_id: face.faceId,
          points: face.points.map(point => ({
            semantic_id: point.semanticId,
            x: point.position?.x ?? null,
            y: point.position?.y ?? null,
            visibility: point.visibility,
            state: point.state,
          })),
        })),
      },
      methods: methodResults,
    });
  }
}

const aggregateByMethod = {};
for (const [name, aggregate] of overview) {
  aggregateByMethod[name] = {
    eligible_observations: aggregate.eligible,
    predictions: aggregate.predicted,
    lost: aggregate.lost,
    coverage: aggregate.eligible ? aggregate.predicted / aggregate.eligible : null,
    point_error_summary: summarize(aggregate.errors),
    gross_localization_errors_over_5px: aggregate.grossErrors,
    mean_frame_runtime_ms: aggregate.totalTrackingMs / aggregate.frameRuns,
    total_tracking_ms: aggregate.totalTrackingMs,
    endpoint_mean_error_across_sequences_px: summarize(aggregate.endpointErrors),
  };
}

const report = {
  evidence: "synthetic-only; open-loop drift simulation, not DMD or a human review workflow",
  research_only_input_note: "The runner consumes a confirmed synthetic HumanSeed and actual StepTracker drafts; pending_review, sequence gaps and SHA-256 mismatches fail closed. No target ground truth is passed to the tracker.",
  protocol: {
    fixture_version: config.fixture_version,
    config_sha256: configHash,
    implementation_sha256: implementationHash.digest("hex"),
    source_head: execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim(),
    seeds: config.seeds,
    selected_sequence_filter: sequenceFilter,
    selected_seed_filter: seedFilter,
    frames_per_sequence: config.frames_per_sequence,
    locked_lk: config.locked_lk,
    algorithms: config.algorithm_versions,
    gross_error_definition: `Euclidean error >${config.gross_error_threshold_px} px on eligible observations; study statistic only.`,
  },
  environment: {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0]?.model ?? "unknown",
  },
  aggregate_by_method: aggregateByMethod,
  sequences: results,
};
const output = JSON.stringify(report, null, 2);
if (outputPath) {
  await writeFile(outputPath, `${output}\n`, {flag: "wx"});
  console.log(JSON.stringify({
    outputPath,
    reportBytes: Buffer.byteLength(`${output}\n`),
    reportSha256: createHash("sha256").update(`${output}\n`).digest("hex"),
    sequenceCount: report.sequences.length,
    aggregates: report.aggregate_by_method,
  }));
} else {
  if (verbose) {
    console.log(output);
  } else {
    console.log(JSON.stringify({
      evidence: report.evidence,
      sourceHead: report.protocol.source_head,
      configSha256: report.protocol.config_sha256,
      sequenceCount: report.sequences.length,
      methods: Object.fromEntries(Object.entries(report.aggregate_by_method).map(([name, metrics]) => [name, {
        eligible: metrics.eligible_observations,
        predictions: metrics.predictions,
        lost: metrics.lost,
        coverage: metrics.coverage,
        grossErrorsOver5px: metrics.gross_localization_errors_over_5px,
        meanFrameRuntimeMs: metrics.mean_frame_runtime_ms,
      }])),
    }));
  }
}
