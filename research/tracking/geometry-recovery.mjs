// Research-only geometry recovery. This module never edits baseline tracking output.
// Neighbor topology must be supplied from an approved VF50-BP1 semantic graph.

const finite = (value) => Number.isFinite(value);
const point = (value) => value && finite(value.x) && finite(value.y);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function weightedMedian(entries, key) {
  const sorted = [...entries].sort((a, b) => a.value[key] - b.value[key]);
  const total = sorted.reduce((sum, entry) => sum + entry.weight, 0);
  let cumulative = 0;
  for (const entry of sorted) {
    cumulative += entry.weight;
    if (cumulative >= total / 2) return entry.value[key];
  }
  return sorted.at(-1).value[key];
}

function collectNeighbors(input, config) {
  const allowed = new Set(input.semanticNeighbors ?? []);
  const source = input.neighbors ?? [];
  const out = [];
  for (const item of source) {
    if (!allowed.has(item.semanticId) || item.semanticId === input.targetSemanticId) continue;
    if (item.faceId !== input.targetKey.faceId) continue;
    if (item.state !== "proposed" || item.visibility === "outside" || item.visibility === "occluded") continue;
    if (!point(item.anchor) || !point(item.current) || !finite(item.reliability)) continue;
    if ([item.anchor, item.current].some((p) => p.x < 0 || p.y < 0 ||
        p.x >= input.imageSize.width || p.y >= input.imageSize.height)) continue;
    const weight = Math.max(0, Math.min(1, item.reliability)) /
      Math.max(config.distanceFloor, distance(item.anchor, input.targetAnchor));
    if (weight > 0) out.push({...item, weight});
  }
  return out;
}

function weightedSimilarity(neighbors, config) {
  if (neighbors.length < config.minNeighbors) return null;
  const sumW = neighbors.reduce((sum, n) => sum + n.weight, 0);
  if (!(sumW > 0)) return null;
  const mean = (key, coord) => neighbors.reduce((sum, n) => sum + n.weight * n[key][coord], 0) / sumW;
  const ax = mean("anchor", "x"), ay = mean("anchor", "y");
  const bx = mean("current", "x"), by = mean("current", "y");
  let dot = 0, cross = 0, denom = 0;
  for (const n of neighbors) {
    const x = n.anchor.x - ax, y = n.anchor.y - ay;
    const u = n.current.x - bx, v = n.current.y - by;
    dot += n.weight * (x * u + y * v);
    cross += n.weight * (x * v - y * u);
    denom += n.weight * (x * x + y * y);
  }
  if (!(denom > config.geometryEpsilon)) return null;
  const a = dot / denom, b = cross / denom;
  const scale = Math.hypot(a, b);
  if (!finite(scale) || scale < config.minScale || scale > config.maxScale) return null;
  const tx = bx - (a * ax - b * ay), ty = by - (b * ax + a * ay);
  const predict = (p) => ({x: a * p.x - b * p.y + tx, y: b * p.x + a * p.y + ty});
  const residuals = neighbors.map((n) => distance(predict(n.anchor), n.current));
  return {predict, scale, rotation: Math.atan2(b, a), residuals, residualMedian: median(residuals)};
}

export const DEFAULT_GEOMETRY_CONFIG = Object.freeze({
  minNeighbors: 3,
  minRobustNeighbors: 4,
  minScale: 0.65,
  maxScale: 1.5,
  maxAnchorAgeFrames: 30,
  distanceFloor: 8,
  geometryEpsilon: 1e-8,
  maxResidualPx: 4,
  ransacThresholdPx: 3,
  maxHypotheses: 64,
});

function makeResult(status, input, extra = {}) {
  return Object.freeze({
    status,
    baseline: input.baseline,
    proposal: null,
    targetSemanticId: input.targetSemanticId,
    lineage: input.lineage,
    ...extra,
  });
}

/**
 * Produce a recovery proposal from approved semantic neighbors.
 * input.method: "G1" robust motion, "G2" weighted similarity, or "G3" robust similarity.
 */
