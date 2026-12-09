const finite = value => typeof value === "number" && Number.isFinite(value);

function validRateMap(value) {
  return value && typeof value === "object" && Object.values(value).every(rate => finite(rate) && rate >= 0 && rate <= 1);
}

export function validateProposalCorrectness({status, predictions, expectedIds, width, height}) {
  if (status !== "available" || !Array.isArray(predictions) || !Array.isArray(expectedIds) ||
      !Number.isSafeInteger(width) || width < 1 || !Number.isSafeInteger(height) || height < 1 ||
      new Set(expectedIds).size !== expectedIds.length) return false;
  const byId = new Map();
  for (const point of predictions) {
    if (!Number.isSafeInteger(point.semantic_id) || byId.has(point.semantic_id) || !["lost", "proposed"].includes(point.state)) return false;
    if (point.state === "lost") {
      if (point.x !== null || point.y !== null) return false;
    } else if (!finite(point.x) || !finite(point.y) || point.x < 0 || point.y < 0 || point.x > width - 1 || point.y > height - 1) return false;
    byId.set(point.semantic_id, point);
  }
  return byId.size === expectedIds.length && expectedIds.every(id => byId.has(id));
}

/** Apply the locked dev gates. Missing or non-finite evidence always fails closed. */
export function selectOneFactorCandidate(baseline, candidate) {
  const commonSupportValid = Number.isSafeInteger(candidate?.commonSupportSlots) && candidate.commonSupportSlots > 0 &&
    finite(baseline?.commonNme) && baseline.commonNme > 0 && finite(candidate?.commonNme) && candidate.commonNme >= 0;
  const nmeGain = commonSupportValid ? (baseline.commonNme - candidate.commonNme) / baseline.commonNme : null;
  const coverageByDifficultyValid = validRateMap(baseline?.coverageByDifficulty) && validRateMap(candidate?.coverageByDifficulty) &&
    Object.keys(baseline.coverageByDifficulty).length > 0 &&
    Object.keys(baseline.coverageByDifficulty).every(group => Object.hasOwn(candidate.coverageByDifficulty, group));
  const coverageByDifficultyPass = coverageByDifficultyValid && Object.keys(baseline.coverageByDifficulty)
    .every(group => candidate.coverageByDifficulty[group] - baseline.coverageByDifficulty[group] >= -0.01 - 1e-12);
  const hardPckPass = finite(baseline?.hardPck) && finite(candidate?.hardPck) && candidate.hardPck >= baseline.hardPck;
  const groupPckPass = validRateMap(baseline?.pckByDifficulty) && validRateMap(candidate?.pckByDifficulty) &&
    Object.keys(baseline.pckByDifficulty).length > 0 &&
    Object.keys(baseline.pckByDifficulty).every(group => Object.hasOwn(candidate.pckByDifficulty, group) &&
      candidate.pckByDifficulty[group] >= baseline.pckByDifficulty[group]);
  const finiteCore = [baseline?.coverage, candidate?.coverage, baseline?.pck, candidate?.pck,
    baseline?.pixelP95, candidate?.pixelP95, baseline?.runtimeMedian, candidate?.runtimeMedian,
    baseline?.runtimeP95, candidate?.runtimeP95].every(finite) &&
    [baseline.coverage, candidate.coverage, baseline.pck, candidate.pck].every(rate => rate >= 0 && rate <= 1) &&
    baseline.pixelP95 >= 0 && candidate.pixelP95 >= 0;
  const qualityPass = nmeGain !== null && nmeGain >= 0.05;
  const coveragePass = finiteCore && candidate.coverage - baseline.coverage >= -0.01 - 1e-12 && coverageByDifficultyPass;
  const pckPass = finiteCore && candidate.pck >= baseline.pck && hardPckPass && groupPckPass;
  const p95Pass = finiteCore && candidate.pixelP95 <= baseline.pixelP95 + 0.5;
  const grossErrorsPass = Number.isSafeInteger(baseline?.grossErrors) && baseline.grossErrors >= 0 &&
    Number.isSafeInteger(candidate?.grossErrors) && candidate.grossErrors <= baseline.grossErrors;
  const correctnessPass = candidate?.correctnessPass === true;
  const runtimePass = finiteCore && baseline.runtimeMedian > 0 && baseline.runtimeP95 > 0 &&
    candidate.runtimeMedian > 0 && candidate.runtimeP95 > 0 &&
    candidate.runtimeMedian <= baseline.runtimeMedian * 1.2 && candidate.runtimeP95 <= baseline.runtimeP95 * 1.2;
  const gates = {commonSupportValid, correctnessPass, qualityPass, coveragePass, coverageByDifficultyPass,
    pckPass, hardPckPass, groupPckPass, p95Pass, grossErrorsPass, runtimePass};
  return {commonNmeRelativeGain: nmeGain, gates, selectionEligible: Object.values(gates).every(Boolean)};
}
