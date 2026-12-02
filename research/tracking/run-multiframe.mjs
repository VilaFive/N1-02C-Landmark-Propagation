import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {cpus} from "node:os";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {
  createCopyTracker,
  createForwardBackwardTracker,
  createLucasKanadeTracker,
} from "../../dist/packages/qc-core/src/tracking/index.js";
import {makeValidationPair} from "./validation-fixtures.mjs";

const configBytes = await readFile(new URL("./multiframe-config.json", import.meta.url));
const config = JSON.parse(configBytes.toString("utf8"));
const configHash = createHash("sha256").update(configBytes).digest("hex");
const sequenceFilter = process.argv[2] ?? null;
const seedFilter = process.argv[3] ? Number(process.argv[3]) : null;
const sequences = config.sequences.filter(sequence => !sequenceFilter || sequence.name === sequenceFilter);
const seeds = seedFilter === null ? config.seeds : config.seeds.filter(seed => seed === seedFilter);
if (sequenceFilter && sequences.length === 0) throw new RangeError(`Unknown multi-frame sequence: ${sequenceFilter}`);
if (seedFilter !== null && seeds.length === 0) throw new RangeError(`Unknown multi-frame seed: ${seedFilter}`);
const methods = [
  {name: "M0-copy", tracker: createCopyTracker()},
  {name: "M1-current", tracker: createLucasKanadeTracker(config.locked_lk)},
  {name: "M2-current", tracker: createForwardBackwardTracker(config.locked_lk)},
];

function summarize(errors) {
  if (!errors.length) return {count: 0, mean_px: null, median_px: null, max_px: null, p95_px: null};
  const sorted = [...errors].sort((a, b) => a - b);
  return {
    count: sorted.length,
    mean_px: sorted.reduce((sum, error) => sum + error, 0) / sorted.length,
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
    name: `multiframe-${sequence.name}-${frameIndex}`,
    group: sequence.group,
    width: 512,
    height: 384,
    transform,
    deformation,
  };
}

function sourceFrameFromPrediction(frame, frameIndex, sequenceId) {
  return {
    ...frame,
    key: {sequenceId, frameIndex, revision: `research-frame-${frameIndex}`},
    source: "mock",
    algorithm: "synthetic-open-loop-reference",
    faces: frame.faces.map(face => ({
      ...face,
      points: face.points.map(point => ({
        ...point,
        state: "seed",
      })),
    })),
  };
}

function frameError(frame, expected) {
  const pointsById = new Map(frame.faces.flatMap(face => face.points.map(point => [point.semanticId, point.position])));
  const errors = [];
  let predicted = 0;
  let grossErrors = 0;
  for (const id of expected.eligible) {
    const position = pointsById.get(id);
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
        position.x < 0 || position.x >= expected.width || position.y < 0 || position.y >= expected.height) {
      continue;
    }
    predicted++;
    const target = expected.points.get(id);
    const error = Math.hypot(position.x - target.x, position.y - target.y);
    errors.push(error);
    if (error > 5) grossErrors++;
  }
  return {
    eligible: expected.eligible.length,
    predicted,
    lost: expected.eligible.length - predicted,
    coverage: expected.eligible.length ? predicted / expected.eligible.length : null,
    errors: summarize(errors),
    gross_localization_errors_over_5px: grossErrors,
    _errors: errors,
  };
}

function pointMap(points) {
  return new Map(points.filter(point => point.position !== null).map(point => [point.semanticId, point.position]));
}

const results = [];
const overview = new Map(methods.map(method => [method.name, {
  eligible: 0,
  predicted: 0,
  lost: 0,
  gross_errors: 0,
  errors: [],
  total_tracking_ms: 0,
  frame_runs: 0,
  endpoint_errors: [],
}]));