export function proposeGeometryRecovery(input, options = {}) {
  const config = {...DEFAULT_GEOMETRY_CONFIG, ...options};
  if (!input || !input.lineage || !input.anchorKey || !input.targetKey ||
      input.anchorKey.sequenceId !== input.targetKey.sequenceId ||
      input.anchorKey.faceId == null || input.anchorKey.faceId !== input.targetKey.faceId ||
      input.lineage.anchorKey?.sequenceId !== input.anchorKey.sequenceId ||
      input.lineage.anchorKey?.faceId !== input.anchorKey.faceId ||
      input.lineage.targetKey?.faceId !== input.targetKey.faceId ||
      input.lineage.anchorKey?.frameIndex !== input.anchorKey.frameIndex ||
      input.lineage.targetKey?.frameIndex !== input.targetKey.frameIndex ||
      !Number.isInteger(input.anchorKey.frameIndex) || !Number.isInteger(input.targetKey.frameIndex) ||
      input.targetKey.frameIndex <= input.anchorKey.frameIndex ||
      input.targetKey.frameIndex - input.anchorKey.frameIndex > config.maxAnchorAgeFrames ||
      input.lineage.generation !== input.generation ||
      input.lineage.humanSeedHash !== input.humanSeedHash ||
      input.lineage.humanSeedHash == null || !point(input.targetAnchor) ||
      !Number.isInteger(input.targetSemanticId) ||
      !Number.isInteger(input.imageSize?.width) || !Number.isInteger(input.imageSize?.height) ||
      input.imageSize.width <= 0 || input.imageSize.height <= 0 ||
      input.targetAnchor.x < 0 || input.targetAnchor.y < 0 ||
      input.targetAnchor.x >= input.imageSize.width || input.targetAnchor.y >= input.imageSize.height ||
      !Array.isArray(input.semanticNeighbors) || !Array.isArray(input.neighbors)) {
    return makeResult("RECOVERY_REJECTED", input ?? {}, {reason: "invalid-or-stale-lineage"});
  }
  const neighborIds = input.neighbors.map((n) => n?.semanticId);
  if (new Set(neighborIds).size !== neighborIds.length ||
      new Set(input.semanticNeighbors).size !== input.semanticNeighbors.length) {
    return makeResult("RECOVERY_REJECTED", input, {reason: "duplicate-neighbor-id"});
  }
  if (input.neighbors.some((n) => n?.faceId !== input.targetKey.faceId)) {
    return makeResult("RECOVERY_REJECTED", input, {reason: "wrong-face-neighbor"});
  }
  if (input.baseline?.state === "proposed" && point(input.baseline.position)) {
    return makeResult("BASELINE_VALID", input, {reason: "baseline-preserved"});
  }
  if (input.baseline?.state !== "lost" || input.baseline.position !== null) {
    return makeResult("RECOVERY_REJECTED", input, {reason: "baseline-must-be-lost-null"});
  }
  const neighbors = collectNeighbors(input, config);
  if (neighbors.length < config.minNeighbors) {
    return makeResult("INSUFFICIENT_EVIDENCE", input, {reason: "insufficient-semantic-neighbors", neighborCount: neighbors.length});
  }

  let proposal, model, inlierIds = neighbors.map((n) => n.semanticId);
  if (input.method === "G1") {
    const shifts = neighbors.map((n) => ({
      value: {x: n.current.x - n.anchor.x, y: n.current.y - n.anchor.y},
      weight: n.weight,
    }));
    const dx = weightedMedian(shifts, "x"), dy = weightedMedian(shifts, "y");
    proposal = {x: input.targetAnchor.x + dx, y: input.targetAnchor.y + dy};
    const residuals = shifts.map((shift) => Math.hypot(shift.value.x - dx, shift.value.y - dy));
    model = {residualMedian: median(residuals), scale: 1, rotation: 0};
  } else if (input.method === "G2") {
    model = weightedSimilarity(neighbors, config);
    if (!model) return makeResult("RECOVERY_REJECTED", input, {reason: "degenerate-or-invalid-similarity", neighborCount: neighbors.length});
    proposal = model.predict(input.targetAnchor);
  } else if (input.method === "G3") {
    if (neighbors.length < config.minRobustNeighbors) {
      return makeResult("INSUFFICIENT_EVIDENCE", input, {reason: "insufficient-robust-neighbors", neighborCount: neighbors.length});
    }
    let best = null, hypotheses = 0;
    outer: for (let i = 0; i < neighbors.length; i++) {
      for (let j = i + 1; j < neighbors.length; j++) {
        if (hypotheses++ >= config.maxHypotheses) break outer;
        const pair = [neighbors[i], neighbors[j]];
        const fitted = weightedSimilarity(pair, {...config, minNeighbors: 2});
        if (!fitted) continue;
        const inliers = neighbors.filter((n) => distance(fitted.predict(n.anchor), n.current) <= config.ransacThresholdPx);
        if (!best || inliers.length > best.inliers.length ||
            (inliers.length === best.inliers.length && fitted.residualMedian < best.model.residualMedian)) {
          best = {inliers, model: fitted};
        }
      }
    }
    if (!best || best.inliers.length < config.minRobustNeighbors) {
      return makeResult("RECOVERY_REJECTED", input, {reason: "no-stable-inlier-set", neighborCount: neighbors.length, hypotheses});
    }
    model = weightedSimilarity(best.inliers, config);
    if (!model) return makeResult("RECOVERY_REJECTED", input, {reason: "degenerate-inlier-fit", neighborCount: neighbors.length});
    proposal = model.predict(input.targetAnchor);
    inlierIds = best.inliers.map((n) => n.semanticId);
  } else {
    return makeResult("RECOVERY_REJECTED", input, {reason: "unknown-method"});
  }

  if (!point(proposal) || proposal.x < 0 || proposal.y < 0 ||
      proposal.x >= input.imageSize.width || proposal.y >= input.imageSize.height) {
    return makeResult("RECOVERY_REJECTED", input, {reason: "out-of-bounds", neighborCount: neighbors.length, inlierIds});
  }
  const limit = input.method === "G1" ? config.maxResidualPx * 1.5 : config.maxResidualPx;
  if (!finite(model.residualMedian) || model.residualMedian > limit) {
    return makeResult("RECOVERY_REJECTED", input, {reason: "residual-too-large", residualMedian: model.residualMedian, neighborCount: neighbors.length, inlierIds});
  }
  return makeResult("RECOVERY_PROPOSAL", input, {
    proposal: Object.freeze(proposal),
    method: input.method,
    neighborCount: neighbors.length,
    inlierIds: Object.freeze(inlierIds),
    residualMedian: model.residualMedian,
    scale: model.scale,
    rotationRadians: model.rotation,
    uncertainty: Object.freeze({calibrated: false, residualMedianPx: model.residualMedian,
      neighborCount: neighbors.length, inlierCount: inlierIds.length}),
    confidence: "heuristic-uncalibrated",
  });
}

