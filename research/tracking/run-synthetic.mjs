import {readFile} from "node:fs/promises";
import {performance} from "node:perf_hooks";
import {
  createCopyTracker,
  createForwardBackwardTracker,
  createLucasKanadeTracker,
  trackPairWithDiagnostics,
} from "../../dist/packages/qc-core/src/tracking/index.js";
import {makePair} from "./synthetic-fixtures.mjs";

const config = JSON.parse(await readFile(new URL("./experiment-config.json", import.meta.url), "utf8"));
const lk = config.lk;
const methods = [
  {name: "M0", tracker: createCopyTracker(), method: null},
  {name: "M1", tracker: createLucasKanadeTracker(lk), method: "m1"},
  {name: "M2", tracker: createForwardBackwardTracker(lk), method: "m2"},
];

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
  const measured = [];
  const completedRuns = [];
  for (const method of methods) {
    const run = async () => method.method
      ? trackPairWithDiagnostics(pair.input, new AbortController().signal, method.method, lk)
      : {result: await method.tracker.track(pair.input, new AbortController().signal), diagnostics: []};
    for (let i = 0; i < config.warmup_runs; i++) await run();
    const durations = [];
    let last;
    for (let i = 0; i < config.measured_runs; i++) {
      const start = performance.now();
      last = await run();
      durations.push(performance.now() - start);
    }
    if (last.result.status !== "available") {
      throw new Error(`${scenario.name}/${method.name} unavailable: ${last.result.reason}`);
    }
    completedRuns.push(last);
    const sortedDurations = [...durations].sort((a, b) => a - b);
    const backwardFailed = last.diagnostics.filter(item => item.forwardStatus && item.backwardStatus === false).length;
    const fbInconsistent = last.diagnostics.filter(item => item.reason === "forward-backward-inconsistent").length;
    const measuredMethod = {
      name: method.name,
      ...evaluate(last.result.frame, pair.expected),
      forward_failed: last.diagnostics.filter(item => !item.forwardStatus).length,
      backward_failed: backwardFailed,
      fb_inconsistent: fbInconsistent,
      fb_rejected: method.name === "M2" ? backwardFailed + fbInconsistent : 0,
      latency_ms_median: sortedDurations[Math.floor(sortedDurations.length / 2)],
      latency_ms_p95: sortedDurations[Math.min(sortedDurations.length - 1, Math.ceil(sortedDurations.length * 0.95) - 1)],
      actual_pyramid_levels: Math.max(0, ...last.diagnostics.map(item => item.levelsUsed ?? 0)),
      max_forward_backward_error_px: Math.max(0, ...last.diagnostics.map(item => item.fbError ?? 0)),
    };
    measured.push(measuredMethod);
  }
  const pointMaps = completedRuns.map(run => new Map(
    run.result.frame.faces.flatMap(face => face.points.map(point => [point.semanticId, point])),
  ));
  const commonIds = pair.expected
    .filter(expected => pointMaps.every(points => points.get(expected.semanticId)?.position))
    .map(expected => expected.semanticId);
  const commonSet = measured.map((method, index) => {
    const byId = pointMaps[index];
    const errors = commonIds.map(id => {
      const position = byId.get(id).position;
      const target = pair.expected.find(expected => expected.semanticId === id).position;
      return Math.hypot(position.x - target.x, position.y - target.y);
    });
    return {method: method.name, common_points: commonIds.length, error: summarize(errors)};
  });
  results.push({scenario: scenario.name, config: lk, methods: measured, common_set: commonSet});
}

console.log(JSON.stringify({
  evidence: "synthetic-only; Node runtime, not browser or DMD",
  environment: {node: process.version, platform: process.platform, arch: process.arch},
  seed: config.seed,
  image: config.image,
  warmup_runs: config.warmup_runs,
  measured_runs: config.measured_runs,
  results,
}, null, 2));
