import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp, mkdir, readFile, rm, link, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test, {after, before} from "node:test";
import {analyzeP2, writeP2Report} from "./analyze-p2-freezes.mjs";

let tempRoot, inputRoot;
const variants = ["A00", "A10", "A01", "A11"];
const order = {
  S01: {r1: ["A00", "A10", "A11", "A01"], r2: ["A10", "A11", "A01", "A00"]},
  S02: {r1: ["A11", "A01", "A00", "A10"], r2: ["A01", "A00", "A10", "A11"]},
};
const flags = {A00: [false, false], A10: [true, false], A01: [false, true], A11: [true, true]};
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const json = value => `${JSON.stringify(value)}\n`;

async function refreshChecksums(directory) {
  const manifest = await readFile(join(directory, "checksums.sha256"), "utf8");
  const names = manifest.trim().split(/\r?\n/).map(line => line.slice(66));
  const rows = [];
  for (const name of names) rows.push(`${hash(await readFile(join(directory, name)))}  ${name}`);
  await writeFile(join(directory, "checksums.sha256"), `${rows.sort().join("\n")}\n`);
}

before(async () => {
  tempRoot = await mkdtemp(join(tmpdir(), "vf046-p2-report-"));
  inputRoot = join(tempRoot, "raw");
  for (const sequence of ["S01", "S02"]) for (const repeat of ["r1", "r2"]) {
    for (const variant of order[sequence][repeat]) {
      const directory = join(inputRoot, sequence, variant, repeat);
      await mkdir(directory, {recursive: true});
      const [forwardBackwardEnabled, ambiguityRejectionEnabled] = flags[variant];
      const effectiveConfig = {
        algorithm: `lucas-kanade-pyramidal-p2-${variant}`, method: "m1",
        config: {windowSize: 21, fbThreshold: 2},
        experiment: {variant, forwardBackwardEnabled, ambiguityRejectionEnabled},
        ablation: {pyramidFallbackEnabled: true, ambiguityRejectionEnabled,
          backwardInitializationEnabled: true, coarsePatchNormalizationEnabled: false},
        pyramidReuseEnabled: false,
      };
      const configHash = hash(Buffer.from(JSON.stringify(effectiveConfig)));
      const variantIndex = variants.indexOf(variant);
      const predictions = Array.from({length: 2}, (_, frameOffset) => ({
        sequence_id: sequence, frame_index: frameOffset + 1, original_frame: 100 + frameOffset + 1,
        face_id: "synthetic-driver", points: Array.from({length: 50}, (_, semanticId) => {
          const lost = variant === "A11" && repeat === "r2" && frameOffset === 1 && semanticId === 0;
          return {semantic_id: semanticId, x: lost ? null : semanticId + frameOffset + variantIndex * 0.25,
            y: lost ? null : semanticId + frameOffset, visibility: lost ? "unknown" : "unknown",
            state: lost ? "lost" : "proposed"};
        }),
      }));
      const diagnostics = predictions.flatMap((frame, frameOffset) => frame.points.map(point => {
        const firstLoss = variant === "A11" && repeat === "r2" && frameOffset === 1 && point.semantic_id === 0;
        return {sequenceId: sequence, method: `P2_${variant}`, faceId: "synthetic-driver", semanticId: point.semantic_id,
          nextFrameIndex: frame.frame_index, targetOriginalFrame: frame.original_frame,
          backwardAttempted: forwardBackwardEnabled, backwardStatus: forwardBackwardEnabled ? true : null, forwardAttempted: true,
          firstLossOriginalFrame: firstLoss ? frame.original_frame : null,
          rawReason: firstLoss ? "forward-backward-inconsistent" : null,
          sharedReason: firstLoss ? "fb-inconsistent" : null,
          failureStage: firstLoss ? "fb-rejection" : null,
          carriedLoss: false, previousState: "proposed", currentState: point.state};
      }));
      const stages = predictions.map((_, frameOffset) => ({previousFrameIndex: frameOffset,
        nextFrameIndex: frameOffset + 1, trackerMs: forwardBackwardEnabled ? 1 : 0.75,
        stagesMs: {input_validation: 0.1, rgba_to_gray: 0.1, gaussian_pyramid: 0.1, lk_forward: 0.3,
          output_validation: 0.1, ...(forwardBackwardEnabled ? {lk_backward: 0.2, fb_check: 0.05} : {})},
        unattributedMs: 0.05, schedulerYieldCount: 0, schedulerWaitMs: 0}));
      const files = {
        [`pred_${sequence}_P2_${variant}.json`]: json(predictions),
        [`pred_${sequence}_P2_${variant}.lineage.json`]: json(predictions.map((frame, frameOffset) => ({
          target: {sequenceId: sequence, frameIndex: frame.frame_index, revision: `${sequence}-reviewed`},
          target_original_frame: frame.original_frame,
          source_draft_key: {sequenceId: sequence, frameIndex: frame.frame_index - 1, revision: `${sequence}-reviewed`},
          source_frame_index: frame.original_frame - 1,
          runtime_ms: 1,
          lineage: {humanSeed: {sequenceId: sequence, originalFrame: 100},
            parentOriginalFrame: frame.original_frame - 1, hops: frameOffset + 1, method: "M1",
            algorithm: effectiveConfig.algorithm, configHash, generation: 1},
          loss_reasons: frame.points.filter(point => point.state === "lost").map(point => ({
            faceId: frame.face_id, semanticId: point.semantic_id, reason: "tracker-lost"})),
        }))),
        [`diagnostics_${sequence}_P2_${variant}.json`]: json({status: "complete", rows: diagnostics}),
        [`stages_${sequence}_P2_${variant}.json`]: json({status: "complete", rows: stages}),
        [`run_${sequence}.json`]: json({elapsedMs: 2, algorithms: {[`P2_${variant}`]: {elapsed_ms: 2, config_hash: configHash,
          prediction_file: `pred_${sequence}_P2_${variant}.json`,
          lineage_file: `pred_${sequence}_P2_${variant}.lineage.json`}}}),
      };
      for (const [name, contents] of Object.entries(files)) await writeFile(join(directory, name), contents);
      const freeze = {
        schema: "vf046-offline-freeze-v1", evidence_class: "synthetic-fixture", batch_sequence: sequence,
        ablation_variant: variant, repeat_id: repeat, run_order: order[sequence][repeat].indexOf(variant) + 1,
        original_frame_range: [100, 101], input_mapping_sha256: hash(Buffer.from("mapping")),
        input_checksums_manifest_sha256: hash(Buffer.from("input-manifest")), seed: {revision: `${sequence}-reviewed`, file_sha256: `${sequence}-seed-hash`},
        source_head: "test-head", source_sha256: {runner: "same-source"},
        build_provenance: {node: "v22", platform: "win32", arch: "x64", os_release: "test", cpu_model: "test-cpu",
          logical_cpu_count: 8, total_memory_bytes: 1000, scheduler: {type: "cooperative-yield", budget_ms: 8},
          warmup_policy: "no unrecorded warm-up", compiled_runtime_sha256: {tracker: "same-runtime"}},
        experiment_options: {diagnostics: true, pyramid_reuse: false},
        methods: {[`P2_${variant}`]: {algorithm: effectiveConfig.algorithm, config_hash: configHash,
          effective_config: effectiveConfig}},
      };
      await writeFile(join(directory, "freeze.json"), json(freeze));
      const names = Object.keys(files).concat("freeze.json").sort();
      const checksumRows = [];
      for (const name of names) checksumRows.push(`${hash(await readFile(join(directory, name)))}  ${name}`);
      await writeFile(join(directory, "checksums.sha256"), `${checksumRows.join("\n")}\n`);
    }
  }
});

