import {writeFile} from "node:fs/promises";
import {performance} from "node:perf_hooks";
import {proposeGeometryRecovery} from "./geometry-recovery.mjs";

const NEIGHBOR_ANCHORS = [
  {x: 20, y: 25}, {x: 40, y: 15}, {x: 62, y: 24},
  {x: 18, y: 50}, {x: 43, y: 65}, {x: 64, y: 52},
];
const transform = (p, s, a, tx, ty) => ({x: s * (Math.cos(a) * p.x - Math.sin(a) * p.y) + tx,
  y: s * (Math.sin(a) * p.x + Math.cos(a) * p.y) + ty});
const SEED = 461211;

function makeCase(split, id, spec) {
  const targetAnchor = {x: 40, y: 40};
  const neighbors = NEIGHBOR_ANCHORS.map((anchor, index) => ({
    semanticId: index + 1,
    faceId: "synthetic-driver",
    anchor,
    current: transform(anchor, spec.scale, spec.rotation, spec.tx, spec.ty),
    reliability: 0.95 - index * 0.015,
    state: "proposed",
    visibility: "unknown",
  }));
  for (const index of spec.outliers ?? []) neighbors[index].current = {x: 130 - index * 3, y: 5 + index * 11};
  if (spec.eligible === false) neighbors.splice(2);
  const target = transform(targetAnchor, spec.scale, spec.rotation, spec.tx, spec.ty);
  return {split, id, targetAnchor, target, neighbors, semanticNeighbors: [1, 2, 3, 4, 5, 6],
    eligible: spec.eligible !== false};
}

// Thresholds/config are fixed in source before this run. Holdout cases are never used for selection.
const cases = [
  makeCase("dev", "d-translation-1", {scale: 1, rotation: 0, tx: 5, ty: -3}),
  makeCase("dev", "d-translation-2", {scale: 1, rotation: 0, tx: -4, ty: 6}),
  makeCase("dev", "d-rotation", {scale: 1, rotation: 0.22, tx: 3, ty: -2}),
  makeCase("dev", "d-scale", {scale: 1.08, rotation: -0.12, tx: 4, ty: 1}),
  makeCase("dev", "d-similarity", {scale: 0.94, rotation: 0.28, tx: -2, ty: 5}),
  makeCase("dev", "d-one-outlier", {scale: 1.04, rotation: 0.18, tx: 2, ty: 2, outliers: [4]}),
  makeCase("dev", "d-two-outliers", {scale: 0.98, rotation: -0.17, tx: 1, ty: -3, outliers: [1, 5]}),
  makeCase("dev", "d-insufficient-neighbors", {scale: 1, rotation: 0, tx: 0, ty: 0, eligible: false}),
  makeCase("holdout", "h-translation", {scale: 1, rotation: 0, tx: 6, ty: 2}),
  makeCase("holdout", "h-similarity", {scale: 0.9, rotation: -0.31, tx: -3, ty: 4}),
  makeCase("holdout", "h-one-outlier", {scale: 1.12, rotation: 0.2, tx: 1, ty: 3, outliers: [2]}),
  makeCase("holdout", "h-two-outliers", {scale: 1.02, rotation: -0.2, tx: -1, ty: 2, outliers: [0, 5]}),
];

function makeInput(item, method) {
  const anchorKey = {sequenceId: `synthetic-${item.split}`, faceId: "synthetic-driver", frameIndex: 0};
  const targetKey = {sequenceId: `synthetic-${item.split}`, faceId: "synthetic-driver", frameIndex: 1};
  const humanSeedHash = `synthetic-seed-${SEED}`;
  return {method, targetSemanticId: 7, semanticNeighbors: item.semanticNeighbors,
    targetAnchor: item.targetAnchor, anchorKey, targetKey, humanSeedHash,
    generation: 1, lineage: {anchorKey, targetKey, generation: 1, humanSeedHash}, imageSize: {width: 160, height: 120},
    baseline: {state: "lost", position: null, visibility: "unknown"}, neighbors: item.neighbors};
}

