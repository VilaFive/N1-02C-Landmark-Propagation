#!/usr/bin/env node
import {createHash} from "node:crypto";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, isAbsolute, join, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {hashRgba, makeSyntheticHumanSeed, runOpenLoopSequence} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const protocolPath = join(dirname(fileURLToPath(import.meta.url)), "Q7_DETAILED_STAGE_PROTOCOL.json");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const stats = values => {
  const ordered = [...values].sort((a,b) => a-b);
  return {count: ordered.length, median_ms: ordered.length % 2 ? ordered[(ordered.length-1)/2] : (ordered[ordered.length/2-1]+ordered[ordered.length/2])/2,
    p95_ms: ordered[Math.ceil(ordered.length*0.95)-1]};
};

async function runOnce(scenario, method, profiled) {
  const fixture = makeValidationPair({name: scenario.id, group: "q7-detailed-stage", width: scenario.width, height: scenario.height,
    texture: scenario.texture, transform: scenario.transform}, scenario.seed);
  const sequenceId = `q7-detail-${scenario.id}-${scenario.seed}`;
  const seedFrame = structuredClone(fixture.input.seed);
  seedFrame.key = {sequenceId, frameIndex: 0, revision: "q7-detail-synthetic"};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, 31000);
  const stageTraces = [];
  const started = performance.now();
  const result = await runOpenLoopSequence({frameCount: 2,
    getFramePixels: async frameIndex => {
      const frame = frameIndex === 0 ? fixture.input.previous : fixture.input.next;
      return {key: {sequenceId, frameIndex, revision: "q7-detail-synthetic"}, sourceFrameIndex: 31000+frameIndex,
        imageId: `${sequenceId}:${frameIndex}`, width: scenario.width, height: scenario.height, rgba: frame.rgba,
        expectedRgbaSha256: hashRgba(frame.rgba)};
    }, humanSeed, reviewStatus: "synthetic_fixture", method,
    options: {pyramidReuseEnabled: false, ...(method === "M2" ? {forwardBackwardEnabled: true, ambiguityRejectionEnabled: true} : {}),
      ...(profiled ? {stageSink: trace => stageTraces.push(trace)} : {})}});
  const wallMs = performance.now() - started;
  const prediction = result.predictions[0];
  const stable = prediction.frame.faces.flatMap(face => face.points.map(point => ({id: point.semanticId, x: point.position?.x ?? null,
    y: point.position?.y ?? null, visibility: point.visibility, state: point.state})));
  return {wallMs, trackerMs: prediction.runtimeMs, predictionHash: hash(Buffer.from(JSON.stringify(stable))),
    stages: stageTraces[0]?.stagesMs ?? null, stageTrackerMs: stageTraces[0]?.trackerMs ?? null};
}

export async function executeProfile(outputPath) {
  const output = resolve(outputPath), rel = relative(root, output);
  if (rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`))) throw new Error("Output must be outside the repository");
  const protocolBytes = await readFile(protocolPath);
  const protocol = JSON.parse(protocolBytes.toString("utf8"));
  const sourceSha = execFileSync("git", ["rev-parse", "HEAD"], {cwd: root, encoding: "utf8"}).trim();
  const rows = [];
  for (const scenario of protocol.sequences) for (const method of protocol.methods) {
    const baselineHashes = new Set(), profiledHashes = new Set(), modes = {off: [], on: []}, stages = [];
    for (let repeat = 0; repeat < protocol.warmups_per_mode + protocol.measured_repeats_per_mode; repeat++) {
      const warmup = repeat < protocol.warmups_per_mode;
      const order = repeat % 2 ? [false, true] : [true, false];
      const pair = {};
      for (const profiled of order) pair[profiled ? "on" : "off"] = await runOnce(scenario, method, profiled);
      if (pair.off.predictionHash !== pair.on.predictionHash) throw new Error(`${scenario.id}/${method}: profiling changed prediction output`);
      if (warmup) continue;
      for (const [mode, value] of Object.entries(pair)) {
        modes[mode].push(value.wallMs);
        (mode === "on" ? profiledHashes : baselineHashes).add(value.predictionHash);
        if (mode === "on") stages.push({wallMs: value.wallMs, trackerMs: value.stageTrackerMs,
          values: value.stages ?? {}, attributionRatio: value.stages ? Object.values(value.stages).reduce((sum, v) => sum+v, 0) / value.stageTrackerMs : null});
      }
    }
    if (baselineHashes.size !== 1 || profiledHashes.size !== 1 || [...baselineHashes][0] !== [...profiledHashes][0]) throw new Error(`${scenario.id}/${method}: non-deterministic or non-parity predictions`);
    const stageNames = [...new Set(stages.flatMap(row => Object.keys(row.values)))].sort();
    const stageSummary = Object.fromEntries(stageNames.map(name => [name, stats(stages.map(row => row.values[name] ?? 0))]));
    const off = stats(modes.off), on = stats(modes.on);
    rows.push({case_id: scenario.id, seed: scenario.seed, method, dimensions: `${scenario.width}x${scenario.height}`, texture: scenario.texture,
      repeats_per_mode: protocol.measured_repeats_per_mode, prediction_parity: true, prediction_sha256: [...baselineHashes][0],
      unprofiled_wall: off, profiled_wall: on, median_overhead_percent: (on.median_ms/off.median_ms-1)*100,
      stage_tracker_ms: stats(stages.map(row => row.trackerMs)), stage_attribution_ratio: stats(stages.map(row => row.attributionRatio)), stages: stageSummary});
  }
  const result = {schema: "vf046-q7-detailed-stage-results-v1", evidence_class: "synthetic-dev-only", source_sha: sourceSha,
    protocol_sha256: hash(protocolBytes), protocol_file: "Q7_DETAILED_STAGE_PROTOCOL.json", node: process.version,
    sequences: protocol.sequences.length, methods: protocol.methods, results: rows};
  await mkdir(output, {recursive: true});
  const resultBytes = Buffer.from(`${JSON.stringify(result, null, 2)}\n`);
  await writeFile(resolve(output, "q7-detailed-stage-results.json"), resultBytes, {flag: "wx"});
  await writeFile(resolve(output, "checksums.sha256"), `${hash(resultBytes)}  q7-detailed-stage-results.json\n`, {flag: "wx"});
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [outputPath] = process.argv.slice(2);
  if (!outputPath) throw new Error("Usage: node research/tracking/run-q7-detailed-stage-profile.mjs <private-output-directory>");
  executeProfile(outputPath).then(result => console.log(JSON.stringify({source_sha: result.source_sha, cases: result.results.length,
    output: resolve(outputPath), checksums: "verified by the runner"}))).catch(error => { console.error(error); process.exitCode = 1; });
}
