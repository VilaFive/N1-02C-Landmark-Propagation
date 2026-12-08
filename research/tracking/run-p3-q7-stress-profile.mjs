#!/usr/bin/env node
import {createHash} from "node:crypto";
import {cpus} from "node:os";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, isAbsolute, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";
import {scoreSyntheticFrame, eyeCornerMidpointNormalizer} from "./p3-synthetic-metrics.mjs";
import {makeSyntheticHumanSeed, runOpenLoopSequence} from "./multiframe-runner.mjs";
import {hashRgba} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const median = values => { const sorted = [...values].sort((a,b) => a-b), n = sorted.length; return n % 2 ? sorted[(n-1)/2] : (sorted[n/2-1]+sorted[n/2])/2; };
const p95 = values => [...values].sort((a,b) => a-b)[Math.ceil(values.length * 0.95)-1];
const stats = values => ({count: values.length, median_ms: median(values), p95_ms: p95(values)});

export function paretoFlags(rows) {
  return rows.map(row => {
    const nmeFrontier = row.nme_micro !== null && row.nme_micro !== undefined && !rows.some(other => other.method !== row.method &&
      other.nme_micro !== null && other.nme_micro !== undefined && other.nme_micro <= row.nme_micro &&
      other.runtime_median_ms <= row.runtime_median_ms &&
      (other.nme_micro < row.nme_micro || other.runtime_median_ms < row.runtime_median_ms));
    const coverageFrontier = !rows.some(other => other.method !== row.method && other.coverage >= row.coverage &&
      other.runtime_median_ms <= row.runtime_median_ms &&
      (other.coverage > row.coverage || other.runtime_median_ms < row.runtime_median_ms));
    return {...row, nme_runtime_frontier: nmeFrontier, coverage_runtime_frontier: coverageFrontier};
  });
}

function csv(rows) {
  return `${Object.keys(rows[0] ?? {}).join(",")}\n${rows.map(row => Object.values(row).map(value => {
    if (value == null) return "";
    const text = typeof value === "object" ? JSON.stringify(value) : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  }).join(",")).join("\n")}\n`;
}

