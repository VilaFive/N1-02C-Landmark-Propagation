import {execFileSync} from "node:child_process";
import {readFile, writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {resolve} from "node:path";
import {
  createStepTracker,
  createForwardBackwardTracker,
  createLucasKanadeTracker,
  forwardBackwardError,
  passesForwardBackwardCheck,
} from "../../dist/packages/qc-core/src/tracking/index.js";
import {
  buildPyramid,
  estimateCoarseDisplacement,
  rgbaToGray,
  trackPointLK,
} from "../../dist/packages/qc-core/src/tracking/image.js";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {hashRgba, makeSyntheticHumanSeed, runOpenLoopSequence} from "./multiframe-runner.mjs";

const config = JSON.parse(await readFile(new URL("./validation-config.json", import.meta.url), "utf8"));
const scenarioNames = ["motion-translation-diagonal", "geometry-1280x720"];
const warmups = 2;
const measuredRuns = 6;

function quantile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

function summarize(values) {
  if (!values.length) return {count: 0, median_ms: null, p95_ms: null, max_ms: null};
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    count: values.length,
    median_ms: sorted.length % 2
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2,
    p95_ms: quantile(sorted, 0.95),
    max_ms: sorted.at(-1),
  };
}

function summarizeBytes(values) {
  if (!values.length) return {count: 0, median_bytes: null, p95_bytes: null, max_bytes: null};
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    count: values.length,
    median_bytes: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    p95_bytes: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)],
    max_bytes: sorted.at(-1),
  };
}

async function profileStages(fixture, method) {
  const options = {...config.locked_lk};
  const controller = new AbortController();
  const stageTimes = {};
  const scheduler = {};
  let activeStage = null;
  let sampledPeakArrayBuffers = process.memoryUsage().arrayBuffers;
  const sampleMemory = () => {
    sampledPeakArrayBuffers = Math.max(sampledPeakArrayBuffers, process.memoryUsage().arrayBuffers);
  };
  const onSchedulerYield = waitMs => {
    const item = scheduler[activeStage] ?? {yield_count: 0, wait_ms: 0};
    item.yield_count++;
    item.wait_ms += waitMs;
    scheduler[activeStage] = item;
    sampleMemory();
  };
  const timed = async (name, action) => {
    activeStage = name;
    const started = performance.now();
    const value = await action();
    stageTimes[name] = (stageTimes[name] ?? 0) + performance.now() - started;
    sampleMemory();
    activeStage = null;
    return value;
  };

  const previousGray = await timed("rgba_to_gray", async () =>
    rgbaToGray(fixture.input.previous.rgba, fixture.metadata.width, fixture.metadata.height, controller.signal, onSchedulerYield));
  const nextGray = await timed("rgba_to_gray", async () =>
    rgbaToGray(fixture.input.next.rgba, fixture.metadata.width, fixture.metadata.height, controller.signal, onSchedulerYield));
  if (!previousGray || !nextGray) throw new Error("Profile grayscale conversion was cancelled");
  const previousPyramid = await timed("pyramid", async () =>
    buildPyramid(previousGray, options.maxLevel, options.windowSize, controller.signal, onSchedulerYield));
  const nextPyramid = await timed("pyramid", async () =>
    buildPyramid(nextGray, options.maxLevel, options.windowSize, controller.signal, onSchedulerYield));
  if (!previousPyramid || !nextPyramid) throw new Error("Profile image preparation was cancelled");

  const points = fixture.input.seed.faces.flatMap(face =>
    face.points.map(point => ({faceId: face.faceId, ...point})).filter(point => point.position !== null));
  const topLevel = previousPyramid.length - 1;
  const initial = new Map();
  await timed("coarse_search", async () => {
    for (const point of points) {
      initial.set(point.semanticId, await estimateCoarseDisplacement(
        previousPyramid,
        nextPyramid,
        point.position,
        options.windowSize,
        options.coarseSearchRadius,
        options.coarseSearchMinMargin,
        controller.signal,
        true,
        false,
        onSchedulerYield,
      ));
    }
  });

  const forwardResults = new Map();
  await timed("lk_forward", async () => {
    for (const point of points) {
      const coarse = initial.get(point.semanticId);
      const displacement = coarse?.ok ? coarse.displacement : {x: 0, y: 0};
      const initialLevel = coarse?.ok ? coarse.level : topLevel;
      const flow = await trackPointLK(
        previousPyramid,
        nextPyramid,
        point.position,
        options.windowSize,
        options.maxIterations,
        options.epsilon,
        options.minEigenvalue,
        controller.signal,
        displacement,
        initialLevel,
        true,
        onSchedulerYield,
      );
      forwardResults.set(point.semanticId, {flow, coarse, initialLevel});
    }
  });

  if (method === "M2") {
    const backwardResults = new Map();
    await timed("lk_backward", async () => {
      for (const point of points) {
        const forward = forwardResults.get(point.semanticId);
        if (!forward.flow.ok) continue;
        const initialDisplacement = {
          x: -(forward.flow.position.x - point.position.x) / (2 ** forward.initialLevel),
          y: -(forward.flow.position.y - point.position.y) / (2 ** forward.initialLevel),
        };
        const flow = await trackPointLK(
          nextPyramid,
          previousPyramid,
          forward.flow.position,
          options.windowSize,
          options.maxIterations,
          options.epsilon,
          options.minEigenvalue,
          controller.signal,
          initialDisplacement,
          forward.coarse?.ok ? forward.initialLevel : topLevel,
          true,
          onSchedulerYield,
        );
        backwardResults.set(point.semanticId, flow);
      }
    });
    await timed("fb_compare", async () => {
      for (const point of points) {
        const forward = forwardResults.get(point.semanticId)?.flow;
        const backward = backwardResults.get(point.semanticId);
        if (forward?.ok && backward?.ok) {
          passesForwardBackwardCheck(forwardBackwardError(point.position, backward.position), options.fbThreshold);
        }
      }
    });
  }
  return {
    stage_times_ms: stageTimes,
    scheduler: scheduler,
    sampled_peak_array_buffers: sampledPeakArrayBuffers,
    pyramid_bytes: [...previousPyramid, ...nextPyramid]
      .reduce((sum, image) => sum + image.data.byteLength, 0),
    eligible: fixture.eligible.length,
  };
}

