#!/usr/bin/env node
// Analyze immutable P2 output freezes only. Never reads images, seeds, gold, or evaluation labels.
import {createHash, randomUUID} from "node:crypto";
import {readFile, readdir, realpath, mkdir, writeFile, lstat, rename, rm} from "node:fs/promises";
import {basename, dirname, isAbsolute, join, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const SEQUENCES = ["S01", "S02"];
const VARIANTS = ["A00", "A10", "A01", "A11"];
const BALANCED_ORDER = {
  S01: {r1: ["A00", "A10", "A11", "A01"], r2: ["A10", "A11", "A01", "A00"], r3: ["A11", "A01", "A00", "A10"]},
  S02: {r1: ["A11", "A01", "A00", "A10"], r2: ["A01", "A00", "A10", "A11"], r3: ["A00", "A10", "A11", "A01"]},
};
const EXPECTED_IDS = Array.from({length: 50}, (_, id) => id);
const P2_SOURCE_HEAD = "893eab9455117daa367cb5a0036f796c159d21ca";
const P2_CONFIG_HASHES = {
  A00: "c144aeeb534fdfd24a0831c94bf7368aa175a52a50300c87884adb65ef50f723",
  A10: "4e167cf56852d687e1ca2222a210053ffd73898a3de1cdb8b508c4cc1a1a5a32",
  A01: "7ae84529b6e70f90dbd4b33676bed58ecd17b6ac99242335d884d3ca65fb93a8",
  A11: "c5560370ad11f43ff4965b517aac4959a46092404faca9a0999a84ad385a4c21",
};
const P2_FLAGS = {A00: [false, false], A10: [true, false], A01: [false, true], A11: [true, true]};
const P2_NUMERICAL_CONFIG = {
  windowSize: 21, maxLevel: 3, maxIterations: 30, epsilon: 0.01,
  minEigenvalue: 1e-5, fbThreshold: 2, coarseSearchEnabled: true,
  coarseSearchRadius: 4, coarseSearchMinMargin: 1e-5,
};
const TRACKER_STAGES = ["input_validation", "rgba_to_gray", "gaussian_pyramid", "coarse_search", "lk_forward", "lk_backward", "fb_check", "output_validation", "unattributed"];
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function median(values) { return quantile(values, 0.5); }
function quantile(values, probability) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(probability * sorted.length) - 1)];
}
function mean(values) { return values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null; }
function csvCell(value) {
  if (value === null || value === undefined) return "";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
function csv(rows, columns) {
  columns ??= rows.length ? Object.keys(rows[0]) : [];
  return `${[columns.join(","), ...rows.map(row => columns.map(column => csvCell(row[column])).join(","))].join("\n")}\n`;
}
function within(parent, candidate) {
  const rel = relative(parent, candidate);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel));
}
async function safeDirectory(root, directory, label) {
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error(`${label}: expected a real directory`);
  const canonical = await realpath(directory);
  if (!within(root, canonical)) throw new Error(`${label}: directory escapes P2 input root`);
  return canonical;
}
function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === "--help") { args.help = true; continue; }
    if (!["--input-root", "--out"].includes(key) || !argv[i + 1] || argv[i + 1].startsWith("--")) {
      throw new Error(`Expected --input-root <P2 freezes> and --out <new report directory>; got ${key}`);
    }
    args[key.slice(2)] = argv[++i];
  }
  return args;
}

async function verifyChecksums(directory) {
  const manifestPath = join(directory, "checksums.sha256");
  const manifestInfo = await lstat(manifestPath);
  if (!manifestInfo.isFile() || manifestInfo.isSymbolicLink() || manifestInfo.nlink !== 1) throw new Error(`${directory}: refusing non-regular checksum manifest`);
  const manifest = await readFile(manifestPath, "utf8");
  const entries = new Map();
  for (const line of manifest.trimEnd().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64})  ([^\r\n]+)$/i.exec(line);
    if (!match || entries.has(match[2])) throw new Error(`${directory}: malformed/duplicate checksum row`);
    entries.set(match[2], match[1].toLowerCase());
  }
  if (!entries.size) throw new Error(`${directory}: empty checksum manifest`);
  for (const [name, expected] of entries) {
    if (name.includes("..") || name.includes("/") || name.includes("\\")) throw new Error(`${directory}: unsafe checksum path`);
    const artifactPath = join(directory, name);
    const info = await lstat(artifactPath);
    if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1) throw new Error(`${directory}: refusing non-regular artifact ${name}`);
    if (sha256(await readFile(artifactPath)) !== expected) throw new Error(`${directory}: checksum mismatch for ${name}`);
  }
  return entries;
}

