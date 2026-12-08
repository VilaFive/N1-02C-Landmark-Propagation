#!/usr/bin/env node
import {createHash} from "node:crypto";
import {cpus} from "node:os";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, isAbsolute, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";
import {aggregateSyntheticFrames, eyeCornerMidpointNormalizer, scoreSyntheticFrame} from "./p3-synthetic-metrics.mjs";
import {hashRgba, makeSyntheticHumanSeed, runOpenLoopSequence} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const median = values => { const sorted = [...values].sort((a,b) => a-b); const n = sorted.length; return n % 2 ? sorted[(n-1)/2] : (sorted[n/2-1]+sorted[n/2])/2; };
const p95 = values => [...values].sort((a,b) => a-b)[Math.ceil(values.length * 0.95)-1];
const sequenceId = "p3-heldout-120-seed-92003";

export function makeHeldoutFrame(frameIndex, protocol) {
  const [width, height] = protocol.image_size;
  const scenario = {
    name: `${sequenceId}-${frameIndex}`,
    group: "synthetic-motion",
    width,
    height,
    texture: "face-proxy",
    points: "face-proxy",
    transform: {
      dx: frameIndex * protocol.schedule.dx_per_frame_px,
      dy: frameIndex * protocol.schedule.dy_per_frame_px,
      angle: frameIndex * protocol.schedule.rotation_per_frame_rad,
    },
  };
  return makeValidationPair(scenario, protocol.seed);
}

