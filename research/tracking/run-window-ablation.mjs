import {execFileSync} from "node:child_process";
import {readFile, writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {resolve} from "node:path";
import {trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/index.js";
import {hashRgba} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const configBytes = await readFile(new URL("./window-dev-config-2026-12-03.json", import.meta.url));
const config = JSON.parse(configBytes.toString("utf8"));
const fixtureConfig = JSON.parse(await readFile(new URL("./validation-config.json", import.meta.url), "utf8"));

function makeScenario(name) {
  if (name === "synthetic-bp1-first-pair") {
    return {
      name,
      group: "synthetic-face-proxy",
      width: 512,
      height: 384,
      texture: "face-proxy",
      points: "face-proxy",
      transform: config.first_pair_transform,
    };
  }
  const scenario = fixtureConfig.cases.find(item => item.name === name);
  if (!scenario) throw new RangeError(`Unknown configured window-dev case: ${name}`);
  return scenario;
}

function summarize(values) {
  if (!values.length) return {count: 0, mean_px: null, p95_px: null, max_px: null};
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: values.length,
    mean_px: values.reduce((sum, value) => sum + value, 0) / values.length,
    p95_px: sorted[Math.ceil(sorted.length * 0.95) - 1],
    max_px: sorted.at(-1),
  };
}

function summarizeRun(run, fixture) {
  if (run.result.status !== "available") {
    return {
      eligible: fixture.eligible.length,
      predicted: 0,
      lost: fixture.eligible.length,
      coverage: 0,
      correct_within_5px: 0,
      wrong_over_5px: 0,
      unsupported_proposals: 0,
      errors_px: [],
      diagnostics: [],
    };
  }
  const points = run.result.frame.faces.flatMap(face => face.points);
  const expected = new Map(fixture.expected.map(point => [point.semanticId, point.position]));
  const eligible = new Set(fixture.eligible);
  const unobservable = new Set(fixture.unobservable);
  const errors = [];
  let predicted = 0;
  let correct = 0;
  let wrong = 0;
  let unsupported = 0;
  for (const point of points) {
    if (point.position === null) continue;
    if (unobservable.has(point.semanticId)) unsupported++;
    if (!eligible.has(point.semanticId)) continue;
    const target = expected.get(point.semanticId);
    if (!target || point.position.x < 0 || point.position.y < 0 ||
        point.position.x >= fixture.metadata.width || point.position.y >= fixture.metadata.height) {
      continue;
    }
    predicted++;
    const error = Math.hypot(point.position.x - target.x, point.position.y - target.y);
    errors.push(error);
    if (error <= config.gross_error_threshold_px) correct++;
    else wrong++;
  }
  return {
    eligible: fixture.eligible.length,
    predicted,
    lost: fixture.eligible.length - predicted,
    coverage: fixture.eligible.length ? predicted / fixture.eligible.length : null,
    correct_within_5px: correct,
    wrong_over_5px: wrong,
    unsupported_proposals: unsupported,
    errors_px: errors,
    diagnostics: run.diagnostics.map(item => ({
      semanticId: item.semanticId,
      reason: item.reason,
      failedLevel: item.failedLevel,
      levelsUsed: item.levelsUsed,
      coarseMatchMargin: item.coarseMatchMargin,
      fbError: item.fbError,
    })),
  };
}

const results = [];
for (const caseName of config.cases) {
  const scenario = makeScenario(caseName);
  for (const seed of config.dev_seeds) {
    const fixture = makeValidationPair(scenario, seed);
    const inputHashes = {
      previous_rgba_sha256: hashRgba(fixture.input.previous.rgba),
      next_rgba_sha256: hashRgba(fixture.input.next.rgba),
    };
    const variants = [
      {name: "window-21", windowSize: config.baseline_window_size},
      {name: "window-31", windowSize: config.candidate_window_size},
    ];
    const runVariant = variant => trackPairWithDiagnostics(
      fixture.input,
      new AbortController().signal,
      "m1",
      {...config.locked_lk, windowSize: variant.windowSize},
    );
    for (const variant of variants) await runVariant(variant);
    if ((seed + config.cases.indexOf(caseName)) % 2) variants.reverse();
    const measured = new Map();
    for (const variant of variants) {
      const started = performance.now();
      const run = await runVariant(variant);
      measured.set(variant.name, {
        run,
        elapsedMs: performance.now() - started,
      });
    }
    const baseline = measured.get("window-21");
    const candidate = measured.get("window-31");
    const baselineMetrics = summarizeRun(baseline.run, fixture);
    const candidateMetrics = summarizeRun(candidate.run, fixture);
    const baselinePoints = new Map(baseline.run.result.status === "available"
      ? baseline.run.result.frame.faces.flatMap(face => face.points.map(point => [point.semanticId, point.position]))
      : []);
    const candidatePoints = new Map(candidate.run.result.status === "available"
      ? candidate.run.result.frame.faces.flatMap(face => face.points.map(point => [point.semanticId, point.position]))
      : []);
    const expected = new Map(fixture.expected.map(point => [point.semanticId, point.position]));
    const commonIds = fixture.eligible.filter(id => baselinePoints.get(id) && candidatePoints.get(id));
    const commonErrors = (positions) => commonIds.map(id => {
      const position = positions.get(id);
      const target = expected.get(id);
      return Math.hypot(position.x - target.x, position.y - target.y);
    });
    results.push({
      case: caseName,
      group: scenario.group,
      seed,
      width: fixture.metadata.width,
      height: fixture.metadata.height,
      eligible: fixture.eligible.length,
      unobservable: fixture.unobservable.length,
      input_hashes: inputHashes,
      baseline: {
        ...baselineMetrics,
        errors: summarize(baselineMetrics.errors_px),
        runtime_ms: baseline.elapsedMs,
        diagnostics: baselineMetrics.diagnostics,
      },
      candidate: {
        ...candidateMetrics,
        errors: summarize(candidateMetrics.errors_px),
        runtime_ms: candidate.elapsedMs,
        diagnostics: candidateMetrics.diagnostics,
      },
      common_valid: {
        count: commonIds.length,
        baseline_error_px: summarize(commonErrors(baselinePoints)),
        candidate_error_px: summarize(commonErrors(candidatePoints)),
      },
      delta: {
        correct_within_5px: candidateMetrics.correct_within_5px - baselineMetrics.correct_within_5px,
        wrong_over_5px: candidateMetrics.wrong_over_5px - baselineMetrics.wrong_over_5px,
        coverage: candidateMetrics.coverage - baselineMetrics.coverage,
      },
    });
  }
}

const implementationHash = createHash("sha256");
for (const relativePath of [
  "./window-dev-config-2026-12-03.json",
  "./run-window-ablation.mjs",
  "./validation-fixtures.mjs",
  "../../packages/qc-core/src/tracking/image.ts",
  "../../packages/qc-core/src/tracking/pairwise.ts",
]) {
  implementationHash.update(relativePath).update("\0");
  implementationHash.update(await readFile(new URL(relativePath, import.meta.url)));
  implementationHash.update("\0");
}
const report = {
  evidence: "synthetic-only; development M1 window ablation, not a held-out evaluation or real face quality result",
  protocol: {
    ...config,
    config_sha256: createHash("sha256").update(configBytes).digest("hex"),
    implementation_sha256: implementationHash.digest("hex"),
    source_head: execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim(),
    target_ground_truth_access: "scorer only; tracker receives source seed and image pixels",
    scoring: "eligible points require known source/target coordinates, in-bounds target, and observable target; lost remains in denominator",
  },
  environment: {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0]?.model ?? "unknown",
  },
  results,
};
const outputPath = process.argv[2] ? resolve(process.argv[2]) : null;
const output = `${JSON.stringify(report, null, 2)}\n`;
if (outputPath) {
  await writeFile(outputPath, output, {flag: "wx"});
  console.log(`Saved synthetic window ablation to ${outputPath}`);
} else {
  console.log(output);
}