after(async () => { if (tempRoot) await rm(tempRoot, {recursive: true, force: true}); });

test("P2 report validates all cells, summarizes repeats and preserves nondeterministic pairings", async () => {
  const output = join(tempRoot, "analysis");
  const result = await writeP2Report(inputRoot, output);
  assert.equal(result.status, "complete");
  assert.equal(result.runs, 16);
  const sequenceSummary = await readFile(join(output, "sequence_latency_summary.csv"), "utf8");
  assert.match(sequenceSummary, /speedup_vs_A00/);
  assert.match(sequenceSummary, /S01,A11,2,false,,/);
  const pairs = (await readFile(join(output, "pairwise_summary.csv"), "utf8")).trim().split(/\r?\n/);
  assert.equal(pairs.length, 31); // header plus six pairs per sequence; nondeterministic cells expand to repeat pairings.
  const effects = await readFile(join(output, "factorial_effects.csv"), "utf8");
  assert.match(effects, /interaction/);
  assert.ok((await readFile(join(output, "stage_profile.csv"), "utf8")).includes("scheduler_wait"));
  for (const name of ["ablation_matrix.csv", "effective_config_comparison.json", "benchmark_repeats.csv",
    "step_latency_summary.csv", "coverage_summary.csv", "loss_events.csv", "landmark_survival.csv",
    "prediction_pairwise_differences.csv", "factorial_effects.csv", "provenance.json", "checksums.sha256"]) {
    await readFile(join(output, name));
  }
  await assert.rejects(writeP2Report(inputRoot, output), /Refusing to overwrite existing report/);
});

