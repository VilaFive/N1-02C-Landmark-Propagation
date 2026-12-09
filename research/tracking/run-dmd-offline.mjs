#!/usr/bin/env node
// Authorized local 04_tracking batch -> frozen M0/M1/M2 or one P2 ablation variant. Never reads gold.
import {createHash, randomUUID} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFile, readdir, realpath, lstat, mkdir, rename, rm, writeFile} from "node:fs/promises";
import {basename, dirname, isAbsolute, join, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {cpus, release, totalmem} from "node:os";
import {inflateSync} from "node:zlib";
import {runOpenLoopSequence} from "./multiframe-runner.mjs";

const EXPECTED = Object.freeze({
  S01: {firstOriginal: 3900, frames: 120},
  S02: {firstOriginal: 690, frames: 120},
});
const REQUIRED_MAPPING = ["sequence_id", "cvat_frame_index", "original_frame", "filename", "width", "height"];
const METHODS = new Set(["M0", "M1", "M2"]);
const P2_ABLATIONS = new Map([
  ["A00", {forwardBackwardEnabled: false, ambiguityRejectionEnabled: false}],
  ["A10", {forwardBackwardEnabled: true, ambiguityRejectionEnabled: false}],
  ["A01", {forwardBackwardEnabled: false, ambiguityRejectionEnabled: true}],
  ["A11", {forwardBackwardEnabled: true, ambiguityRejectionEnabled: true}],
]);
const SHA256 = /^[0-9a-f]{64}$/i;
const MAX_PNG_PIXELS = 16_777_216;

function parseArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) throw new Error(`Unexpected argument: ${token}`);
    const key = token.slice(2);
    if (key === "dry-run") { parsed.dryRun = true; continue; }
    if (key === "diagnostics") { parsed.diagnostics = true; continue; }
    if (key === "pyramid-reuse") { parsed.pyramidReuse = true; continue; }
    if (key === "help") { parsed.help = true; continue; }
    if (key === "abort-during-artifact-write") { parsed.abortDuringArtifactWrite = true; continue; }
    if (key === "abort-after-ms") { parsed.abortAfterMs = Number(argv[++i]); continue; }
    if (!["batch-root", "sequence", "out", "methods", "ablation", "repeat-id", "run-order"].includes(key)) throw new Error(`Unknown option: ${token}`);
    if (!argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error(`Missing value for ${token}`);
    parsed[key] = argv[++i];
  }
  return parsed;
}

function csvRows(text, label) {
  text = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell.length === 0) quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (quoted) throw new Error(`${label}: unterminated quoted CSV field`);
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  while (rows.length && rows.at(-1).every(value => value === "")) rows.pop();
  if (rows.length < 2) throw new Error(`${label}: expected a header and data rows`);
  const headers = rows.shift().map(value => value.trim());
  if (headers.some(value => !value) || new Set(headers).size !== headers.length) throw new Error(`${label}: invalid or duplicate CSV headers`);
  return rows.map((values, index) => {
    if (values.length !== headers.length) throw new Error(`${label}: row ${index + 2} has ${values.length} fields; expected ${headers.length}`);
    return Object.fromEntries(headers.map((header, i) => [header, values[i].trim()]));
  });
}

function inside(parent, candidate) {
  const rel = relative(parent, candidate);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel));
}

const FORBIDDEN_OUTPUT_SEGMENTS = /(^|[\\/])(gold|evaluation|05_evaluation|01_seed|02_gold_m2|03_gold_m3)([\\/]|$)/i;

