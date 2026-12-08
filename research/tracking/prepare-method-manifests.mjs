#!/usr/bin/env node
// Binds one sequence's unchanged input/seed identity to each independently approved method config.
import {createHash} from "node:crypto";
import {lstat, readFile, writeFile} from "node:fs/promises";
import {join, resolve} from "node:path";
import {pathToFileURL} from "node:url";

const METHODS = ["M0", "M1", "M2"];
const SEQUENCES = ["S01", "S02", "S03", "S04", "S05"];
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const json = value => JSON.stringify(value);
const SHA256 = /^[0-9a-f]{64}$/i;
const SHA1 = /^[0-9a-f]{40}$/i;

async function readJson(path, label) {
  try { return JSON.parse((await readFile(path)).toString("utf8")); }
  catch (error) { throw new Error(`${label}: ${error.message}`); }
}

function validateApproval(config, method, evidenceClass) {
  if (config.schema !== "vf046-approved-config-v1" || config.method !== method || !config.candidate_id || !config.algorithm_id ||
      !config.effective_config || !SHA256.test(config.config_sha256 ?? "") || !SHA1.test(config.source_head ?? "") ||
      !config.runtime_sha256 || !config.source_sha256) throw new Error(`Approved config for ${method} is incomplete`);
  if (hash(Buffer.from(json(config.effective_config))) !== config.config_sha256.toLowerCase()) throw new Error(`Approved config checksum mismatch for ${method}`);
  for (const hashes of [config.runtime_sha256, config.source_sha256]) {
    if (typeof hashes !== "object" || !Object.keys(hashes).length || Object.values(hashes).some(value => !SHA256.test(value ?? ""))) {
      throw new Error(`Approved source/runtime checksums are malformed for ${method}`);
    }
  }
  const synthetic = evidenceClass === "synthetic-fixture";
  if (config.synthetic_only !== synthetic) throw new Error(`Approved config evidence class does not match input for ${method}`);
  if (!synthetic && (!config.approval_id || !config.approved_by || !config.approved_at)) {
    throw new Error(`Real approved config for ${method} lacks Lead approval metadata`);
  }
}

export async function prepareMethodManifests({batchRoot, configRoot, sequences = SEQUENCES} = {}) {
  if (!batchRoot || !configRoot) throw new TypeError("Authorized batch root and approved-config root are required");
  const root = resolve(batchRoot), approvalsRoot = resolve(configRoot);
  if (sequences.length !== 5 || sequences.some((sequence, index) => sequence !== SEQUENCES[index])) {
    throw new Error("Exactly S01–S05 must be prepared in canonical order");
  }

  const plans = [];
  for (const sequence of sequences) {
    const sequenceRoot = join(root, sequence);
    const basePath = join(sequenceRoot, "manifest.json");
    const base = await readJson(basePath, `${sequence} base manifest`);
    if (base.sequence_id !== sequence || !Array.isArray(base.frames) || !base.reviewed_seed || !base.output_revision) {
      throw new Error(`${sequence} base manifest must bind its frames, reviewed seed, sequence, and output revision`);
    }
    if (base.evidence_class !== "authorized-local-dmd" && base.evidence_class !== "synthetic-fixture") {
      throw new Error(`${sequence} has unsupported evidence class`);
    }
    const perMethod = [];
    for (const method of METHODS) {
      const approvalPath = join(approvalsRoot, `approved-${method}.json`);
      const approval = await readJson(approvalPath, `${method} approved config`);
      validateApproval(approval, method, base.evidence_class);
      const manifest = {...base,
        output_revision: `${base.output_revision}-${sequence}-${method}`,
        algorithm: {candidate_id:approval.candidate_id, method, algorithm_id:approval.algorithm_id,
          effective_config:approval.effective_config, config_sha256:approval.config_sha256.toLowerCase(),
          source_head:approval.source_head, runtime_sha256:approval.runtime_sha256, source_sha256:approval.source_sha256},
      };
      const manifestPath = join(sequenceRoot, `manifest-${method}.json`);
      try { await lstat(manifestPath); throw new Error(`Refusing to overwrite existing method manifest: ${manifestPath}`); }
      catch (error) { if (error.code !== "ENOENT") throw error; }
      perMethod.push({manifestPath, manifest});
    }
    plans.push(perMethod);
  }

  // Check all 15 destinations before writing any, so reruns never leave a partially refreshed set.
  for (const methodPlans of plans) for (const plan of methodPlans) {
    try { await lstat(plan.manifestPath); throw new Error(`Refusing to overwrite existing method manifest: ${plan.manifestPath}`); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  const written = [];
  try {
    for (const methodPlans of plans) for (const plan of methodPlans) {
      await writeFile(plan.manifestPath, `${JSON.stringify(plan.manifest, null, 2)}\n`, {flag:"wx"});
      written.push(plan.manifestPath);
    }
  } catch (error) {
    // Remove only files created by this invocation if a concurrent writer claims a destination.
    const {rm} = await import("node:fs/promises");
    await Promise.all(written.map(path => rm(path, {force:true})));
    throw error;
  }
  return plans.flatMap(methodPlans => methodPlans.map(({manifestPath, manifest}) => ({
    sequence:manifest.sequence_id, method:manifest.algorithm.method, manifest:manifestPath,
    output_revision:manifest.output_revision, frame_count:manifest.frame_count,
    seed_revision:manifest.reviewed_seed.revision, seed_sha256:manifest.reviewed_seed.sha256,
  })));
}

function argsOf(argv) {
  const args = {};
  for (let i=0;i<argv.length;i++) {
    const key = argv[i];
    if (!["--batch-root", "--config-root"].includes(key) || !argv[i+1] || argv[i+1].startsWith("--")) throw new Error(`Invalid argument: ${key}`);
    args[key] = argv[++i];
  }
  return args;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = argsOf(process.argv.slice(2));
    const results = await prepareMethodManifests({batchRoot:args["--batch-root"], configRoot:args["--config-root"]});
    console.log(JSON.stringify({status:"method-manifests-prepared", count:results.length, results}, null, 2));
  } catch (error) { console.error(JSON.stringify({status:"failed", error:error.message})); process.exitCode = 1; }
}