test("P2 analyzer rejects gold paths and checksum tampering", async () => {
  const goldPath = join(tempRoot, "05_evaluation");
  await mkdir(goldPath);
  await assert.rejects(analyzeP2(goldPath), /Refusing to analyze gold\/evaluation/);
  const prediction = join(inputRoot, "S01", "A00", "r1", "pred_S01_P2_A00.json");
  const original = await readFile(prediction);
  try {
    await writeFile(prediction, `${original} `);
    await assert.rejects(analyzeP2(inputRoot), /checksum mismatch/);
  } finally {
    await writeFile(prediction, original);
  }
  const linked = join(inputRoot, "S01", "A00", "r1", "pred_S01_P2_A00.json");
  const outside = join(goldPath, "private-sentinel.json");
  await writeFile(outside, "must not be read");
  await rm(linked);
  try {
    await link(outside, linked);
    await assert.rejects(analyzeP2(inputRoot), /refusing non-regular artifact/);
  } finally {
    await rm(linked, {force: true});
    await writeFile(linked, original);
  }
});

test("real-run numerical config tampering is rejected even after self hash and checksums are recomputed", async () => {
  const directory = join(inputRoot, "S01", "A00", "r1");
  const freezePath = join(directory, "freeze.json");
  const summaryPath = join(directory, "run_S01.json");
  const originalFreeze = await readFile(freezePath);
  const originalSummary = await readFile(summaryPath);
  try {
    const freeze = JSON.parse(originalFreeze);
    freeze.evidence_class = "authorized-local-dmd";
    freeze.source_head = "893eab9455117daa367cb5a0036f796c159d21ca";
    freeze.methods.P2_A00.effective_config.config.maxLevel = 2;
    const configHash = hash(Buffer.from(JSON.stringify(freeze.methods.P2_A00.effective_config)));
    freeze.methods.P2_A00.config_hash = configHash;
    await writeFile(freezePath, json(freeze));
    const summary = JSON.parse(originalSummary);
    summary.algorithms.P2_A00.config_hash = configHash;
    await writeFile(summaryPath, json(summary));
    await refreshChecksums(directory);
    await assert.rejects(analyzeP2(inputRoot), /differs from trusted P2-r01 preflight/);
  } finally {
    await writeFile(freezePath, originalFreeze);
    await writeFile(summaryPath, originalSummary);
    await refreshChecksums(directory);
  }
});

test("real-run source-head tampering is rejected independently of the embedded config hash", async () => {
  const directory = join(inputRoot, "S01", "A00", "r1");
  const freezePath = join(directory, "freeze.json");
  const summaryPath = join(directory, "run_S01.json");
  const originalFreeze = await readFile(freezePath);
  const originalSummary = await readFile(summaryPath);
  try {
    const freeze = JSON.parse(originalFreeze);
    freeze.evidence_class = "authorized-local-dmd";
    freeze.source_head = "wrong-source-head";
    const effective = freeze.methods.P2_A00.effective_config;
    effective.algorithm = "lucas-kanade-pyramidal-p2-A00";
    effective.config = {windowSize: 21, maxLevel: 3, maxIterations: 30, epsilon: 0.01,
      minEigenvalue: 1e-5, fbThreshold: 2, coarseSearchEnabled: true,
      coarseSearchRadius: 4, coarseSearchMinMargin: 1e-5};
    effective.experiment = {variant: "A00", forwardBackwardEnabled: false, ambiguityRejectionEnabled: false};
    effective.ablation = {pyramidFallbackEnabled: true, ambiguityRejectionEnabled: false,
      backwardInitializationEnabled: true, coarsePatchNormalizationEnabled: false};
    const configHash = "c144aeeb534fdfd24a0831c94bf7368aa175a52a50300c87884adb65ef50f723";
    freeze.methods.P2_A00.algorithm = effective.algorithm;
    freeze.methods.P2_A00.config_hash = configHash;
    await writeFile(freezePath, json(freeze));
    const summary = JSON.parse(originalSummary);
    summary.algorithms.P2_A00.config_hash = configHash;
    await writeFile(summaryPath, json(summary));
    await refreshChecksums(directory);
    await assert.rejects(analyzeP2(inputRoot), /source_head differs from the locked benchmark source/);
  } finally {
    await writeFile(freezePath, originalFreeze);
    await writeFile(summaryPath, originalSummary);
    await refreshChecksums(directory);
  }
});