async function executeCase(scenario, method, base, seed, repetitions, warmup) {
  const id = scenario.id;
  const caseBase = {name: `${id}-source`, group: "q7-stress", width: scenario.width, height: scenario.height,
    texture: scenario.texture, points: "face-proxy", transform: {dx: 0, dy: 0}};
  const caseTarget = {...caseBase, name: `${id}-target`, transform: scenario.transform};
  const sourceFixture = makeValidationPair(caseBase, seed);
  const targetFixture = makeValidationPair(caseTarget, seed);
  const sequenceId = `q7-${id}-${seed}`;
  const revision = "q7-synthetic-dev";
  const seedFrame = structuredClone(sourceFixture.input.seed);
  seedFrame.key = {sequenceId, frameIndex: 0, revision};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, 20000);
  const normalizer = eyeCornerMidpointNormalizer(targetFixture.expected);
  if (!normalizer) throw new Error(`${id}: invalid synthetic normalizer`);
  const stageRows = [], resultRows = [], resourceRows = [];
  const repeats = warmup + repetitions;
  let expectedOutputHash = null;
  let sourceHash = hashRgba(sourceFixture.input.previous.rgba);
  let targetHash = hashRgba(targetFixture.input.next.rgba);

  for (let repeat = 0; repeat < repeats; repeat++) {
    const warmupRun = repeat < warmup;
    const measuredIndex = repeat - warmup;
    const emittedStages = [];
    const tracker = await createStepTracker(method.toLowerCase(), {
      ...base, forwardBackwardEnabled: method === "M2", ambiguityRejectionEnabled: method === "M2",
      pyramidReuseEnabled: false,
      stageSink: trace => emittedStages.push(trace),
    });
    const beforeCpu = process.cpuUsage();
    const beforeMemory = process.memoryUsage();
    const wallStart = performance.now();
    const run = await runOpenLoopSequence({
      frameCount: 2,
      getFramePixels: async frameIndex => {
        const frame = frameIndex === 0 ? sourceFixture.input.previous : targetFixture.input.next;
        const pixels = frame.rgba;
        return {key: {sequenceId, frameIndex, revision}, sourceFrameIndex: 20000 + frameIndex,
          imageId: `${sequenceId}:${frameIndex}`, width: scenario.width, height: scenario.height,
          rgba: pixels, expectedRgbaSha256: hashRgba(pixels)};
      },
      humanSeed,
      reviewStatus: "synthetic_fixture",
      method,
      options: {...base, forwardBackwardEnabled: method === "M2", ambiguityRejectionEnabled: method === "M2",
        pyramidReuseEnabled: false, stageSink: trace => emittedStages.push(trace)},
    });
    const wallMs = performance.now() - wallStart;
    const afterCpu = process.cpuUsage(beforeCpu);
    const afterMemory = process.memoryUsage();
    const prediction = run.predictions[0];
    const predicted = prediction.frame.faces.flatMap(face => face.points.map(point => ({semantic_id: point.semanticId,
      state: point.position ? "proposed" : "lost", x: point.position?.x ?? null, y: point.position?.y ?? null})));
    const score = scoreSyntheticFrame({sequenceId, frameIndex: 1, eligibleIds: targetFixture.eligible,
      groundTruth: targetFixture.expected, predictions: predicted, normalizer, thresholdPx: 5});
    const predictionHash = hash(Buffer.from(JSON.stringify(predicted)));
    if (!warmupRun && expectedOutputHash === null) expectedOutputHash = predictionHash;
    const unchanged = sourceHash === hashRgba(sourceFixture.input.previous.rgba) && targetHash === hashRgba(targetFixture.input.next.rgba);
    if (!unchanged) throw new Error(`${id}/${method}: tracker mutated its pixel inputs`);
    if (!warmupRun && predictionHash !== expectedOutputHash) throw new Error(`${id}/${method}: nondeterministic prediction output`);
    const common = {case_id: id, method, repeat: warmupRun ? `warmup-${repeat + 1}` : measuredIndex + 1,
      warmup: warmupRun, dimensions: `${scenario.width}x${scenario.height}`, texture: scenario.texture,
      tracker_ms: prediction.runtimeMs, wall_ms: wallMs};
    if (!warmupRun) {
      const trace = emittedStages.at(-1);
      if (!trace) throw new Error(`${id}/${method}: stage instrumentation returned no sample`);
      stageRows.push({...common, ...Object.fromEntries(Object.entries(trace.stagesMs).map(([key,value]) => [`stage_${key}_ms`, value])),
        tracker_ms: trace.trackerMs, unattributed_ms: Math.max(0, trace.trackerMs - Object.values(trace.stagesMs).reduce((sum,value)=>sum+value,0)),
        scheduler_yields: trace.schedulerYieldCount, scheduler_wait_ms_included: trace.schedulerWaitMs});
      resultRows.push({...common, evidence_class: "synthetic-dev-only", eligible: score.eligible,
        proposed: score.proposed, lost: score.lost, coverage: score.coverage, nme_micro: score.nmeMicro,
        pck_at_5px: score.pck, pixel_mean: score.pixelMean, deterministic: true, buffers_unchanged: true});
      resourceRows.push({...common, cpu_user_ms: afterCpu.user / 1000, cpu_system_ms: afterCpu.system / 1000,
        array_buffers_before: beforeMemory.arrayBuffers, array_buffers_after: afterMemory.arrayBuffers,
        heap_used_before: beforeMemory.heapUsed, heap_used_after: afterMemory.heapUsed,
        rss_before: beforeMemory.rss, rss_after: afterMemory.rss});
    }
  }
  return {stageRows, resultRows, resourceRows};
}

