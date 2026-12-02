import {readFile} from "node:fs/promises";
import {performance} from "node:perf_hooks";
import {cpus} from "node:os";
import {
  createCopyTracker,
  trackPairWithDiagnostics,
} from "../../dist/packages/qc-core/src/tracking/index.js";
import {makePair} from "./synthetic-fixtures.mjs";

const config = JSON.parse(await readFile(new URL("./experiment-config.json", import.meta.url), "utf8"));
const lk = config.lk;
const methods = [
  {name: "M0", method: null, options: {}},
  {name: "M1-before", method: "m1", options: {coarseSearchEnabled: false}},
  {name: "M2-before", method: "m2", options: {coarseSearchEnabled: false}},
  {name: "M1-after", method: "m1", options: {}},
  {name: "M2-after", method: "m2", options: {}},
];

async function runMethod(method, pair) {
  if (!method.method) {
    return {
      result: await createCopyTracker().track(pair.input, new AbortController().signal),
      diagnostics: [],
    };
  }
  return trackPairWithDiagnostics(pair.input, new AbortController().signal, method.method, {
    ...lk,
    ...method.options,
  });
}

function summarize(errors) {
  if (!errors.length) return {count: 0, mean_px: null, median_px: null, max_px: null};
  const sorted = [...errors].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    count: errors.length,
    mean_px: errors.reduce((sum, error) => sum + error, 0) / errors.length,
    median_px: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    max_px: sorted[sorted.length - 1],
  };
}

function evaluate(frame, expected) {
  const points = new Map(frame.faces.flatMap(face => face.points.map(point => [point.semanticId, point])));
  const errors = [];
  for (const target of expected) {
    const position = points.get(target.semanticId)?.position;
    if (position) errors.push(Math.hypot(position.x - target.position.x, position.y - target.position.y));
  }
  return {
    eligible: expected.length,
    valid: errors.length,
    lost: expected.length - errors.length,
    coverage: expected.length ? errors.length / expected.length : null,
    error: summarize(errors),
  };
}

const results = [];
for (const scenario of config.cases) {
  const pair = makePair({
    width: config.image.width,
    height: config.image.height,
    seed: config.seed,
    transform: {dx: scenario.dx, dy: scenario.dy},
  });
  const completedRuns = new Map();
  const durations = new Map(methods.map(method => [method.name, []]));
  for (let i = 0; i < config.warmup_runs; i++) {
    for (const method of methods) {
      await runMethod(method, pair);
    }
  }
  for (let i = 0; i < config.measured_runs; i++) {
    for (let offset = 0; offset < methods.length; offset++) {
      const method = methods[(i + offset) % methods.length];
      const start = performance.now();
      const run = await runMethod(method, pair);
      durations.get(method.name).push(performance.now() - start);
      if (run.result.status !== "available") {
        throw new Error(`${scenario.name}/${method.name} unavailable: ${run.result.reason}`);
      }
      completedRuns.set(method.name, run);
    }
  }

  const measured = methods.map(method => {
    const last = completedRuns.get(method.name);
    const methodDurations = [...durations.get(method.name)].sort((a, b) => a - b);
    const middle = Math.floor(methodDurations.length / 2);
    const latencyMedian = methodDurations.length % 2
      ? methodDurations[middle]
      : (methodDurations[middle - 1] + methodDurations[middle]) / 2;
    const backwardFailed = last.diagnostics.filter(item => item.forwardStatus && item.backwardStatus === false).length;
    const fbInconsistent = last.diagnostics.filter(item => item.reason === "forward-backward-inconsistent").length;
    const summary = {
      name: method.name,
      ...evaluate(last.result.frame, pair.expected),
      forward_failed: last.diagnostics.filter(item => !item.forwardStatus).length,
      backward_failed: backwardFailed,
      fb_inconsistent: fbInconsistent,
      fb_rejected: method.name.startsWith("M2") ? backwardFailed + fbInconsistent : 0,
      false_matches_over_5px: last.result.frame.faces.flatMap(face => face.points).filter(point => {
        if (point.position === null) return false;
        const expected = pair.expected.find(item => item.semanticId === point.semanticId);
        return expected && Math.hypot(
          point.position.x - expected.position.x,
          point.position.y - expected.position.y,
        ) > 5;
      }).length,
      latency_ms_median: latencyMedian,
      latency_ms_p95: methodDurations[Math.min(methodDurations.length - 1, Math.ceil(methodDurations.length * 0.95) - 1)],
      latency_samples: methodDurations.length,
      actual_pyramid_levels: Math.max(0, ...last.diagnostics.map(item => item.levelsUsed ?? 0)),
      max_forward_backward_error_px: Math.max(0, ...last.diagnostics.map(item => item.fbError ?? 0)),
    };
    return summary;
  });
  const pointMaps = new Map(methods.map(method => [
    method.name,
    new Map(completedRuns.get(method.name).result.frame.faces.flatMap(face =>
      face.points.map(point => [point.semanticId, point]))),
  ]));
  const commonSet = [
    ["M1-before", "M1-after"],
    ["M2-before", "M2-after"],
  ].map(([before, after]) => {
    const beforePoints = pointMaps.get(before);
    const afterPoints = pointMaps.get(after);
    const commonIds = pair.expected
      .filter(expected => beforePoints.get(expected.semanticId)?.position && afterPoints.get(expected.semanticId)?.position)
      .map(expected => expected.semanticId);
    const methodsOnCommonSet = [before, after].map(name => {
      const points = pointMaps.get(name);
      const errors = commonIds.map(id => {
        const position = points.get(id).position;
        const target = pair.expected.find(expected => expected.semanticId === id).position;
        return Math.hypot(position.x - target.x, position.y - target.y);
      });
      return {method: name, common_points: commonIds.length, error: summarize(errors)};
    });
    return {comparison: `${before}/${after}`, common_points: commonIds.length, methods: methodsOnCommonSet};
  });
  results.push({scenario: scenario.name, config: lk, methods: measured, common_set: commonSet});
}

console.log(JSON.stringify({
  evidence: "synthetic-only; Node runtime, not browser or DMD",
  environment: {node: process.version, platform: process.platform, arch: process.arch, cpu: cpus()[0]?.model ?? "unknown"},
  seed: config.seed,
  image: config.image,
  warmup_runs: config.warmup_runs,
  measured_runs: config.measured_runs,
  results,
}, null, 2));
