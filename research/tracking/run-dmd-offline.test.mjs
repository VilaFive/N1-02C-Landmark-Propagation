import assert from "node:assert/strict";
import {spawn, spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtemp, readFile, readdir, rm, stat, symlink, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test, {after, before} from "node:test";
import {validateBatch, validateOutputPath} from "./run-dmd-offline.mjs";
import {createSyntheticBatch} from "./make-dmd-synthetic-batch.mjs";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";

let tempRoot, batchRoot;
before(async () => {
  tempRoot = await mkdtemp(join(tmpdir(), "vf046-runner-test-"));
  batchRoot = await createSyntheticBatch(join(tempRoot, "batch"));
});
after(async () => {
  if (tempRoot) await rm(tempRoot, {recursive: true, force: true});
});

async function expectBatchError(mutator, pattern) {
  const restore = await mutator();
  try {
    await assert.rejects(validateBatch(batchRoot, "S01"), pattern);
  } finally {
    await restore();
  }
}

async function mutateFile(relativePath, transform) {
  const path = join(batchRoot, relativePath);
  const original = await readFile(path);
  const next = await transform(original);
  await writeFile(path, next);
  await refreshChecksums();
  return async () => { await writeFile(path, original); await refreshChecksums(); };
}

async function refreshChecksums() {
  const rows = [];
  const walk = async (directory, prefix = "") => {
    for (const entry of await readdir(directory, {withFileTypes: true})) {
      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await walk(path, relativePath);
      else if (entry.isFile() && relativePath !== "checksums.sha256") rows.push(`${createHash("sha256").update(await readFile(path)).digest("hex")}  ${relativePath}`);
    }
  };
  await walk(batchRoot);
  rows.sort();
  await writeFile(join(batchRoot, "checksums.sha256"), `${rows.join("\n")}\n`);
}

async function editSeed(transform, statusTransform = row => row, updateSeedHash = true) {
  const seedPath = join(batchRoot, "input", "reviewed_seed", "S01.json");
  const statusPath = join(batchRoot, "annotation_status.csv");
  const originalSeed = await readFile(seedPath, "utf8"), originalStatus = await readFile(statusPath, "utf8");
  const seed = transform(JSON.parse(originalSeed));
  const seedBytes = `${JSON.stringify(seed, null, 2)}\n`;
  const rows = originalStatus.trimEnd().split(/\r?\n/).map(line => line.split(","));
  const headers = rows[0];
  const record = Object.fromEntries(headers.map((key, index) => [key, rows[1][index]]));
  const updated = statusTransform(record, seedBytes);
  if (updateSeedHash) updated.seed_sha256 = createHash("sha256").update(seedBytes).digest("hex");
  rows[1] = headers.map(key => key === "seed_sha256" ? updated.seed_sha256 : updated[key]);
  await writeFile(seedPath, seedBytes);
  await writeFile(statusPath, rows.map(row => row.join(",")).join("\n") + "\n");
  await refreshChecksums();
  return async () => { await writeFile(seedPath, originalSeed); await writeFile(statusPath, originalStatus); await refreshChecksums(); };
}

const runner = join(import.meta.dirname, "run-dmd-offline.mjs");
function runCli(args) {
  return spawnSync(process.execPath, [runner, ...args], {encoding: "utf8", timeout: 240_000});
}

function runCliAsync(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [runner, ...args], {windowsHide: true});
    let stdout = "", stderr = "";
    child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", (status, signal) => resolve({status, signal, stdout, stderr}));
  });
}

test("valid synthetic fixture validates all 120 frames without claiming human review", async () => {
  const result = await validateBatch(batchRoot, "S01");
  assert.equal(result.images.length, 120);
  assert.equal(result.seedMetadata.originalFrame, 3900);
  assert.equal(result.seedMetadata.frame.faces[0].points.length, 50);
  assert.equal(result.seedMetadata.reviewer, null);
  assert.equal(result.evidenceClass, "synthetic-fixture");
});