function summarizeScalarSamples(samples) {
  return summarize(samples);
}

async function profileStepTrackerPyramidReuse(scenario, seed) {
  const sequenceId = "synthetic-pyramid-reuse-1280";
  const sourceFrameStart = 3900;
  const firstPair = makeValidationPair({
    ...scenario,
    name: "pyramid-reuse-1280-frame-1",
    transform: {dx: 4, dy: -3},
  }, seed);
  const secondPair = makeValidationPair({
    ...scenario,
    name: "pyramid-reuse-1280-frame-2",
    transform: {dx: 8, dy: -6},
  }, seed);
  const fixtures = [
    {fixture: firstPair, rgba: firstPair.input.previous.rgba},
    {fixture: firstPair, rgba: firstPair.input.next.rgba},
    {fixture: secondPair, rgba: secondPair.input.next.rgba},
  ];
  const frames = fixtures.map(({fixture, rgba}, frameIndex) => ({
    key: {sequenceId, frameIndex, revision: "synthetic-pyramid-reuse-v1"},
    sourceFrameIndex: sourceFrameStart + frameIndex,
    imageId: `${sequenceId}:frame-${frameIndex}`,
    width: fixture.metadata.width,
    height: fixture.metadata.height,
    rgba,
    expectedRgbaSha256: hashRgba(rgba),
  }));
  const seedFrame = structuredClone(firstPair.input.seed);
  seedFrame.key = {...frames[0].key};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, sourceFrameStart);
  const warmupRuns = 2;
  const measuredRuns = 6;
  const options = {...config.locked_lk};
  const methods = ["M1", "M2"];
  const profiles = [];

  for (const method of methods) {
    const variants = new Map([false, true].map(reuseEnabled => [reuseEnabled, {
      stepTimes: [],
      sequenceTimes: [],
      hashTimes: [],
      sampledArrayBuffers: [],
      cacheHits: [],
      cacheMisses: [],
      schedulerYields: [],
      schedulerWaits: [],
    }]));
    let baselineOutput = null;
    for (let runIndex = 0; runIndex < warmupRuns + measuredRuns; runIndex++) {
      const order = runIndex % 2 ? [true, false] : [false, true];
      for (const reuseEnabled of order) {
        const measured = variants.get(reuseEnabled);
        const stats = {cacheHits: 0, cacheMisses: 0, contentHashMs: 0};
        const schedulerStats = {yieldCount: 0, waitMs: 0};
        const startedAt = performance.now();
        const run = await runOpenLoopSequence({
          frameCount: frames.length,
          getFramePixels: async frameIndex => frames[frameIndex],
          humanSeed,
          reviewStatus: "synthetic_fixture",
          method,
          options: {
            ...options,
            pyramidReuseEnabled: reuseEnabled,
            pyramidReuseStats: stats,
            schedulerStats,
          },
          signal: new AbortController().signal,
        });
        const sequenceMs = performance.now() - startedAt;
        const output = run.predictions.map(prediction => prediction.frame.faces.flatMap(face =>
          face.points.map(point => ({
            faceId: face.faceId,
            semanticId: point.semanticId,
            x: point.position?.x ?? null,
            y: point.position?.y ?? null,
            state: point.state,
            visibility: point.visibility,
          }))));
        if (reuseEnabled) {
          if (!baselineOutput || JSON.stringify(output) !== JSON.stringify(baselineOutput)) {
            throw new Error(`${method} pyramid reuse changed synthetic landmark output`);
          }
          if (stats.cacheHits !== 1 || stats.cacheMisses !== 3) {
            throw new Error(`${method} expected one reused frame and three pyramid builds`);
          }
        } else {
          if (baselineOutput && JSON.stringify(output) !== JSON.stringify(baselineOutput)) {
            throw new Error(`${method} baseline output was not deterministic`);
          }
          baselineOutput = output;
        }
        if (runIndex >= warmupRuns) {
          measured.stepTimes.push(...run.predictions.map(prediction => prediction.runtimeMs));
          measured.sequenceTimes.push(sequenceMs);
          measured.hashTimes.push(stats.contentHashMs);
          measured.sampledArrayBuffers.push(run.sampledPeakArrayBuffers);
          measured.cacheHits.push(stats.cacheHits);
          measured.cacheMisses.push(stats.cacheMisses);
          measured.schedulerYields.push(schedulerStats.yieldCount);
          measured.schedulerWaits.push(schedulerStats.waitMs);
        }
      }
    }
    for (const reuseEnabled of [false, true]) {
      const measured = variants.get(reuseEnabled);
      profiles.push({
        method,
        pyramid_reuse_enabled: reuseEnabled,
        measured_step_ms: summarizeScalarSamples(measured.stepTimes),
        sequence_wall_ms: summarizeScalarSamples(measured.sequenceTimes),
        content_hash_ms_per_sequence: summarizeScalarSamples(measured.hashTimes),
        cache_hits_per_sequence: summarizeScalarSamples(measured.cacheHits),
        cache_misses_per_sequence: summarizeScalarSamples(measured.cacheMisses),
        scheduler_yields_per_sequence: summarizeScalarSamples(measured.schedulerYields),
        scheduler_wait_ms_per_sequence: summarizeScalarSamples(measured.schedulerWaits),
        node_array_buffers_peak_sampled: summarizeBytes(measured.sampledArrayBuffers),
      });
    }
  }
  const cancellationTracker = await createStepTracker("m2", {
    ...options,
    pyramidReuseEnabled: true,
  });
  const cancellationInput = {
    previous: frames[0],
    next: frames[1],
    reference: humanSeed.frame,
    humanSeed: humanSeed.ref,
  };
  const cancellationLatency = [];
  for (let index = 0; index < 5; index++) {
    const controller = new AbortController();
    let abortedAt = null;
    const pending = cancellationTracker.track(cancellationInput, controller.signal);
    setTimeout(() => {
      abortedAt = performance.now();
      controller.abort();
    }, 0);
    const result = await pending;
    if (result.status !== "unavailable" || abortedAt === null) {
      throw new Error("Pyramid-reuse StepTracker cancellation did not return unavailable");
    }
    cancellationLatency.push(performance.now() - abortedAt);
  }
  return {
    sequence_id: sequenceId,
    source_frame_start: sourceFrameStart,
    frame_count: frames.length,
    tracked_steps_per_run: frames.length - 1,
    image_size: [frames[0].width, frames[0].height],
    seed,
    warmups: warmupRuns,
    measured_runs: measuredRuns,
    options,
    result_parity: "exact landmark position/state/visibility equality between cache-off and cache-on",
    profiles,
    cancellation: {
      method: "M2",
      pyramid_reuse_enabled: true,
      samples: cancellationLatency.length,
      abort_to_unavailable_ms: summarizeScalarSamples(cancellationLatency),
    },
  };
}