function validatePredictions(predictions, freeze, synthetic) {
  if (!Array.isArray(predictions)) throw new Error("Prediction artifact must be an array");
  const expectedFrames = synthetic ? predictions.length : 119;
  if (!Array.isArray(predictions) || predictions.length !== expectedFrames || !predictions.length) {
    throw new Error(`${freeze.batch_sequence}: expected ${expectedFrames} target prediction frames`);
  }
  const first = predictions[0];
  if (new Set(predictions.map(frame => frame.frame_index)).size !== predictions.length) throw new Error("Duplicate prediction frame index");
  for (const [index, frame] of predictions.entries()) {
    if (frame.sequence_id !== freeze.batch_sequence || frame.points?.length !== 50 ||
        JSON.stringify(frame.points.map(point => point.semantic_id)) !== JSON.stringify(EXPECTED_IDS)) {
      throw new Error(`${freeze.batch_sequence}: invalid 50-ID prediction at row ${index}`);
    }
    if (index && (frame.frame_index !== predictions[index - 1].frame_index + 1 ||
        frame.original_frame !== predictions[index - 1].original_frame + 1)) throw new Error("Prediction frame order/gap mismatch");
    for (const point of frame.points) {
      if (!["proposed", "lost"].includes(point.state)) throw new Error("Unsupported prediction state");
      if (point.state === "lost" && (point.x !== null || point.y !== null || point.visibility !== "unknown")) {
        throw new Error("Lost slot must preserve null coordinates and unknown visibility");
      }
      if (point.state === "proposed" && (!Number.isFinite(point.x) || !Number.isFinite(point.y))) throw new Error("Invalid proposed coordinate");
    }
  }
  if (!synthetic && (predictions.length !== 119 || first.original_frame !== freeze.original_frame_range[0] + 1)) {
    throw new Error("Reviewed-seed sequence must contain exactly 119 mapped target frames");
  }
}

function validateTrustedP2Config(configured, freeze, variant, synthetic) {
  if (synthetic) return;
  const config = configured.effective_config;
  const [forwardBackwardEnabled, ambiguityRejectionEnabled] = P2_FLAGS[variant];
  const expected = {
    algorithm: `lucas-kanade-pyramidal-p2-${variant}`,
    method: "m1",
    config: P2_NUMERICAL_CONFIG,
    experiment: {variant, forwardBackwardEnabled, ambiguityRejectionEnabled},
    ablation: {pyramidFallbackEnabled: true, ambiguityRejectionEnabled,
      backwardInitializationEnabled: true, coarsePatchNormalizationEnabled: false},
    pyramidReuseEnabled: false,
  };
  if (JSON.stringify(config) !== JSON.stringify(expected) || configured.algorithm !== expected.algorithm ||
      configured.config_hash !== P2_CONFIG_HASHES[variant]) {
    throw new Error(`${freeze.batch_sequence}/${variant}: effective config differs from trusted P2-r01 preflight`);
  }
  if (freeze.source_head !== P2_SOURCE_HEAD) {
    throw new Error(`${freeze.batch_sequence}/${variant}: real P2 source_head differs from the locked benchmark source`);
  }
}

function validateDiagnostics(rows, predictions, freeze, variant, synthetic) {
  const sequence = freeze.batch_sequence;
  const expectedRows = predictions.length * 50;
  if (!Array.isArray(rows) || rows.length !== expectedRows) {
    throw new Error(`${sequence}/${variant}: expected ${expectedRows} point diagnostics`);
  }
  const seen = new Set();
  for (let frameIndex = 0; frameIndex < predictions.length; frameIndex++) {
    const frame = predictions[frameIndex];
    for (const semanticId of EXPECTED_IDS) {
      const trace = rows.find(row => row.nextFrameIndex === frame.frame_index && row.semanticId === semanticId);
      const key = `${sequence}/${frame.original_frame}/${frame.face_id}/${semanticId}`;
      if (!trace || seen.has(key)) throw new Error(`${sequence}/${variant}: missing/duplicate diagnostic key ${key}`);
      seen.add(key);
      const point = frame.points[semanticId];
      if ((!synthetic && (trace.sequenceId !== sequence || trace.faceId !== frame.face_id || trace.method !== `P2_${variant}` ||
          trace.targetOriginalFrame !== frame.original_frame)) || trace.currentState !== point.state ||
          trace.backwardAttempted !== (trace.backwardStatus !== null)) {
        throw new Error(`${sequence}/${variant}: diagnostic identity/state mismatch at ${key}`);
      }
      if (!synthetic && (trace.faceId !== "driver" || trace.sourceOriginalFrame !== frame.original_frame - 1)) {
        throw new Error(`${sequence}/${variant}: real diagnostic frame/face mapping mismatch at ${key}`);
      }
      if (!synthetic) {
        const previous = frameIndex ? predictions[frameIndex - 1].points[semanticId].state : "seed";
        if (trace.previousState !== previous || trace.forwardAttempted !== (trace.forwardStatus !== null) ||
            (trace.backwardAttempted && (!trace.forwardAttempted || trace.forwardStatus !== true)) ||
            (trace.currentState === "lost" && trace.previousState === "lost" &&
              (!trace.carriedLoss || trace.rawReason !== "source-point-lost" || trace.firstLossOriginalFrame !== null)) ||
            (trace.currentState === "lost" && trace.previousState !== "lost" &&
              (trace.carriedLoss || trace.firstLossOriginalFrame !== frame.original_frame)) ||
            (trace.currentState === "proposed" && (trace.carriedLoss || trace.firstLossOriginalFrame !== null))) {
          throw new Error(`${sequence}/${variant}: diagnostic state/loss transition mismatch at ${key}`);
        }
        if (trace.backwardAttempted && trace.backwardStatus === true &&
            (!Number.isFinite(trace.fbError) || !Number.isFinite(trace.fbThreshold))) {
          throw new Error(`${sequence}/${variant}: successful backward attempt lacks FB check at ${key}`);
        }
        if (!trace.backwardAttempted && (trace.fbError !== null || trace.backwardReason !== null)) {
          throw new Error(`${sequence}/${variant}: skipped backward pass reports backward/FB results at ${key}`);
        }
      }
      if (trace.forwardAttempted !== (trace.forwardStatus !== null) && trace.forwardStatus !== "not-run") {
        throw new Error(`${sequence}/${variant}: forward attempt/status mismatch at ${key}`);
      }
      if (trace.firstLossOriginalFrame !== null && trace.firstLossOriginalFrame !== frame.original_frame) {
        throw new Error(`${sequence}/${variant}: first-loss event is not attached to the current target frame at ${key}`);
      }
      if (trace.carriedLoss && (trace.rawReason !== "source-point-lost" || trace.currentState !== "lost")) {
        throw new Error(`${sequence}/${variant}: invalid carried-loss transition at ${key}`);
      }
    }
  }
}

