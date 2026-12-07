const GAUSSIAN = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];
export const DEFAULT_SCHEDULER_BUDGET_MS = 8;
export class CooperativeScheduler {
    budgetMs;
    startedAt;
    onYield;
    constructor(budgetMs = DEFAULT_SCHEDULER_BUDGET_MS, onYield) {
        if (!Number.isFinite(budgetMs) || budgetMs <= 0) {
            throw new RangeError("scheduler budget must be a finite positive number");
        }
        this.budgetMs = budgetMs;
        this.startedAt = performance.now();
        this.onYield = onYield;
    }
    shouldYield() {
        return performance.now() - this.startedAt >= this.budgetMs;
    }
    async checkpoint(signal) {
        if (signal.aborted)
            return false;
        if (performance.now() - this.startedAt < this.budgetMs)
            return true;
        const yieldStartedAt = performance.now();
        await new Promise(resolve => setTimeout(resolve, 0));
        this.onYield?.(performance.now() - yieldStartedAt);
        this.startedAt = performance.now();
        return !signal.aborted;
    }
}
export async function rgbaToGray(pixels, width, height, signal, onSchedulerYield) {
    const data = new Float32Array(width * height);
    const scheduler = new CooperativeScheduler(DEFAULT_SCHEDULER_BUDGET_MS, onSchedulerYield);
    for (let i = 0; i < data.length; i++) {
        if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal))))
            return null;
        const offset = i * 4;
        data[i] = (0.299 * pixels[offset] + 0.587 * pixels[offset + 1] + 0.114 * pixels[offset + 2]) / 255;
    }
    return { width, height, data };
}
function reflected(index, size) {
    if (size <= 1)
        return 0;
    if (index < 0)
        return -index;
    if (index >= size)
        return 2 * size - index - 2;
    return index;
}
async function downsampleGaussian(image, signal, onSchedulerYield) {
    const width = Math.floor(image.width / 2);
    const height = Math.floor(image.height / 2);
    const scheduler = new CooperativeScheduler(DEFAULT_SCHEDULER_BUDGET_MS, onSchedulerYield);
    const horizontal = new Float32Array(width * image.height);
    for (let y = 0; y < image.height; y++) {
        const row = y * image.width;
        for (let x = 0; x < width; x++) {
            const sourceX = 2 * x;
            const index = y * width + x;
            if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal))))
                return null;
            let value = 0;
            for (let k = -2; k <= 2; k++) {
                value += image.data[row + reflected(sourceX + k, image.width)] * GAUSSIAN[k + 2];
            }
            horizontal[index] = value;
        }
    }
    const data = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const index = y * width + x;
            if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal))))
                return null;
            const sourceX = 2 * x;
            const sourceY = 2 * y;
            let value = 0;
            for (let k = -2; k <= 2; k++) {
                value += horizontal[reflected(sourceY + k, image.height) * width + x] * GAUSSIAN[k + 2];
            }
            data[index] = value;
        }
    }
    return { width, height, data };
}
export async function buildPyramid(image, maxLevel, windowSize, signal, onSchedulerYield) {
    const pyramid = [image];
    for (let level = 0; level < maxLevel; level++) {
        const previous = pyramid[pyramid.length - 1];
        const nextWidth = Math.floor(previous.width / 2);
        const nextHeight = Math.floor(previous.height / 2);
        if (nextWidth < windowSize + 2 || nextHeight < windowSize + 2)
            break;
        const next = await downsampleGaussian(previous, signal, onSchedulerYield);
        if (!next)
            return null;
        pyramid.push(next);
    }
    return pyramid;
}
export function sampleBilinear(image, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 ||
        x > image.width - 1 || y > image.height - 1) {
        return null;
    }
    return sampleBilinearUnchecked(image, x, y);
}
function sampleBilinearUnchecked(image, x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(x0 + 1, image.width - 1);
    const y1 = Math.min(y0 + 1, image.height - 1);
    const dx = x - x0;
    const dy = y - y0;
    const top = image.data[y0 * image.width + x0] * (1 - dx) +
        image.data[y0 * image.width + x1] * dx;
    const bottom = image.data[y1 * image.width + x0] * (1 - dx) +
        image.data[y1 * image.width + x1] * dx;
    return top * (1 - dy) + bottom * dy;
}
export function centralGradient(image, x, y) {
    const left = sampleBilinear(image, x - 1, y);
    const right = sampleBilinear(image, x + 1, y);
    const top = sampleBilinear(image, x, y - 1);
    const bottom = sampleBilinear(image, x, y + 1);
    if (left === null || right === null || top === null || bottom === null)
        return null;
    return { x: (right - left) / 2, y: (bottom - top) / 2 };
}
function patchFits(image, x, y, radius, gradient) {
    const margin = radius + (gradient ? 1 : 0);
    return x - margin >= 0 && y - margin >= 0 &&
        x + margin <= image.width - 1 && y + margin <= image.height - 1;
}
export async function estimateCoarseDisplacement(sourcePyramid, targetPyramid, point, windowSize, searchRadius, minMargin, signal, allowLevelFallback = true, normalizePatch = false, onSchedulerYield) {
    const radius = Math.floor(windowSize / 2);
    const levels = Math.min(sourcePyramid.length, targetPyramid.length);
    const scheduler = new CooperativeScheduler(DEFAULT_SCHEDULER_BUDGET_MS, onSchedulerYield);
    let ambiguousLevel = null;
    for (let level = levels - 1; level >= (allowLevelFallback ? 0 : levels - 1); level--) {
        if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal))))
            return null;
        const source = sourcePyramid[level];
        const target = targetPyramid[level];
        const scale = 2 ** level;
        const centerX = point.x / scale;
        const centerY = point.y / scale;
        if (source.width !== target.width || source.height !== target.height ||
            !patchFits(source, centerX, centerY, radius, true)) {
            continue;
        }
        const scaledSearchRadius = searchRadius * 2 ** (levels - 1 - level);
        const area = windowSize * windowSize;
        const sourceValues = new Float32Array(area);
        let patchIndex = 0;
        for (let oy = -radius; oy <= radius; oy++) {
            for (let ox = -radius; ox <= radius; ox++) {
                sourceValues[patchIndex++] = sampleBilinearUnchecked(source, centerX + ox, centerY + oy);
            }
        }
        let sourceMean = 0;
        let sourceVariance = 0;
        if (normalizePatch) {
            sourceMean = sourceValues.reduce((sum, value) => sum + value, 0) / area;
            sourceVariance = sourceValues.reduce((sum, value) => sum + (value - sourceMean) ** 2, 0) / area;
            if (!Number.isFinite(sourceVariance) || sourceVariance <= Number.EPSILON) {
                ambiguousLevel = level;
                continue;
            }
        }
        const side = scaledSearchRadius * 2 + 1;
        const scores = new Float64Array(side * side);
        scores.fill(Number.POSITIVE_INFINITY);
        let candidateIndex = 0;
        for (let dy = -scaledSearchRadius; dy <= scaledSearchRadius; dy++) {
            for (let dx = -scaledSearchRadius; dx <= scaledSearchRadius; dx++) {
                if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal))))
                    return null;
                if (patchFits(target, centerX + dx, centerY + dy, radius, false)) {
                    let score = 0;
                    let targetMean = 0;
                    let targetSquareSum = 0;
                    patchIndex = 0;
                    for (let oy = -radius; oy <= radius; oy++) {
                        for (let ox = -radius; ox <= radius; ox++) {
                            const value = sampleBilinearUnchecked(target, centerX + dx + ox, centerY + dy + oy);
                            if (normalizePatch) {
                                targetMean += value;
                                targetSquareSum += value * value;
                            }
                            else {
                                const difference = sourceValues[patchIndex] - value;
                                score += difference * difference;
                            }
                            patchIndex++;
                        }
                    }
                    if (normalizePatch) {
                        targetMean /= area;
                        const targetVariance = Math.max(0, targetSquareSum / area - targetMean * targetMean);
                        if (targetVariance > Number.EPSILON) {
                            const sourceScale = Math.sqrt(sourceVariance);
                            const targetScale = Math.sqrt(targetVariance);
                            patchIndex = 0;
                            for (let oy = -radius; oy <= radius; oy++) {
                                for (let ox = -radius; ox <= radius; ox++) {
                                    const value = sampleBilinearUnchecked(target, centerX + dx + ox, centerY + dy + oy);
                                    const difference = (sourceValues[patchIndex] - sourceMean) / sourceScale -
                                        (value - targetMean) / targetScale;
                                    score += difference * difference;
                                    patchIndex++;
                                }
                            }
                        }
                        else {
                            score = Number.POSITIVE_INFINITY;
                        }
                    }
                    scores[candidateIndex] = score / area;
                }
                candidateIndex++;
            }
        }
        let bestIndex = -1;
        let bestScore = Number.POSITIVE_INFINITY;
        for (let index = 0; index < scores.length; index++) {
            if (scores[index] < bestScore) {
                bestIndex = index;
                bestScore = scores[index];
            }
        }
        if (bestIndex < 0 || !Number.isFinite(bestScore))
            continue;
        const bestX = bestIndex % side - scaledSearchRadius;
        const bestY = Math.floor(bestIndex / side) - scaledSearchRadius;
        let secondIndex = -1;
        let secondScore = Number.POSITIVE_INFINITY;
        for (let index = 0; index < scores.length; index++) {
            const candidateX = index % side - scaledSearchRadius;
            const candidateY = Math.floor(index / side) - scaledSearchRadius;
            if (Math.abs(candidateX - bestX) <= 1 && Math.abs(candidateY - bestY) <= 1)
                continue;
            if (scores[index] < secondScore) {
                secondIndex = index;
                secondScore = scores[index];
            }
        }
        const margin = secondScore - bestScore;
        if (!Number.isFinite(margin) || margin < minMargin) {
            ambiguousLevel = level;
            continue;
        }
        return {
            ok: true,
            displacement: { x: bestX, y: bestY },
            runnerUpDisplacement: {
                x: secondIndex % side - scaledSearchRadius,
                y: Math.floor(secondIndex / side) - scaledSearchRadius,
            },
            bestScore,
            runnerUpScore: secondScore,
            margin,
            level,
        };
    }
    if (ambiguousLevel !== null) {
        return { ok: false, reason: "ambiguous-coarse-match", failedLevel: ambiguousLevel };
    }
    return { ok: false, reason: "coarse-window-out-of-bounds", failedLevel: 0 };
}
export async function trackPointLK(source, target, point, windowSize, maxIterations, epsilon, minEigenvalue, signal, initialDisplacement = { x: 0, y: 0 }, initialLevel, allowLevelFallback = false, onSchedulerYield) {
    const levels = Math.min(source.length, target.length);
    const radius = Math.floor(windowSize / 2);
    let startLevel = Math.min(initialLevel ?? levels - 1, levels - 1);
    let dx = initialDisplacement.x;
    let dy = initialDisplacement.y;
    if (allowLevelFallback) {
        while (startLevel > 0) {
            const scale = 2 ** startLevel;
            const sourceImage = source[startLevel];
            const targetImage = target[startLevel];
            const centerX = point.x / scale;
            const centerY = point.y / scale;
            if (patchFits(sourceImage, centerX, centerY, radius, true) &&
                patchFits(targetImage, centerX + dx, centerY + dy, radius, false)) {
                break;
            }
            startLevel--;
            dx *= 2;
            dy *= 2;
        }
    }
    let iterations = 0;
    let lastMinEigenvalue = null;
    let lastUpdateStepMagnitude = null;
    const levelsUsed = startLevel + 1;
    const iterationsByLevel = Array(levels).fill(0);
    const scheduler = new CooperativeScheduler(DEFAULT_SCHEDULER_BUDGET_MS, onSchedulerYield);
    const area = windowSize * windowSize;
    const sourceValues = new Float32Array(area);
    const gradientX = new Float32Array(area);
    const gradientY = new Float32Array(area);
    for (let level = startLevel; level >= 0; level--) {
        if (signal.aborted) {
            return { ok: false, reason: "cancelled", levelsUsed, iterations, failedLevel: level, iterationsByLevel };
        }
        if (level !== startLevel) {
            dx *= 2;
            dy *= 2;
        }
        const sourceImage = source[level];
        const targetImage = target[level];
        const scale = 2 ** level;
        const centerX = point.x / scale;
        const centerY = point.y / scale;
        if (!patchFits(sourceImage, centerX, centerY, radius, true)) {
            return { ok: false, reason: "source-window-out-of-bounds", levelsUsed, iterations, failedLevel: level, iterationsByLevel };
        }
        let gxx = 0;
        let gxy = 0;
        let gyy = 0;
        let patchIndex = 0;
        for (let oy = -radius; oy <= radius; oy++) {
            for (let ox = -radius; ox <= radius; ox++) {
                if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) {
                    return { ok: false, reason: "cancelled", levelsUsed, iterations, failedLevel: level, iterationsByLevel };
                }
                const x = centerX + ox;
                const y = centerY + oy;
                const value = sampleBilinearUnchecked(sourceImage, x, y);
                const gx = (sampleBilinearUnchecked(sourceImage, x + 1, y) -
                    sampleBilinearUnchecked(sourceImage, x - 1, y)) / 2;
                const gy = (sampleBilinearUnchecked(sourceImage, x, y + 1) -
                    sampleBilinearUnchecked(sourceImage, x, y - 1)) / 2;
                sourceValues[patchIndex] = value;
                gradientX[patchIndex] = gx;
                gradientY[patchIndex] = gy;
                gxx += gx * gx;
                gxy += gx * gy;
                gyy += gy * gy;
                patchIndex++;
            }
        }
        const trace = gxx + gyy;
        const discriminant = Math.sqrt(Math.max(0, (gxx - gyy) ** 2 + 4 * gxy * gxy));
        const minEigen = (trace - discriminant) / (2 * area);
        lastMinEigenvalue = Number.isFinite(minEigen) ? minEigen : null;
        const determinant = gxx * gyy - gxy * gxy;
        if (!Number.isFinite(minEigen) || minEigen < minEigenvalue ||
            !Number.isFinite(determinant) || determinant <= Number.EPSILON * trace * trace) {
            return { ok: false, reason: "low-texture-or-singular-gradient", levelsUsed, iterations, failedLevel: level,
                iterationsByLevel, minEigenvalue: lastMinEigenvalue };
        }
        let converged = false;
        for (let iteration = 0; iteration < maxIterations; iteration++) {
            if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) {
                return { ok: false, reason: "cancelled", levelsUsed, iterations, failedLevel: level, iterationsByLevel };
            }
            if (!patchFits(targetImage, centerX + dx, centerY + dy, radius, false)) {
                return { ok: false, reason: "target-window-out-of-bounds", levelsUsed, iterations, failedLevel: level, iterationsByLevel };
            }
            let bx = 0;
            let by = 0;
            patchIndex = 0;
            for (let oy = -radius; oy <= radius; oy++) {
                for (let ox = -radius; ox <= radius; ox++) {
                    if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) {
                        return { ok: false, reason: "cancelled", levelsUsed, iterations, failedLevel: level, iterationsByLevel };
                    }
                    const targetValue = sampleBilinearUnchecked(targetImage, centerX + dx + ox, centerY + dy + oy);
                    const gx = gradientX[patchIndex];
                    const gy = gradientY[patchIndex];
                    const residual = targetValue - sourceValues[patchIndex];
                    bx -= gx * residual;
                    by -= gy * residual;
                    patchIndex++;
                }
            }
            const stepX = (gyy * bx - gxy * by) / determinant;
            const stepY = (gxx * by - gxy * bx) / determinant;
            if (!Number.isFinite(stepX) || !Number.isFinite(stepY)) {
                return { ok: false, reason: "non-finite-flow", levelsUsed, iterations, failedLevel: level, iterationsByLevel };
            }
            dx += stepX;
            dy += stepY;
            lastUpdateStepMagnitude = Math.hypot(stepX, stepY);
            iterations++;
            iterationsByLevel[level]++;
            if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
                return { ok: false, reason: "non-finite-flow", levelsUsed, iterations, failedLevel: level, iterationsByLevel };
            }
            if (!patchFits(targetImage, centerX + dx, centerY + dy, radius, false)) {
                return { ok: false, reason: "target-window-out-of-bounds", levelsUsed, iterations, failedLevel: level, iterationsByLevel };
            }
            if (Math.hypot(stepX, stepY) <= epsilon) {
                converged = true;
                break;
            }
        }
        if (!converged) {
            return { ok: false, reason: "not-converged", levelsUsed, iterations, failedLevel: level,
                iterationsByLevel, minEigenvalue: lastMinEigenvalue, updateStepMagnitude: lastUpdateStepMagnitude };
        }
    }
    const position = { x: point.x + dx, y: point.y + dy };
    const original = source[0];
    if (!Number.isFinite(position.x) || !Number.isFinite(position.y) ||
        position.x < 0 || position.x >= original.width ||
        position.y < 0 || position.y >= original.height) {
        return { ok: false, reason: "tracked-point-out-of-bounds", levelsUsed, iterations, failedLevel: 0, iterationsByLevel };
    }
    return { ok: true, position, levelsUsed, iterations, iterationsByLevel,
        minEigenvalue: lastMinEigenvalue, updateStepMagnitude: lastUpdateStepMagnitude };
}
