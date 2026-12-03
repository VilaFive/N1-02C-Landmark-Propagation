import {cpus, tmpdir} from "node:os";
import {resolve, join} from "node:path";
import {writeFile} from "node:fs/promises";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {hashRgba, makeSyntheticHumanSeed, runOpenLoopSequence} from "./multiframe-runner.mjs";

const frameCount = 120;
const width = 256;
const height = 192;
const seed = 46046;
const sequenceId = "synthetic-vf046-steptracker-120";
const options = {
  windowSize: 15,
  maxLevel: 2,
  maxIterations: 30,
  epsilon: 0.01,
  minEigenvalue: 0.00001,
  fbThreshold: 2,
  coarseSearchEnabled: false,
};
const frames = Array.from({length: frameCount}, (_, frameIndex) => {
  const fixture = makeValidationPair({
    name: `steptracker-120-${frameIndex}`,
    group: "synthetic-translation",
    width,
    height,
    texture: "face-proxy",
    points: "face-proxy",
    transform: {dx: frameIndex * 0.2, dy: frameIndex * 0.1},
  }, seed);
  const rgba = fixture.input.next.rgba;
  return {
    key: {sequenceId, frameIndex, revision: "synthetic-bp1-v1"},
    sourceFrameIndex: 3900 + frameIndex,
    imageId: `${sequenceId}:frame-${frameIndex}`,
    width,
    height,
    rgba,
    expectedRgbaSha256: hashRgba(rgba),
    seedFrame: frameIndex === 0 ? fixture.input.seed : undefined,
  };
});
const seedFrame = structuredClone(frames[0].seedFrame);
seedFrame.key = {...frames[0].key};
const humanSeed = await makeSyntheticHumanSeed(seedFrame, frames[0].sourceFrameIndex);
const run = await runOpenLoopSequence({
  frameCount,
  getFramePixels: async frameIndex => frames[frameIndex],
  humanSeed,
  reviewStatus: "reviewed",
  method: "M1",
  options,
});
const predictions = run.predictions.map(prediction => ({
  frame: prediction.frame,
  originalPrediction: prediction.originalPrediction,
  sourceDraftKey: prediction.sourceDraftKey,
  sourceFrameIndex: prediction.sourceFrameIndex,
  imageId: prediction.imageId,
  runtimeMs: prediction.runtimeMs,
  lineage: prediction.lineage,
  lossReasons: prediction.diagnostics,
}));
const report = {
  evidence: "synthetic-only; offline StepTracker lineage regression, not DMD or reviewed human annotations",
  protocol: {
    frames: frameCount,
    trackedSteps: predictions.length,
    imageSize: [width, height],
    method: "M1",
    algorithm: run.algorithmVersion,
    configHash: run.configHash,
    humanSeed: run.lineage.humanSeed,
    motionPerFramePx: {x: 0.2, y: 0.1},
    seedStatus: "reviewed synthetic seed",
  },
  environment: {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0]?.model ?? "unknown",
  },
  predictions,
};
const outputPath = resolve(process.argv[2] ?? join(tmpdir(), `vf046-steptracker-synthetic-120-${process.pid}.json`));
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, {flag: "wx"});
console.log(JSON.stringify({
  outputPath,
  frames: frameCount,
  trackedSteps: predictions.length,
  algorithm: run.algorithmVersion,
  configHash: run.configHash,
  predictionPoints: predictions.reduce(
    (count, prediction) => count + prediction.frame.faces.reduce((sum, face) => sum + face.points.length, 0),
    0,
  ),
}));