function validateLineage(lineage, predictions, freeze, configured, variant, synthetic) {
  const sequence = freeze.batch_sequence;
  const seedFrame = freeze.original_frame_range[0];
  const revision = freeze.seed?.revision;
  for (const [index, row] of lineage.entries()) {
    const frame = predictions[index];
    const trace = row?.lineage;
    if (row?.target?.sequenceId !== sequence || row.target.frameIndex !== frame.frame_index ||
        row.target_original_frame !== frame.original_frame || row.source_draft_key?.sequenceId !== sequence ||
        row.source_draft_key?.frameIndex !== frame.frame_index - 1 || row.source_draft_key?.revision !== revision ||
        row.source_frame_index !== frame.original_frame - 1 || row.target?.revision !== revision ||
        !trace || trace.humanSeed?.sequenceId !== sequence || trace.humanSeed.originalFrame !== seedFrame ||
        trace.parentOriginalFrame !== frame.original_frame - 1 ||
        trace.hops !== index + 1 || trace.method !== "M1" ||
        trace.algorithm !== configured.algorithm || trace.configHash !== configured.config_hash ||
        !Number.isSafeInteger(trace.generation) || trace.generation < 1 || !Number.isFinite(row.runtime_ms) || row.runtime_ms < 0) {
      throw new Error(`${sequence}/${variant}: lineage identity/chain mismatch at original frame ${frame.original_frame}`);
    }
    if (!Array.isArray(row.loss_reasons)) throw new Error(`${sequence}/${variant}: malformed lineage loss reasons`);
    const seen = new Set();
    for (const loss of row.loss_reasons) {
      const key = `${loss?.faceId}/${loss?.semanticId}`;
      if (loss?.faceId !== frame.face_id || !EXPECTED_IDS.includes(loss.semanticId) ||
          typeof loss.reason !== "string" || !loss.reason || seen.has(key) ||
          frame.points[loss.semanticId]?.state !== "lost") {
        throw new Error(`${sequence}/${variant}: invalid/duplicate lineage loss reason at ${frame.original_frame}/${key}`);
      }
      seen.add(key);
    }
    for (const point of frame.points) {
      const key = `${frame.face_id}/${point.semantic_id}`;
      if ((point.state === "lost") !== seen.has(key)) {
        throw new Error(`${sequence}/${variant}: lineage loss list disagrees with prediction at ${frame.original_frame}/${key}`);
      }
    }
  }
}

function validateStages(stages, predictions, sequence, variant) {
  for (const [index, row] of stages.entries()) {
    const expected = predictions[index];
    if (row.nextFrameIndex !== expected.frame_index || row.previousFrameIndex !== expected.frame_index - 1 ||
        !Number.isFinite(row.trackerMs) || row.trackerMs < 0 || !Number.isFinite(row.unattributedMs) || row.unattributedMs < 0 ||
        !Number.isSafeInteger(row.schedulerYieldCount) || row.schedulerYieldCount < 0 ||
        !Number.isFinite(row.schedulerWaitMs) || row.schedulerWaitMs < 0 ||
        !row.stagesMs || Object.values(row.stagesMs).some(value => !Number.isFinite(value) || value < 0)) {
      throw new Error(`${sequence}/${variant}: invalid stage timing at target frame ${expected.original_frame}`);
    }
    const attributed = Object.values(row.stagesMs).reduce((sum, value) => sum + value, 0);
    if (Math.abs(row.trackerMs - attributed - row.unattributedMs) > Math.max(1e-5, row.trackerMs * 1e-8)) {
      throw new Error(`${sequence}/${variant}: stage timing does not reconcile at target frame ${expected.original_frame}`);
    }
  }
}

