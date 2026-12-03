import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {hashRgba, makeSyntheticHumanSeed, runOpenLoopSequence} from "./multiframe-runner.mjs";
import {trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/index.js";

const configBytes = await readFile(new URL("./multiframe-config-bp1-v2.json", import.meta.url));
const config = JSON.parse(configBytes.toString("utf8"));
const configHash = createHash("sha256").update(configBytes).digest("hex");
const implementationHash = createHash("sha256");
for (const name of [
  "multiframe-runner.mjs",
  "validation-fixtures.mjs",
  "../../packages/qc-core/src/tracking/pairwise.ts",
  "../../packages/qc-core/src/tracking/image.ts",
  "../../packages/qc-core/src/tracking/forward-backward.ts",
  "../../packages/qc-core/src/tracking/config.ts",
]) {
  implementationHash.update(name).update("\0");
  implementationHash.update(await readFile(new URL(name, import.meta.url)));
  implementationHash.update("\0");
}

const variants = [
  {name: "BP1-face-layout+face-texture", points: "face-proxy", texture: "face-proxy"},
  {name: "face-layout+random-texture", points: "face-proxy", texture: "random"},
  {name: "grid-layout+face-texture", points: undefined, texture: "face-proxy"},
  {name: "legacy-grid+random-texture", points: undefined, texture: "random"},
];

function framePixels(sequenceId, fixture, frameIndex) {
  const rgba = fixture.input.next.rgba;
  return {
    key: {sequenceId, frameIndex, revision: "fixture-control-frame"},
    sourceFrameIndex: frameIndex,
    imageId: `${sequenceId}:frame-${frameIndex}`,
    width: fixture.metadata.width,
    height: fixture.metadata.height,
    rgba,
    expectedRgbaSha256: hashRgba(rgba),
  };
}

function createFixture(sequence, seed, variant, frameIndex) {
  const perFrame = sequence.per_frame ?? {};
  const transform = {
    dx: (perFrame.dx ?? 0) * frameIndex,
    dy: (perFrame.dy ?? 0) * frameIndex,
    angle: (perFrame.angle ?? 0) * frameIndex,
    scale: (perFrame.scale ?? 1) ** frameIndex,
  };
  const deformation = sequence.deformation
    ? {
      ...sequence.deformation,
      amplitude: sequence.deformation.amplitude_per_frame.map(value => value * frameIndex),
    }
    : undefined;
  const scenario = {
    name: `fixture-control-${sequence.name}-${frameIndex}`,
    group: sequence.group,
    width: 512,
    height: 384,
    texture: variant.texture,
    transform,
    deformation,
  };
  if (variant.points) scenario.points = variant.points;
  return makeValidationPair(scenario, seed);
}

const rows = [];
for (const variant of variants) {
  for (const sequence of config.sequences) {
    for (const seed of config.seeds) {
      const sequenceId = `synthetic-fixture-control-${variant.name}-${sequence.name}-${seed}`;
      const fixtures = [0, 1].map(frameIndex =>
        createFixture(sequence, seed, variant, frameIndex));
      const frames = fixtures.map((fixture, frameIndex) =>
        framePixels(sequenceId, fixture, frameIndex));
      const seedFrame = structuredClone(fixtures[0].input.seed);
      seedFrame.key = {...frames[0].key};
      const humanSeed = await makeSyntheticHumanSeed(seedFrame, frames[0].sourceFrameIndex);

      for (const method of ["M1", "M2"]) {
        const signal = new AbortController().signal;
        const research = await runOpenLoopSequence({
          frameCount: 2,
          getFramePixels: async frameIndex => frames[frameIndex],
          humanSeed,
          reviewStatus: "synthetic_fixture",
          method,
          options: config.locked_lk,
          signal,
        });
        const runtime = await trackPairWithDiagnostics({
          previous: frames[0],
          next: frames[1],
          seed: humanSeed.frame,
        }, new AbortController().signal, method.toLowerCase(), config.locked_lk);
        assert.equal(runtime.result.status, "available");
        assert.deepEqual(runtime.result.frame.faces, research.predictions[0].frame.faces);
        assert.equal(runtime.result.frame.algorithm, research.predictions[0].frame.algorithm);

        const points = research.predictions[0].frame.faces.flatMap(face => face.points);
        const lost = points.filter(point => point.position === null);
        rows.push({
          variant: variant.name,
          sequence: sequence.name,
          seed,
          method,
          eligible: fixtures[1].eligible.length,
          predicted: points.length - lost.length,
          lost: lost.length,
          lostSemanticIds: lost.map(point => point.semanticId),
          lossReasons: research.predictions[0].diagnostics
            .filter(diagnostic => diagnostic.reason !== null)
            .reduce((counts, diagnostic) => {
              counts[diagnostic.reason] = (counts[diagnostic.reason] ?? 0) + 1;
              return counts;
            }, {}),
          runtimeResearchExactMatch: true,
        });
      }
    }
  }
}

const summary = variants.flatMap(variant => ["M1", "M2"].map(method => {
  const matchingRows = rows.filter(row => row.variant === variant.name && row.method === method);
  const semanticIdLossCounts = {};
  const lossReasons = {};
  for (const row of matchingRows) {
    for (const id of row.lostSemanticIds) {
      semanticIdLossCounts[id] = (semanticIdLossCounts[id] ?? 0) + 1;
    }
    for (const [reason, count] of Object.entries(row.lossReasons)) {
      lossReasons[reason] = (lossReasons[reason] ?? 0) + count;
    }
  }
  const eligible = matchingRows.reduce((total, row) => total + row.eligible, 0);
  const predicted = matchingRows.reduce((total, row) => total + row.predicted, 0);
  return {
    variant: variant.name,
    method,
    pairs: matchingRows.length,
    eligible,
    predicted,
    lost: eligible - predicted,
    coverage: eligible ? predicted / eligible : null,
    semantic_id_loss_frequency: semanticIdLossCounts,
    loss_reasons: lossReasons,
    runtime_research_exact_matches: matchingRows.every(row => row.runtimeResearchExactMatch),
  };
}));

console.log(JSON.stringify({
  evidence: "synthetic-only; one reviewed-seed-to-first-target pair; no draft relabeling or ground-truth input",
  protocol: {
    fixture_version: config.fixture_version,
    config_sha256: configHash,
    implementation_sha256: implementationHash.digest("hex"),
    source_head: execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim(),
    seeds: config.seeds,
    sequences: config.sequences.map(sequence => sequence.name),
    methods: ["M1", "M2"],
    factors: ["landmark_layout: VF50 face proxy or legacy grid", "texture: face proxy or random texture"],
    comparison: "research open-loop first transition versus runtime PairwiseTracker on the same approved seed and adjacent pixel pair",
  },
  summary,
}, null, 2));