export async function validateOutputPath(batchRoot, repoRoot, requestedPath) {
  const lexicalOut = resolve(requestedPath);
  const canonicalParent = await realpath(dirname(lexicalOut));
  const canonicalOut = resolve(canonicalParent, basename(lexicalOut));
  const batch = await realpath(batchRoot);
  const repo = await realpath(repoRoot);
  const batchOutput = resolve(batch, "output");
  for (const candidate of [lexicalOut, canonicalOut]) {
    const overlapsBatch = inside(batch, candidate) || inside(candidate, batch);
    const isBatchOutput = candidate !== batchOutput && inside(batchOutput, candidate);
    if (overlapsBatch && !isBatchOutput) throw new Error("Output path cannot overlap the batch root outside its output folder");
    if (FORBIDDEN_OUTPUT_SEGMENTS.test(candidate)) throw new Error("Output path cannot be inside a gold/evaluation or another role folder");
  }
  if (inside(repo, lexicalOut) || inside(repo, canonicalOut)) {
    const handoff = resolve(repo, "data", "handoff");
    if (!inside(handoff, lexicalOut) || !inside(handoff, canonicalOut)) {
      throw new Error("Output path must be outside Git or inside ignored data/handoff");
    }
    try {
      execFileSync("git", ["check-ignore", "--quiet", canonicalOut], {cwd: repo, stdio: "ignore"});
    } catch {
      throw new Error("Output path under data/handoff is not Git-ignored");
    }
  }
  try { await lstat(lexicalOut); throw new Error(`Refusing to overwrite existing frozen output: ${lexicalOut}`); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  return {lexicalOut, canonicalOut, parent: canonicalParent};
}

export async function captureProvenance(repoRoot) {
  const sourceFiles = {
    runner: fileURLToPath(import.meta.url),
    multiframe_runner: fileURLToPath(new URL("./multiframe-runner.mjs", import.meta.url)),
    tracker_pairwise: resolve(repoRoot, "packages/qc-core/src/tracking/pairwise.ts"),
    tracker_config: resolve(repoRoot, "packages/qc-core/src/tracking/config.ts"),
    tracker_index: resolve(repoRoot, "packages/qc-core/src/tracking/index.ts"),
    tracker_image: resolve(repoRoot, "packages/qc-core/src/tracking/image.ts"),
    tracker_validation: resolve(repoRoot, "packages/qc-core/src/tracking/validation.ts"),
    tracker_forward_backward: resolve(repoRoot, "packages/qc-core/src/tracking/forward-backward.ts"),
    tracker_baseline: resolve(repoRoot, "packages/qc-core/src/baseline.ts"),
    integration_lineage: resolve(repoRoot, "extension/src/integration/lineage.ts"),
    integration_session: resolve(repoRoot, "extension/src/integration/session.ts"),
    integration_pixels: resolve(repoRoot, "extension/src/adapter/pixels.ts"),
    guideline_labels: resolve(repoRoot, "scripts/vf50_bp1_labels.json"),
  };
  const runtimeFiles = {
    tracker_index: resolve(repoRoot, "dist/packages/qc-core/src/tracking/index.js"),
    tracker_pairwise: resolve(repoRoot, "dist/packages/qc-core/src/tracking/pairwise.js"),
    tracker_config: resolve(repoRoot, "dist/packages/qc-core/src/tracking/config.js"),
    tracker_image: resolve(repoRoot, "dist/packages/qc-core/src/tracking/image.js"),
    tracker_validation: resolve(repoRoot, "dist/packages/qc-core/src/tracking/validation.js"),
    tracker_forward_backward: resolve(repoRoot, "dist/packages/qc-core/src/tracking/forward-backward.js"),
    tracker_baseline: resolve(repoRoot, "dist/packages/qc-core/src/baseline.js"),
    integration_lineage: resolve(repoRoot, "dist/extension/src/integration/lineage.js"),
    integration_session: resolve(repoRoot, "dist/extension/src/integration/session.js"),
    integration_pixels: resolve(repoRoot, "dist/extension/src/adapter/pixels.js"),
  };
  const hashFiles = async files => Object.fromEntries(await Promise.all(Object.entries(files).map(async ([name, path]) =>
    [name, createHash("sha256").update(await readFile(path)).digest("hex")])));
  const sourcePaths = Object.values(sourceFiles).map(path => relative(repoRoot, path).split(sep).join("/"));
  const changedSourcePaths = execFileSync("git", ["status", "--porcelain", "--", ...sourcePaths], {cwd: repoRoot, encoding: "utf8"})
    .split(/\r?\n/).filter(Boolean);
  return {
    sourceHead: changedSourcePaths.length === 0
      ? execFileSync("git", ["rev-parse", "HEAD"], {cwd: repoRoot, encoding: "utf8"}).trim()
      : null,
    changedSourcePaths,
    sourceHashes: await hashFiles(sourceFiles),
    runtimeHashes: await hashFiles(runtimeFiles),
  };
}

export function assertSameProvenance(locked, current) {
  if (JSON.stringify(locked) !== JSON.stringify(current)) {
    throw new Error("Tracking source or compiled runtime changed after provenance was locked; refusing to publish output");
  }
}

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ -1) >>> 0;
}

function validatePngChunks(bytes, filename, expectedWidth, expectedHeight) {
  if (bytes.length > 64 * 1024 * 1024) throw new Error(`${filename}: compressed PNG exceeds the 64 MiB input limit`);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(signature)) throw new Error(`${filename}: invalid PNG signature`);
  let offset = 8, sawHeader = false, sawData = false, sawEnd = false, dataClosed = false;
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) throw new Error(`${filename}: truncated PNG chunk`);
    const length = bytes.readUInt32BE(offset), end = offset + 12 + length;
    if (end > bytes.length) throw new Error(`${filename}: PNG chunk exceeds file bounds`);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    const expectedCrc = bytes.readUInt32BE(offset + 8 + length);
    if (crc32(bytes.subarray(offset + 4, offset + 8 + length)) !== expectedCrc) throw new Error(`${filename}: PNG CRC mismatch in ${type}`);
    if (!sawHeader && type !== "IHDR") throw new Error(`${filename}: IHDR must be the first PNG chunk`);
    if (type === "IHDR") {
      if (sawHeader || length !== 13) throw new Error(`${filename}: malformed or duplicate IHDR`);
      const width = data.readUInt32BE(0), height = data.readUInt32BE(4);
      if (width !== expectedWidth || height !== expectedHeight || width * height > MAX_PNG_PIXELS) {
        throw new Error(`${filename}: PNG dimensions differ from mapping or exceed the 64 MiB RGBA limit`);
      }
      if (data[10] !== 0 || data[11] !== 0) throw new Error(`${filename}: unsupported PNG compression/filter method`);
      sawHeader = true;
    } else if (type === "IDAT") {
      if (dataClosed) throw new Error(`${filename}: non-consecutive IDAT chunks are unsupported`);
      sawData = true;
    } else if (sawData && type !== "IEND") dataClosed = true;
    else if (type === "IEND") {
      if (length !== 0 || !sawData) throw new Error(`${filename}: malformed IEND or missing IDAT`);
      sawEnd = true;
      offset = end;
      break;
    }
    if (!["IHDR", "IDAT", "IEND", "PLTE"].includes(type) && (type.charCodeAt(0) & 32) === 0) {
      throw new Error(`${filename}: unsupported critical PNG chunk ${type}`);
    }
    offset = end;
  }
  if (!sawHeader || !sawData || !sawEnd || offset !== bytes.length) throw new Error(`${filename}: incomplete PNG or trailing data`);
}

