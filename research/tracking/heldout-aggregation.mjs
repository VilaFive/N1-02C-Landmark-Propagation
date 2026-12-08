import {aggregateSyntheticFrames} from "./p3-synthetic-metrics.mjs";

const median = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const percentile95 = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(0.95 * sorted.length) - 1];
};

export function summarizeHeldoutDifficulty(rows, difficulty) {
  const selected = rows.filter(row => row.difficulty === difficulty);
  if (!selected.length) return null;
  const aggregate = aggregateSyntheticFrames(selected.map(row => row.score));
  const runtimes = selected.map(row => row.runtime_ms).filter(Number.isFinite);
  return {eligible: aggregate.eligible, proposed: aggregate.proposed, lost: aggregate.lost,
    coverage: aggregate.coverage, nme_micro: aggregate.nmeMicro, pck_at_5px: aggregate.pck,
    pixel_mean: aggregate.pixelMean, pixel_median: aggregate.pixelMedian, pixel_p95: aggregate.pixelP95,
    runtime_median_ms: median(runtimes), runtime_p95_ms: percentile95(runtimes), sample_count: selected.length};
}