test("opt-in diagnostics and pyramid reuse freeze complete synthetic traces", {timeout: 120_000}, async () => {
  const baseline = join(tempRoot, "diagnostic-baseline");
  const baselineResult = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", baseline, "--methods", "M1"]);
  assert.equal(baselineResult.status, 0, baselineResult.stderr);
  const output = join(tempRoot, "diagnostic-freeze");
  const result = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", output,
    "--methods", "M1", "--diagnostics", "--pyramid-reuse"]);
  assert.equal(result.status, 0, result.stderr);
  const detail = JSON.parse(await readFile(join(output, "diagnostics_S01_M1.json"), "utf8"));
  const stages = JSON.parse(await readFile(join(output, "stages_S01_M1.json"), "utf8"));
  const freeze = JSON.parse(await readFile(join(output, "freeze.json"), "utf8"));
  assert.equal(detail.rows.length, 119 * 50);
  assert.equal(stages.rows.length, 119);
  assert.ok(stages.cache.cacheHits > 0);
  assert.equal(freeze.experiment_options.pyramid_reuse, true);
  assert.equal(freeze.experiment_options.diagnostics, true);
  assert.ok(detail.rows.every(row => row.targetOriginalFrame === row.sourceOriginalFrame + 1));
  assert.equal(detail.status, "complete");
  assert.equal(stages.status, "complete");
  assert.match(stages.timingSemantics, /schedulerWaitMs is included/);
  assert.ok(stages.rows.every(row => Number.isFinite(row.unattributedMs)));
  assert.ok(detail.rows.every(row => !("failureConvergenceResidual" in row)));
  const baselinePrediction = JSON.parse(await readFile(join(baseline, "pred_S01_M1.json"), "utf8"));
  const observedPrediction = JSON.parse(await readFile(join(output, "pred_S01_M1.json"), "utf8"));
  assert.deepEqual(observedPrediction, baselinePrediction);
});

test("P2 CLI selects one explicit variant and freezes its real FB diagnostics", {timeout: 180_000}, async () => {
  const output = join(tempRoot, "p2-a10-synthetic");
  const result = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", output,
    "--ablation", "A10", "--repeat-id", "r1", "--run-order", "1", "--diagnostics"]);
  assert.equal(result.status, 0, result.stderr);
  const freeze = JSON.parse(await readFile(join(output, "freeze.json"), "utf8"));
  const detail = JSON.parse(await readFile(join(output, "diagnostics_S01_P2_A10.json"), "utf8"));
  const tracker = await createStepTracker("m1", {forwardBackwardEnabled: true, ambiguityRejectionEnabled: false});
  assert.equal(freeze.ablation_variant, "A10");
  assert.equal(freeze.repeat_id, "r1");
  assert.equal(freeze.run_order, 1);
  assert.equal(freeze.build_provenance.scheduler.budget_ms, 8);
  assert.ok(freeze.build_provenance.cpu_model);
  assert.match(freeze.build_provenance.warmup_policy, /no unrecorded warm-up/);
  assert.deepEqual(freeze.methods.P2_A10.effective_config, tracker.effectiveConfig);
  assert.equal(freeze.methods.P2_A10.algorithm, "lucas-kanade-pyramidal-p2-A10");
  assert.deepEqual(freeze.methods.P2_A10.effective_config.experiment,
    {variant: "A10", forwardBackwardEnabled: true, ambiguityRejectionEnabled: false});
  assert.equal(detail.status, "complete");
  assert.equal(detail.rows.length, 119 * 50);
  assert.ok(detail.rows.some(row => row.backwardAttempted));
  assert.ok(detail.rows.every(row => row.backwardAttempted === (row.backwardStatus !== null)));
  assert.equal(freeze.experiment_options.ablation, "A10");
  assert.equal(freeze.seed.review_status, "synthetic_fixture");

  for (const variant of ["A00", "A10", "A01", "A11"]) {
    const accepted = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--dry-run",
      "--ablation", variant, "--repeat-id", "r1", "--run-order", "1", "--diagnostics"]);
    assert.equal(accepted.status, 0, `${variant}: ${accepted.stderr}`);
    assert.equal(JSON.parse(accepted.stdout).ablation, variant);
  }

  const unknown = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--dry-run", "--ablation", "A02"]);
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /--ablation must be A00, A10, A01, or A11/);
  for (const variant of ["toString", "constructor", "__proto__", "valueOf", "hasOwnProperty", "", "A02"]) {
    const output = join(tempRoot, `rejected-ablation-${Buffer.from(variant).toString("hex") || "empty"}`);
    const rejected = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--dry-run", "--out", output,
      "--ablation", variant, "--repeat-id", "r1", "--run-order", "1", "--diagnostics"]);
    assert.notEqual(rejected.status, 0, `${JSON.stringify(variant)} unexpectedly passed`);
    assert.match(rejected.stderr, variant === ""
      ? /Missing value for --ablation/
      : /--ablation must be A00, A10, A01, or A11/);
    await assert.rejects(stat(output), {code: "ENOENT"});
  }
  const malformed = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--dry-run", "--ablation"]);
  assert.notEqual(malformed.status, 0);
  assert.match(malformed.stderr, /Missing value for --ablation/);
  const conflict = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--dry-run",
    "--methods", "M1,M2", "--ablation", "A00", "--repeat-id", "r1", "--run-order", "1", "--diagnostics"]);
  assert.notEqual(conflict.status, 0);
  assert.match(conflict.stderr, /shared M1 Lucas-Kanade backbone only/);
  const missingProtocol = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--dry-run",
    "--ablation", "A00"]);
  assert.notEqual(missingProtocol.status, 0);
  assert.match(missingProtocol.stderr, /P2 runs require --repeat-id/);
});

