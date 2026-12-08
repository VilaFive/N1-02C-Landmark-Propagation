import {createHash} from "node:crypto";
import {inflateSync} from "node:zlib";
import {lstat, readFile, realpath} from "node:fs/promises";
import {isAbsolute, relative, resolve, sep} from "node:path";

const SHA256 = /^[0-9a-f]{64}$/i;
const FORBIDDEN = /(^|[\\/])(gold|evaluation|05_evaluation|01_seed|02_gold_m2|03_gold_m3)([\\/]|$)/i;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const inside = (parent, candidate) => {
  const rel = relative(parent, candidate);
  return rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`));
};

function cancelled(signal) {
  if (signal?.aborted) throw new DOMException("Manifest preflight cancelled", "AbortError");
}

async function containedFile(root, relativePath, label) {
  if (typeof relativePath !== "string" || !relativePath || isAbsolute(relativePath) ||
      relativePath.split(/[\\/]/).some(part => part === "..") || FORBIDDEN.test(relativePath)) {
    throw new Error(`${label}: unsafe or forbidden relative path`);
  }
  const lexical = resolve(root, relativePath);
  if (!inside(root, lexical)) throw new Error(`${label}: path escapes authorized root`);
  const canonical = await realpath(lexical);
  if (!inside(root, canonical) || FORBIDDEN.test(canonical)) throw new Error(`${label}: canonical path escapes authorized root`);
  const metadata = await lstat(lexical);
  if (!metadata.isFile()) throw new Error(`${label}: expected a regular file`);
  return canonical;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function readPngDimensions(bytes, label) {
  const signature = Buffer.from([137,80,78,71,13,10,26,10]);
  if (bytes.length < 45 || !bytes.subarray(0,8).equals(signature)) {
    throw new Error(`${label}: unsupported or malformed PNG header`);
  }
  let offset = 8, width, height, channels, sawHeader = false, sawPalette = false, sawData = false, endedData = false, sawEnd = false;
  const compressed = [];
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > bytes.length) throw new Error(`${label}: truncated PNG chunk`);
    const typeBytes = bytes.subarray(offset + 4, offset + 8);
    const type = typeBytes.toString("ascii");
    if (!/^[A-Za-z]{4}$/.test(type) || typeBytes[2] & 0x20) throw new Error(`${label}: invalid PNG chunk type`);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    const expectedCrc = bytes.readUInt32BE(offset + 8 + length);
    if (crc32(bytes.subarray(offset + 4, offset + 8 + length)) !== expectedCrc) throw new Error(`${label}: PNG chunk CRC mismatch (${type})`);
    if (!sawHeader && type !== "IHDR") throw new Error(`${label}: IHDR must be the first PNG chunk`);
    if (type === "IHDR") {
      if (sawHeader || length !== 13) throw new Error(`${label}: invalid PNG IHDR`);
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      const bitDepth = data[8], colorType = data[9];
      channels = ({0: 1, 2: 3, 4: 2, 6: 4})[colorType];
      if (!width || !height || bitDepth !== 8 || !channels || data[10] !== 0 || data[11] !== 0 || data[12] !== 0) {
        throw new Error(`${label}: unsupported PNG dimensions, color type, bit depth, or encoding`);
      }
      sawHeader = true;
    } else if (type === "PLTE") {
      if (sawData || sawPalette || channels === 1 || length < 3 || length > 768 || length % 3) throw new Error(`${label}: invalid PNG palette`);
      sawPalette = true;
    } else if (type === "IDAT") {
      if (endedData || sawEnd) throw new Error(`${label}: nonconsecutive PNG image data`);
      compressed.push(data); sawData = true;
    } else if (type === "IEND") {
      if (length !== 0 || !sawData || sawEnd) throw new Error(`${label}: invalid PNG end chunk`);
      sawEnd = true;
      offset = chunkEnd;
      break;
    } else {
      if (sawData) endedData = true;
      if ((typeBytes[0] & 0x20) === 0) throw new Error(`${label}: unsupported critical PNG chunk (${type})`);
    }
    if (sawData && type !== "IDAT") endedData = true;
    offset = chunkEnd;
  }
  if (!sawHeader || !sawData || !sawEnd || offset !== bytes.length) throw new Error(`${label}: incomplete PNG payload`);
  const rowBytes = width * channels;
  const decodedLength = (rowBytes + 1) * height;
  if (!Number.isSafeInteger(decodedLength) || decodedLength > 256 * 1024 * 1024) throw new Error(`${label}: decoded PNG payload is too large`);
  let scanlines;
  try { scanlines = inflateSync(Buffer.concat(compressed), {maxOutputLength: decodedLength}); }
  catch { throw new Error(`${label}: invalid PNG compressed image data`); }
  if (scanlines.length !== decodedLength) throw new Error(`${label}: decoded PNG payload length mismatch`);
  let previous = Buffer.alloc(rowBytes), cursor = 0;
  for (let y = 0; y < height; y++) {
    const filter = scanlines[cursor++];
    if (filter > 4) throw new Error(`${label}: unsupported PNG scanline filter`);
    const row = Buffer.from(scanlines.subarray(cursor, cursor + rowBytes)); cursor += rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const left = x >= channels ? row[x - channels] : 0;
      const above = previous[x];
      const upperLeft = x >= channels ? previous[x - channels] : 0;
      const predictor = filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? above :
        filter === 3 ? Math.floor((left + above) / 2) : paeth(left, above, upperLeft);
      row[x] = (row[x] + predictor) & 0xff;
    }
    previous = row;
  }
  return {width,height};
}

function validateIdentity(manifest, expected) {
  if (manifest.schema !== "vf046-tracking-manifest-v1" || manifest.schema_version !== 1) throw new Error("Unsupported manifest schema");
  for (const key of ["round_id","sequence_id","evidence_class","frame_count","frames","reviewed_seed","taxonomy","algorithm","output_revision"]) {
    if (manifest[key] === undefined || manifest[key] === null) throw new Error(`Manifest is missing ${key}`);
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(manifest.round_id) ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(manifest.sequence_id) ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(manifest.output_revision)) throw new Error("Invalid manifest identity token");
  if (!Number.isSafeInteger(manifest.frame_count) || manifest.frame_count < 1 ||
      !Array.isArray(manifest.frames) || manifest.frames.length !== manifest.frame_count) throw new Error("Frame count does not match manifest mapping");
  if (manifest.evidence_class !== "synthetic-fixture" && manifest.evidence_class !== "authorized-local-dmd") throw new Error("Unsupported evidence class");
  if (manifest.taxonomy.guideline !== "VF50-BP1" || typeof manifest.taxonomy.revision !== "string" || !manifest.taxonomy.revision) {
    throw new Error("Unsupported taxonomy identity");
  }
  const algorithm = manifest.algorithm;
  if (!algorithm.candidate_id || !algorithm.method || !algorithm.algorithm_id || !algorithm.source_head ||
      !SHA256.test(algorithm.config_sha256 ?? "") || !algorithm.effective_config || !algorithm.runtime_sha256 ||
      typeof algorithm.runtime_sha256 !== "object" || !Object.keys(algorithm.runtime_sha256).length ||
      Object.values(algorithm.runtime_sha256).some(value => !SHA256.test(value ?? "")) ||
      !/^[0-9a-f]{40}$/i.test(algorithm.source_head)) throw new Error("Incomplete algorithm/config/runtime identity");
  if (hash(Buffer.from(JSON.stringify(algorithm.effective_config))) !== algorithm.config_sha256.toLowerCase()) {
    throw new Error("Effective config checksum mismatch");
  }
  if (expected.configSha256 && algorithm.config_sha256.toLowerCase() !== expected.configSha256.toLowerCase()) {
    throw new Error("Manifest config does not match trusted approved config");
  }
  if (expected.algorithmId && algorithm.algorithm_id !== expected.algorithmId) {
    throw new Error("Manifest algorithm does not match trusted approved algorithm");
  }
  if (expected.method && algorithm.method !== expected.method) {
    throw new Error("Manifest method does not match trusted approved method");
  }
  if (expected.candidateId && algorithm.candidate_id !== expected.candidateId) {
    throw new Error("Manifest candidate does not match trusted approved candidate");
  }
  if (expected.sourceHead && algorithm.source_head !== expected.sourceHead) throw new Error("Source revision mismatch");
  if (expected.runtimeSha256 && JSON.stringify(algorithm.runtime_sha256) !== JSON.stringify(expected.runtimeSha256)) {
    throw new Error("Runtime checksum identity mismatch");
  }
  if (manifest.evidence_class === "authorized-local-dmd") {
    if (manifest.reviewed_seed.status !== "reviewed" || !manifest.reviewed_seed.reviewer ||
        manifest.permission?.acl_verified !== true || typeof manifest.permission?.license !== "string" || !manifest.permission.license) {
      throw new Error("Real-data manifest requires reviewed seed, reviewer, verified ACL, and license");
    }
  } else if (manifest.reviewed_seed.status !== "synthetic_fixture" || manifest.reviewed_seed.reviewer) {
    throw new Error("Synthetic manifest cannot claim human review");
  }
}

export async function validateTrackingManifest({manifestPath, batchRoot, outputPath, expectedSourceHead,
  expectedRuntimeSha256, expectedConfigSha256, expectedAlgorithmId, expectedMethod, expectedCandidateId,
  signal} = {}) {
  if (!manifestPath || !batchRoot || !outputPath) throw new TypeError("Manifest, batch root, and output path are required");
  cancelled(signal);
  const root = await realpath(batchRoot);
  const manifestFile = await containedFile(root, relative(root, resolve(manifestPath)), "manifest");
  const manifestBytes = await readFile(manifestFile);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  if (expectedConfigSha256 && !SHA256.test(expectedConfigSha256)) throw new TypeError("Trusted config SHA-256 must be a 64-character hex digest");
  validateIdentity(manifest, {sourceHead:expectedSourceHead, runtimeSha256:expectedRuntimeSha256,
    configSha256:expectedConfigSha256, algorithmId:expectedAlgorithmId, method:expectedMethod, candidateId:expectedCandidateId});
  const output = resolve(outputPath);
  try { await lstat(output); throw new Error(`Refusing existing output revision: ${output}`); }
  catch (error) { if (error.code !== "ENOENT") throw error; }

  const frameIds = new Set();
  let firstOriginal = null;
  for (let index = 0; index < manifest.frames.length; index++) {
    cancelled(signal);
    const frame = manifest.frames[index];
    if (!frame || typeof frame.frame_id !== "string" || !frame.frame_id || frameIds.has(frame.frame_id)) throw new Error("Missing or duplicate frame ID");
    frameIds.add(frame.frame_id);
    if (frame.frame_index !== index || !Number.isSafeInteger(frame.original_frame) ||
        (index && frame.original_frame !== firstOriginal + index)) throw new Error("Frame order or original-frame mapping mismatch");
    if (!Number.isSafeInteger(frame.width) || frame.width < 1 || !Number.isSafeInteger(frame.height) || frame.height < 1 ||
        !SHA256.test(frame.sha256 ?? "")) throw new Error("Invalid frame dimensions or checksum");
    if (index === 0) firstOriginal = frame.original_frame;
    const imagePath = await containedFile(root, frame.path, `frame ${frame.frame_id}`);
    const imageBytes = await readFile(imagePath);
    if (hash(imageBytes) !== frame.sha256.toLowerCase()) throw new Error(`Frame checksum mismatch: ${frame.frame_id}`);
    const dimensions = readPngDimensions(imageBytes, frame.frame_id);
    if (dimensions.width !== frame.width || dimensions.height !== frame.height) throw new Error(`Frame dimensions mismatch: ${frame.frame_id}`);
    if (index && (frame.width !== manifest.frames[0].width || frame.height !== manifest.frames[0].height)) {
      throw new Error("Frame dimensions changed within sequence");
    }
  }

  cancelled(signal);
  const seed = manifest.reviewed_seed;
  if (!seed.revision || !SHA256.test(seed.sha256 ?? "") || !seed.path) throw new Error("Invalid reviewed-seed identity");
  const seedPath = await containedFile(root, seed.path, "reviewed seed");
  const seedBytes = await readFile(seedPath);
  if (hash(seedBytes) !== seed.sha256.toLowerCase()) throw new Error("Reviewed-seed checksum mismatch");
  const seedValue = JSON.parse(seedBytes.toString("utf8"));
  if (seedValue.sequence_id !== manifest.sequence_id || seedValue.original_frame !== firstOriginal ||
      seedValue.revision !== seed.revision || seedValue.guideline !== manifest.taxonomy.guideline ||
      seedValue.review_status !== seed.status) throw new Error("Reviewed-seed mapping/taxonomy identity mismatch");

  return Object.freeze({status:"validated", schema:manifest.schema, roundId:manifest.round_id,
    sequenceId:manifest.sequence_id, evidenceClass:manifest.evidence_class, frameCount:manifest.frame_count,
    originalFrameRange:[firstOriginal, firstOriginal + manifest.frame_count - 1],
    dimensions:{width:manifest.frames[0].width,height:manifest.frames[0].height},
    seedRevision:seed.revision, taxonomy:manifest.taxonomy, algorithm:manifest.algorithm.algorithm_id,
    configSha256:manifest.algorithm.config_sha256, sourceHead:manifest.algorithm.source_head,
    outputRevision:manifest.output_revision, manifestSha256:hash(manifestBytes)});
}