async function main() {
  const [outputArg] = process.argv.slice(2);
  if (!outputArg) throw new Error("Usage: node run-p3-q7-stress-profile.mjs <private-output-directory>");
  const output = resolve(outputArg);
  const rel = relative(root, output);
  const insideRepo = rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`));
  if (insideRepo) throw new Error("Output must be outside repository");
  const protocolBytes = await readFile(new URL("./P3_Q7_STRESS_PROTOCOL.json", import.meta.url));
  const protocol = JSON.parse(protocolBytes);
  const baseBytes = await readFile(new URL("./p3-one-factor-matrix.json", import.meta.url));
  const base = JSON.parse(baseBytes).baseline_config;
  if (protocol.status !== "locked_not_run" || protocol.cache !== "off") throw new Error("Q7 stress protocol is not locked");
  const sourceHead = execFileSync("git", ["rev-parse","HEAD"], {encoding:"utf8"}).trim();
  const sourceTree = execFileSync("git", ["rev-parse","HEAD^{tree}"], {encoding:"utf8"}).trim();
  const clean = () => execFileSync("git", ["status","--porcelain","--untracked-files=no"], {encoding:"utf8"}).trim();
  if (clean()) throw new Error("Q7 profile requires a clean tracked source tree");
  const stageRows = [], resultRows = [], resourceRows = [];
  for (const scenario of protocol.cases) for (const method of protocol.methods) {
    const result = await executeCase(scenario, method, base, protocol.seed,
      protocol.measured_repeats_per_case_method, protocol.warmup_runs_per_case_method);
    stageRows.push(...result.stageRows); resultRows.push(...result.resultRows); resourceRows.push(...result.resourceRows);
  }
  if (execFileSync("git", ["rev-parse","HEAD"], {encoding:"utf8"}).trim() !== sourceHead ||
      execFileSync("git", ["rev-parse","HEAD^{tree}"], {encoding:"utf8"}).trim() !== sourceTree || clean()) {
    throw new Error("Source changed during Q7 profile; refusing to publish results");
  }
  const aggregate = [];
  for (const scenario of protocol.cases) for (const method of protocol.methods) {
    const rows = resultRows.filter(row => row.case_id === scenario.id && row.method === method);
    const runtimes = rows.map(row => row.tracker_ms);
    aggregate.push({case_id: scenario.id, method, dimensions: `${scenario.width}x${scenario.height}`,
      coverage: rows[0].coverage, nme_micro: rows[0].nme_micro, runtime_median_ms: median(runtimes),
      runtime_p95_ms: p95(runtimes), repeats: rows.length});
  }
  const pareto = protocol.cases.flatMap(scenario => paretoFlags(aggregate.filter(row => row.case_id === scenario.id)));
  await mkdir(output, {recursive:false});
  const summary = {schema:"vf046-p3-q7-profile-results-v1", evidence_class:protocol.evidence_class,
    source_head:sourceHead, source_tree:sourceTree, protocol_sha256:hash(protocolBytes),
    baseline_matrix_sha256:hash(baseBytes), warmups:protocol.warmup_runs_per_case_method,
    measured_repeats:protocol.measured_repeats_per_case_method, cases:protocol.cases.length,
    methods:protocol.methods, environment:{node:process.version,platform:process.platform,arch:process.arch,
      cpu:cpus()[0]?.model??"unknown",logical_cpus:cpus().length},
    measurement_semantics:protocol.stage_semantics};
  const files = {
    "profile_summary.json":JSON.stringify(summary,null,2)+"\n",
    "stage_latency.csv":csv(stageRows),
    "stress_test_results.csv":csv(resultRows),
    "resource_usage.csv":csv(resourceRows),
    "pareto_frontier.csv":csv(pareto),
  };
  for (const [name,contents] of Object.entries(files)) await writeFile(resolve(output,name),contents,{flag:"wx"});
  const checksums=[];
  for (const name of Object.keys(files)) checksums.push(`${hash(await readFile(resolve(output,name)))}  ${name}`);
  await writeFile(resolve(output,"checksums.sha256"),`${checksums.join("\n")}\n`,{flag:"wx"});
  console.log(JSON.stringify({output,sourceHead,protocolSha256:hash(protocolBytes),summary,pareto},null,2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