export const CONDITIONED_AFFINE_CONFIG = Object.freeze({
  minAnchors: 6,
  maxConditionNumber: 20,
  minMinorAxisSpreadPx: 6,
  ridgeLambda: 1e-3,
  outlierThresholdPx: 6,
  maxRmsResidualPx: 4,
  maxLeaveOneOutSpreadPx: 5,
  maxExtrapolationRatio: 2.5,
  maxUncertaintyPx: 8,
  maxImageDisagreementPx: 6,
});

function solve3(matrix, vector) {
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-10) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const d = a[col][col];
    for (let k = col; k < 4; k++) a[col][k] /= d;
    for (let row = 0; row < 3; row++) if (row !== col) {
      const f = a[row][col];
      for (let k = col; k < 4; k++) a[row][k] -= f * a[col][k];
    }
  }
  return a.map(row => row[3]);
}

function spatialStats(anchors) {
  const mx = anchors.reduce((s, n) => s + n.anchor.x, 0) / anchors.length;
  const my = anchors.reduce((s, n) => s + n.anchor.y, 0) / anchors.length;
  let xx = 0, xy = 0, yy = 0;
  for (const n of anchors) { const x = n.anchor.x - mx, y = n.anchor.y - my; xx += x * x; xy += x * y; yy += y * y; }
  xx /= anchors.length; xy /= anchors.length; yy /= anchors.length;
  const trace = xx + yy, disc = Math.sqrt(Math.max(0, (xx - yy) ** 2 + 4 * xy * xy));
  const major = (trace + disc) / 2, minor = (trace - disc) / 2;
  return {center: {x: mx, y: my}, major, minor, minorAxisSpreadPx: Math.sqrt(Math.max(0, minor)), conditionNumber: minor > 0 ? Math.sqrt(major / minor) : Infinity};
}

