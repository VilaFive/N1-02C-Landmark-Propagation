import {execFileSync} from "node:child_process";
import {readFile, writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/index.js";
import {
  buildPyramid,
  estimateCoarseDisplacement,
  rgbaToGray,
} from "../../dist/packages/qc-core/src/tracking/image.js";
import {hashRgba} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const configBytes = await readFile(new URL("./validation-config.json", import.meta.url));
const config = JSON.parse(configBytes.toString("utf8"));
const scenario = config.cases.find(item => item.name === "geometry-leaves-frame");
const seed = 146117;
const semanticId = 45;
const fixture = makeValidationPair(scenario, seed);
const signal = new AbortController().signal;
const point = fixture.input.seed.faces[0].points.find(item => item.semanticId === semanticId);
const expected = fixture.expected.find(item => item.semanticId === semanticId)?.position;
if (!point?.position || !expected) throw new Error("Historical leaves-frame landmark is missing");
const previousGray = await rgbaToGray(
  fixture.input.previous.rgba,
  fixture.metadata.width,
  fixture.metadata.height,
  signal,
);
const nextGray = await rgbaToGray(
  fixture.input.next.rgba,
  fixture.metadata.width,
  fixture.metadata.height,
  signal,
);
if (!previousGray || !nextGray) throw new Error("Diagnostic grayscale conversion was cancelled");
const previousPyramid = await buildPyramid(previousGray, config.locked_lk.maxLevel, config.locked_lk.windowSize, signal);
const nextPyramid = await buildPyramid(nextGray, config.locked_lk.maxLevel, config.locked_lk.windowSize, signal);
if (!previousPyramid || !nextPyramid) throw new Error("Diagnostic pyramid build was cancelled");
const coarse = await estimateCoarseDisplacement(
  previousPyramid,
  nextPyramid,
  point.position,
  config.locked_lk.windowSize,
  config.locked_lk.coarseSearchRadius,
  config.locked_lk.coarseSearchMinMargin,
  signal,
  true,
);

function summarize(run) {
  if (run.result.status !== "available") throw new Error(run.result.reason);
  const expectedById = new Map(fixture.expected.map(item => [item.semanticId, item.position]));
  const eligible = new Set(fixture.eligible);
  const errors = [];
  let predicted = 0;
  let correct5 = 0;
  let gross5 = 0;
  for (const point of run.result.frame.faces.flatMap(face => face.points)) {
    if (!eligible.has(point.semanticId) || !point.position) continue;
    const target = expectedById.get(point.semanticId);
    const error = Math.hypot(point.position.x - target.x, point.position.y - target.y);
    errors.push(error);
    predicted++;
    if (error <= 5) correct5++;
    else gross5++;
  }
  const sorted = [...errors].sort((a, b) => a - b);
  const trackedPoint = run.result.frame.faces.flatMap(face => face.points)
    .find(item => item.semanticId === semanticId);
  const diagnostic = run.diagnostics.find(item => item.semanticId === semanticId);
  return {
    eligible: fixture.eligible.length,
    proposed: predicted,
    lost: fixture.eligible.length - predicted,
    correct_within_5px: correct5,
    wrong_over_5px: gross5,
    error_px: {
      p95: sorted.length ? sorted[Math.ceil(sorted.length * 0.95) - 1] : null,
      max: sorted.at(-1) ?? null,
    },
    target_point: {
      semantic_id: semanticId,
      prediction: trackedPoint?.position ?? null,
      ground_truth: expected,
      error_px: trackedPoint?.position
        ? Math.hypot(trackedPoint.position.x - expected.x, trackedPoint.position.y - expected.y)
        : null,
      diagnostic,
    },
  };
}

const variants = [];
for (const [name, backwardInitializationEnabled] of [
  ["M2-current", true],
  ["M2-backward-initialization-disabled", false],
]) {
  const run = await trackPairWithDiagnostics(
    fixture.input,
    new AbortController().signal,
    "m2",
    {...config.locked_lk, backwardInitializationEnabled},
  );
  variants.push({
    name,
    backwardInitializationEnabled,
    ...summarize(run),
  });
}

const scale = coarse?.ok ? 2 ** coarse.level : null;
const implementationHash = createHash("sha256");
for (const relativePath of [
  "./run-leaves-frame-diagnostic.mjs",
  "./multiframe-runner.mjs",
  "./validation-fixtures.mjs",
  "../../packages/qc-core/src/tracking/image.ts",
  "../../packages/qc-core/src/tracking/pairwise.ts",
]) {
  implementationHash.update(relativePath).update("\0");
  implementationHash.update(await readFile(new URL(relativePath, import.meta.url)));
  implementationHash.update("\0");
}
const report = {
  evidence: "synthetic-only; exact historical validation fixture, not a real face sequence",
  protocol: {
    fixture_version: config.fixture_version,
    config_sha256: createHash("sha256").update(configBytes).digest("hex"),
    implementation_sha256: implementationHash.digest("hex"),
    source_head: execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim(),
    case: scenario.name,
    seed,
    semantic_id: semanticId,
    locked_lk: config.locked_lk,
    target_ground_truth_access: "scoring and post-run diagnostic only; tracker receives pixels and source seed",
    input_rgba_sha256: {
      previous: hashRgba(fixture.input.previous.rgba),
      next: hashRgba(fixture.input.next.rgba),
    },
  },
  coarse_match: coarse?.ok ? {
    level: coarse.level,
    scale_to_original_pixels: scale,
    best: {
      level_displacement: coarse.displacement,
      original_coordinate: {
        x: point.position.x + coarse.displacement.x * scale,
        y: point.position.y + coarse.displacement.y * scale,
      },
      score: coarse.bestScore,
    },
    runner_up: {
      level_displacement: coarse.runnerUpDisplacement,
      original_coordinate: {
        x: point.position.x + coarse.runnerUpDisplacement.x * scale,
        y: point.position.y + coarse.runnerUpDisplacement.y * scale,
      },
      score: coarse.runnerUpScore,
    },
    margin: coarse.margin,
  } : coarse,
  variants,
};
const outputPath = process.argv[2] ? resolve(process.argv[2]) : null;
const output = `${JSON.stringify(report, null, 2)}\n`;
if (outputPath) {
  await writeFile(outputPath, output, {flag: "wx"});
  console.log(`Saved leaves-frame diagnostic to ${outputPath}`);
} else {
  console.log(output);
}
