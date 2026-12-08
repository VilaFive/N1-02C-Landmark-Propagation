const percentile = (values, probability) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(probability * sorted.length) - 1)];
};
const median = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export function eyeCornerMidpointNormalizer(groundTruth) {
  const byId = new Map(groundTruth.map(point => [point.semanticId, point.position]));
  for (const id of [14, 18, 22, 26]) {
    const point = byId.get(id);
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  }
  const left = {x: (byId.get(14).x + byId.get(18).x) / 2, y: (byId.get(14).y + byId.get(18).y) / 2};
  const right = {x: (byId.get(22).x + byId.get(26).x) / 2, y: (byId.get(22).y + byId.get(26).y) / 2};
  const scale = Math.hypot(left.x - right.x, left.y - right.y);
  return Number.isFinite(scale) && scale > 0 ? scale : null;
}

export function scoreSyntheticFrame({sequenceId, frameIndex, eligibleIds, groundTruth, predictions, normalizer,
  thresholdPx = 5, regionForId = () => "unknown"}) {
  const validNormalizer = Number.isFinite(normalizer) && normalizer > 0;
  if (!Number.isFinite(thresholdPx) || thresholdPx < 0) throw new RangeError("Threshold must be finite and nonnegative");
  if (!Array.isArray(eligibleIds) || !eligibleIds.every(Number.isSafeInteger) || new Set(eligibleIds).size !== eligibleIds.length) {
    throw new Error("Eligible IDs must be unique safe integers");
  }
  const truthById = new Map();
  for (const point of groundTruth) {
    if (!Number.isSafeInteger(point.semanticId) || truthById.has(point.semanticId)) throw new Error("Ground truth has missing/duplicate semantic identity");
    if (point.position !== null && (!Number.isFinite(point.position?.x) || !Number.isFinite(point.position?.y))) throw new Error("Ground truth coordinate must be finite or null");
    truthById.set(point.semanticId, point.position);
  }
  const predictionById = new Map();
  for (const point of predictions) {
    if (!Number.isSafeInteger(point.semantic_id) || predictionById.has(point.semantic_id)) throw new Error("Prediction has duplicate/malformed semantic ID");
    if (!truthById.has(point.semantic_id)) throw new Error(`Prediction has unknown semantic ID ${point.semantic_id}`);
    if (!["lost", "proposed"].includes(point.state)) throw new Error("Prediction state must be proposed or lost");
    const lost = point.state === "lost";
    if (lost && (point.x !== null || point.y !== null)) throw new Error("Lost prediction coordinates must be null");
    if (!lost && (!Number.isFinite(point.x) || !Number.isFinite(point.y))) throw new Error("Proposed prediction coordinate must be finite");
    predictionById.set(point.semantic_id, lost ? null : {x: point.x, y: point.y});
  }
  const rows = [];
  const errors = [], normalizedErrors = [];
  let correct = 0, proposed = 0;
  for (const semanticId of eligibleIds) {
    const target = truthById.get(semanticId);
    if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) throw new Error(`Eligible ID ${semanticId} lacks ground truth`);
    const prediction = predictionById.get(semanticId) ?? null;
    let pixelError = null, normalizedError = null, pck = false;
    if (prediction) {
      proposed++;
      pixelError = Math.hypot(prediction.x - target.x, prediction.y - target.y);
      normalizedError = validNormalizer ? pixelError / normalizer : null;
      pck = pixelError <= thresholdPx;
      errors.push(pixelError);
      if (normalizedError !== null) normalizedErrors.push(normalizedError);
      if (pck) correct++;
    }
    rows.push({sequenceId, frameIndex, semanticId, region: regionForId(semanticId), eligible: true,
      proposed: prediction !== null, pixelError, normalizedError, pck});
  }
  return {sequenceId, frameIndex, eligible: eligibleIds.length, proposed, lost: eligibleIds.length - proposed,
    coverage: eligibleIds.length ? proposed / eligibleIds.length : null,
    pixelMean: errors.length ? errors.reduce((sum, value) => sum + value, 0) / errors.length : null,
    pixelMedian: median(errors), pixelP95: percentile(errors, 0.95),
    nmeMicro: normalizedErrors.length ? normalizedErrors.reduce((sum, value) => sum + value, 0) / normalizedErrors.length : null,
    nmeMacro: normalizedErrors.length ? normalizedErrors.reduce((sum, value) => sum + value, 0) / normalizedErrors.length : null,
    invalidNormalizer: !validNormalizer,
    pck: eligibleIds.length ? correct / eligibleIds.length : null,
    conditionalPck: proposed ? correct / proposed : null,
    rows, errors, normalizedErrors};
}