async function readRun(directory, sequence, variant, repeat) {
  const checksumEntries = await verifyChecksums(directory);
  const freeze = JSON.parse(await readFile(join(directory, "freeze.json"), "utf8"));
  if (freeze.schema !== "vf046-offline-freeze-v1" || freeze.batch_sequence !== sequence || freeze.ablation_variant !== variant) {
    throw new Error(`${sequence}/${variant}/${repeat}: freeze identity mismatch`);
  }
  const synthetic = freeze.evidence_class === "synthetic-fixture";
  if (freeze.repeat_id !== repeat || !Number.isSafeInteger(freeze.run_order) || freeze.run_order < 1 || freeze.run_order > 4) {
    throw new Error(`${sequence}/${variant}/${repeat}: repeat ID/run order metadata mismatch`);
  }
  if (freeze.experiment_options?.diagnostics !== true) throw new Error(`${sequence}/${variant}/${repeat}: P2 diagnostics must be enabled`);
  const key = `P2_${variant}`;
  const configured = freeze.methods?.[key];
  if (!configured || configured.effective_config?.experiment?.variant !== variant ||
      configured.effective_config.method !== "m1") {
    throw new Error(`${sequence}/${variant}/${repeat}: missing experimental effective config`);
  }
  if (sha256(Buffer.from(JSON.stringify(configured.effective_config), "utf8")) !== configured.config_hash) {
    throw new Error(`${sequence}/${variant}/${repeat}: effective config hash mismatch`);
  }
  if (configured.effective_config.pyramidReuseEnabled !== Boolean(freeze.experiment_options.pyramid_reuse)) {
    throw new Error(`${sequence}/${variant}/${repeat}: cache setting differs from effective config`);
  }
  validateTrustedP2Config(configured, freeze, variant, synthetic);
  const summary = JSON.parse(await readFile(join(directory, `run_${sequence}.json`), "utf8"));
  const summaryRun = summary.algorithms?.[key];
  const predictionFile = summaryRun?.prediction_file;
  const lineageFile = summaryRun?.lineage_file;
  if (typeof predictionFile !== "string" || typeof lineageFile !== "string") {
    throw new Error(`${sequence}/${variant}/${repeat}: summary omits prediction/lineage file identity`);
  }
  for (const name of ["freeze.json", predictionFile, lineageFile,
    `diagnostics_${sequence}_${key}.json`, `stages_${sequence}_${key}.json`, `run_${sequence}.json`]) {
    if (!checksumEntries.has(name)) throw new Error(`${sequence}/${variant}/${repeat}: checksum manifest omits ${name}`);
  }
  const predictionBytes = await readFile(join(directory, predictionFile));
  const predictions = JSON.parse(predictionBytes.toString("utf8"));
  validatePredictions(predictions, freeze, synthetic);
  const lineage = JSON.parse(await readFile(join(directory, lineageFile), "utf8"));
  const diagnostics = JSON.parse(await readFile(join(directory, `diagnostics_${sequence}_${key}.json`), "utf8"));
  const stages = JSON.parse(await readFile(join(directory, `stages_${sequence}_${key}.json`), "utf8"));
  if (!Array.isArray(lineage) || lineage.length !== predictions.length || diagnostics.status !== "complete" ||
      !Array.isArray(diagnostics.rows) || stages.status !== "complete" || !Array.isArray(stages.rows) ||
      stages.rows.length !== predictions.length) throw new Error(`${sequence}/${variant}/${repeat}: incomplete lineage/diagnostic/stage artifacts`);
  validateDiagnostics(diagnostics.rows, predictions, freeze, variant, synthetic);
  validateLineage(lineage, predictions, freeze, configured, variant, synthetic);
  validateStages(stages.rows, predictions, sequence, variant);
  if (!summaryRun || summaryRun.config_hash !== configured.config_hash) throw new Error(`${sequence}/${variant}/${repeat}: summary config hash mismatch`);
  for (const trace of diagnostics.rows) {
    if (Boolean(trace.backwardAttempted) !== (trace.backwardStatus !== null)) {
      throw new Error(`${sequence}/${variant}/${repeat}: backward diagnostic does not match execution result`);
    }
    if (!configured.effective_config.experiment.forwardBackwardEnabled && trace.backwardAttempted) {
      throw new Error(`${sequence}/${variant}/${repeat}: FB-off variant attempted backward LK`);
    }
    if (trace.rawReason === "ambiguous-coarse-match") {
      if (!configured.effective_config.experiment.ambiguityRejectionEnabled) {
        throw new Error(`${sequence}/${variant}/${repeat}: ambiguity-off variant reports a rejection`);
      }
      const target = predictions.find(frame => frame.frame_index === trace.nextFrameIndex);
      const point = target?.points.find(item => item.semantic_id === trace.semanticId);
      if (point?.state !== "lost") throw new Error(`${sequence}/${variant}/${repeat}: rejected ambiguous point is not lost`);
    }
  }
  const newLosses = diagnostics.rows.filter(row => row.firstLossOriginalFrame !== null);
  const proposed = predictions.reduce((n, frame) => n + frame.points.filter(point => point.state === "proposed").length, 0);
  const lost = predictions.length * 50 - proposed;
  const seedOutside = diagnostics.rows.filter(row => row.rawReason === "seed-outside").length;
  const lossRows = newLosses.map(row => ({sequence, variant, repeat, original_frame: row.firstLossOriginalFrame,
    face_id: row.faceId, semantic_id: row.semanticId, failure_stage: row.failureStage,
    raw_reason: row.rawReason, shared_reason: row.sharedReason}));
  const survivalRows = EXPECTED_IDS.map(semanticId => {
    const slots = predictions.flatMap(frame => frame.points.filter(point => point.semantic_id === semanticId)
      .map(point => ({frame, point})));
    const valid = slots.filter(item => item.point.state === "proposed");
    const firstLost = lossRows.find(row => row.semantic_id === semanticId);
    return {sequence, variant, repeat, face_id: predictions[0].face_id, semantic_id: semanticId,
      proposed_frames: valid.length, first_loss_original_frame: firstLost?.original_frame ?? null,
      last_valid_original_frame: valid.at(-1)?.frame.original_frame ?? null,
      survives_last_frame: valid.length === predictions.length};
  });
  const steps = stages.rows.map(row => ({...row, trackerMs: Number(row.trackerMs), stagesMs: row.stagesMs ?? {}}));
  const perStep = steps.map(row => row.trackerMs);
  const runtime = summaryRun.elapsed_ms;
  return {sequence, variant, repeat, freeze, key, configHash: configured.config_hash,
    predictionHash: sha256(predictionBytes), predictionBytes: predictionBytes.length,
    evidenceClass: freeze.evidence_class, slots: predictions.length * 50, proposed, lost, seedOutside,
    coverage: proposed / (predictions.length * 50), newLossEvents: newLosses.length,
    carriedLossSlots: diagnostics.rows.filter(row => row.carriedLoss).length,
    runtimeMs: runtime, endToEndMs: summary.elapsedMs ?? null,
    stepCount: perStep.length, stepMeanMs: mean(perStep), stepMedianMs: median(perStep), stepP95Ms: quantile(perStep, 0.95),
    activeForward: diagnostics.rows.filter(row => row.forwardAttempted).length,
    activeBackward: diagnostics.rows.filter(row => row.backwardAttempted).length,
    schedulerYieldCount: steps.reduce((sum, row) => sum + (row.schedulerYieldCount ?? 0), 0),
    schedulerWaitMs: steps.reduce((sum, row) => sum + (row.schedulerWaitMs ?? 0), 0),
    predictions, diagnostics: diagnostics.rows, steps, lossRows, survivalRows};
}