const methods = [
  {name: "M1", tracker: createLucasKanadeTracker(config.locked_lk)},
  {name: "M2", tracker: createForwardBackwardTracker(config.locked_lk)},
];
const results = [];
for (const scenarioName of scenarioNames) {
  const scenario = config.cases.find(item => item.name === scenarioName);
  if (!scenario) throw new RangeError(`Unknown profile case: ${scenarioName}`);
  const fixture = makeValidationPair(scenario, config.validation_seeds[0]);
  const byMethod = new Map(methods.map(method => [method.name, {
    actualStepMs: [],
    stageValues: {},
    schedulerYields: {},
    schedulerWaitMs: {},
    arrayBuffersSamples: [],
    pyramidBytes: [],
  }]));
  for (let index = 0; index < warmups; index++) {
    for (const method of methods) {
      await profileStages(fixture, method.name);
      await method.tracker.track(fixture.input, new AbortController().signal);
    }
  }
  for (let index = 0; index < measuredRuns; index++) {
    const order = index % methods.length ? [...methods].reverse() : methods;
    for (const method of order) {
      const detailed = await profileStages(fixture, method.name);
      const measured = byMethod.get(method.name);
      for (const [stage, elapsed] of Object.entries(detailed.stage_times_ms)) {
        (measured.stageValues[stage] ??= []).push(elapsed);
      }
      for (const [stage, stats] of Object.entries(detailed.scheduler)) {
        measured.schedulerYields[stage] = (measured.schedulerYields[stage] ?? 0) + stats.yield_count;
        measured.schedulerWaitMs[stage] = (measured.schedulerWaitMs[stage] ?? 0) + stats.wait_ms;
      }
      measured.arrayBuffersSamples.push(detailed.sampled_peak_array_buffers);
      measured.pyramidBytes.push(detailed.pyramid_bytes);
      const started = performance.now();
      const result = await method.tracker.track(fixture.input, new AbortController().signal);
      measured.actualStepMs.push(performance.now() - started);
      if (result.status !== "available") throw new Error(`${scenarioName}/${method.name}: ${result.reason}`);
    }
  }
  const methodSummaries = methods.map(method => {
    const measured = byMethod.get(method.name);
    const stageSummary = Object.fromEntries(Object.entries(measured.stageValues)
      .map(([stage, values]) => [stage, summarize(values)]));
    const schedulerSummary = Object.fromEntries(Object.keys(measured.schedulerYields)
      .map(stage => [stage, {
        yields_total: measured.schedulerYields[stage],
        wait_ms_total: measured.schedulerWaitMs[stage],
      }]));
    return {
      method: method.name,
      actual_step_ms: summarize(measured.actualStepMs),
      stage_wall_ms: stageSummary,
      scheduler: schedulerSummary,
      memory: {
        rgba_input_bytes: fixture.input.previous.rgba.byteLength + fixture.input.next.rgba.byteLength,
        pyramid_bytes: summarizeBytes(measured.pyramidBytes),
        node_array_buffers_peak_sampled: Math.max(...measured.arrayBuffersSamples),
      },
    };
  });
  results.push({
    scenario: scenarioName,
    image_size: [fixture.metadata.width, fixture.metadata.height],
    seed: config.validation_seeds[0],
    warmups,
    measured_runs: measuredRuns,
    results: methodSummaries,
  });
}

