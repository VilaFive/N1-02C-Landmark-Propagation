#!/usr/bin/env node
import {createHash} from "node:crypto";
import {cpus} from "node:os";
import {performance} from "node:perf_hooks";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, isAbsolute, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {createCopyTracker, trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/index.js";
import {aggregateSyntheticFrames, commonSupportNme, eyeCornerMidpointNormalizer, scoreSyntheticFrame} from "./p3-synthetic-metrics.mjs";
import {selectOneFactorCandidate, validateProposalCorrectness} from "./candidate-selection.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const median = values => { if (!values.length) return null; const x = [...values].sort((a, b) => a - b); const i = Math.floor(x.length / 2); return x.length % 2 ? x[i] : (x[i - 1] + x[i]) / 2; };
const percentile = (values, p) => { if (!values.length) return null; const x = [...values].sort((a, b) => a - b); return x[Math.ceil(p * x.length) - 1]; };
const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const csvCell = value => { if (value === null || value === undefined) return ""; const x = typeof value === "object" ? JSON.stringify(value) : String(value); return /[",\r\n]/.test(x) ? `"${x.replaceAll('"', '""')}"` : x; };
const csv = rows => `${rows.length ? Object.keys(rows[0]).join(",") : ""}\n${rows.map(row => Object.values(row).map(csvCell).join(",")).join("\n")}\n`;

async function run(method, options, input) {
  const signal = new AbortController().signal;
  if (method === null) return {result: await createCopyTracker().track(input, signal), diagnostics: []};
  return trackPairWithDiagnostics(input, signal, method, options);
}

function summarizePair(runResult, fixture, normalizer, id, seed, difficulty, group, arm, experimentId, method) {
  const faces = runResult.result.status === "available" ? runResult.result.frame.faces : [];
  const predictions = faces.flatMap(face => face.points.map(point => ({semantic_id: point.semanticId,
    state: point.position ? "proposed" : "lost", x: point.position?.x ?? null, y: point.position?.y ?? null})));
  const score = scoreSyntheticFrame({sequenceId: fixture.metadata.scenario, frameIndex: 1,
    eligibleIds: fixture.eligible, groundTruth: fixture.expected, predictions, normalizer,
    thresholdPx: 5, regionForId: semanticId => semanticId <= 4 ? "left_eyebrow" : semanticId <= 9 ? "right_eyebrow" :
      semanticId <= 13 ? "nose" : semanticId <= 21 ? "left_eye" : semanticId <= 29 ? "right_eye" :
        semanticId <= 41 ? "outer_lip" : "inner_lip"});
  const correctnessPass = validateProposalCorrectness({status:runResult.result.status, predictions,
    expectedIds:fixture.expected.map(point => point.semanticId), width:fixture.metadata.width, height:fixture.metadata.height});
  return {experiment_id: experimentId, fixture_id: id, seed, difficulty, family: group, arm, method,
    eligible: score.eligible, proposed: score.proposed, lost: score.lost, coverage: score.coverage,
    pixel_mean: score.pixelMean, pixel_median: score.pixelMedian, pixel_p95: score.pixelP95,
    nme_micro: score.nmeMicro, nme_macro: score.nmeMacro, pck_at_5px: score.pck,
    conditional_pck_at_5px: score.conditionalPck, runtime_ms: runResult.elapsedMs,
    first_loss_ids: runResult.result.status === "available" ? runResult.result.frame.faces.flatMap(face => face.points
      .filter(point => point.position === null).map(point => point.semanticId)) : fixture.eligible,
    correctness_pass: correctnessPass,
    diagnostics: runResult.diagnostics.map(row => ({semanticId: row.semanticId, reason: row.reason,
      failureMinEigenvalue: row.failureMinEigenvalue, failedLevel: row.failedLevel,
      forwardIterationsByLevel: row.forwardIterationsByLevel, backwardIterationsByLevel: row.backwardIterationsByLevel})),
    predictions, score, inputStatus: runResult.result.status};
}

async function main() {
  const [outputArg] = process.argv.slice(2);
  if (!outputArg) throw new Error("Usage: node run-p3-one-factor.mjs <private-output-directory>");
  const outputRoot = resolve(outputArg);
  if (relative(repoRoot, outputRoot) === "" || !relative(repoRoot, outputRoot).startsWith(`..${sep}`) || !isAbsolute(outputRoot)) {
    throw new Error("Research output must be outside the repository");
  }
  const protocolBytes = await readFile(new URL("./p3-synthetic-protocol.json", import.meta.url));
  const matrixBytes = await readFile(new URL("./p3-one-factor-matrix.json", import.meta.url));
  const protocol = JSON.parse(protocolBytes.toString("utf8"));
  const matrix = JSON.parse(matrixBytes.toString("utf8"));
  const config = matrix.baseline_config;
  const results = [], pairRows = [], registry = [];
  for (const experiment of matrix.planned_experiments) {
    const selectedCases = experiment.dev_cases.map(id => protocol.dev.cases.find(item => item.id === id));
    if (selectedCases.some(item => !item)) throw new Error(`${experiment.id}: unknown dev case`);
    const [baselineValue, candidateValue] = experiment.values;
    if (config[experiment.factor] !== baselineValue || candidateValue === baselineValue) {
      throw new Error(`${experiment.id}: matrix baseline must equal the locked config and candidate must change one factor`);
    }
    const baselineOptions = {...config,
      forwardBackwardEnabled: experiment.method === "m2",
      ambiguityRejectionEnabled: experiment.method === "m2"};
    delete baselineOptions.pyramidReuseEnabled;
    const candidateOptions = {...baselineOptions, [experiment.factor]: candidateValue};
    registry.push({experiment_id: experiment.id, hypothesis: experiment.hypothesis, baseline_method: experiment.method,
      baseline_factor_value: baselineValue, candidate_factor_value: candidateValue, changed_factor: experiment.factor,
      controlled_factors: matrix.fixed_controls, dev_cases: experiment.dev_cases, seeds: protocol.dev.seeds,
      split: "dev", selection_rule: protocol.selection_criteria.minimum_quality_gain});
    for (const fixtureCase of selectedCases) for (const [seedIndex, seed] of protocol.dev.seeds.entries()) {
      const fixture = makeValidationPair(fixtureCase.scenario, seed);
      const normalizer = eyeCornerMidpointNormalizer(fixture.expected);
      if (!normalizer) throw new Error(`${experiment.id}/${fixtureCase.id}/${seed}: invalid locked normalizer`);
      const order = (selectedCases.indexOf(fixtureCase) + seedIndex) % 2 ? ["candidate", "baseline"] : ["baseline", "candidate"];
      const arms = {};
      for (const arm of order) {
        const options = arm === "baseline" ? baselineOptions : candidateOptions;
        const started = performance.now();
        const output = await run(experiment.method, options, fixture.input);
        const row = summarizePair({...output, elapsedMs: performance.now() - started}, fixture, normalizer,
          fixtureCase.id, seed, fixtureCase.difficulty, fixtureCase.group, arm, experiment.id, experiment.method);
        results.push(row);
        arms[arm] = row;
      }
      const common = commonSupportNme({eligibleIds: fixture.eligible, groundTruth: fixture.expected,
        predictionsByMethod: {baseline: arms.baseline.predictions, candidate: arms.candidate.predictions}, normalizer});
      pairRows.push({experiment_id: experiment.id, fixture_id: fixtureCase.id, seed,
        common_slots: common.commonIds.length, common_nme_baseline: common.nmeByMethod.baseline,
        common_nme_candidate: common.nmeByMethod.candidate,
        common_nme_relative_change: common.nmeByMethod.baseline > 0
          ? (common.nmeByMethod.candidate - common.nmeByMethod.baseline) / common.nmeByMethod.baseline : null,
        candidate_runtime_ratio: arms.baseline.runtime_ms > 0 ? arms.candidate.runtime_ms / arms.baseline.runtime_ms : null});
    }
  }
  const summaries = [];
  for (const experiment of matrix.planned_experiments) {
    const expRows = results.filter(row => row.experiment_id === experiment.id);
    const candidateRows = expRows.filter(row => row.arm === "candidate");
    const baselineRows = expRows.filter(row => row.arm === "baseline");
    for (const arm of ["baseline", "candidate"]) {
      const rows = arm === "baseline" ? baselineRows : candidateRows;
      const aggregate = aggregateSyntheticFrames(rows.map(row => row.score));
      const expPairs = pairRows.filter(row => row.experiment_id === experiment.id);
      const supportSlots = expPairs.reduce((sum, row) => sum + row.common_slots, 0);
      const commonNmeWeighted = arm === "baseline"
        ? expPairs.reduce((sum, row) => sum + (row.common_nme_baseline ?? 0) * row.common_slots, 0)
        : expPairs.reduce((sum, row) => sum + (row.common_nme_candidate ?? 0) * row.common_slots, 0);
      const groupCoverage = Object.fromEntries([...new Set(rows.map(row => row.difficulty))].map(group => [group,
        (() => { const xs = rows.filter(row => row.difficulty === group); const eligible = xs.reduce((sum, row) => sum + row.eligible, 0); return eligible ? xs.reduce((sum, row) => sum + row.proposed, 0) / eligible : null; })()]));
      const groupPck = Object.fromEntries([...new Set(rows.map(row => row.difficulty))].map(group => [group,
        (() => { const xs = rows.filter(row => row.difficulty === group); const eligible = xs.reduce((sum, row) => sum + row.eligible, 0); return eligible ? xs.reduce((sum, row) => sum + row.score.rows.filter(point => point.pck).length, 0) / eligible : null; })()]));
      const hardRows = rows.filter(row => row.difficulty === "hard");
      const hardEligible = hardRows.reduce((sum, row) => sum + row.eligible, 0);
      summaries.push({experiment_id: experiment.id, arm, ...aggregate,
        runtime_median_ms: median(rows.map(row => row.runtime_ms)), runtime_p95_ms: percentile(rows.map(row => row.runtime_ms), 0.95),
        common_nme_mean: supportSlots ? commonNmeWeighted / supportSlots : null,
        common_support_slots: supportSlots, coverage_by_difficulty: groupCoverage, pck_by_difficulty: groupPck,
        hard_pck: hardEligible ? hardRows.reduce((sum, row) => sum + row.score.rows.filter(point => point.pck).length, 0) / hardEligible : null,
        gross_errors: rows.reduce((sum, row) => sum + row.score.errors.filter(error => error > 5).length, 0),
        correctness_pass: rows.every(row => row.correctness_pass)});
    }
  }
  const comparison = matrix.planned_experiments.map(experiment => {
    const baseline = summaries.find(row => row.experiment_id === experiment.id && row.arm === "baseline");
    const candidate = summaries.find(row => row.experiment_id === experiment.id && row.arm === "candidate");
    const selection = selectOneFactorCandidate({commonNme: baseline.common_nme_mean, commonSupportSlots: baseline.common_support_slots,
      coverage: baseline.coverage, coverageByDifficulty: baseline.coverage_by_difficulty,
      pck: baseline.pck, pckByDifficulty: baseline.pck_by_difficulty, hardPck: baseline.hard_pck,
      pixelP95: baseline.pixelP95, grossErrors: baseline.gross_errors,
      runtimeMedian: baseline.runtime_median_ms, runtimeP95: baseline.runtime_p95_ms},
    {commonNme: candidate.common_nme_mean, commonSupportSlots: candidate.common_support_slots,
      coverage: candidate.coverage, coverageByDifficulty: candidate.coverage_by_difficulty,
      pck: candidate.pck, pckByDifficulty: candidate.pck_by_difficulty, hardPck: candidate.hard_pck,
      pixelP95: candidate.pixelP95, grossErrors: candidate.gross_errors,
      runtimeMedian: candidate.runtime_median_ms, runtimeP95: candidate.runtime_p95_ms,
      correctnessPass: candidate.correctness_pass});
    const coverageChange = candidate.coverage - baseline.coverage;
    return {experiment_id: experiment.id, factor: experiment.factor, candidate_value: experiment.values[1],
      common_nme_relative_gain: selection.commonNmeRelativeGain, absolute_coverage_change: coverageChange,
      baseline_coverage: baseline.coverage, candidate_coverage: candidate.coverage,
      baseline_pck: baseline.pck, candidate_pck: candidate.pck,
      baseline_hard_pck: baseline.hard_pck, candidate_hard_pck: candidate.hard_pck,
      baseline_coverage_by_difficulty: baseline.coverage_by_difficulty, candidate_coverage_by_difficulty: candidate.coverage_by_difficulty,
      baseline_gross_errors: baseline.gross_errors, candidate_gross_errors: candidate.gross_errors,
      baseline_pixel_p95: baseline.pixelP95, candidate_pixel_p95: candidate.pixelP95,
      baseline_runtime_median_ms: baseline.runtime_median_ms, candidate_runtime_median_ms: candidate.runtime_median_ms,
      baseline_runtime_p95_ms: baseline.runtime_p95_ms, candidate_runtime_p95_ms: candidate.runtime_p95_ms,
      ...selection.gates, selection_eligible: selection.selectionEligible};
  });
  const env = {node: process.version, platform: process.platform, arch: process.arch, cpu: cpus()[0]?.model ?? "unknown"};
  const manifest = {evidence: "synthetic-only", protocol_sha256: hash(protocolBytes), matrix_sha256: hash(matrixBytes),
    source_head: (await import("node:child_process")).execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim(),
    environment: env, total_runs: results.length, order: "rotated baseline/candidate order; no hidden warm-up", results: results.map(({score, predictions, ...row}) => row),
    pair_comparisons: pairRows, summary: summaries, selection_comparison: comparison};
  await mkdir(outputRoot, {recursive: true});
  await writeFile(resolve(outputRoot, "experiment_registry.csv"), csv(registry), {flag: "wx"});
  await writeFile(resolve(outputRoot, "one_factor_results.csv"), csv(results.map(({score, predictions, diagnostics, ...row}) => row)), {flag: "wx"});
  await writeFile(resolve(outputRoot, "one_factor_comparison.csv"), csv(comparison), {flag: "wx"});
  await writeFile(resolve(outputRoot, "negative_results.csv"), csv(comparison.filter(row => !row.selection_eligible)), {flag: "wx"});
  await writeFile(resolve(outputRoot, "one_factor_report.json"), `${JSON.stringify(manifest, null, 2)}\n`, {flag: "wx"});
  const selected = comparison.filter(row => row.selection_eligible);
  const report = `# P3 one-factor development results\n\nEvidence: synthetic-only, dev split. ${results.length} method-runs across ${protocol.dev.cases.length} preregistered dev cases and ${protocol.dev.seeds.length} texture seeds, evaluated per factor only on its locked case subset.\n\nSelection used the pre-registered criteria. Candidate factors meeting all gates: ${selected.length ? selected.map(row => row.experiment_id).join(", ") : "none"}.\n\n${selected.length ? "Candidate(s) proceed to a controlled combination review; held-out remains locked." : "No factor met every quality, coverage, PCK, tail, and runtime gate; retain M1/M2 baseline. Do not open held-out for candidate selection."}\n\nFull negative results and Pareto metrics are in the CSV/JSON artifacts. Runtime is one-machine synthetic research timing; it is not production or DMD latency.\n`;
  await writeFile(resolve(outputRoot, "candidate_selection_report.md"), report, {flag: "wx"});
  console.log(JSON.stringify({status: "complete", output: outputRoot, runs: results.length,
    experiments: matrix.planned_experiments.length, candidates_eligible: selected.length, test_split_used: false}));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { await main(); } catch (error) { console.error(JSON.stringify({status: "failed", error: error.message})); process.exitCode = 1; }
}
