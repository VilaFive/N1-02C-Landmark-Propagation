import {execFileSync} from "node:child_process";
import {readFile, writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {resolve} from "node:path";
import {trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/index.js";
import {makeValidationPair} from "./validation-fixtures.mjs";

const configBytes = await readFile(new URL("./ablation-dev-config-2026-12-03.json", import.meta.url));
const config = JSON.parse(configBytes.toString("utf8"));
const fixtureConfig = JSON.parse(await readFile(new URL("./validation-config.json", import.meta.url), "utf8"));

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

function summarizeOutput(run, fixture) {
  if (run.result.status !== "available") {
    return {
      available: false,
      reason: run.result.reason,
      eligible: fixture.eligible.length,
      proposed: 0,
      lost: fixture.eligible.length,
      coverage: 0,
      correct_within_5px: 0,
      wrong_over_5px: 0,
      unsupported_proposals: 0,
      errors_px: [],
      predicted_ids: [],
    };
  }
  const points = run.result.frame.faces.flatMap(face => face.points);
  const byId = new Map(points.map(point => [point.semanticId, point.position]));
  const expected = new Map(fixture.expected.map(point => [point.semanticId, point.position]));
  const eligible = new Set(fixture.eligible);
  const unobservable = new Set(fixture.unobservable);
  const errors = [];
  let predicted = 0;
  let correct = 0;
  let gross = 0;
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
    else gross++;
  }
  return {
    available: true,
    eligible: fixture.eligible.length,
    proposed: predicted,
    lost: fixture.eligible.length - predicted,
    coverage: fixture.eligible.length ? predicted / fixture.eligible.length : null,
    correct_within_5px: correct,
    wrong_over_5px: gross,
    unsupported_proposals: unsupported,
    errors_px: errors,
    predicted_ids: fixture.eligible.filter(id => byId.get(id) !== null && byId.has(id)),
  };
}

const results = [];
for (const [caseIndex, caseName] of config.cases.entries()) {
  const scenario = fixtureConfig.cases.find(item => item.name === caseName);
  if (!scenario) throw new RangeError(`Unknown configured dev case: ${caseName}`);
  for (const [seedIndex, seed] of config.dev_seeds.entries()) {
    const fixture = makeValidationPair(scenario, seed);
    const baselineOptions = {...config.locked_lk, ...config.baseline};
    const candidateOptions = {...config.locked_lk, ...config.candidate};
    const runVariant = options => trackPairWithDiagnostics(
      fixture.input,
      new AbortController().signal,
      "m2",
      options,
    );
    await runVariant(baselineOptions);
    await runVariant(candidateOptions);
    const variants = [
      {name: "baseline", options: baselineOptions},
      {name: "candidate", options: candidateOptions},
    ];
    if ((caseIndex + seedIndex) % 2) variants.reverse();
    const measured = new Map();
    for (const variant of variants) {
      const started = performance.now();
      const run = await runVariant(variant.options);
      measured.set(variant.name, {run, elapsedMs: performance.now() - started});
    }
    const baselineRun = measured.get("baseline").run;
    const baselineMs = measured.get("baseline").elapsedMs;
    const candidateRun = measured.get("candidate").run;
    const candidateMs = measured.get("candidate").elapsedMs;
    const baseline = summarizeOutput(baselineRun, fixture);
    const candidate = summarizeOutput(candidateRun, fixture);
    const commonIds = baseline.predicted_ids.filter(id => candidate.predicted_ids.includes(id));
    const targetById = new Map(fixture.expected.map(point => [point.semanticId, point.position]));
    const baselinePoints = new Map(baselineRun.result.status === "available"
      ? baselineRun.result.frame.faces.flatMap(face => face.points.map(point => [point.semanticId, point.position]))
      : []);
    const candidatePoints = new Map(candidateRun.result.status === "available"
      ? candidateRun.result.frame.faces.flatMap(face => face.points.map(point => [point.semanticId, point.position]))
      : []);
    const commonBaselineErrors = commonIds.map(id => {
      const position = baselinePoints.get(id);
      const target = targetById.get(id);
      return Math.hypot(position.x - target.x, position.y - target.y);
    });
    const commonCandidateErrors = commonIds.map(id => {
      const position = candidatePoints.get(id);
      const target = targetById.get(id);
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
      baseline: {
        ...baseline,
        errors: summarize(baseline.errors_px),
        runtime_ms: baselineMs,
        algorithm: baselineRun.result.status === "available" ? baselineRun.result.frame.algorithm : null,
        diagnostics: baselineRun.diagnostics ?? [],
      },
      candidate: {
        ...candidate,
        errors: summarize(candidate.errors_px),
        runtime_ms: candidateMs,
        algorithm: candidateRun.result.status === "available" ? candidateRun.result.frame.algorithm : null,
        diagnostics: candidateRun.diagnostics ?? [],
      },
      common_valid: {
        count: commonIds.length,
        baseline_error_px: summarize(commonBaselineErrors),
        candidate_error_px: summarize(commonCandidateErrors),
      },
      delta: {
        correct_within_5px: candidate.correct_within_5px - baseline.correct_within_5px,
        wrong_over_5px: candidate.wrong_over_5px - baseline.wrong_over_5px,
        coverage: candidate.coverage - baseline.coverage,
      },
    });
  }
}

const implementationHash = createHash("sha256");
for (const relativePath of [
  "./ablation-dev-config-2026-12-03.json",
  "./run-ablation-dev.mjs",
  "./validation-fixtures.mjs",
  "../../packages/qc-core/src/tracking/image.ts",
  "../../packages/qc-core/src/tracking/pairwise.ts",
]) {
  implementationHash.update(relativePath).update("\0");
  implementationHash.update(await readFile(new URL(relativePath, import.meta.url)));
  implementationHash.update("\0");
}
const report = {
  evidence: "synthetic-only; development ablation, not a held-out evaluation or real face quality result",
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
  console.log(`Saved synthetic dev ablation to ${outputPath}`);
} else {
  console.log(output);
}