const cancelFixture = makeValidationPair(
  config.cases.find(item => item.name === "geometry-1280x720"),
  config.validation_seeds[0],
);
const pyramidReuse1280 = await profileStepTrackerPyramidReuse(
  config.cases.find(item => item.name === "geometry-1280x720"),
  config.validation_seeds[0],
);
const cancelTracker = createForwardBackwardTracker(config.locked_lk);
const cancellationLatency = [];
for (let index = 0; index < 5; index++) {
  const controller = new AbortController();
  let abortedAt = null;
  const pending = cancelTracker.track(cancelFixture.input, controller.signal);
  setTimeout(() => {
    abortedAt = performance.now();
    controller.abort();
  }, 0);
  const result = await pending;
  if (result.status !== "unavailable") throw new Error("Cancelled profile run returned an available frame");
  cancellationLatency.push(performance.now() - abortedAt);
}

const implementationHash = createHash("sha256");
for (const relativePath of [
  "../../packages/qc-core/src/tracking/image.ts",
  "../../packages/qc-core/src/tracking/pairwise.ts",
  "./multiframe-runner.mjs",
  "./validation-config.json",
  "./profile-tracking-node.mjs",
]) {
  implementationHash.update(relativePath).update("\0");
  implementationHash.update(await readFile(new URL(relativePath, import.meta.url)));
  implementationHash.update("\0");
}
const report = {
  evidence: "synthetic-only; Node component and end-to-end timing on one build; not browser, CVAT or DMD",
  protocol: {
    fixture_version: config.fixture_version,
    config_sha256: createHash("sha256").update(await readFile(new URL("./validation-config.json", import.meta.url))).digest("hex"),
    implementation_sha256: implementationHash.digest("hex"),
    source_head: execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim(),
    seed: config.validation_seeds[0],
    lk_config: config.locked_lk,
  },
  environment: {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0]?.model ?? "unknown",
    array_buffers_gc_available: typeof global.gc === "function",
  },
  cases: results,
  steptracker_pyramid_reuse: pyramidReuse1280,
  cancellation: {
    case: "geometry-1280x720",
    method: "M2",
    samples: cancellationLatency.length,
    latency_ms: summarize(cancellationLatency),
    abort_timing: "AbortSignal is set on the first timer turn after track begins; latency is abort-to-unavailable result.",
  },
};
const outputPath = process.argv[2] ? resolve(process.argv[2]) : null;
const output = `${JSON.stringify(report, null, 2)}\n`;
if (outputPath) {
  await writeFile(outputPath, output, {flag: "wx"});
  console.log(`Saved synthetic Node profile to ${outputPath}`);
} else {
  console.log(output);
}