export function decodePngBounded(bytes, filename) {
  const channelsByType = {0: 1, 2: 3, 4: 2, 6: 4};
  let width = 0, height = 0, colorType = -1;
  const idat = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset), type = bytes.toString("ascii", offset + 4, offset + 8);
    const start = offset + 8, end = start + length;
    if (type === "IHDR") {
      width = bytes.readUInt32BE(start); height = bytes.readUInt32BE(start + 4);
      if (bytes[start + 8] !== 8 || !(bytes[start + 9] in channelsByType) || bytes[start + 10] !== 0 || bytes[start + 11] !== 0 || bytes[start + 12] !== 0) {
        throw new Error(`${filename}: unsupported PNG encoding`);
      }
      colorType = bytes[start + 9];
    } else if (type === "IDAT") idat.push(bytes.subarray(start, end));
    else if (type === "IEND") break;
    offset = end + 4;
  }
  const channels = channelsByType[colorType], stride = width * channels;
  const expectedBytes = (stride + 1) * height;
  if (!Number.isSafeInteger(expectedBytes) || expectedBytes < 1 || expectedBytes > MAX_PNG_PIXELS * 4 + height) throw new Error(`${filename}: PNG decoded data exceeds memory limit`);
  let raw;
  try { raw = inflateSync(Buffer.concat(idat), {maxOutputLength: expectedBytes}); }
  catch (error) { throw new Error(`${filename}: PNG inflate failed or exceeded decoded-size limit (${error.message})`); }
  if (raw.length !== expectedBytes) throw new Error(`${filename}: PNG decoded data length mismatch`);
  const current = new Uint8Array(stride), previous = new Uint8Array(stride), rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1), filter = raw[rowStart];
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? current[i - channels] : 0, b = previous[i], c = i >= channels ? previous[i - channels] : 0;
      let value = raw[rowStart + 1 + i];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += Math.floor((a + b) / 2);
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`${filename}: unsupported PNG filter ${filter}`);
      current[i] = value & 255;
    }
    for (let x = 0; x < width; x++) {
      const out = (y * width + x) * 4, src = x * channels;
      if (channels <= 2) { rgba[out] = rgba[out + 1] = rgba[out + 2] = current[src]; rgba[out + 3] = channels === 2 ? current[src + 1] : 255; }
      else { rgba[out] = current[src]; rgba[out + 1] = current[src + 1]; rgba[out + 2] = current[src + 2]; rgba[out + 3] = channels === 4 ? current[src + 3] : 255; }
    }
    previous.set(current);
  }
  return {width, height, rgba};
}

async function checkedPath(root, ...parts) {
  const candidate = resolve(root, ...parts);
  if (!inside(root, candidate)) throw new Error(`Reader path escapes batch root: ${parts.join("/")}`);
  const actual = await realpath(candidate);
  if (!inside(root, actual)) throw new Error(`Reader symlink escapes batch root: ${parts.join("/")}`);
  return actual;
}

function normalizeSeed(seed, sequence, sequenceRows, reviewRow, seedBytesHash, evidenceClass) {
  const synthetic = evidenceClass === "synthetic-fixture";
  const expectedStatus = synthetic ? "synthetic_fixture" : "reviewed";
  if (!seed || seed.schema !== "vf50" || seed.sequence_id !== sequence || seed.guideline !== "VF50-BP1" || seed.review_status !== expectedStatus) {
    throw new Error(`${sequence}: seed status/schema does not match ${evidenceClass} VF50-BP1 input`);
  }
  const originalFrame = Number(seed.frame_index);
  const row = sequenceRows.find(item => Number(item.original_frame) === originalFrame);
  if (!row || Number(row.cvat_frame_index) !== 0) throw new Error(`${sequence}: reviewed seed must map to the first sequence frame`);
  if (seed.image_id !== row.filename) throw new Error(`${sequence}: seed image ID does not match original frame mapping`);
  const width = Number(seed.width), height = Number(seed.height);
  if (!Number.isSafeInteger(width) || width <= 0 || !Number.isSafeInteger(height) || height <= 0 ||
      width !== Number(row.width) || height !== Number(row.height)) throw new Error(`${sequence}: seed dimensions do not match mapping`);
  if (typeof seed.object_id !== "string" || !seed.object_id.trim()) throw new Error(`${sequence}: missing driver identity`);
  if (!Array.isArray(seed.points) || seed.points.length !== 50) throw new Error(`${sequence}: reviewed seed must contain exactly 50 semantic IDs`);
  const seen = new Set();
  const points = seed.points.map((point, index) => {
    if (!point || !Object.hasOwn(point, "semantic_id")) throw new Error(`${sequence}: missing semantic ID at array position ${index}`);
    if (Object.hasOwn(point, "semanticId") && point.semanticId !== point.semantic_id) throw new Error(`${sequence}: conflicting semantic ID fields at array position ${index}`);
    const id = point.semantic_id;
    if (!Number.isInteger(id) || id < 0 || id >= 50 || seen.has(id)) throw new Error(`${sequence}: invalid or duplicate semantic ID ${id}`);
    seen.add(id);
    if (!["visible", "occluded", "outside"].includes(point.visibility)) throw new Error(`${sequence}: invalid seed visibility for semantic ID ${id}`);
    const x = point.x, y = point.y;
    if (x === null || y === null) {
      if (point.visibility !== "outside" || x !== null || y !== null) throw new Error(`${sequence}: only Outside may have null coordinates`);
      return {semanticId: id, position: null, visibility: "outside", state: "seed"};
    }
    if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y) ||
        x < 0 || y < 0 || x >= width || y >= height || point.visibility === "outside") {
      throw new Error(`${sequence}: invalid seed coordinate for semantic ID ${id}`);
    }
    return {semanticId: id, position: {x, y}, visibility: point.visibility, state: "seed"};
  });
  if (seen.size !== 50) throw new Error(`${sequence}: incomplete VF50 semantic IDs`);
  const reviewedAt = synthetic ? 0 : Date.parse(reviewRow.reviewed_at ?? "");
  const reviewerValid = synthetic ? !reviewRow.reviewer?.trim() && !reviewRow.reviewed_at?.trim()
    : Boolean(reviewRow.reviewer?.trim()) && Number.isFinite(reviewedAt);
  if (reviewRow.review_status !== expectedStatus || !reviewerValid ||
      !reviewRow.revision?.trim() || reviewRow.seed_sha256?.toLowerCase() !== seedBytesHash.toLowerCase()) {
    throw new Error(`${sequence}: review status/metadata or seed hash is invalid for ${evidenceClass} input`);
  }
  if (seed.revision !== reviewRow.revision) throw new Error(`${sequence}: seed revision differs from reviewed status`);
  return {
    frame: {
      key: {sequenceId: sequence, frameIndex: 0, revision: seed.revision},
      source: "offline", profile: "vf50", width, height, algorithm: "human",
      faces: [{faceId: seed.object_id, points: points.sort((a, b) => a.semanticId - b.semanticId)}],
    },
    originalFrame,
    cvatFrame: 0,
    reviewer: synthetic ? null : reviewRow.reviewer,
    reviewedAtMs: reviewedAt,
    synthetic,
    revision: reviewRow.revision,
    seedFileSha256: seedBytesHash.toLowerCase(),
    row,
  };
}