function pairwiseRows(a, b, comparisonId, canonical) {
  const rows = [];
  let commonProposed = 0, commonLost = 0, proposedToLost = 0, lostToProposed = 0;
  let exactCoordinates = 0, firstDivergence = null;
  const divergences = [];
  for (let frameIndex = 0; frameIndex < a.predictions.length; frameIndex++) {
    const left = a.predictions[frameIndex], right = b.predictions[frameIndex];
    for (let id = 0; id < 50; id++) {
      const p = left.points[id], q = right.points[id];
      const sameState = p.state === q.state;
      if (p.state === "proposed" && q.state === "proposed") {
        commonProposed++;
        const distance = Math.hypot(p.x - q.x, p.y - q.y);
        divergences.push(distance);
        if (distance === 0) exactCoordinates++;
      } else if (p.state === "lost" && q.state === "lost") commonLost++;
      else if (p.state === "proposed") proposedToLost++;
      else lostToProposed++;
      if ((!sameState || (p.state === "proposed" && (p.x !== q.x || p.y !== q.y))) && firstDivergence === null) {
        firstDivergence = left.original_frame;
      }
      rows.push({comparison_id: comparisonId, sequence: a.sequence, left_variant: a.variant,
        right_variant: b.variant, left_repeat: a.repeat, right_repeat: b.repeat, canonical_repeat: canonical,
        original_frame: left.original_frame, face_id: left.face_id, semantic_id: id,
        left_state: p.state, right_state: q.state, left_x: p.x, left_y: p.y, right_x: q.x, right_y: q.y,
        coordinate_divergence_px: p.state === "proposed" && q.state === "proposed" ? Math.hypot(p.x - q.x, p.y - q.y) : null});
    }
  }
  const aggregate = {comparison_id: comparisonId, sequence: a.sequence, left_variant: a.variant, right_variant: b.variant,
    left_repeat: a.repeat, right_repeat: b.repeat, canonical_repeat: canonical,
    common_proposed: commonProposed, common_lost: commonLost, proposed_to_lost: proposedToLost,
    lost_to_proposed: lostToProposed, exact_coordinate_matches: exactCoordinates,
    median_coordinate_divergence_px: median(divergences), p95_coordinate_divergence_px: quantile(divergences, 0.95),
    max_coordinate_divergence_px: divergences.length ? Math.max(...divergences) : null,
    first_divergence_original_frame: firstDivergence};
  return {aggregate, rows};
}