export function aggregateSyntheticFrames(scores) {
  const rows = scores.flatMap(score => score.rows);
  const errors = rows.filter(row => row.pixelError !== null).map(row => row.pixelError);
  const normalized = rows.filter(row => row.normalizedError !== null).map(row => row.normalizedError);
  const eligible = rows.length;
  const proposed = rows.filter(row => row.proposed).length;
  const correct = rows.filter(row => row.pck).length;
  const perFrameNme = scores.map(score => score.nmeMicro).filter(value => value !== null);
  const regions = new Map();
  for (const row of rows) {
    if (!regions.has(row.region)) regions.set(row.region, []);
    regions.get(row.region).push(row);
  }
  return {frames: scores.length, eligible, proposed, lost: eligible - proposed,
    coverage: eligible ? proposed / eligible : null,
    pixelMean: errors.length ? errors.reduce((sum, value) => sum + value, 0) / errors.length : null,
    pixelMedian: median(errors), pixelP95: percentile(errors, 0.95),
    nmeMicro: normalized.length ? normalized.reduce((sum, value) => sum + value, 0) / normalized.length : null,
    nmeMacro: perFrameNme.length ? perFrameNme.reduce((sum, value) => sum + value, 0) / perFrameNme.length : null,
    commonSupportNme: null,
    pck: eligible ? correct / eligible : null,
    conditionalPck: proposed ? correct / proposed : null,
    regions: [...regions].map(([region, points]) => {
      const valid = points.filter(point => point.proposed);
      const nme = valid.length ? valid.reduce((sum, point) => sum + point.normalizedError, 0) / valid.length : null;
      return {region, eligible: points.length, proposed: valid.length, coverage: points.length ? valid.length / points.length : null,
        nmeMicro: nme, pixelMean: valid.length ? valid.reduce((sum, point) => sum + point.pixelError, 0) / valid.length : null};
    }),
    errors, normalizedErrors: normalized};
}

export function commonSupportNme({eligibleIds, groundTruth, predictionsByMethod, normalizer}) {
  const validNormalizer = Number.isFinite(normalizer) && normalizer > 0;
  if (!Array.isArray(eligibleIds) || !eligibleIds.every(Number.isSafeInteger) || new Set(eligibleIds).size !== eligibleIds.length) {
    throw new Error("Eligible IDs must be unique safe integers");
  }
  const truth = new Map();
  for (const point of groundTruth) {
    if (!Number.isSafeInteger(point.semanticId) || truth.has(point.semanticId)) throw new Error("Ground truth has missing/duplicate semantic identity");
    truth.set(point.semanticId, point.position);
  }
  for (const id of eligibleIds) {
    const position = truth.get(id);
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) throw new Error(`Eligible ID ${id} lacks ground truth`);
  }
  const maps = Object.entries(predictionsByMethod).map(([method, predictions]) => {
    const points = new Map();
    for (const point of predictions) {
      if (!Number.isSafeInteger(point.semantic_id) || points.has(point.semantic_id)) throw new Error(`${method}: prediction has duplicate/malformed semantic ID`);
      if (!truth.has(point.semantic_id)) throw new Error(`${method}: prediction has unknown semantic ID ${point.semantic_id}`);
      if (!["lost", "proposed"].includes(point.state)) throw new Error(`${method}: prediction state must be proposed or lost`);
      if (point.state === "proposed" && (!Number.isFinite(point.x) || !Number.isFinite(point.y))) throw new Error(`${method}: proposed coordinates must be finite`);
      if (point.state === "lost" && (point.x !== null || point.y !== null)) throw new Error(`${method}: lost coordinates must be null`);
      if (point.state === "proposed") points.set(point.semantic_id, {x: point.x, y: point.y});
    }
    return [method, points];
  });
  const ids = eligibleIds.filter(id => maps.every(([, points]) => points.has(id)));
  const errors = Object.fromEntries(maps.map(([method]) => [method, []]));
  for (const id of ids) {
    const target = truth.get(id);
    if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) throw new Error(`Common-support ID ${id} lacks ground truth`);
    for (const [method, points] of maps) {
      if (validNormalizer) errors[method].push(Math.hypot(points.get(id).x - target.x, points.get(id).y - target.y) / normalizer);
    }
  }
  return {commonIds: ids, nmeByMethod: Object.fromEntries(Object.entries(errors).map(([method, values]) => [method,
    values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null]))};
}
