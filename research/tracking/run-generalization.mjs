import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {cpus} from "node:os";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {
  createCopyTracker,
  trackPairWithDiagnostics,
} from "../../dist/packages/qc-core/src/tracking/index.js";
import {makeValidationPair} from "./validation-fixtures.mjs";

const configBytes = await readFile(new URL("./validation-config.json", import.meta.url));
const config = JSON.parse(configBytes.toString("utf8"));
const configHash = createHash("sha256").update(configBytes).digest("hex");
const caseFilter = process.argv[2] ?? null;
const scenarios = config.cases.filter(scenario => !caseFilter || scenario.name === caseFilter);
if (caseFilter && scenarios.length === 0) throw new RangeError(`Unknown validation case: ${caseFilter}`);
const abortSignal = () => new AbortController().signal;
const quantile = (values, fraction) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
};

function summarize(errors) {
  if (!errors.length) {
    return {count: 0, mean_px: null, median_px: null, max_px: null, p95_px: null};
  }
  const sorted = [...errors].sort((a, b) => a - b);
  return {
    count: errors.length,
    mean_px: errors.reduce((sum, error) => sum + error, 0) / errors.length,
    median_px: sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]
      : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2,
    max_px: sorted[sorted.length - 1],
    p95_px: quantile(sorted, 0.95),
  };
}

async function runMethod(method, input) {
  if (method.method === null) {
    return {
      result: await createCopyTracker().track(input, abortSignal()),
      diagnostics: [],
    };
  }
  const {name, method: algorithm, ...options} = method;
  return trackPairWithDiagnostics(input, abortSignal(), algorithm, {
    ...config.locked_lk,
    ...options,
  });
}

function outputById(run) {
  if (run.result.status !== "available") return new Map();
  return new Map(run.result.frame.faces.flatMap(face =>
    face.points.map(point => [point.semanticId, point.position])));
}

function validPosition(position, width, height) {
    return position !== null && position !== undefined &&
      Number.isFinite(position.x) && Number.isFinite(position.y) &&
      position.x >= 0 && position.x < width && position.y >= 0 && position.y < height;
}

function summarizeMethod(method, run, fixture) {
  const output = outputById(run);
  const errors = [];
  let predicted = 0;
  let largeErrors = 0;
  let unsupportedPredictions = 0;
  let outOfBoundsPredictions = 0;
  let nonFinitePredictions = 0;
  for (const id of fixture.eligible) {
    const position = output.get(id);
    if (!position) continue;
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
      nonFinitePredictions++;
      continue;
    }
    const target = fixture.expected.find(point => point.semanticId === id).position;
    if (position.x < 0 || position.x >= fixture.metadata.width ||
        position.y < 0 || position.y >= fixture.metadata.height) {
      outOfBoundsPredictions++;
      continue;
    }
    predicted++;
    const error = Math.hypot(position.x - target.x, position.y - target.y);
    errors.push(error);
    if (error > config.gross_error_threshold_px) largeErrors++;
  }
  for (const id of fixture.unobservable) {
    if (output.get(id)) unsupportedPredictions++;
  }
  return {
    name: method.name,
    input_available: run.result.status === "available",
    input_rejection_reason: run.result.status === "unavailable" ? run.result.reason : null,
    eligible: fixture.eligible.length,
    predicted_on_eligible: predicted,
    lost_on_eligible: fixture.eligible.length - predicted,
    coverage: fixture.eligible.length ? predicted / fixture.eligible.length : null,
    errors_on_valid: summarize(errors),
    gross_localization_errors_over_5px: largeErrors,
    unsupported_predictions_on_unobservable_or_out_of_frame: unsupportedPredictions,
    out_of_bounds_predictions: outOfBoundsPredictions,
    non_finite_predictions: nonFinitePredictions,
    unavailable_seed_points: fixture.missingSeed.length,
    target_points_outside_image: fixture.outsideFrame.length,
    unobservable_points: fixture.unobservable.length,
    diagnostics: run.diagnostics.map(item => ({
      semanticId: item.semanticId,
      reason: item.reason,
      fbError: item.fbError,
      coarseMatchMargin: item.coarseMatchMargin,
    })),
    _output: output,
    _errors: errors,
    _commonErrors: [],
  };
}

function addAggregate(target, summary) {
  target.eligible += summary.eligible;
  target.predicted += summary.predicted_on_eligible;
  target.lost += summary.lost_on_eligible;
  target.gross_errors += summary.gross_localization_errors_over_5px;
  target.unsupported += summary.unsupported_predictions_on_unobservable_or_out_of_frame;
  target.unavailable_cases += summary.input_available ? 0 : 1;
  target.errors.push(...summary._errors);
  target.common_errors.push(...summary._commonErrors);
}