function percentile(sorted, p) { return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]; }
function evaluate(method, split) {
  const subset = cases.filter((item) => item.split === split);
  const rows = subset.map((item) => {
    const result = proposeGeometryRecovery(makeInput(item, method));
    const error = result.proposal ? Math.hypot(result.proposal.x - item.target.x, result.proposal.y - item.target.y) : null;
    return {id: item.id, eligible: item.eligible, status: result.status, errorPx: error,
      correctAccepted: Boolean(item.eligible && error != null && error <= 2)};
  });
  const eligible = rows.filter((row) => row.eligible).length;
  const accepted = rows.filter((row) => row.eligible && row.status === "RECOVERY_PROPOSAL");
  const correct = accepted.filter((row) => row.correctAccepted).length;
  const ineligibleAccepted = rows.filter((row) => !row.eligible && row.status === "RECOVERY_PROPOSAL").length;
  const rejectedEligible = rows.filter((row) => row.eligible && row.status !== "RECOVERY_PROPOSAL").length;
  const errors = accepted.map((row) => row.errorPx);
  const sorted = [...errors].sort((a, b) => a - b);
  const pck = (threshold) => eligible ? rows.filter((row) => row.eligible && row.errorPx != null && row.errorPx <= threshold).length / eligible : null;
  return {eligible, accepted: accepted.length, correctAccepted: correct,
    precision: accepted.length ? correct / accepted.length : null,
    recall: eligible ? correct / eligible : null,
    coverage: eligible ? accepted.length / eligible : null,
    falseAccepted: accepted.length - correct,
    ineligibleAccepted,
    rejectedEligible,
    pckAt2: pck(2), pckAt5: pck(5), pckAt10: pck(10),
    meanErrorPx: errors.length ? errors.reduce((a, b) => a + b, 0) / errors.length : null,
    medianErrorPx: errors.length ? percentile(sorted, 0.5) : null,
    p95ErrorPx: errors.length ? percentile(sorted, 0.95) : null,
    maxErrorPx: errors.length ? sorted.at(-1) : null,
    rows};
}

function measureRuntime(method) {
  const inputs = cases.filter((item) => item.split === "dev").map((item) => makeInput(item, method));
  for (let warmup = 0; warmup < 100; warmup++) for (const input of inputs) proposeGeometryRecovery(input);
  const samples = [];
  const repetitionsPerSample = 100;
  for (let repeat = 0; repeat < 20; repeat++) {
    const start = performance.now();
    for (let iteration = 0; iteration < repetitionsPerSample; iteration++) {
      for (const input of inputs) proposeGeometryRecovery(input);
    }
    samples.push((performance.now() - start) / (inputs.length * repetitionsPerSample));
  }
  samples.sort((a, b) => a - b);
  return {unit: "ms/case; geometry-only", repeats: samples.length, casesPerSample: inputs.length * repetitionsPerSample,
    mean: samples.reduce((a, b) => a + b, 0) / samples.length,
    median: percentile(samples, 0.5), p95: percentile(samples, 0.95)};
}

const methods = ["G1", "G2", "G3"];
const report = {schema: "vf046-geometry-recovery-synthetic-v1", experimentId: "VF046-GREC-SYNTH-20261211-01",
  status: "SYNTHETIC_ONLY", seed: SEED, node: process.version,
  protocol: {thresholdsFixedInSource: true, holdoutUsedForSelection: false, correctIfErrorAtMostPx: 2,
    negativeCaseIsIneligibleAndIsNotCountedAsCorrect: true, memory: "NOT_MEASURED",
    note: "Synthetic coordinates; no DMD, gold, hidden labels, image payload or R02 artifacts."},
  results: Object.fromEntries(methods.map((method) => [method, {
    dev: evaluate(method, "dev"), lockedSyntheticHoldout: evaluate(method, "holdout"), runtimeDev: measureRuntime(method),
  }]))};

const output = process.argv[2];
if (output) {
  try { await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, {flag: "wx"}); }
  catch (error) { console.error(`Refusing output: ${error.message}`); process.exitCode = 1; }
}
if (!process.exitCode) console.log(JSON.stringify(report));