test("seed-outside is not reported as a new tracker loss and M0 profiling is not applicable", {timeout: 180_000}, async () => {
  const restore = await editSeed(seed => ({...seed, points: seed.points.map((point, index) => index === 0
    ? {...point, visibility: "outside", x: null, y: null}
    : point)}));
  try {
    const m1Output = join(tempRoot, "seed-outside-diagnostics");
    const m1 = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", m1Output,
      "--methods", "M1", "--diagnostics"]);
    assert.equal(m1.status, 0, m1.stderr);
    const detail = JSON.parse(await readFile(join(m1Output, "diagnostics_S01_M1.json"), "utf8"));
    const first = detail.rows.find(row => row.semanticId === 0 && row.targetOriginalFrame === 3901);
    const carried = detail.rows.find(row => row.semanticId === 0 && row.targetOriginalFrame === 3902);
    assert.equal(first.failureStage, "seed-outside");
    assert.equal(first.rawReason, "seed-outside");
    assert.equal(first.sharedReason, "seed-outside");
    assert.equal(first.currentState, "lost");
    assert.equal(first.firstLossOriginalFrame, null);
    assert.equal(first.carriedLoss, false);
    assert.equal(carried.failureStage, "existing-lost");
    assert.equal(carried.rawReason, "source-point-lost");
    assert.equal(carried.sharedReason, "tracker-lost");
    assert.equal(carried.lineageReason, "seed-outside");
    assert.equal(carried.firstLossOriginalFrame, null);
    assert.equal(carried.carriedLoss, true);

    const m0Output = join(tempRoot, "m0-not-applicable-diagnostics");
    const m0 = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", m0Output,
      "--methods", "M0", "--diagnostics"]);
    assert.equal(m0.status, 0, m0.stderr);
    const m0Detail = JSON.parse(await readFile(join(m0Output, "diagnostics_S01_M0.json"), "utf8"));
    const m0Stages = JSON.parse(await readFile(join(m0Output, "stages_S01_M0.json"), "utf8"));
    assert.equal(m0Detail.status, "not_applicable");
    assert.equal(m0Stages.status, "not_applicable");
    assert.match(m0Detail.reason, /M0 copy baseline/);
    assert.match(m0Stages.reason, /no LK stages/);
    assert.deepEqual(m0Detail.rows, []);
    assert.deepEqual(m0Stages.rows, []);
  } finally {
    await restore();
  }
});