test("duplicate diagnostic identity is rejected after checksums are recomputed", async () => {
  const directory = join(inputRoot, "S01", "A00", "r1");
  const diagnosticsPath = join(directory, "diagnostics_S01_P2_A00.json");
  const original = await readFile(diagnosticsPath);
  try {
    const diagnostics = JSON.parse(original);
    diagnostics.rows[1] = {...diagnostics.rows[0]};
    await writeFile(diagnosticsPath, json(diagnostics));
    await refreshChecksums(directory);
    await assert.rejects(analyzeP2(inputRoot), /missing\/duplicate diagnostic key/);
  } finally {
    await writeFile(diagnosticsPath, original);
    await refreshChecksums(directory);
  }
});

test("diagnostic prediction mismatch is rejected when checksums remain valid", async () => {
  const directory = join(inputRoot, "S01", "A00", "r1");
  const diagnosticsPath = join(directory, "diagnostics_S01_P2_A00.json");
  const original = await readFile(diagnosticsPath);
  try {
    const diagnostics = JSON.parse(original);
    diagnostics.rows[0].currentState = "lost";
    await writeFile(diagnosticsPath, json(diagnostics));
    await refreshChecksums(directory);
    await assert.rejects(analyzeP2(inputRoot), /diagnostic identity\/state mismatch/);
  } finally {
    await writeFile(diagnosticsPath, original);
    await refreshChecksums(directory);
  }
});

test("edited prediction artifacts are rejected even after their checksums are recomputed", async () => {
  const directory = join(inputRoot, "S01", "A00", "r1");
  const predictionPath = join(directory, "pred_S01_P2_A00.json");
  const original = await readFile(predictionPath);
  try {
    const predictions = JSON.parse(original);
    predictions[0].original_frame += 7;
    await writeFile(predictionPath, json(predictions));
    await refreshChecksums(directory);
    await assert.rejects(analyzeP2(inputRoot), /Prediction frame order\/gap mismatch/);
  } finally {
    await writeFile(predictionPath, original);
    await refreshChecksums(directory);
  }
});

test("negative stage timing is rejected after checksums are recomputed", async () => {
  const directory = join(inputRoot, "S01", "A00", "r1");
  const stagesPath = join(directory, "stages_S01_P2_A00.json");
  const original = await readFile(stagesPath);
  try {
    const stages = JSON.parse(original);
    stages.rows[0].stagesMs.lk_forward = -0.1;
    await writeFile(stagesPath, json(stages));
    await refreshChecksums(directory);
    await assert.rejects(analyzeP2(inputRoot), /invalid stage timing/);
  } finally {
    await writeFile(stagesPath, original);
    await refreshChecksums(directory);
  }
});

test("lineage algorithm/config identity tampering is rejected after checksums are recomputed", async () => {
  const directory = join(inputRoot, "S01", "A00", "r1");
  const lineagePath = join(directory, "pred_S01_P2_A00.lineage.json");
  const original = await readFile(lineagePath);
  try {
    const lineage = JSON.parse(original);
    lineage[0].lineage.configHash = "wrong-config";
    await writeFile(lineagePath, json(lineage));
    await refreshChecksums(directory);
    await assert.rejects(analyzeP2(inputRoot), /lineage identity\/chain mismatch/);
  } finally {
    await writeFile(lineagePath, original);
    await refreshChecksums(directory);
  }
});
