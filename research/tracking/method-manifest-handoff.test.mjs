import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync, spawnSync} from "node:child_process";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";
import {captureProvenance} from "./run-dmd-offline.mjs";
import {createSyntheticManifestFixture} from "./make-synthetic-manifest-fixture.mjs";
import {prepareMethodManifests} from "./prepare-method-manifests.mjs";

const METHODS = ["M0", "M1", "M2"], SEQUENCES = ["S01", "S02", "S03", "S04", "S05"];
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const repoRoot = join(import.meta.dirname, "../..");
const runner = join(import.meta.dirname, "run-manifest-tracking.mjs");

test("prepares 15 method-specific manifests with shared sequence inputs and passes each preflight", {timeout:120_000}, async t => {
  const temp = await mkdtemp(join(tmpdir(), "vf046-method-manifest-")).then(path => path);
  t.after(() => rm(temp, {recursive:true, force:true}));
  const batchRoot = join(temp, "batch"), configRoot = join(temp, "config");
  await mkdir(configRoot, {recursive:true});
  const provenance = await captureProvenance(repoRoot);
  const sourceHead = execFileSync("git", ["rev-parse", "HEAD"], {cwd:repoRoot, encoding:"utf8"}).trim();
  const approvals = new Map();
  for (const method of METHODS) {
    const tracker = method === "M0" ? {algorithm:"copy-open-loop-research-v3", effectiveConfig:{method:"M0", algorithm:"copy-open-loop-research-v3", options:{}}} : await createStepTracker(method.toLowerCase());
    const config = {schema:"vf046-approved-config-v1", synthetic_only:true, method, candidate_id:`baseline-${method}`,
      algorithm_id:tracker.algorithm, effective_config:tracker.effectiveConfig,
      config_sha256:hash(Buffer.from(JSON.stringify(tracker.effectiveConfig))), source_head:sourceHead,
      runtime_sha256:provenance.runtimeHashes, source_sha256:provenance.sourceHashes};
    const path = join(configRoot, `approved-${method}.json`);
    await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
    approvals.set(method, {config, path});
  }
  const inputs = new Map();
  for (let index=0; index<SEQUENCES.length; index++) {
    const sequence = SEQUENCES[index], sequenceRoot = join(batchRoot, sequence);
    await createSyntheticManifestFixture(sequenceRoot, {sequenceId:sequence, firstOriginal:100+index*10, frameCount:2, seed:46046+index, width:32, height:24});
    inputs.set(sequence, JSON.parse(await readFile(join(sequenceRoot, "manifest.json"), "utf8")));
  }

  const results = await prepareMethodManifests({batchRoot, configRoot});
  assert.equal(results.length, 15);
  for (const sequence of SEQUENCES) {
    const source = inputs.get(sequence);
    const revisions = [];
    for (const method of METHODS) {
      const path = join(batchRoot, sequence, `manifest-${method}.json`);
      const manifest = JSON.parse(await readFile(path, "utf8"));
      assert.equal(manifest.algorithm.method, method);
      revisions.push(manifest.output_revision);
      assert.equal(manifest.algorithm.candidate_id, `baseline-${method}`);
      assert.equal(manifest.algorithm.config_sha256, approvals.get(method).config.config_sha256);
      assert.deepEqual(manifest.frames, source.frames);
      assert.deepEqual(manifest.reviewed_seed, source.reviewed_seed);
      assert.equal(manifest.output_revision, `${source.output_revision}-${sequence}-${method}`);

      const out = join(batchRoot, sequence, "output", "synthetic-preflight", method);
      await mkdir(join(out, ".."), {recursive:true});
      const checked = spawnSync(process.execPath, [runner, "--manifest", path, "--batch-root", join(batchRoot, sequence),
        "--approved-config", approvals.get(method).path, "--method", method, "--out", out, "--preflight-only"],
      {encoding:"utf8", timeout:15_000});
      assert.equal(checked.status, 0, `${sequence}/${method}: ${checked.stderr}`);
      assert.match(checked.stdout, /"status":"validated"/);
      await assert.rejects(readFile(out), {code:"ENOENT"});
    }
    assert.equal(new Set(revisions).size, 3);
  }
  await assert.rejects(prepareMethodManifests({batchRoot, configRoot}), /Refusing to overwrite existing method manifest/);
});