test("positive synthetic S01/S02 end-to-end run freezes 119 x 50 points for M0/M1/M2", {timeout: 240_000}, async () => {
  let totalSlots = 0;
  for (const sequence of ["S01", "S02"]) {
    const output = join(tempRoot, `freeze-${sequence}`);
    const result = runCli(["--batch-root", batchRoot, "--sequence", sequence, "--out", output]);
    assert.equal(result.status, 0, result.stderr);
    const freeze = JSON.parse(await readFile(join(output, "freeze.json"), "utf8"));
    assert.equal(freeze.evidence_class, "synthetic-fixture");
    assert.equal(freeze.seed.review_status, "synthetic_fixture");
    assert.equal(freeze.seed.reviewer, null);
    assert.match(freeze.input_mapping_sha256, /^[a-f0-9]{64}$/);
    for (const method of ["M0", "M1", "M2"]) assert.equal(freeze.methods[method].config_hash.length, 64);
    for (const method of ["M1", "M2"]) {
      const tracker = await createStepTracker(method.toLowerCase());
      assert.deepEqual(freeze.methods[method].effective_config, tracker.effectiveConfig);
      assert.equal(freeze.methods[method].config_hash, tracker.configHash);
    }
    assert.ok(Object.keys(freeze.build_provenance.compiled_runtime_sha256).length > 0);
    const checks = new Map((await readFile(join(output, "checksums.sha256"), "utf8")).trim().split(/\r?\n/).map(line => {
      const [hash, name] = line.split(/\s+/, 2); return [name, hash];
    }));
    for (const [name, expectedHash] of checks) assert.equal(createHash("sha256").update(await readFile(join(output, name))).digest("hex"), expectedHash);
    for (const method of ["M0", "M1", "M2"]) {
      const predictions = JSON.parse(await readFile(join(output, `pred_${sequence}_${method}.json`), "utf8"));
      const lineage = JSON.parse(await readFile(join(output, `pred_${sequence}_${method}.lineage.json`), "utf8"));
      assert.equal(predictions.length, 119);
      assert.equal(lineage.length, 119);
      assert.equal(predictions.length * 50, 5950);
      totalSlots += predictions.length * 50;
      for (let i = 0; i < predictions.length; i++) {
        const frame = predictions[i];
        assert.equal(frame.sequence_id, sequence);
        assert.equal(frame.frame_index, i + 1);
        assert.equal(frame.original_frame, Number(freeze.original_frame_range[0]) + i + 1);
        assert.equal(frame.face_id, "synthetic-driver");
        assert.equal(frame.points.length, 50);
        assert.deepEqual(frame.points.map(point => point.semantic_id), Array.from({length: 50}, (_, id) => id));
        assert.equal(new Set(frame.points.map(point => point.semantic_id)).size, 50);
        assert.ok(frame.points.every(point => point.state === "proposed" || (point.state === "lost" && point.x === null && point.y === null && point.visibility === "unknown")));
        assert.equal(lineage[i].lineage.humanSeed.sequenceId, sequence);
        assert.equal(lineage[i].lineage.humanSeed.originalFrame, Number(freeze.original_frame_range[0]));
        assert.equal(lineage[i].lineage.humanSeed.contentHash, lineage[0].lineage.humanSeed.contentHash);
      }
    }
    const overwrite = runCli(["--batch-root", batchRoot, "--sequence", sequence, "--out", output, "--methods", "M0"]);
    assert.notEqual(overwrite.status, 0);
    assert.match(overwrite.stderr, /Refusing to overwrite/);
  }
  assert.equal(totalSlots, 35_700);
});

test("concurrent invocation cannot overwrite a frozen output", {timeout: 30_000}, async () => {
  const output = join(tempRoot, "concurrent-freeze");
  const args = ["--batch-root", batchRoot, "--sequence", "S01", "--out", output, "--methods", "M0"];
  const results = await Promise.all([runCliAsync(args), runCliAsync(args)]);
  assert.equal(results.filter(result => result.status === 0).length, 1);
  assert.equal(results.filter(result => result.status !== 0).length, 1);
  const freeze = JSON.parse(await readFile(join(output, "freeze.json"), "utf8"));
  assert.equal(freeze.evidence_class, "synthetic-fixture");
});