for (const seed of seeds) {
  for (const sequence of sequences) {
    const sequenceId = `synthetic-multiframe-${sequence.name}-${seed}`;
    const fixtures = [];
    for (let frameIndex = 0; frameIndex < config.frames_per_sequence; frameIndex++) {
      const fixture = makeValidationPair(cumulativeCase(sequence, frameIndex), seed);
      fixtures.push(fixture);
    }

    const trajectoryByMethod = new Map(methods.map(method => [method.name, []]));
    for (const method of methods) {
      let previousFrame = fixtures[0].input.seed;
      for (let frameIndex = 1; frameIndex < config.frames_per_sequence; frameIndex++) {
        const previousFixture = fixtures[frameIndex - 1];
        const targetFixture = fixtures[frameIndex];
        const previousKey = {sequenceId, frameIndex: frameIndex - 1, revision: `research-frame-${frameIndex - 1}`};
        const nextKey = {sequenceId, frameIndex, revision: `research-frame-${frameIndex}`};
        const source = sourceFrameFromPrediction(previousFrame, frameIndex - 1, sequenceId);
        const input = {
          previous: {
            key: previousKey,
            width: previousFixture.metadata.width,
            height: previousFixture.metadata.height,
            rgba: previousFixture.input.next.rgba,
          },
          next: {
            key: nextKey,
            width: targetFixture.metadata.width,
            height: targetFixture.metadata.height,
            rgba: targetFixture.input.next.rgba,
          },
          seed: source,
        };
        const started = performance.now();
        const tracked = await method.tracker.track(input, new AbortController().signal);
        const durationMs = performance.now() - started;
        if (tracked.status !== "available") {
          throw new Error(`${sequence.name}/seed=${seed}/frame=${frameIndex}/${method.name}: ${tracked.reason}`);
        }
        previousFrame = tracked.frame;
        const expected = {
          eligible: targetFixture.eligible,
          width: targetFixture.metadata.width,
          height: targetFixture.metadata.height,
          points: pointMap(targetFixture.expected),
        };
        const summary = frameError(tracked.frame, expected);
        summary.frame_index = frameIndex;
        summary.runtime_ms = durationMs;
        trajectoryByMethod.get(method.name).push(summary);
        const aggregate = overview.get(method.name);
        aggregate.eligible += summary.eligible;
        aggregate.predicted += summary.predicted;
        aggregate.lost += summary.lost;
        aggregate.gross_errors += summary.gross_localization_errors_over_5px;
        aggregate.errors.push(...targetFixture.eligible.map(id => {
          const position = tracked.frame.faces.flatMap(face => face.points).find(point => point.semanticId === id)?.position;
          if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
              position.x < 0 || position.x >= expected.width || position.y < 0 || position.y >= expected.height) {
            return null;
          }
          const target = expected.points.get(id);
          return Math.hypot(position.x - target.x, position.y - target.y);
        }).filter(error => error !== null));
        aggregate.total_tracking_ms += durationMs;
        aggregate.frame_runs++;
      }
    }

    results.push({
      sequence: sequence.name,
      group: sequence.group,
      seed,
      frames: config.frames_per_sequence,
      tracked_pairs_per_method: config.frames_per_sequence - 1,
      methods: methods.map(method => {
        const trajectory = trajectoryByMethod.get(method.name);
        const errors = trajectory.flatMap(frame => frame.errors.count
          ? [{frame: frame.frame_index, mean_px: frame.errors.mean_px, max_px: frame.errors.max_px}]
          : []);
        const eligible = trajectory.reduce((sum, frame) => sum + frame.eligible, 0);
        const predicted = trajectory.reduce((sum, frame) => sum + frame.predicted, 0);
        const lost = trajectory.reduce((sum, frame) => sum + frame.lost, 0);
        const gross = trajectory.reduce((sum, frame) => sum + frame.gross_localization_errors_over_5px, 0);
        const allErrors = trajectory.flatMap(frame => frame._errors ?? []);
        return {
          name: method.name,
          eligible_observations: eligible,
          predictions: predicted,
          lost: lost,
          coverage: eligible ? predicted / eligible : null,
          gross_localization_errors_over_5px: gross,
          frame_mean_error_trajectory_px: errors,
          endpoint_mean_error_px: trajectory.at(-1)?.errors.mean_px ?? null,
          endpoint_max_error_px: trajectory.at(-1)?.errors.max_px ?? null,
          frame_runtime_ms_mean: trajectory.reduce((sum, frame) => sum + frame.runtime_ms, 0) / trajectory.length,
          frame_runtime_ms_max: Math.max(...trajectory.map(frame => frame.runtime_ms)),
          point_error_summary: summarize(allErrors),
          _trajectory: trajectory,
        };
      }),
    });
  }
}

for (const result of results) {
  for (const method of result.methods) {
    const aggregate = overview.get(method.name);
    if (Number.isFinite(method.endpoint_mean_error_px)) aggregate.endpoint_errors.push(method.endpoint_mean_error_px);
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
    gross_localization_errors_over_5px: aggregate.gross_errors,
    mean_frame_runtime_ms: aggregate.total_tracking_ms / aggregate.frame_runs,
    total_tracking_ms: aggregate.total_tracking_ms,
    endpoint_mean_error_across_sequences_px: summarize(aggregate.endpoint_errors),
  };
}

const head = execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim();
console.log(JSON.stringify({
  evidence: "synthetic-only; open-loop drift simulation, not DMD or a human review workflow",
  research_only_input_note: "For each synthetic pair, the prior draft is represented as a source frame in the required pairwise API shape; the harness changes its state to seed only to exercise the strict validator. This does not claim that intermediate predictions were human reviewed or satisfy product apply/reseed permissions.",
  protocol: {
    config_sha256: configHash,
    source_head: head,
    seeds: config.seeds,
    selected_sequence_filter: sequenceFilter,
    selected_seed_filter: seedFilter,
    frames_per_sequence: config.frames_per_sequence,
    locked_lk: config.locked_lk,
    algorithms: {M0: "copy-baseline-v1", M1: "lucas-kanade-pyramidal-v2", M2: "lucas-kanade-pyramidal-fb-v2"},
    gross_error_definition: "Euclidean error >5 px on eligible observations; study statistic only.",
  },
  environment: {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0]?.model ?? "unknown",
  },
  aggregate_by_method: aggregateByMethod,
  sequences: results.map(result => ({
    ...result,
    methods: result.methods.map(method => {
      const {_trajectory, ...summary} = method;
      return {...summary, frame_trajectory: _trajectory.map(({_errors, ...frame}) => frame)};
    }),
  })),
}, null, 2));
