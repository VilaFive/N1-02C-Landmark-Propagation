import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test, {after, before} from "node:test";
import {validateBatch} from "./run-dmd-offline.mjs";
import {createSyntheticBatch} from "./make-dmd-synthetic-batch.mjs";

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
  return async () => writeFile(path, original);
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
  return async () => { await writeFile(seedPath, originalSeed); await writeFile(statusPath, originalStatus); };
}

const runner = join(import.meta.dirname, "run-dmd-offline.mjs");
function runCli(args) {
  return spawnSync(process.execPath, [runner, ...args], {encoding: "utf8", timeout: 120_000});
}

test("valid synthetic 04_tracking batch validates all 120 frames with BP1 reviewed seed", async () => {
  const result = await validateBatch(batchRoot, "S01");
  assert.equal(result.images.length, 120);
  assert.equal(result.seedMetadata.originalFrame, 3900);
  assert.equal(result.seedMetadata.frame.faces[0].points.length, 50);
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
  try { await assert.rejects(validateBatch(batchRoot, "S01"), /PNG CRC mismatch/); }
  finally { await writeFile(imagePath, originalImage); await writeFile(mappingPath, originalMapping); }
});

test("missing semantic ID fails", () => expectBatchError(
  () => editSeed(seed => ({...seed, points: seed.points.slice(1)})), /exactly 50 semantic IDs/));

test("duplicate semantic ID fails", () => expectBatchError(
  () => editSeed(seed => ({...seed, points: seed.points.map((point, index) => index === 1 ? {...point, semantic_id: seed.points[0].semantic_id} : point)})), /duplicate semantic ID/));

test("invalid seed coordinate fails without clamping", () => expectBatchError(
  () => editSeed(seed => ({...seed, points: seed.points.map((point, index) => index === 0 ? {...point, x: seed.width} : point)})), /invalid seed coordinate/));

test("pending review cannot be used as a seed", () => expectBatchError(
  () => editSeed(seed => ({...seed, review_status: "pending_review"})), /must be reviewed VF50-BP1/));

test("invalid reviewer metadata fails", () => expectBatchError(
  () => editSeed(seed => seed, row => ({...row, reviewer: ""})), /reviewer, timestamp, revision or seed hash is invalid/));

test("seed revision mismatch fails", () => expectBatchError(
  () => editSeed(seed => ({...seed, revision: "wrong-revision"})), /seed revision differs/));

test("seed byte hash mismatch fails", () => expectBatchError(
  () => editSeed(seed => seed, row => ({...row, seed_sha256: "0".repeat(64)}), false), /seed hash is invalid/));

test("wrong guideline fails", () => expectBatchError(
  () => editSeed(seed => ({...seed, guideline: "VF50-V1"})), /reviewed VF50-BP1/));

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
  assert.match(invalid.stderr, /Output path must not be inside batch input/);
});

test("cancellation returns without creating a partial frozen output", async () => {
  const output = join(tempRoot, "cancelled-freeze");
  const result = runCli(["--batch-root", batchRoot, "--sequence", "S01", "--out", output, "--methods", "M0", "--abort-after-ms", "1"]);
  assert.equal(result.status, 130, result.stderr);
  await assert.rejects(readFile(join(output, "freeze.json")));
});

test("runner refuses any mapping path that could read outside batch root", () => expectBatchError(
  () => mutateFile("mapping.csv", bytes => Buffer.from(bytes.toString().replace("frame_003900.png", "../outside.png"))), /invalid or duplicate image filename/));