function summarize(runs) {
  const byCell = new Map();
  for (const run of runs) {
    const key = `${run.sequence}/${run.variant}`;
    if (!byCell.has(key)) byCell.set(key, []);
    byCell.get(key).push(run);
  }
  const cellRows = [];
  for (const [key, cell] of byCell) {
    const [sequence, variant] = key.split("/");
    const repeatHashes = new Set(cell.map(run => run.predictionHash));
    cellRows.push({sequence, variant, repeats: cell.length, repeat_predictions_identical: repeatHashes.size === 1,
      canonical_repeat: repeatHashes.size === 1 ? cell.find(run => run.repeat === "r1")?.repeat ?? null : null,
      mean_runtime_ms: mean(cell.map(run => run.runtimeMs)), median_runtime_ms: median(cell.map(run => run.runtimeMs)),
      p95_runtime_ms: quantile(cell.map(run => run.runtimeMs), 0.95),
      mean_coverage: mean(cell.map(run => run.coverage)), mean_new_loss_events: mean(cell.map(run => run.newLossEvents))});
  }
  const pairAggregates = [], pairRows = [];
  for (const sequence of SEQUENCES) {
    const cells = VARIANTS.map(variant => byCell.get(`${sequence}/${variant}`));
    for (let i = 0; i < VARIANTS.length; i++) for (let j = i + 1; j < VARIANTS.length; j++) {
      const left = cells[i], right = cells[j];
      const deterministic = left.every(run => run.predictionHash === left[0].predictionHash) &&
        right.every(run => run.predictionHash === right[0].predictionHash);
      const comparisons = deterministic
        ? [[left.find(run => run.repeat === "r1") ?? left[0], right.find(run => run.repeat === "r1") ?? right[0]]]
        : left.flatMap(a => right.map(b => [a, b]));
      for (const [a, b] of comparisons) {
        const id = `${sequence}_${a.variant}_vs_${b.variant}_${a.repeat}_vs_${b.repeat}`;
        const result = pairwiseRows(a, b, id, deterministic);
        pairAggregates.push(result.aggregate);
        pairRows.push(...result.rows);
      }
    }
  }
  const factorial = [];
  for (const sequence of SEQUENCES) {
    const values = Object.fromEntries(VARIANTS.map(variant => [variant, cellRows.find(row => row.sequence === sequence && row.variant === variant)]));
    for (const [metric, key, unit] of [["runtime", "mean_runtime_ms", "ms"], ["coverage", "mean_coverage", "proportion"], ["new_loss_events", "mean_new_loss_events", "events"]]) {
      const y = Object.fromEntries(VARIANTS.map(variant => [variant, values[variant][key]]));
      factorial.push({sequence, metric, unit,
        fb_effect_ambiguity_off: y.A10 - y.A00,
        fb_effect_ambiguity_on: y.A11 - y.A01,
        ambiguity_effect_fb_off: y.A01 - y.A00,
        ambiguity_effect_fb_on: y.A11 - y.A10,
        interaction: y.A11 - y.A10 - y.A01 + y.A00});
    }
  }
  return {cellRows, pairAggregates, pairRows, factorial};
}

function markdown(runs, summary) {
  const rows = summary.cellRows.map(row => `| ${row.sequence} | ${row.variant} | ${row.repeats} | ${row.median_runtime_ms?.toFixed(3) ?? "n/a"} | ${row.p95_runtime_ms?.toFixed(3) ?? "n/a"} | ${row.speedup_vs_A00?.toFixed(3) ?? "n/a"} | ${(100 * (row.runtime_reduction_vs_A00 ?? 0)).toFixed(3)}% | ${(100 * row.mean_coverage).toFixed(3)}% | ${row.mean_new_loss_events.toFixed(1)} | ${row.repeat_predictions_identical ? "yes" : "no"} |`).join("\n");
  return `# P2 ablation results\n\nEvidence class(es): ${[...new Set(runs.map(run => run.evidenceClass))].join(", ")}. These outputs contain tracking outcomes, not accuracy against ground truth. No NME or statistical significance is calculated.\n\nRuntime uses milliseconds; coverage is proposed slots divided by target slots. Loss events count first-loss events, not carried lost slots. Percentiles use nearest rank: sorted index ceil(p × n) − 1. Runtime and coverage are summarized by sequence and variant; no best repeat is selected. If prediction repeats differ, all cross-repeat pair comparisons are retained.\n\n| Sequence | Variant | Repeats | Median run ms | P95 run ms | Speedup vs A00 | Runtime reduction vs A00 | Mean coverage | Mean new loss events | Prediction repeats identical |\n|---|---|---:|---:|---:|---:|---:|---:|---:|---|\n${rows}\n\nPaired point divergence is a difference between predictions, not a ground-truth error. See the CSV artifacts for per-slot comparisons, stage timings, loss reasons, and factorial effects. Stage values are components of wall time; scheduler wait is included in wall/stage time and must not be added twice.\n`;
}

