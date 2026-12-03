#!/usr/bin/env node
// Authorized local 04_tracking batch -> frozen M0/M1/M2 predictions. Never reads gold.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFile, readdir, realpath, mkdir, rename, rm, writeFile} from "node:fs/promises";
import {basename, dirname, isAbsolute, join, relative, resolve, sep} from "node:path";
import {pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {decodePng} from "../lead-handoff/prototype/png.mjs";
import {runOpenLoopSequence} from "./multiframe-runner.mjs";

const EXPECTED = Object.freeze({
  S01: {firstOriginal: 3900, frames: 120},
  S02: {firstOriginal: 690, frames: 120},
});
const REQUIRED_MAPPING = ["sequence_id", "cvat_frame_index", "original_frame", "filename", "width", "height"];
const METHODS = new Set(["M0", "M1", "M2"]);
const SHA256 = /^[0-9a-f]{64}$/i;

function parseArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) throw new Error(`Unexpected argument: ${token}`);
    const key = token.slice(2);
    if (key === "dry-run") { parsed.dryRun = true; continue; }
    if (key === "help") { parsed.help = true; continue; }
    if (key === "abort-after-ms") { parsed.abortAfterMs = Number(argv[++i]); continue; }
    if (!["batch-root", "sequence", "out", "methods"].includes(key)) throw new Error(`Unknown option: ${token}`);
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

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ -1) >>> 0;
}

function validatePngChunks(bytes, filename, expectedWidth, expectedHeight) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(signature)) throw new Error(`${filename}: invalid PNG signature`);
  let offset = 8, sawHeader = false, sawData = false, sawEnd = false;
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
      if (width !== expectedWidth || height !== expectedHeight || width * height > 16_777_216) {
        throw new Error(`${filename}: PNG dimensions differ from mapping or exceed the 64 MiB RGBA limit`);
      }
      if (data[10] !== 0 || data[11] !== 0) throw new Error(`${filename}: unsupported PNG compression/filter method`);
      sawHeader = true;
    } else if (type === "IDAT") sawData = true;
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

async function checkedPath(root, ...parts) {
  const candidate = resolve(root, ...parts);
  if (!inside(root, candidate)) throw new Error(`Reader path escapes batch root: ${parts.join("/")}`);
  const actual = await realpath(candidate);
  if (!inside(root, actual)) throw new Error(`Reader symlink escapes batch root: ${parts.join("/")}`);
  return actual;
}

