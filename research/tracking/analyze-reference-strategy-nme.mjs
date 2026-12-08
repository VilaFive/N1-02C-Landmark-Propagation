import {access, readFile, writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {makeValidationPair} from "./validation-fixtures.mjs";

const inputPath = process.argv[2] ?? "research/tracking/reference-strategy-dev-results.json";
const outputPath = process.argv[3] ?? "research/tracking/reference-strategy-nme-secondary.json";
const source = JSON.parse(await readFile(inputPath, "utf8"));
if (source.experiment_id !== "Q5-REFERENCE-DEV-01" || source.evidence_class !== "synthetic-development") {
  throw new Error("Expected the frozen synthetic Q5 reference-strategy result");
}
function midpoint(a, b) { return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; }
function normalizerFor(seed) {
  const fixture = makeValidationPair({name: `reference-strategy-${seed}`, width: 256, height: 192,
    texture: "random", transform: {dx: 0, dy: 0}}, seed);
  const points = new Map(fixture.input.seed.faces[0].points.map(point => [point.semanticId, point.position]));
  const left = midpoint(points.get(14), points.get(18));
  const right = midpoint(points.get(22), points.get(26));
  const normalizerPx = Math.hypot(left.x - right.x, left.y - right.y);
  if (!Number.isFinite(normalizerPx) || normalizerPx <= 0) throw new Error(`Invalid synthetic normalizer for ${seed}`);
  return normalizerPx;
}
const summaries = source.seeds.map(seed => {
  const normalizerPx = normalizerFor(seed);
  const strategies = source.results.filter(row => row.seed === seed).map(row => {
    const proposals = row.errors_by_slot;
    return {strategy: row.strategy, normalizer_px: normalizerPx, proposed_slots: proposals.length,
      mean_nme_on_proposed_percent: proposals.length
        ? proposals.reduce((sum, item) => sum + item.error_px / normalizerPx, 0) / proposals.length * 100 : null,
      final_proposed_ids: Object.keys(row.final_frame_errors_by_id).length,
      final_mean_nme_on_proposed_percent: row.final_frame_mean_error_px === null
        ? null : row.final_frame_mean_error_px / normalizerPx * 100};
  });
  const baseline = source.results.find(row => row.seed === seed && row.strategy === "consecutive");
  const adaptive = source.results.find(row => row.seed === seed && row.strategy === "adaptive-keyframe");
  const adaptiveBySlot = new Map(adaptive.errors_by_slot.map(item => [`${item.frame_index}:${item.semantic_id}`, item.error_px]));
  const common = baseline.errors_by_slot.flatMap(item => {
    const error = adaptiveBySlot.get(`${item.frame_index}:${item.semantic_id}`);
    return error === undefined ? [] : [{baseline: item.error_px, adaptive: error}];
  });
  const mean = key => common.length
    ? common.reduce((sum, item) => sum + item[key] / normalizerPx, 0) / common.length * 100 : null;
  const finalCommonIds = Object.keys(baseline.final_frame_errors_by_id).filter(id =>
    Object.hasOwn(adaptive.final_frame_errors_by_id, id));
  const finalMean = row => finalCommonIds.length
    ? finalCommonIds.reduce((sum, id) => sum + row.final_frame_errors_by_id[id] / normalizerPx, 0) /
      finalCommonIds.length * 100 : null;
  return {seed, normalizer_px: normalizerPx, strategies,
    consecutive_vs_adaptive_temporal_common_support: {slots: common.length,
      consecutive_mean_nme_percent: mean("baseline"), adaptive_mean_nme_percent: mean("adaptive")},
    consecutive_vs_adaptive_final_common_support: {ids: finalCommonIds.length,
      consecutive_mean_nme_percent: finalMean(baseline), adaptive_mean_nme_percent: finalMean(adaptive)}};
});
const report = {experiment_id: "Q5-REFERENCE-DEV-01-NME-SUPPLEMENT", evidence_class: "post-hoc synthetic descriptive metric",
  parent_source_sha: source.source_sha,
  normalizer: "distance between eye-corner midpoints (IDs 14/18 and 22/26) on the synthetic seed",
  selection_use: "not used for candidate selection; frozen decision used preregistered pixel-error and coverage gates",
  summaries};
const serialized = `${JSON.stringify(report, null, 2)}\n`;
try { await access(outputPath); throw new Error(`Refusing to overwrite ${outputPath}`); }
catch (error) { if (error.code !== "ENOENT") throw error; }
await writeFile(outputPath, serialized, {flag: "wx"});
console.log(JSON.stringify({experiment_id: report.experiment_id, parent_source_sha: report.parent_source_sha, summaries}, null, 2));