function fitRegularizedAffine(anchors, lambda) {
  if (anchors.length < 3) return null;
  const stats = spatialStats(anchors), scale = Math.sqrt(Math.max(stats.major, 1e-12));
  const normal = [[0,0,0],[0,0,0],[0,0,0]], rhsX = [0,0,0], rhsY = [0,0,0];
  for (const n of anchors) {
    const w = Math.max(0.05, Math.min(1, n.reliability ?? 1));
    const row = [1, (n.anchor.x - stats.center.x) / scale, (n.anchor.y - stats.center.y) / scale];
    const tx = (n.current.x - stats.center.x), ty = (n.current.y - stats.center.y);
    for (let i=0;i<3;i++) { rhsX[i] += w * row[i] * tx; rhsY[i] += w * row[i] * ty; for (let j=0;j<3;j++) normal[i][j] += w * row[i] * row[j]; }
  }
  normal[1][1] += lambda; normal[2][2] += lambda;
  const cx = solve3(normal, rhsX), cy = solve3(normal, rhsY);
  if (!cx || !cy) return null;
  const predict = p => {
    const row = [1, (p.x - stats.center.x) / scale, (p.y - stats.center.y) / scale];
    return {x: stats.center.x + row.reduce((s,v,i)=>s+v*cx[i],0), y: stats.center.y + row.reduce((s,v,i)=>s+v*cy[i],0)};
  };
  const determinant = (cx[1]*cy[2] - cx[2]*cy[1]) / (scale * scale);
  return {predict, stats, determinant};
}