function normalizeSeed(seed, sequence, sequenceRows, reviewRow, seedBytesHash) {
  if (!seed || seed.schema !== "vf50" || seed.sequence_id !== sequence || seed.guideline !== "VF50-BP1" || seed.review_status !== "reviewed") {
    throw new Error(`${sequence}: seed must be reviewed VF50-BP1 in the approved handoff format`);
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
    const id = point?.semantic_id ?? point?.semanticId ?? index;
    if (!Number.isInteger(id) || id < 0 || id >= 50 || seen.has(id)) throw new Error(`${sequence}: missing or duplicate semantic ID ${id}`);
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
  const reviewedAt = Date.parse(reviewRow.reviewed_at ?? "");
  if (reviewRow.review_status !== "reviewed" || !reviewRow.reviewer?.trim() || !Number.isFinite(reviewedAt) ||
      !reviewRow.revision?.trim() || reviewRow.seed_sha256?.toLowerCase() !== seedBytesHash.toLowerCase()) {
    throw new Error(`${sequence}: review status, reviewer, timestamp, revision or seed hash is invalid`);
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
    reviewer: reviewRow.reviewer,
    reviewedAtMs: reviewedAt,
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
  const mapping = csvRows(await readText("mapping.csv"), "mapping.csv");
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
  const statusRows = csvRows(await readText("annotation_status.csv"), "annotation_status.csv");
  const status = statusRows.find(row => row.sequence_id === sequence && Number(row.original_frame) === EXPECTED[sequence].firstOriginal);
  if (!status) throw new Error(`${sequence}: annotation_status.csv has no seed review row`);
  const seedPath = `input/reviewed_seed/${sequence}.json`;
  const seedBytes = await read(seedPath);
  const seed = JSON.parse(seedBytes.toString("utf8"));
  const seedMetadata = normalizeSeed(seed, sequence, sequenceRows, status, createHash("sha256").update(seedBytes).digest("hex"));
  const images = [];
  for (const row of sequenceRows) {
    const imagePath = `input/${sequence}/${row.filename}`;
    const actualPath = await checkedPath(root, imagePath);
    const bytes = await readFile(actualPath);
    const fileHash = createHash("sha256").update(bytes).digest("hex");
    if (fileHash.toLowerCase() !== row[hashColumn].toLowerCase()) throw new Error(`${sequence}: PNG hash mismatch for ${row.filename}`);
    validatePngChunks(bytes, row.filename, Number(row.width), Number(row.height));
    let image;
    try { image = decodePng(bytes); }
    catch (error) { throw new Error(`${row.filename}: ${error.message}`); }
    if (image.width !== Number(row.width) || image.height !== Number(row.height)) throw new Error(`${row.filename}: decoded dimensions differ from mapping`);
    images.push({row, fileHash});
  }
  const imageIds = new Set(images.map(item => item.row.filename));
  if (imageIds.size !== 120) throw new Error(`${sequence}: duplicate image identity`);
  return {root, sequence, sequenceRows, seedMetadata, images, hashColumn};
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: node research/tracking/run-dmd-offline.mjs --batch-root <04_tracking> --sequence S01|S02 --out <new-freeze-dir> [--methods M0,M1,M2] [--dry-run] [--abort-after-ms N]");
    return;
  }
  if (!args["batch-root"] || !args.sequence || (!args.dryRun && !args.out)) throw new Error("--batch-root and --sequence are required; --out is required unless --dry-run is set");
  if (args.abortAfterMs !== undefined && (!Number.isFinite(args.abortAfterMs) || args.abortAfterMs < 0)) throw new Error("--abort-after-ms must be a non-negative number");
  const methods = (args.methods ?? "M0,M1,M2").split(",");
  if (!methods.length || methods.some(method => !METHODS.has(method)) || new Set(methods).size !== methods.length) throw new Error("--methods must be a unique subset of M0,M1,M2");
  const batch = await validateBatch(args["batch-root"], args.sequence);
  const outPath = args.out ? resolve(args.out) : null;
  if (outPath) {
    if (inside(batch.root, outPath) && inside(resolve(batch.root, "input"), outPath)) throw new Error("Output path must not be inside batch input");
    if (outPath === batch.root || inside(outPath, batch.root)) throw new Error("Invalid output path: cannot replace or contain the batch root");
    try { await realpath(outPath); throw new Error(`Refusing to overwrite existing frozen output: ${outPath}`); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  const validationSummary = {
    status: args.dryRun ? "validated-dry-run" : "validated",
    sequence: batch.sequence,
    frames: batch.images.length,
    originalFrameRange: [Number(batch.sequenceRows[0].original_frame), Number(batch.sequenceRows.at(-1).original_frame)],
    seedRevision: batch.seedMetadata.revision,
    seedSha256: batch.seedMetadata.seedFileSha256,
    reviewer: batch.seedMetadata.reviewer,
    methods,
  };
  if (args.dryRun) { console.log(JSON.stringify(validationSummary)); return; }

  const {createHumanSeed} = await import("../../dist/extension/src/integration/lineage.js");
  const seedFrame = batch.seedMetadata.frame;
  const humanSeed = await createHumanSeed(seedFrame, {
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
  const results = [];
  const runStarted = performance.now();
  try {
    for (const method of methods) {
      if (signal.aborted) throw new DOMException("Tracking cancelled", "AbortError");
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
          const image = decodePng(pngBytes);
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
        reviewStatus: "reviewed",
        method,
        signal,
      });
      if (run.predictions.length !== 119) throw new Error(`${method}: expected 119 target predictions; got ${run.predictions.length}`);
      results.push({method, run});
    }
  } catch (error) {
    if (signal.aborted && error.name !== "AbortError") throw new DOMException("Tracking cancelled", "AbortError");
    throw error;
  } finally {
    clearTimeout(abortTimer);
    process.removeListener("SIGINT", onSigint);
  }
  if (signal.aborted) throw new DOMException("Tracking cancelled", "AbortError");

  const staging = `${outPath}.partial-${process.pid}-${Date.now()}`;
  await mkdir(dirname(outPath), {recursive: true});
  await mkdir(staging, {recursive: false});
  try {
    const summary = {...validationSummary, status: "complete", elapsedMs: performance.now() - runStarted, algorithms: {}};
    for (const {method, run} of results) {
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
      const predName = `pred_${batch.sequence}_${method}.json`;
      const lineageName = `pred_${batch.sequence}_${method}.lineage.json`;
      await writeFile(join(staging, predName), `${JSON.stringify(predictions)}\n`, {flag: "wx"});
      await writeFile(join(staging, lineageName), `${JSON.stringify(lineage)}\n`, {flag: "wx"});
      summary.algorithms[method] = {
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
    await writeFile(join(staging, `run_${batch.sequence}.json`), `${JSON.stringify(summary, null, 2)}\n`, {flag: "wx"});
    const sourceHead = execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim();
    const freeze = {
      schema: "vf046-offline-freeze-v1",
      evidence: "authorized-local DMD if supplied by reviewer; no gold read",
      guideline: "VF50-BP1",
      created_at: new Date().toISOString(),
      source_head: sourceHead,
      batch_sequence: batch.sequence,
      original_frame_range: validationSummary.originalFrameRange,
      input_mapping_sha256: createHash("sha256").update(await readFile(join(batch.root, "mapping.csv"))).digest("hex"),
      seed: {revision: batch.seedMetadata.revision, file_sha256: batch.seedMetadata.seedFileSha256, reviewer: batch.seedMetadata.reviewer},
      input_frames: batch.images.map(item => ({filename: item.row.filename, original_frame: Number(item.row.original_frame), png_sha256: item.fileHash})),
      methods: methods,
      output_checksums_file: "checksums.sha256",
    };
    await writeFile(join(staging, "freeze.json"), `${JSON.stringify(freeze, null, 2)}\n`, {flag: "wx"});
    const checksums = [];
    for (const file of await readdir(staging)) {
      const content = await readFile(join(staging, file));
      checksums.push(`${createHash("sha256").update(content).digest("hex")}  ${file}`);
    }
    checksums.sort();
    await writeFile(join(staging, "checksums.sha256"), `${checksums.join("\n")}\n`, {flag: "wx"});
    await rename(staging, outPath);
    console.log(JSON.stringify({...validationSummary, status: "complete", output: outPath, elapsedMs: performance.now() - runStarted}));
  } catch (error) {
    await rm(staging, {recursive: true, force: true});
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error(JSON.stringify({status: error.name === "AbortError" ? "cancelled" : "failed", error: error.message}));
    process.exitCode = error.name === "AbortError" ? 130 : 1;
  });
}