export async function analyzeP2(inputRoot) {
  const root = await realpath(inputRoot);
  if (/(^|[\\/])(gold|05_evaluation)([\\/]|$)/i.test(root)) throw new Error("Refusing to analyze gold/evaluation paths");
  const runs = [];
  let expectedRepeatIds = null;
  for (const sequence of SEQUENCES) {
    const sequenceRoot = await safeDirectory(root, join(root, sequence), sequence);
    const orderByRepeat = new Map();
    for (const variant of VARIANTS) {
      const variantRoot = await safeDirectory(root, join(sequenceRoot, variant), `${sequence}/${variant}`);
      const repeatDirs = (await readdir(variantRoot, {withFileTypes: true})).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
      if (!repeatDirs.length) throw new Error(`${sequence}/${variant}: no repeats`);
      if (!repeatDirs.includes("r1")) throw new Error(`${sequence}/${variant}: canonical repeat r1 is required`);
      if (expectedRepeatIds === null) expectedRepeatIds = repeatDirs;
      else if (JSON.stringify(repeatDirs) !== JSON.stringify(expectedRepeatIds)) throw new Error("Repeat IDs must be complete and aligned across all cells");
      for (const repeat of repeatDirs) {
        const repeatRoot = await safeDirectory(root, join(variantRoot, repeat), `${sequence}/${variant}/${repeat}`);
        const run = await readRun(repeatRoot, sequence, variant, repeat);
        runs.push(run);
        if (!orderByRepeat.has(repeat)) orderByRepeat.set(repeat, []);
        orderByRepeat.get(repeat).push(run);
      }
    }
    for (const [repeat, group] of orderByRepeat) {
      const planned = BALANCED_ORDER[sequence][repeat];
      const actual = [...group].sort((a, b) => a.freeze.run_order - b.freeze.run_order).map(run => run.variant);
      if (!planned || group.length !== 4 || JSON.stringify(actual) !== JSON.stringify(planned)) {
        throw new Error(`${sequence}/${repeat}: run order differs from the balanced schedule`);
      }
    }
  }
  const summary = summarize(runs);
  for (const sequence of SEQUENCES) {
    const baseline = summary.cellRows.find(row => row.sequence === sequence && row.variant === "A00");
    for (const row of summary.cellRows.filter(item => item.sequence === sequence)) {
      row.speedup_vs_A00 = row.median_runtime_ms > 0 ? baseline.median_runtime_ms / row.median_runtime_ms : null;
      row.runtime_reduction_vs_A00 = baseline.median_runtime_ms > 0
        ? (baseline.median_runtime_ms - row.median_runtime_ms) / baseline.median_runtime_ms : null;
    }
  }
  for (const sequence of SEQUENCES) {
    const group = runs.filter(run => run.sequence === sequence);
    for (const key of ["input_mapping_sha256", "input_checksums_manifest_sha256"]) {
      if (new Set(group.map(run => run.freeze[key])).size !== 1) throw new Error(`${sequence}: ${key} changes across variants/repeats`);
    }
    const seedKeys = group.map(run => JSON.stringify({revision: run.freeze.seed.revision, hash: run.freeze.seed.file_sha256}));
    if (new Set(seedKeys).size !== 1) throw new Error(`${sequence}: reviewed seed provenance changes across variants/repeats`);
  }
  const sharedRunSettings = runs.map(run => JSON.stringify({
    sourceHead: run.freeze.source_head,
    sourceHashes: run.freeze.source_sha256,
    runtimeHashes: run.freeze.build_provenance?.compiled_runtime_sha256,
    environment: {node: run.freeze.build_provenance?.node, platform: run.freeze.build_provenance?.platform,
      arch: run.freeze.build_provenance?.arch, osRelease: run.freeze.build_provenance?.os_release,
      cpuModel: run.freeze.build_provenance?.cpu_model, logicalCpuCount: run.freeze.build_provenance?.logical_cpu_count,
      totalMemoryBytes: run.freeze.build_provenance?.total_memory_bytes,
      scheduler: run.freeze.build_provenance?.scheduler, warmupPolicy: run.freeze.build_provenance?.warmup_policy},
    experimentOptions: {diagnostics: run.freeze.experiment_options?.diagnostics, pyramidReuse: run.freeze.experiment_options?.pyramid_reuse},
  }));
  if (new Set(sharedRunSettings).size !== 1) throw new Error("Source/runtime, environment, diagnostics, or cache settings differ across P2 cells");
  for (const sequence of SEQUENCES) {
    const configs = VARIANTS.map(variant => runs.find(run => run.sequence === sequence && run.variant === variant).freeze.methods[`P2_${variant}`].effective_config);
    const backbone = config => JSON.stringify({config: config.config, method: config.method,
      pyramidFallbackEnabled: config.ablation.pyramidFallbackEnabled,
      backwardInitializationEnabled: config.ablation.backwardInitializationEnabled,
      coarsePatchNormalizationEnabled: config.ablation.coarsePatchNormalizationEnabled,
      pyramidReuseEnabled: config.pyramidReuseEnabled});
    if (new Set(configs.map(backbone)).size !== 1) throw new Error(`${sequence}: non-factorial effective config differs across variants`);
    for (const [index, variant] of VARIANTS.entries()) {
      const expected = {A00: [false, false], A10: [true, false], A01: [false, true], A11: [true, true]}[variant];
      const actual = configs[index].experiment;
      if (actual.forwardBackwardEnabled !== expected[0] || actual.ambiguityRejectionEnabled !== expected[1]) {
        throw new Error(`${sequence}/${variant}: effective flag values do not match the approved truth table`);
      }
    }
  }
  return {runs, summary};
}