/** Conservative research proposal: conditioned local affine + LOO + extrapolation + pixel evidence. */
export function proposeConditionedAffineRecovery(input, options = {}) {
  const config = {...CONDITIONED_AFFINE_CONFIG, ...options};
  const reject = (reason, extra = {}) => Object.freeze({status: "ABSTAIN", proposal: null, reason, humanReviewRequired: true, ...extra});
  if (!input || input.baseline?.state !== "lost" || input.baseline.position !== null ||
      !point(input.targetAnchor) || !Number.isInteger(input.width) || !Number.isInteger(input.height) ||
      input.width < 1 || input.height < 1 || input.targetAnchor.x < 0 || input.targetAnchor.y < 0 ||
      input.targetAnchor.x >= input.width || input.targetAnchor.y >= input.height || !Array.isArray(input.anchors)) {
    return reject("invalid-target-or-baseline");
  }
  let anchors = input.anchors.filter(n => n && point(n.anchor) && point(n.current) && Number.isFinite(n.reliability ?? 1) &&
    n.anchor.x >= 0 && n.anchor.y >= 0 && n.anchor.x < input.width && n.anchor.y < input.height &&
    n.current.x >= 0 && n.current.y >= 0 && n.current.x < input.width && n.current.y < input.height && n.faceId === input.faceId);
  if (anchors.length < config.minAnchors) return reject("insufficient-independent-anchors", {anchorCount: anchors.length});
  let stats = spatialStats(anchors);
  if (stats.minorAxisSpreadPx < config.minMinorAxisSpreadPx || stats.conditionNumber > config.maxConditionNumber) {
    return reject("spatially-degenerate-anchor-layout", {anchorCount: anchors.length, conditionNumber: stats.conditionNumber, minorAxisSpreadPx: stats.minorAxisSpreadPx});
  }
  let consensus = null;
  for (let i=0;i<anchors.length;i++) for (let j=i+1;j<anchors.length;j++) for (let k=j+1;k<anchors.length;k++) {
    const hypothesis = fitRegularizedAffine([anchors[i],anchors[j],anchors[k]], config.ridgeLambda);
    if (!hypothesis || hypothesis.determinant <= 0) continue;
    const inliers = anchors.filter(n => distance(hypothesis.predict(n.anchor),n.current) <= config.outlierThresholdPx);
    const errors = inliers.map(n => distance(hypothesis.predict(n.anchor),n.current));
    const score = {inliers,medianError:median(errors)};
    if (!consensus || inliers.length>consensus.inliers.length || (inliers.length===consensus.inliers.length && score.medianError<consensus.medianError)) consensus=score;
  }
  if (consensus && consensus.inliers.length >= config.minAnchors && consensus.inliers.length < anchors.length) {
    anchors = consensus.inliers;
    if (anchors.length < config.minAnchors) return reject("outlier-removal-left-insufficient-anchors", {anchorCount: anchors.length});
    stats = spatialStats(anchors);
    if (stats.minorAxisSpreadPx < config.minMinorAxisSpreadPx || stats.conditionNumber > config.maxConditionNumber) return reject("spatially-degenerate-after-outlier-removal", {anchorCount: anchors.length, conditionNumber: stats.conditionNumber});
  }
  let model = fitRegularizedAffine(anchors, config.ridgeLambda);
  if (!model || model.determinant <= 0) return reject("degenerate-or-reflected-affine");
  const residuals = anchors.map(n => distance(model.predict(n.anchor), n.current));
  const rmsResidual = Math.sqrt(residuals.reduce((s,e)=>s+e*e,0)/residuals.length);
  if (rmsResidual > config.maxRmsResidualPx) return reject("affine-residual-too-large", {rmsResidualPx: rmsResidual});
  const loo = [];
  for (let i=0;i<anchors.length;i++) {
    const fitted = fitRegularizedAffine(anchors.filter((_,j)=>j!==i), config.ridgeLambda);
    if (!fitted || fitted.determinant <= 0) return reject("leave-one-out-degenerate", {anchorCount: anchors.length});
    loo.push(fitted.predict(input.targetAnchor));
  }
  const prediction = model.predict(input.targetAnchor);
  const looSpread = Math.sqrt(loo.reduce((s,p)=>s+distance(p,prediction)**2,0)/loo.length);
  if (looSpread > config.maxLeaveOneOutSpreadPx) return reject("leave-one-out-unstable", {leaveOneOutSpreadPx: looSpread});
  const radius = Math.sqrt(stats.major + stats.minor);
  const extrapolationRatio = radius > 0 ? distance(input.targetAnchor, stats.center)/radius : Infinity;
  if (extrapolationRatio > config.maxExtrapolationRatio) return reject("extrapolation-too-far", {extrapolationRatio});
  const uncertaintyPx = rmsResidual + looSpread + Math.max(0, extrapolationRatio - 1) * radius * 0.1;
  if (uncertaintyPx > config.maxUncertaintyPx) return reject("uncertainty-too-large", {uncertaintyPx, extrapolationRatio});
  if (prediction.x < 0 || prediction.y < 0 || prediction.x >= input.width || prediction.y >= input.height) return reject("candidate-out-of-bounds", {prediction});
  const evidence = input.imageEvidence;
  if (evidence?.status !== "IMAGE_EVIDENCE_SUPPORTS_REVIEW" || !point(evidence.match) ||
      !Number.isFinite(evidence.ncc) || evidence.ncc < 0.65 || !Number.isFinite(evidence.uniquenessMargin) || evidence.uniquenessMargin < 0.03) {
    return reject("image-evidence-insufficient", {geometryPrediction: prediction, uncertaintyPx, extrapolationRatio});
  }
  const imageDisagreementPx = distance(prediction, evidence.match);
  if (imageDisagreementPx > config.maxImageDisagreementPx) return reject("image-geometry-disagreement", {imageDisagreementPx, uncertaintyPx});
  return Object.freeze({status: "RECOVERY_PROPOSAL", proposal: Object.freeze(prediction), method: "regularized-conditioned-local-affine",
    humanReviewRequired: true, autoApply: false, anchorCount: anchors.length, conditionNumber: stats.conditionNumber,
    minorAxisSpreadPx: stats.minorAxisSpreadPx, rmsResidualPx: rmsResidual, leaveOneOutSpreadPx: looSpread,
    extrapolationRatio, uncertaintyPx, imageEvidence: evidence, imageDisagreementPx,
    confidence: "uncalibrated-review-signal-only"});
}