async function main() {
  const [outputArg] = process.argv.slice(2);
  if (!outputArg) throw new Error("Usage: node run-p3-heldout-120.mjs <private-output-directory>");
  const output = resolve(outputArg);
  const relativeOutput = relative(root, output);
  const outputInsideRepo = relativeOutput === "" || (!isAbsolute(relativeOutput) &&
    relativeOutput !== ".." && !relativeOutput.startsWith(`..${sep}`));
  if (!isAbsolute(output) || outputInsideRepo) throw new Error("Output must be outside repository");
  const protocolBytes = await readFile(new URL("./P3_HELDOUT120_PROTOCOL.json", import.meta.url));
  const protocol = JSON.parse(protocolBytes);
  if (protocol.status !== "locked_not_run" || protocol.selection_prohibited !== true || protocol.frame_count !== 120 ||
      protocol.steps !== 119 || protocol.methods.join(",") !== "M0,M1,M2") throw new Error("Held-out 120-frame protocol is not locked or supported");
  const matrixBytes = await readFile(new URL("./p3-one-factor-matrix.json", import.meta.url));
  const base = JSON.parse(matrixBytes).baseline_config;
  const sourceHead = execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim();
  const sourceTree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], {encoding: "utf8"}).trim();
  if (execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], {encoding: "utf8"}).trim()) {
    throw new Error("Held-out run requires a clean tracked source tree");
  }
  const first = makeHeldoutFrame(0, protocol);
  const seedFrame = structuredClone(first.input.seed);
  const revision = "synthetic-p3-test-v1";
  seedFrame.key = {sequenceId, frameIndex: 0, revision};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, protocol.source_frame_start);
  const truth = Array(protocol.frame_count);
  const pixelHashes = Array(protocol.frame_count);
  const methodRows = [];
  const frameRows = [];
  const pointRows = [];
  const memoryRows = [];

  for (const method of protocol.methods) {
    const tracker = method === "M0" ? {algorithm: "copy-baseline-v1", configHash: null, effectiveConfig: null}
      : await createStepTracker(method.toLowerCase(), {
      ...base,
      forwardBackwardEnabled: method === "M2",
      ambiguityRejectionEnabled: method === "M2",
      pyramidReuseEnabled: false,
    });
    const started = performance.now();
    let fixtureBuildMs = 0;
    let peakArrayBuffers = process.memoryUsage().arrayBuffers;
    const run = await runOpenLoopSequence({
      frameCount: protocol.frame_count,
      getFramePixels: async frameIndex => {
        const fixtureStart = performance.now();
        const fixture = frameIndex === 0 ? first : makeHeldoutFrame(frameIndex, protocol);
        fixtureBuildMs += performance.now() - fixtureStart;
        const pixels = fixture.input.next.rgba;
        const pixelHash = hashRgba(pixels);
        if (pixelHashes[frameIndex] && pixelHashes[frameIndex] !== pixelHash) throw new Error(`Nondeterministic frame ${frameIndex}`);
        pixelHashes[frameIndex] = pixelHash;
        const normalizer = eyeCornerMidpointNormalizer(fixture.expected);
        if (!normalizer) throw new Error(`Invalid ground-truth normalizer at frame ${frameIndex}`);
        truth[frameIndex] = {fixture, normalizer};
        peakArrayBuffers = Math.max(peakArrayBuffers, process.memoryUsage().arrayBuffers);
        return {key: {sequenceId, frameIndex, revision}, sourceFrameIndex: protocol.source_frame_start + frameIndex,
          imageId: `${sequenceId}:image-${frameIndex}`, width: protocol.image_size[0], height: protocol.image_size[1],
          rgba: pixels, expectedRgbaSha256: pixelHash};
      },
      humanSeed,
      reviewStatus: "synthetic_fixture",
      method,
      options: method === "M0" ? {} : {...base, forwardBackwardEnabled: method === "M2",
        ambiguityRejectionEnabled: method === "M2", pyramidReuseEnabled: false},
    });
    const wallMs = performance.now() - started;
    if (run.predictions.length !== protocol.steps) throw new Error(`${method}: expected 119 tracked steps`);
    for (const prediction of run.predictions) {
      const frameIndex = prediction.frame.key.frameIndex;
      const target = truth[frameIndex].fixture;
      const normalizer = truth[frameIndex].normalizer;
      const predicted = prediction.frame.faces.flatMap(face => face.points.map(point => ({semantic_id: point.semanticId,
        state: point.position ? "proposed" : "lost", x: point.position?.x ?? null, y: point.position?.y ?? null})));
      const regionForId = id => id <= 4 ? "left_eyebrow" : id <= 9 ? "right_eyebrow" : id <= 13 ? "nose" :
        id <= 21 ? "left_eye" : id <= 29 ? "right_eye" : id <= 41 ? "outer_lip" : id <= 49 ? "inner_lip" : "unknown";
      const score = scoreSyntheticFrame({sequenceId, frameIndex, eligibleIds: target.eligible,
        groundTruth: target.expected, predictions: predicted, normalizer, thresholdPx: 5, regionForId});
      const predictedById = new Map(predicted.map(point => [point.semantic_id, point]));
      for (const point of score.rows) {
        const predictionPoint = predictedById.get(point.semanticId);
        const truthPoint = target.expected.find(item => item.semanticId === point.semanticId)?.position;
        pointRows.push({method, frame_index: frameIndex, original_frame: protocol.source_frame_start + frameIndex,
          semantic_id: point.semanticId, region: point.region, eligible: point.eligible,
          prediction_state: predictionPoint?.state ?? "missing", prediction_x: predictionPoint?.x ?? null,
          prediction_y: predictionPoint?.y ?? null, truth_x: truthPoint?.x ?? null, truth_y: truthPoint?.y ?? null,
          proposed: point.proposed, pixel_error: point.pixelError, normalized_error: point.normalizedError, pck_at_5px: point.pck});
      }
      frameRows.push({method, frame_index: frameIndex, original_frame: protocol.source_frame_start + frameIndex,
        eligible: score.eligible, proposed: score.proposed, lost: score.lost, coverage: score.coverage,
        nme_micro: score.nmeMicro, pck_at_5px: score.pck, pixel_mean: score.pixelMean,
        runtime_ms: prediction.runtimeMs, lineage_hops: prediction.lineage.hops});
    }
    const scores = frameRows.filter(row => row.method === method);
    const aggregate = aggregateSyntheticFrames(scores.map((_, index) => {
      const target = run.predictions[index];
      const fi = target.frame.key.frameIndex;
      const data = truth[fi];
      const predictions = target.frame.faces.flatMap(face => face.points.map(point => ({semantic_id: point.semanticId,
        state: point.position ? "proposed" : "lost", x: point.position?.x ?? null, y: point.position?.y ?? null})));
      return scoreSyntheticFrame({sequenceId, frameIndex: fi, eligibleIds: data.fixture.eligible,
        groundTruth: data.fixture.expected, predictions, normalizer: data.normalizer, thresholdPx: 5});
    }));
    const stepTimes = run.predictions.map(prediction => prediction.runtimeMs);
    methodRows.push({method, algorithm: tracker.algorithm, config_hash: tracker.configHash ?? null,
      effective_config: tracker.effectiveConfig ?? null, eligible: aggregate.eligible, proposed: aggregate.proposed,
      lost: aggregate.lost, coverage: aggregate.coverage, pixel_mean: aggregate.pixelMean,
      pixel_median: aggregate.pixelMedian, pixel_p95: aggregate.pixelP95, nme_micro: aggregate.nmeMicro,
      nme_macro: aggregate.nmeMacro, pck_at_5px: aggregate.pck, runtime_median_ms: median(stepTimes),
      runtime_p95_ms: p95(stepTimes), sequence_wall_ms: wallMs, fixture_generation_ms: fixtureBuildMs});
    memoryRows.push({method, sampled_peak_array_buffers_bytes: peakArrayBuffers,
      tracker_peak_cached_rgba_bytes: run.peakCachedRgbaBytes, prediction_count: run.predictions.length});
  }

  if (execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim() !== sourceHead ||
      execFileSync("git", ["rev-parse", "HEAD^{tree}"], {encoding: "utf8"}).trim() !== sourceTree ||
      execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], {encoding: "utf8"}).trim()) {
    throw new Error("Source changed during held-out execution; refusing to publish results");
  }

  const csv = rows => `${Object.keys(rows[0] ?? {}).join(",")}\n${rows.map(row => Object.values(row).map(value => {
    if (value == null) return "";
    const text = typeof value === "object" ? JSON.stringify(value) : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  }).join(",")).join("\n")}\n`;
  await mkdir(output, {recursive: false});
  const summary = {schema: "vf046-p3-heldout120-results-v1", evidence_class: protocol.evidence_class,
    selection_prohibited: true, source_head: sourceHead, source_tree: sourceTree,
    protocol_sha256: hash(protocolBytes), baseline_matrix_sha256: hash(matrixBytes), seed: protocol.seed,
    frame_count: protocol.frame_count, steps: protocol.steps, image_size: protocol.image_size,
    frame_pixel_sha256: pixelHashes, methods: methodRows, memory: memoryRows,
    environment: {node: process.version, platform: process.platform, arch: process.arch, cpu: cpus()[0]?.model ?? "unknown"}};
  const summaryBytes = `${JSON.stringify(summary, null, 2)}\n`;
  await writeFile(resolve(output, "heldout120_summary.json"), summaryBytes, {flag: "wx"});
  await writeFile(resolve(output, "heldout120_frame_metrics.csv"), csv(frameRows), {flag: "wx"});
  await writeFile(resolve(output, "heldout120_point_metrics.csv"), csv(pointRows), {flag: "wx"});
  await writeFile(resolve(output, "heldout120_resource_usage.csv"), csv(memoryRows), {flag: "wx"});
  const checksumRows = [];
  for (const name of ["heldout120_summary.json", "heldout120_frame_metrics.csv", "heldout120_point_metrics.csv", "heldout120_resource_usage.csv"]) {
    checksumRows.push(`${hash(await readFile(resolve(output, name)))}  ${name}`);
  }
  await writeFile(resolve(output, "checksums.sha256"), `${checksumRows.join("\n")}\n`);
  console.log(JSON.stringify({output, sourceHead, protocolSha256: hash(protocolBytes), methods: methodRows}, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