function finishAggregate(aggregate) {
  return {
    eligible: aggregate.eligible,
    predicted: aggregate.predicted,
    lost: aggregate.lost,
    coverage: aggregate.eligible ? aggregate.predicted / aggregate.eligible : null,
    errors_on_valid: summarize(aggregate.errors),
    all_method_common_valid_errors: summarize(aggregate.common_errors),
    gross_localization_errors_over_5px: aggregate.gross_errors,
    unsupported_predictions: aggregate.unsupported,
    unavailable_cases: aggregate.unavailable_cases,
  };
}

const results = [];
const grouped = new Map();
const emptyAggregate = () => ({
  eligible: 0,
  predicted: 0,
  lost: 0,
  gross_errors: 0,
  unsupported: 0,
  unavailable_cases: 0,
  errors: [],
  common_errors: [],
});
const methodAggregates = new Map(config.methods.map(method => [method.name, {
  ...emptyAggregate(),
}]));

for (const scenario of scenarios) {
  for (const seed of config.validation_seeds) {
    const fixture = makeValidationPair(scenario, seed);
    const runs = new Map();
    const summaries = new Map();
    const orderOffset = (scenarios.indexOf(scenario) + config.validation_seeds.indexOf(seed)) % config.methods.length;
    for (let offset = 0; offset < config.methods.length; offset++) {
      const method = config.methods[(offset + orderOffset) % config.methods.length];
      const started = performance.now();
      const run = await runMethod(method, fixture.input);
      const elapsedMs = performance.now() - started;
      const summary = summarizeMethod(method, run, fixture);
      summary.runtime_ms = elapsedMs;
      runs.set(method.name, run);
      summaries.set(method.name, summary);
    }

    const outputsByMethod = new Map(config.methods.map(method => [method.name, outputById(runs.get(method.name))]));
    const commonIds = fixture.eligible.filter(id =>
      config.methods.every(method =>
        validPosition(outputsByMethod.get(method.name).get(id), fixture.metadata.width, fixture.metadata.height)));
    for (const method of config.methods) {
      const summary = summaries.get(method.name);
      const output = summary._output;
      summary._commonErrors = commonIds.map(id => {
        const target = fixture.expected.find(point => point.semanticId === id).position;
        const actual = output.get(id);
        return Math.hypot(actual.x - target.x, actual.y - target.y);
      });
      summary.all_method_common_valid_errors = {
        ...summarize(summary._commonErrors),
        common_points: commonIds.length,
      };
      addAggregate(methodAggregates.get(method.name), summary);
      const groupKey = `${scenario.group}/${method.name}`;
      if (!grouped.has(groupKey)) grouped.set(groupKey, emptyAggregate());
      addAggregate(grouped.get(groupKey), summary);
    }

    results.push({
      scenario: scenario.name,
      group: scenario.group,
      seed,
      width: fixture.metadata.width,
      height: fixture.metadata.height,
      eligible: fixture.eligible.length,
      unobservable: fixture.unobservable.length,
      missing_seed: fixture.missingSeed.length,
      target_outside_image: fixture.outsideFrame.length,
      common_valid_all_methods: commonIds.length,
      methods: config.methods.map(method => {
        const summary = summaries.get(method.name);
        const {diagnostics, _output, _errors, _commonErrors, ...publicSummary} = summary;
        return {
          ...publicSummary,
          diagnostics: {
            count: diagnostics.length,
            failure_reasons: diagnostics.reduce((counts, item) => {
              if (item.reason) counts[item.reason] = (counts[item.reason] ?? 0) + 1;
              return counts;
            }, {}),
            max_fb_error_px: Math.max(0, ...diagnostics.map(item => item.fbError ?? 0)),
          },
        };
      }),
    });
  }
}

const groups = {};
for (const [key, aggregate] of grouped) groups[key] = finishAggregate(aggregate);
const methods = {};
for (const [name, aggregate] of methodAggregates) methods[name] = finishAggregate(aggregate);
const head = execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim();

console.log(JSON.stringify({
  evidence: "synthetic-only; Node runtime, not browser, CVAT or DMD",
  protocol: {
    fixture_version: config.fixture_version,
    config_sha256: configHash,
    source_head: head,
    random_seeds: config.validation_seeds,
    locked_lk: config.locked_lk,
    scheduler_budget_ms: config.scheduler_budget_ms,
    algorithm_versions: config.algorithm_versions,
    selected_case_filter: caseFilter,
    cases_in_protocol: config.cases.length,
    gross_error_definition: `Euclidean localization error > ${config.gross_error_threshold_px}px on eligible synthetic points; study statistic only, not a guideline threshold`,
    eligibility: "Known source coordinate, known in-frame target coordinate, and observable target patch; out-of-frame, synthetic occlusion, low-texture/aperture unobservable cases, and missing source coordinates are reported separately.",
    methods: config.methods.map(({name, method, ...options}) => ({name, method, ...options})),
  },
  environment: {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0]?.model ?? "unknown",
  },
  totals: {
    cases: scenarios.length,
    seeds: config.validation_seeds.length,
    method_runs: results.length * config.methods.length,
  },
  aggregate_by_method: methods,
  aggregate_by_group_and_method: groups,
  results,
}, null, 2));