export function intersectionOverUnion(a, b) {
  if (![a, b].every((r) => r && [r.x, r.y, r.width, r.height].every(finite) && r.width > 0 && r.height > 0)) return null;
  const ix = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const intersection = ix * iy;
  const union = a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : null;
}

function nccPatch(a, b, width, height, x1, y1, x2, y2, radius) {
  let sumA = 0, sumB = 0, sumAA = 0, sumBB = 0, sumAB = 0, count = 0;
  for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
    const ax = x1 + x, ay = y1 + y, bx = x2 + x, by = y2 + y;
    if (ax < 0 || ay < 0 || bx < 0 || by < 0 || ax >= width || bx >= width || ay >= height || by >= height) continue;
    const va = a[ay * width + ax], vb = b[by * width + bx];
    if (!finite(va) || !finite(vb)) continue;
    sumA += va; sumB += vb; sumAA += va * va; sumBB += vb * vb; sumAB += va * vb; count++;
  }
  if (count < 9) return null;
  const cov = sumAB - sumA * sumB / count;
  const varA = sumAA - sumA * sumA / count, varB = sumBB - sumB * sumB / count;
  if (varA <= 1e-12 || varB <= 1e-12) return null;
  return cov / Math.sqrt(varA * varB);
}

/** Search target-frame pixels independently around the geometry center; IoU is supporting review evidence. */
export function assessImageEvidence({anchorGray, targetGray, width, height, anchorPoint, geometryPoint, patchRadius = 3, searchRadius = 8, roiRadius = 5}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 ||
      anchorGray?.length !== width * height || targetGray?.length !== width * height ||
      !point(anchorPoint) || !point(geometryPoint)) return {status: "INSUFFICIENT_EVIDENCE", reason: "invalid-image-input"};
  const ax = Math.round(anchorPoint.x), ay = Math.round(anchorPoint.y);
  const gx = Math.round(geometryPoint.x), gy = Math.round(geometryPoint.y);
  let best = null, second = null;
  for (let dy = -searchRadius; dy <= searchRadius; dy++) for (let dx = -searchRadius; dx <= searchRadius; dx++) {
    const x = gx + dx, y = gy + dy;
    const score = nccPatch(anchorGray, targetGray, width, height, ax, ay, x, y, patchRadius);
    if (score == null) continue;
    const candidate = {x, y, score};
    if (!best || score > best.score) { second = best; best = candidate; }
    else if (!second || score > second.score) second = candidate;
  }
  if (!best) return {status: "INSUFFICIENT_EVIDENCE", reason: "patch-outside-or-low-texture"};
  const margin = best.score - (second?.score ?? -1);
  const predictedRoi = {x: gx - roiRadius, y: gy - roiRadius, width: roiRadius * 2 + 1, height: roiRadius * 2 + 1};
  const matchedRoi = {x: best.x - roiRadius, y: best.y - roiRadius, width: roiRadius * 2 + 1, height: roiRadius * 2 + 1};
  const iou = intersectionOverUnion(predictedRoi, matchedRoi);
  return Object.freeze({
    status: best.score >= 0.65 && margin >= 0.03 ? "IMAGE_EVIDENCE_SUPPORTS_REVIEW" : "HUMAN_REVIEW_REQUIRED",
    match: Object.freeze({x: best.x, y: best.y}),
    ncc: best.score,
    uniquenessMargin: margin,
    roiIoU: iou,
    predictedRoi: Object.freeze(predictedRoi),
    matchedRoi: Object.freeze(matchedRoi),
    interpretation: "review-signal-only; ROI IoU is not independent confirmation",
  });
}