export async function writeP2Report(inputRoot, requestedOutput) {
  const repo = await realpath(repoRoot);
  const root = await realpath(inputRoot);
  const output = resolve(requestedOutput);
  const outputParent = await realpath(dirname(output));
  const canonicalOutput = resolve(outputParent, basename(output));
  if (within(repo, canonicalOutput)) throw new Error("Refusing to write P2 reports into the repository");
  if (within(root, canonicalOutput)) throw new Error("Report output must be separate from immutable input freezes");
  const result = await analyzeP2(root);
  const {runs, summary} = result;
  const artifacts = new Map([
    ["P2_ABLATION_REPORT.md", markdown(runs, summary)],
    ["benchmark_repeats.csv", csv(runs.map(run => ({sequence: run.sequence, variant: run.variant, repeat: run.repeat,
      run_order: run.freeze.run_order,
      evidence_class: run.evidenceClass, config_hash: run.configHash, prediction_sha256: run.predictionHash,
      target_slots: run.slots, proposed: run.proposed, lost: run.lost, seed_outside: run.seedOutside,
      coverage: run.coverage, new_loss_events: run.newLossEvents, carried_loss_slots: run.carriedLossSlots,
      runtime_ms: run.runtimeMs, end_to_end_ms: run.endToEndMs, step_count: run.stepCount,
      step_mean_ms: run.stepMeanMs, step_median_ms: run.stepMedianMs, step_p95_ms: run.stepP95Ms,
      forward_attempts: run.activeForward, backward_attempts: run.activeBackward})))],
    ["ablation_matrix.csv", csv(runs.map(run => ({sequence: run.sequence, variant: run.variant, repeat: run.repeat,
      forward_backward_enabled: run.freeze.methods[run.key].effective_config.experiment.forwardBackwardEnabled,
      ambiguity_rejection_enabled: run.freeze.methods[run.key].effective_config.experiment.ambiguityRejectionEnabled,
      config_hash: run.configHash, numerical_config: run.freeze.methods[run.key].effective_config.config})))],
    ["effective_config_comparison.json", `${JSON.stringify(Object.fromEntries(SEQUENCES.map(sequence => [sequence,
      Object.fromEntries(VARIANTS.map(variant => [variant, runs.find(run => run.sequence === sequence && run.variant === variant).freeze.methods[`P2_${variant}`]]))])), null, 2)}\n`],
    ["sequence_latency_summary.csv", csv(summary.cellRows, ["sequence", "variant", "repeats", "repeat_predictions_identical", "canonical_repeat", "mean_runtime_ms", "median_runtime_ms", "p95_runtime_ms", "speedup_vs_A00", "runtime_reduction_vs_A00", "mean_coverage", "mean_new_loss_events"])],
    ["coverage_summary.csv", csv(runs.map(run => ({sequence: run.sequence, variant: run.variant, repeat: run.repeat,
      expected_target_slots: run.slots, proposed: run.proposed, lost: run.lost, seed_outside: run.seedOutside,
      coverage: run.coverage, newly_lost_events: run.newLossEvents, carried_lost_slots: run.carriedLossSlots})))],
    ["loss_events.csv", csv(runs.flatMap(run => run.lossRows))],
    ["landmark_survival.csv", csv(runs.flatMap(run => run.survivalRows))],
    ["step_latency_summary.csv", csv(runs.map(run => ({sequence: run.sequence, variant: run.variant, repeat: run.repeat,
      steps: run.stepCount, mean_ms: run.stepMeanMs, median_ms: run.stepMedianMs, p95_ms: run.stepP95Ms})))],
    ["stage_profile.csv", csv(runs.flatMap(run => TRACKER_STAGES.map(stage => {
      const values = run.steps.map(row => stage === "unattributed" ? row.unattributedMs : row.stagesMs[stage]).filter(Number.isFinite);
      return {sequence: run.sequence, variant: run.variant, repeat: run.repeat, stage,
        execution_count: values.length, not_run: values.length === 0, mean_ms: mean(values), median_ms: median(values), p95_ms: quantile(values, 0.95)};
    })).concat(runs.map(run => ({sequence: run.sequence, variant: run.variant, repeat: run.repeat,
      stage: "scheduler_wait", execution_count: run.stepCount, not_run: false,
      mean_ms: run.stepCount ? run.schedulerWaitMs / run.stepCount : null,
      median_ms: null, p95_ms: null, total_scheduler_yields: run.schedulerYieldCount,
      total_scheduler_wait_ms: run.schedulerWaitMs}))), ["sequence", "variant", "repeat", "stage", "execution_count", "not_run", "mean_ms", "median_ms", "p95_ms", "total_scheduler_yields", "total_scheduler_wait_ms"])],
    ["prediction_pairwise_differences.csv", csv(summary.pairRows, ["comparison_id", "sequence", "left_variant", "right_variant", "left_repeat", "right_repeat", "canonical_repeat", "original_frame", "face_id", "semantic_id", "left_state", "right_state", "left_x", "left_y", "right_x", "right_y", "coordinate_divergence_px"])],
    ["pairwise_summary.csv", csv(summary.pairAggregates)],
    ["factorial_effects.csv", csv(summary.factorial)],
    ["provenance.json", `${JSON.stringify({schema: "vf046-p2-report-provenance-v1", created_at: new Date().toISOString(),
      input_root: root, runs: runs.map(run => ({sequence: run.sequence, variant: run.variant, repeat: run.repeat,
        evidence_class: run.evidenceClass, source_head: run.freeze.source_head, config_hash: run.configHash,
        input_mapping_sha256: run.freeze.input_mapping_sha256,
        input_manifest_sha256: run.freeze.input_checksums_manifest_sha256,
        prediction_sha256: run.predictionHash}))}, null, 2)}\n`],
  ]);
  const checksums = [...artifacts].map(([name, contents]) => `${sha256(contents)}  ${name}`);
  checksums.sort();
  artifacts.set("checksums.sha256", `${checksums.join("\n")}\n`);
  const staging = join(outputParent, `.${basename(canonicalOutput)}.p2-report-${randomUUID()}`);
  await mkdir(staging);
  try {
    for (const [name, contents] of artifacts) await writeFile(join(staging, name), contents, {flag: "wx"});
    try { await lstat(canonicalOutput); throw new Error(`Refusing to overwrite existing report: ${canonicalOutput}`); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    await rename(staging, canonicalOutput);
  } catch (error) {
    await rm(staging, {recursive: true, force: true});
    throw error;
  }
  return {status: "complete", runs: runs.length, artifacts: artifacts.size, output: canonicalOutput};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      console.log("Usage: node research/tracking/analyze-p2-freezes.mjs --input-root <P2 freezes> --out <new report directory>");
    } else {
      if (!args["input-root"] || !args.out) throw new Error("Both --input-root and --out are required");
      console.log(JSON.stringify(await writeP2Report(args["input-root"], args.out)));
    }
  } catch (error) {
    console.error(JSON.stringify({status: "failed", error: error.message}));
    process.exitCode = 1;
  }
}