test("missing image fails closed", async () => {
  const path = join(batchRoot, "input", "S01", "frame_003900.png");
  const original = await readFile(path);
  await rm(path);
  try { await assert.rejects(validateBatch(batchRoot, "S01")); }
  finally { await writeFile(path, original); }
});

test("duplicate frame fails", () => expectBatchError(
  () => mutateFile("mapping.csv", bytes => Buffer.from(bytes.toString().replace("S01,1,3901,", "S01,1,3900,"))), /duplicate, reordered or missing frame/));

test("frame gap fails", () => expectBatchError(
  () => mutateFile("mapping.csv", bytes => Buffer.from(bytes.toString().replace("S01,1,3901,", "S01,1,3902,"))), /duplicate, reordered or missing frame/));

test("path traversal in mapping is rejected", () => expectBatchError(
  () => mutateFile("mapping.csv", bytes => Buffer.from(bytes.toString().replace("frame_003900.png", "..\\outside.png"))), /invalid or duplicate image filename/));

test("PNG file hash mismatch fails", () => expectBatchError(
  () => mutateFile("mapping.csv", bytes => Buffer.from(bytes.toString().replace(/[a-f0-9]{64}/, "0".repeat(64)))), /PNG hash mismatch/));

test("malformed PNG CRC is rejected even when mapping hash is updated", async () => {
  const imagePath = join(batchRoot, "input", "S01", "frame_003900.png");
  const mappingPath = join(batchRoot, "mapping.csv");
  const originalImage = await readFile(imagePath), originalMapping = await readFile(mappingPath, "utf8");
  const damaged = Buffer.from(originalImage); damaged[29] ^= 0xff;
  const damagedHash = createHash("sha256").update(damaged).digest("hex");
  await writeFile(imagePath, damaged);
  await writeFile(mappingPath, originalMapping.replace(createHash("sha256").update(originalImage).digest("hex"), damagedHash));
  await refreshChecksums();
  try { await assert.rejects(validateBatch(batchRoot, "S01"), /PNG CRC mismatch/); }
  finally { await writeFile(imagePath, originalImage); await writeFile(mappingPath, originalMapping); await refreshChecksums(); }
});

test("missing semantic ID fails", () => expectBatchError(
  () => editSeed(seed => ({...seed, points: seed.points.slice(1)})), /exactly 50 semantic IDs/));

test("duplicate semantic ID fails", () => expectBatchError(
  () => editSeed(seed => ({...seed, points: seed.points.map((point, index) => index === 1 ? {...point, semantic_id: seed.points[0].semantic_id} : point)})), /duplicate semantic ID/));

test("missing semantic ID is distinct from a missing seed array element", () => expectBatchError(
  () => editSeed(seed => ({...seed, points: seed.points.map((point, index) => {
    if (index !== 0) return point;
    const copy = {...point}; delete copy.semantic_id; return copy;
  })})), /missing semantic ID at array position 0/));

test("duplicate seed review metadata rows are rejected", () => expectBatchError(
  () => mutateFile("annotation_status.csv", bytes => Buffer.from(`${bytes.toString().trimEnd()}\n${bytes.toString().split(/\r?\n/)[1]}\n`)), /exactly one seed review row/));

test("taxonomy skeleton names and per-skeleton ID sets match VF50-BP1", async () => {
  await expectBatchError(
    () => mutateFile("taxonomy_vf50.json", bytes => {
      const value = JSON.parse(bytes.toString());
      [value[0].name, value[1].name] = [value[1].name, value[0].name];
      return Buffer.from(JSON.stringify(value));
    }), /skeleton names or per-skeleton semantic IDs differ/);
  await expectBatchError(
    () => mutateFile("taxonomy_vf50.json", bytes => {
      const value = JSON.parse(bytes.toString());
      value[0].sublabels.push(value[1].sublabels.shift());
      return Buffer.from(JSON.stringify(value));
    }), /skeleton names or per-skeleton semantic IDs differ/);
});