export async function validateBatch(batchRoot, sequence) {
  if (!EXPECTED[sequence]) throw new Error(`Sequence must be one of ${Object.keys(EXPECTED).join(", ")}`);
  const root = await realpath(resolve(batchRoot));
  const read = async (...parts) => readFile(await checkedPath(root, ...parts));
  const readText = async (...parts) => (await read(...parts)).toString("utf8");
  const readme = await readText("README.vi.md");
  if (!readme.includes("VF50-BP1")) throw new Error("Batch README does not identify VF50-BP1");
  const evidenceClass = readme.includes("Synthetic-only") ? "synthetic-fixture" : "authorized-local-dmd";
  const mappingBytes = await read("mapping.csv");
  const mappingHash = createHash("sha256").update(mappingBytes).digest("hex");
  const mapping = csvRows(mappingBytes.toString("utf8"), "mapping.csv");
  if (mapping.length !== 240 || mapping.some(row => !EXPECTED[row.sequence_id])) throw new Error("mapping.csv must contain only the 240 S01/S02 tracking frames");
  const missingColumns = REQUIRED_MAPPING.filter(name => !(name in mapping[0]));
  const hashColumn = ["png_sha256", "sha256"].find(name => name in mapping[0]);
  if (missingColumns.length || !hashColumn) throw new Error(`mapping.csv missing columns: ${[...missingColumns, ...(!hashColumn ? ["png_sha256 or sha256"] : [])].join(", ")}`);
  const allRows = mapping.filter(row => EXPECTED[row.sequence_id]);
  if (allRows.length !== 240) throw new Error(`mapping.csv must contain exactly 240 S01/S02 frames; found ${allRows.length}`);
  for (const seq of Object.keys(EXPECTED)) {
    const rows = allRows.filter(row => row.sequence_id === seq).sort((a, b) => Number(a.cvat_frame_index) - Number(b.cvat_frame_index));
    const exp = EXPECTED[seq];
    if (rows.length !== exp.frames) throw new Error(`${seq}: expected ${exp.frames} mapped frames; found ${rows.length}`);
    const filenames = new Set();
    rows.forEach((row, index) => {
      const original = Number(row.original_frame), cvat = Number(row.cvat_frame_index);
      if (cvat !== index || original !== exp.firstOriginal + index) throw new Error(`${seq}: duplicate, reordered or missing frame at mapping row ${index}`);
      if (!Number.isSafeInteger(Number(row.width)) || Number(row.width) <= 0 || !Number.isSafeInteger(Number(row.height)) || Number(row.height) <= 0) throw new Error(`${seq}: invalid dimensions in mapping`);
      if (!row.filename || basename(row.filename) !== row.filename || /[\\/]/.test(row.filename) || filenames.has(row.filename)) throw new Error(`${seq}: invalid or duplicate image filename`);
      if (!SHA256.test(row[hashColumn] ?? "")) throw new Error(`${seq}: invalid PNG SHA-256 in mapping for ${row.filename}`);
      filenames.add(row.filename);
    });
  }
  const sequenceRows = allRows.filter(row => row.sequence_id === sequence).sort((a, b) => Number(a.cvat_frame_index) - Number(b.cvat_frame_index));
  const statusBytes = await read("annotation_status.csv");
  const statusRows = csvRows(statusBytes.toString("utf8"), "annotation_status.csv");
  const reviewRows = statusRows.filter(row => row.sequence_id === sequence && Number(row.original_frame) === EXPECTED[sequence].firstOriginal);
  if (reviewRows.length !== 1) throw new Error(`${sequence}: expected exactly one seed review row; found ${reviewRows.length}`);
  const status = reviewRows[0];
  const taxonomyBytes = await read("taxonomy_vf50.json");
  let taxonomy;
  try { taxonomy = JSON.parse(taxonomyBytes.toString("utf8")); }
  catch { throw new Error("taxonomy_vf50.json is not valid JSON"); }
  const guidelineBytes = await readFile(resolve(dirname(fileURLToPath(import.meta.url)), "../../scripts/vf50_bp1_labels.json"));
  let guidelineLabels;
  try { guidelineLabels = JSON.parse(guidelineBytes.toString("utf8")); }
  catch { throw new Error("Repository VF50-BP1 label config is not valid JSON"); }
  const taxonomyMatchesGuideline = Array.isArray(taxonomy) && Array.isArray(guidelineLabels) &&
    taxonomy.length === 7 && guidelineLabels.length === 7 &&
    taxonomy.every((skeleton, index) => {
      const expected = guidelineLabels[index];
      const ids = Array.isArray(skeleton?.sublabels) ? skeleton.sublabels.map(label => label?.name) : null;
      const expectedIds = Array.isArray(expected?.sublabels) ? expected.sublabels.map(label => label?.name) : null;
      return skeleton?.name === expected?.name && skeleton?.type === "skeleton" &&
        Array.isArray(ids) && Array.isArray(expectedIds) && ids.length === expectedIds.length &&
        ids.every((id, idIndex) => typeof id === "string" && id === expectedIds[idIndex]);
    });
  if (!taxonomyMatchesGuideline) {
    throw new Error("taxonomy_vf50.json skeleton names or per-skeleton semantic IDs differ from VF50-BP1");
  }
  const taxonomyIds = taxonomy.flatMap(skeleton => skeleton.sublabels.map(label => label.name));
  if (taxonomyIds.length !== 50 || new Set(taxonomyIds).size !== 50 || taxonomyIds.some((id, index) => id !== String(index))) {
    throw new Error("taxonomy_vf50.json must contain semantic IDs 0–49 exactly once in canonical order");
  }
  const checksumBytes = await read("checksums.sha256");
  const checksums = new Map();
  for (const line of checksumBytes.toString("utf8").split(/\r?\n/).filter(Boolean)) {
    const match = line.match(/^([0-9a-f]{64})[ \t]+\*?(.+)$/i);
    if (!match || checksums.has(match[2])) throw new Error("checksums.sha256 has an invalid or duplicate entry");
    const name = match[2].replaceAll("\\", "/");
    if (name.startsWith("/") || name.split("/").includes("..")) throw new Error("checksums.sha256 contains an unsafe path");
    checksums.set(name, match[1].toLowerCase());
  }
  if (!checksums.size) throw new Error("checksums.sha256 is empty");
  const requiredHashes = new Map([
    ["README.vi.md", await read("README.vi.md")], ["mapping.csv", mappingBytes],
    ["annotation_status.csv", statusBytes], ["taxonomy_vf50.json", taxonomyBytes],
  ]);
  for (const [name, bytes] of requiredHashes) {
    if (checksums.get(name) !== createHash("sha256").update(bytes).digest("hex")) throw new Error(`checksums.sha256 mismatch for ${name}`);
  }
  const seedPath = `input/reviewed_seed/${sequence}.json`;
  const seedBytes = await read(seedPath);
  const seed = JSON.parse(seedBytes.toString("utf8"));
  const seedMetadata = normalizeSeed(seed, sequence, sequenceRows, status, createHash("sha256").update(seedBytes).digest("hex"), evidenceClass);
  const images = [];
  for (const row of sequenceRows) {
    const imagePath = `input/${sequence}/${row.filename}`;
    const actualPath = await checkedPath(root, imagePath);
    const bytes = await readFile(actualPath);
    const fileHash = createHash("sha256").update(bytes).digest("hex");
    if (fileHash.toLowerCase() !== row[hashColumn].toLowerCase()) throw new Error(`${sequence}: PNG hash mismatch for ${row.filename}`);
    validatePngChunks(bytes, row.filename, Number(row.width), Number(row.height));
    let image;
    try { image = decodePngBounded(bytes, row.filename); }
    catch (error) { throw new Error(`${row.filename}: ${error.message}`); }
    if (image.width !== Number(row.width) || image.height !== Number(row.height)) throw new Error(`${row.filename}: decoded dimensions differ from mapping`);
    images.push({row, fileHash});
  }
  const imageIds = new Set(images.map(item => item.row.filename));
  if (imageIds.size !== 120) throw new Error(`${sequence}: duplicate image identity`);
  if (checksums.get(seedPath) !== seedMetadata.seedFileSha256) throw new Error(`checksums.sha256 mismatch for ${seedPath}`);
  for (const {row, fileHash} of images) {
    if (checksums.get(`input/${sequence}/${row.filename}`) !== fileHash) throw new Error(`checksums.sha256 mismatch for input/${sequence}/${row.filename}`);
  }
  return {root, sequence, sequenceRows, seedMetadata, images, hashColumn, mappingBytes, mappingHash,
    statusHash: createHash("sha256").update(statusBytes).digest("hex"),
    taxonomyHash: createHash("sha256").update(taxonomyBytes).digest("hex"),
    guidelineHash: createHash("sha256").update(guidelineBytes).digest("hex"),
    checksumsHash: createHash("sha256").update(checksumBytes).digest("hex"),
    evidenceClass};
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: node research/tracking/run-dmd-offline.mjs --batch-root <04_tracking> --sequence S01|S02 --out <new-freeze-dir> [--methods M0,M1,M2] [--ablation A00|A10|A01|A11 --repeat-id r1 --run-order 1 --diagnostics] [--pyramid-reuse] [--dry-run] [--abort-after-ms N]");
    return;
  }
  if (!args["batch-root"] || !args.sequence || (!args.dryRun && !args.out)) throw new Error("--batch-root and --sequence are required; --out is required unless --dry-run is set");
  if (args.abortAfterMs !== undefined && (!Number.isFinite(args.abortAfterMs) || args.abortAfterMs < 0)) throw new Error("--abort-after-ms must be a non-negative number");
  const methods = (args.methods ?? (args.ablation ? "M1" : "M0,M1,M2")).split(",");
  if (!methods.length || methods.some(method => !METHODS.has(method)) || new Set(methods).size !== methods.length) throw new Error("--methods must be a unique subset of M0,M1,M2");
  const ablationFlags = args.ablation === undefined ? null : P2_ABLATIONS.get(args.ablation);
  if (args.ablation !== undefined && !ablationFlags) throw new Error("--ablation must be A00, A10, A01, or A11");
  if (ablationFlags && (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,31}$/.test(args["repeat-id"] ?? "") ||
      !Number.isSafeInteger(Number(args["run-order"])) || Number(args["run-order"]) < 1 || !args.diagnostics)) {
    throw new Error("P2 runs require --repeat-id, positive --run-order, and --diagnostics");
  }
  if (ablationFlags && (methods.length !== 1 || methods[0] !== "M1")) {
    throw new Error("--ablation runs the shared M1 Lucas-Kanade backbone only; use --methods M1 or omit --methods");
  }
  const batch = await validateBatch(args["batch-root"], args.sequence);
  const outPath = args.out ? resolve(args.out) : null;
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const repoReal = await realpath(repoRoot);
  let outputPaths = null;
  if (outPath) {
    outputPaths = await validateOutputPath(batch.root, repoReal, outPath);
  }
  const validationSummary = {
    status: args.dryRun ? "validated-dry-run" : "validated",
    evidence_class: batch.evidenceClass,
    sequence: batch.sequence,
    frames: batch.images.length,
    originalFrameRange: [Number(batch.sequenceRows[0].original_frame), Number(batch.sequenceRows.at(-1).original_frame)],
    seedRevision: batch.seedMetadata.revision,
    seedSha256: batch.seedMetadata.seedFileSha256,
    reviewer: batch.seedMetadata.reviewer,
    methods,
    ...(args.ablation ? {ablation: args.ablation} : {}),
    ...(args.ablation ? {repeatId: args["repeat-id"], runOrder: Number(args["run-order"])} : {}),
  };
  if (args.dryRun) { console.log(JSON.stringify(validationSummary)); return; }

  const {createHumanSeed, contentHash} = await import("../../dist/extension/src/integration/lineage.js");
  const seedFrame = batch.seedMetadata.frame;
  const humanSeed = batch.seedMetadata.synthetic
    ? {frame: structuredClone(seedFrame), guideline: "VF50-BP1", ref: {
        sequenceId: args.sequence, originalFrame: batch.seedMetadata.originalFrame, cvatFrame: 0,
        contentHash: await contentHash(seedFrame),
      }, approvedBy: "", approvedAtMs: 0}
    : await createHumanSeed(seedFrame, {
        confirmed: true,
        approvedBy: batch.seedMetadata.reviewer,
        approvedAtMs: batch.seedMetadata.reviewedAtMs,
        originalFrame: batch.seedMetadata.originalFrame,
        cvatFrame: 0,
      });
  const controller = new AbortController();
  let abortTimer;
  const onSigint = () => controller.abort();
  process.once("SIGINT", onSigint);
  if (args.abortAfterMs !== undefined) abortTimer = setTimeout(() => controller.abort(), args.abortAfterMs);
  const frameByCvat = new Map(batch.images.map(({row, fileHash}) => [Number(row.cvat_frame_index), {row, fileHash}]));
  const signal = controller.signal;
  let lockedProvenance;
  const results = [];
  const diagnosticsByMethod = new Map();
  const stagesByMethod = new Map();
  const cacheStatsByMethod = new Map();
  const runStarted = performance.now();
  let lockPath = null;
  let stagingPath = null;
  let lockAcquired = false;
  let publishedOutput = false;
  let artifactAbortScheduled = false;
  const cleanupOwnedOutput = async () => {
    if (stagingPath) await rm(stagingPath, {recursive: true, force: true});
    if (lockAcquired && lockPath) await rm(lockPath, {recursive: true, force: true});
    if (publishedOutput && signal.aborted && outPath) await rm(outPath, {recursive: true, force: true});
    stagingPath = null;
    lockAcquired = false;
    if (signal.aborted) publishedOutput = false;
  };
  try {
  lockedProvenance = await captureProvenance(repoReal);
  try {
    if (outPath) {
      lockPath = join(outputPaths.parent, `.${basename(outPath)}.vf046-lock`);
      try { await mkdir(lockPath); lockAcquired = true; }
      catch (error) {
        if (error.code === "EEXIST") throw new Error(`Another invocation owns the output lock: ${lockPath}`);
        throw error;
      }
      try { await lstat(outPath); throw new Error(`Refusing to overwrite existing frozen output: ${outPath}`); }
      catch (error) { if (error.code !== "ENOENT") throw error; }
      stagingPath = join(outputPaths.parent, `.${basename(outPath)}.vf046-stage-${randomUUID()}`);
      await mkdir(stagingPath);
    }
    for (const method of methods) {
      if (signal.aborted) throw new DOMException("Tracking cancelled", "AbortError");
      const pointTraces = [];
      const stageTraces = [];
      const cacheStats = {cacheHits: 0, cacheMisses: 0, contentHashMs: 0};
      const schedulerStats = {yieldCount: 0, waitMs: 0};
      const run = await runOpenLoopSequence({
        frameCount: 120,
        getFramePixels: async frameIndex => {
          if (signal.aborted) throw new DOMException("Tracking cancelled", "AbortError");
          const item = frameByCvat.get(frameIndex);
          if (!item) throw new Error(`No mapped image for CVAT frame ${frameIndex}`);
          const {row, fileHash: expectedFileHash} = item;
          const imagePath = await checkedPath(batch.root, "input", batch.sequence, row.filename);
          const pngBytes = await readFile(imagePath);
          const actualFileHash = createHash("sha256").update(pngBytes).digest("hex");
          if (actualFileHash !== expectedFileHash) throw new Error(`${batch.sequence}: PNG changed after validation: ${row.filename}`);
          validatePngChunks(pngBytes, row.filename, Number(row.width), Number(row.height));
          const image = decodePngBounded(pngBytes, row.filename);
          if (image.width !== Number(row.width) || image.height !== Number(row.height)) throw new Error(`${row.filename}: dimensions changed after validation`);
          return {
            key: {sequenceId: batch.sequence, frameIndex, revision: batch.seedMetadata.revision},
            sourceFrameIndex: Number(row.original_frame),
            imageId: row.filename,
            width: image.width,
            height: image.height,
            rgba: image.rgba,
            expectedRgbaSha256: createHash("sha256").update(Buffer.from(image.rgba.buffer, image.rgba.byteOffset, image.rgba.byteLength)).digest("hex"),
          };
        },
        humanSeed,
        reviewStatus: batch.seedMetadata.synthetic ? "synthetic_fixture" : "reviewed",
        method,
        options: method === "M0" ? {} : {
          ...(ablationFlags ?? {}),
          ...(args.pyramidReuse ? {pyramidReuseEnabled: true, pyramidReuseStats: cacheStats} : {}),
          ...(args.diagnostics ? {
            diagnosticSink: trace => pointTraces.push(trace),
            stageSink: trace => stageTraces.push(trace),
            schedulerStats,
          } : {}),
        },
        signal,
      });
      if (run.predictions.length !== 119) throw new Error(`${method}: expected 119 target predictions; got ${run.predictions.length}`);
      if (args.diagnostics && method !== "M0" && (pointTraces.length !== 119 || stageTraces.length !== 119)) {
        throw new Error(`${method}: incomplete point or stage diagnostics`);
      }
      const resultKey = args.ablation ? `P2_${args.ablation}` : method;
      diagnosticsByMethod.set(resultKey, pointTraces);
      stagesByMethod.set(resultKey, stageTraces);
      cacheStatsByMethod.set(resultKey, cacheStats);
      results.push({method, resultKey, run});
    }
  } catch (error) {
    await cleanupOwnedOutput();
    if (signal.aborted && error.name !== "AbortError") throw new DOMException("Tracking cancelled", "AbortError");
    throw error;
  }
  if (signal.aborted) throw new DOMException("Tracking cancelled", "AbortError");
  assertSameProvenance(lockedProvenance, await captureProvenance(repoReal));

  try {
    const writeArtifact = async (name, contents) => {
      if (signal.aborted) throw new DOMException("Freeze cancelled", "AbortError");
      if (args.abortDuringArtifactWrite && !artifactAbortScheduled) {
        artifactAbortScheduled = true;
        setTimeout(() => controller.abort(), 0);
      }
      await writeFile(join(stagingPath, name), contents, {flag: "wx"});
      if (signal.aborted) throw new DOMException("Freeze cancelled", "AbortError");
    };
    const summary = {...validationSummary, status: "complete", elapsedMs: performance.now() - runStarted, algorithms: {}};
    for (const {method, resultKey, run} of results) {
      const predictions = run.predictions.map(prediction => ({
        sequence_id: batch.sequence,
        frame_index: prediction.frame.key.frameIndex,
        original_frame: Number(batch.sequenceRows[prediction.frame.key.frameIndex].original_frame),
        image_id: prediction.imageId,
        width: prediction.frame.width,
        height: prediction.frame.height,
        face_id: prediction.frame.faces[0].faceId,
        points: prediction.frame.faces[0].points.map(point => ({
          semantic_id: point.semanticId,
          x: point.position?.x ?? null,
          y: point.position?.y ?? null,
          visibility: point.visibility,
          state: point.state,
        })),
        original_prediction: prediction.originalPrediction.faces.flatMap(face => face.points.map(point => ({
          face_id: face.faceId,
          semantic_id: point.semanticId,
          x: point.position?.x ?? null,
          y: point.position?.y ?? null,
          visibility: point.visibility,
          state: point.state,
        }))),
      }));
      const lineage = run.predictions.map(prediction => ({
        target: prediction.frame.key,
        target_original_frame: Number(batch.sequenceRows[prediction.frame.key.frameIndex].original_frame),
        source_draft_key: prediction.sourceDraftKey,
        source_frame_index: prediction.sourceFrameIndex,
        image_id: prediction.imageId,
        runtime_ms: prediction.runtimeMs,
        lineage: prediction.lineage,
        loss_reasons: prediction.diagnostics,
      }));
      const predName = `pred_${batch.sequence}_${resultKey}.json`;
      const lineageName = `pred_${batch.sequence}_${resultKey}.lineage.json`;
      await writeArtifact(predName, `${JSON.stringify(predictions)}\n`);
      await writeArtifact(lineageName, `${JSON.stringify(lineage)}\n`);
      if (args.diagnostics) {
        const detailName = `diagnostics_${batch.sequence}_${resultKey}.json`;
        const stageName = `stages_${batch.sequence}_${resultKey}.json`;
        const diagnosticsApplicable = method !== "M0";
        const detail = diagnosticsApplicable ? diagnosticsByMethod.get(resultKey).flatMap((frameTraces, frameIndex) => frameTraces.map(trace => {
          const finalPoint = run.predictions[frameIndex].frame.faces
            .find(face => face.faceId === trace.faceId)?.points
            .find(point => point.semanticId === trace.semanticId);
          if (!finalPoint) throw new Error(`${method}: diagnostic point missing from normalized frame`);
          const currentState = finalPoint.state;
          const lineageReason = run.predictions[frameIndex].diagnostics
            .find(item => item.faceId === trace.faceId && item.semanticId === trace.semanticId)?.reason ?? null;
          const carriedLoss = trace.previousState === "lost" && currentState === "lost";
          if (!carriedLoss && trace.sharedReason !== lineageReason) {
            throw new Error(`${method}: shared diagnostic reason disagrees with lineage for ${trace.faceId}:${trace.semanticId}`);
          }
          if (carriedLoss && (!lineageReason || trace.rawReason !== "source-point-lost" || trace.sharedReason !== "tracker-lost")) {
            throw new Error(`${method}: carried-loss raw/shared/lineage reasons disagree for ${trace.faceId}:${trace.semanticId}`);
          }
          const newlyLost = trace.previousState !== "lost" && currentState === "lost" &&
            trace.failureStage !== "seed-outside" && trace.failureStage !== "existing-lost";
          return {
            ...trace,
            rawCurrentState: trace.currentState,
            currentState,
            lineageReason,
            sequenceId: batch.sequence,
            method: resultKey,
            sourceOriginalFrame: Number(batch.sequenceRows[frameIndex].original_frame),
            targetOriginalFrame: Number(batch.sequenceRows[frameIndex + 1].original_frame),
            firstLossOriginalFrame: newlyLost ? Number(batch.sequenceRows[frameIndex + 1].original_frame) : null,
            carriedLoss,
          };
        })) : [];
        await writeArtifact(detailName, `${JSON.stringify({schema: "vf046-point-diagnostics-v1",
          status: diagnosticsApplicable ? "complete" : "not_applicable",
          reason: diagnosticsApplicable ? null : "M0 copy baseline does not run LK diagnostics",
          rows: detail})}\n`);
        const stageRows = diagnosticsApplicable ? stagesByMethod.get(resultKey).map(row => {
          const attributedStageMs = Object.values(row.stagesMs).reduce((sum, value) => sum + value, 0);
          return {...row, attributedStageMs, unattributedMs: row.trackerMs - attributedStageMs};
        }) : [];
        await writeArtifact(stageName, `${JSON.stringify({schema: "vf046-stage-profile-v1",
          status: diagnosticsApplicable ? "complete" : "not_applicable",
          reason: diagnosticsApplicable ? null : "M0 copy baseline has no LK stages to profile",
          timingSemantics: "trackerMs is wall time; stage values are components; schedulerWaitMs is included in wall/stage time and must not be added again; unattributedMs = trackerMs - sum(stagesMs)",
          rows: stageRows, cache: cacheStatsByMethod.get(resultKey)})}\n`);
      }
      summary.algorithms[resultKey] = {
        algorithm_version: run.algorithmVersion,
        config_hash: run.configHash,
        frames: run.predictions.length,
        total_landmark_slots: run.predictions.length * 50,
        proposed: run.predictions.reduce((sum, prediction) => sum + prediction.frame.faces[0].points.filter(point => point.state === "proposed").length, 0),
        lost: run.predictions.reduce((sum, prediction) => sum + prediction.frame.faces[0].points.filter(point => point.state === "lost").length, 0),
        elapsed_ms: run.predictions.reduce((sum, prediction) => sum + prediction.runtimeMs, 0),
        prediction_file: predName,
        lineage_file: lineageName,
      };
    }
    await writeArtifact(`run_${batch.sequence}.json`, `${JSON.stringify(summary, null, 2)}\n`);
    const sourceHashes = lockedProvenance.sourceHashes;
    const runtimeHashes = lockedProvenance.runtimeHashes;
    const methodConfig = Object.fromEntries(results.map(({resultKey, run}) => [resultKey, {
      algorithm: run.algorithmVersion,
      config_hash: run.configHash,
      effective_config: run.effectiveConfig,
    }]));
    const freeze = {
      schema: "vf046-offline-freeze-v1",
      evidence_class: batch.evidenceClass,
      guideline: "VF50-BP1",
      guideline_config_sha256: batch.guidelineHash,
      created_at: new Date().toISOString(),
      source_head: lockedProvenance.sourceHead,
      source_worktree_modified: lockedProvenance.changedSourcePaths,
      build_provenance: {node: process.version, platform: process.platform, arch: process.arch,
        os_release: release(), cpu_model: cpus()[0]?.model ?? "unknown", logical_cpu_count: cpus().length,
        total_memory_bytes: totalmem(), scheduler: {type: "cooperative-yield", budget_ms: 8, yield: "setTimeout(0)"},
        warmup_policy: "no unrecorded warm-up; fresh Node process per freeze",
        runner: "research/tracking/run-dmd-offline.mjs", compiled_runtime_sha256: runtimeHashes},
      source_sha256: sourceHashes,
      batch_sequence: batch.sequence,
      ...(args.ablation ? {ablation_variant: args.ablation, repeat_id: args["repeat-id"], run_order: Number(args["run-order"])} : {}),
      original_frame_range: validationSummary.originalFrameRange,
      input_mapping_sha256: batch.mappingHash,
      input_status_sha256: batch.statusHash,
      input_taxonomy_sha256: batch.taxonomyHash,
      input_checksums_manifest_sha256: batch.checksumsHash,
      seed: {revision: batch.seedMetadata.revision, file_sha256: batch.seedMetadata.seedFileSha256,
        review_status: batch.seedMetadata.synthetic ? "synthetic_fixture" : "reviewed", reviewer: batch.seedMetadata.reviewer},
      input_frames: batch.images.map(item => ({filename: item.row.filename, original_frame: Number(item.row.original_frame), png_sha256: item.fileHash})),
      methods: methodConfig,
      experiment_options: {diagnostics: Boolean(args.diagnostics), pyramid_reuse: Boolean(args.pyramidReuse),
        ...(args.ablation ? {ablation: args.ablation} : {})},
      output_checksums_file: "checksums.sha256",
    };
    await writeArtifact("freeze.json", `${JSON.stringify(freeze, null, 2)}\n`);
    const checksums = [];
    for (const file of await readdir(stagingPath)) {
      const content = await readFile(join(stagingPath, file));
      checksums.push(`${createHash("sha256").update(content).digest("hex")}  ${file}`);
    }
    checksums.sort();
    if (signal.aborted) throw new DOMException("Freeze cancelled", "AbortError");
    await writeArtifact("checksums.sha256", `${checksums.join("\n")}\n`);
    if (signal.aborted) throw new DOMException("Freeze cancelled", "AbortError");
    assertSameProvenance(lockedProvenance, await captureProvenance(repoReal));
    const publishPaths = await validateOutputPath(batch.root, repoReal, outPath);
    if (publishPaths.canonicalOut !== outputPaths.canonicalOut || publishPaths.parent !== outputPaths.parent) {
      throw new Error("Canonical output destination changed during tracking; refusing to publish");
    }
    try { await lstat(publishPaths.canonicalOut); throw new Error(`Refusing to overwrite existing frozen output: ${publishPaths.canonicalOut}`); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    if (signal.aborted) throw new DOMException("Freeze cancelled", "AbortError");
    await rename(stagingPath, publishPaths.canonicalOut);
    stagingPath = null;
    publishedOutput = true;
    await cleanupOwnedOutput();
    if (signal.aborted) throw new DOMException("Freeze cancelled", "AbortError");
    publishedOutput = false;
    console.log(JSON.stringify({...validationSummary, status: "complete", output: outPath, elapsedMs: performance.now() - runStarted}));
  } finally { await cleanupOwnedOutput(); }
  } finally {
    await cleanupOwnedOutput();
    clearTimeout(abortTimer);
    process.removeListener("SIGINT", onSigint);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error(JSON.stringify({status: error.name === "AbortError" ? "cancelled" : "failed", error: error.message}));
    process.exitCode = error.name === "AbortError" ? 130 : 1;
  });
}