test("invalid seed coordinate fails without clamping", () => expectBatchError(
  () => editSeed(seed => ({...seed, points: seed.points.map((point, index) => index === 0 ? {...point, x: seed.width} : point)})), /invalid seed coordinate/));

test("pending review cannot be used as a seed", () => expectBatchError(
  () => editSeed(seed => ({...seed, review_status: "pending_review"})), /status\/schema does not match/));

test("synthetic fixture cannot claim a human reviewer", () => expectBatchError(
  () => editSeed(seed => seed, row => ({...row, reviewer: "fabricated-reviewer"})), /metadata or seed hash is invalid/));

test("seed revision mismatch fails", () => expectBatchError(
  () => editSeed(seed => ({...seed, revision: "wrong-revision"})), /seed revision differs/));

test("seed byte hash mismatch fails", () => expectBatchError(
  () => editSeed(seed => seed, row => ({...row, seed_sha256: "0".repeat(64)}), false), /seed hash is invalid/));

test("wrong guideline fails", () => expectBatchError(
  () => editSeed(seed => ({...seed, guideline: "VF50-V1"})), /status\/schema does not match/));

test("CLI dry-run works and refuses an existing frozen output", async () => {
  const dry = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--dry-run"]);
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(JSON.parse(dry.stdout).status, "validated-dry-run");
  const existing = join(tempRoot, "existing-output");
  await import("node:fs/promises").then(({mkdir}) => mkdir(existing));
  const refused = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", existing]);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /Refusing to overwrite/);
});

test("invalid output path inside batch input is rejected", async () => {
  const invalid = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", join(batchRoot, "input", "bad-output")]);
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /Output path cannot overlap the batch root outside its output folder/);
});

test("freeze output is permitted only under the authorized batch output folder", async () => {
  const outputRoot = join(batchRoot, "output");
  await import("node:fs/promises").then(({mkdir}) => mkdir(join(outputRoot, "S01"), {recursive: true}));
  const accepted = await validateOutputPath(batchRoot, join(import.meta.dirname, "../.."), join(outputRoot, "S01", "freeze-r1"));
  assert.equal(accepted.canonicalOut, join(outputRoot, "S01", "freeze-r1"));
});

test("canonical output path blocks a directory junction into forbidden input", async () => {
  const link = join(tempRoot, "input-junction");
  await symlink(join(batchRoot, "input"), link, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(validateOutputPath(batchRoot, join(import.meta.dirname, "../.."), join(link, "freeze")), /overlap the batch root/);
});

test("output cannot be written into a Git tracked directory", async () => {
  const repoRoot = join(import.meta.dirname, "../..");
  await assert.rejects(validateOutputPath(batchRoot, repoRoot, join(repoRoot, "research", "tracking", "freeze")), /outside Git or inside ignored data\/handoff/);
});

test("cancellation returns without creating a partial frozen output", async () => {
  const output = join(tempRoot, "cancelled-freeze");
  const result = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", output, "--methods", "M0", "--abort-after-ms", "1"]);
  assert.equal(result.status, 130, result.stderr);
  await assert.rejects(readFile(join(output, "freeze.json")));
  const leftovers = (await readdir(tempRoot)).filter(name => name.includes("cancelled-freeze.vf046-"));
  assert.deepEqual(leftovers, []);
});

test("cancellation during artifact writing removes staging and never publishes", async () => {
  const output = join(tempRoot, "cancelled-artifact-freeze");
  const result = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", output,
    "--methods", "M0", "--abort-during-artifact-write"]);
  assert.equal(result.status, 130, result.stderr);
  await assert.rejects(readFile(join(output, "freeze.json")));
  await assert.rejects(readFile(output));
  const leftovers = (await readdir(tempRoot)).filter(name => name.includes("cancelled-artifact-freeze.vf046-"));
  assert.deepEqual(leftovers, []);
});

test("runner refuses any mapping path that could read outside batch root", () => expectBatchError(
  () => mutateFile("mapping.csv", bytes => Buffer.from(bytes.toString().replace("frame_003900.png", "../outside.png"))), /invalid or duplicate image filename/));
