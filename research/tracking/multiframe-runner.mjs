import {performance} from "node:perf_hooks";
import {
  createLKConfig,
  DEFAULT_LK_CONFIG,
  forwardBackwardError,
  passesForwardBackwardCheck,
} from "../../dist/packages/qc-core/src/tracking/index.js";
import {
  buildPyramid,
  estimateCoarseDisplacement,
  rgbaToGray,
  trackPointLK,
} from "../../dist/packages/qc-core/src/tracking/image.js";
import {validateTrackPair} from "../../dist/packages/qc-core/src/tracking/validation.js";

function sameFrameKey(a, b) {
  return a?.sequenceId === b?.sequenceId &&
    a?.frameIndex === b?.frameIndex &&
    a?.revision === b?.revision;
}

function validPixels(frame) {
  return frame && frame.key && typeof frame.key.sequenceId === "string" &&
    Number.isSafeInteger(frame.key.frameIndex) && frame.key.frameIndex >= 0 &&
    typeof frame.key.revision === "string" && frame.key.revision.length > 0 &&
    Number.isSafeInteger(frame.sourceFrameIndex) &&
    typeof frame.imageId === "string" && frame.imageId.length > 0 &&
    Number.isSafeInteger(frame.width) && frame.width > 0 &&
    Number.isSafeInteger(frame.height) && frame.height > 0 &&
    frame.rgba instanceof Uint8ClampedArray &&
    frame.rgba.length === frame.width * frame.height * 4;
}

function abortError() {
  return new Error("Research tracking cancelled");
}

async function buildFramePyramid(frame, config, signal) {
  const gray = await rgbaToGray(frame.rgba, frame.width, frame.height, signal);
  if (!gray) throw abortError();
  const pyramid = await buildPyramid(gray, config.maxLevel, config.windowSize, signal);
  if (!pyramid) throw abortError();
  return pyramid;
}

function lost(point, reason, diagnostic = {}) {
  return {
    point: {...point, position: null, visibility: "unknown", state: "lost"},
    reason,
    diagnostic,
  };
}

function proposed(point, position, reason = null, diagnostic = {}) {
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    return lost(point, reason ?? "invalid-tracked-coordinate");
  }
  return {
    point: {...point, position: {x: position.x, y: position.y}, visibility: "unknown", state: "proposed"},
    reason,
    diagnostic,
  };
}

async function trackPoint(source, target, point, method, config, signal) {
  if (point.position === null) {
    return lost(point, "source-point-lost", {
      forwardStatus: false,
      backwardStatus: null,
      fbError: null,
      levelsUsed: 0,
      iterations: 0,
    });
  }

  const topLevel = Math.min(source.length, target.length) - 1;
  const coarse = config.coarseSearchEnabled
    ? await estimateCoarseDisplacement(
      source,
      target,
      point.position,
      config.windowSize,
      config.coarseSearchRadius,
      config.coarseSearchMinMargin,
      signal,
    )
    : null;
  if (signal.aborted || (coarse === null && config.coarseSearchEnabled)) throw abortError();
  if (method === "M2" && coarse && !coarse.ok && coarse.reason === "ambiguous-coarse-match") {
    return lost(point, coarse.reason, {
      forwardStatus: false,
      backwardStatus: null,
      fbError: null,
      levelsUsed: source.length,
      iterations: 0,
      failedLevel: coarse.failedLevel,
      coarseMatchMargin: null,
    });
  }

  const initialDisplacement = coarse?.ok ? coarse.displacement : {x: 0, y: 0};
  const initialLevel = coarse?.ok ? coarse.level : topLevel;
  const forward = await trackPointLK(
    source,
    target,
    point.position,
    config.windowSize,
    config.maxIterations,
    config.epsilon,
    config.minEigenvalue,
    signal,
    initialDisplacement,
    initialLevel,
    true,
  );
  if (signal.aborted) throw abortError();
  const coarseMatchMargin = coarse?.ok ? coarse.margin : null;
  if (!forward.ok) {
    return lost(point, forward.reason, {
      forwardStatus: false,
      backwardStatus: null,
      fbError: null,
      levelsUsed: forward.levelsUsed,
      iterations: forward.iterations,
      failedLevel: forward.failedLevel,
      coarseMatchMargin,
      forwardIterationsByLevel: forward.iterationsByLevel,
      backwardIterationsByLevel: [],
    });
  }
  if (method === "M1") {
    return proposed(point, forward.position, null, {
      forwardStatus: true,
      backwardStatus: null,
      fbError: null,
      levelsUsed: forward.levelsUsed,
      iterations: forward.iterations,
      failedLevel: null,
      coarseMatchMargin,
      forwardIterationsByLevel: forward.iterationsByLevel,
      backwardIterationsByLevel: [],
    });
  }

  const backwardInitial = config.coarseSearchEnabled
    ? {
      x: -(forward.position.x - point.position.x) / (2 ** initialLevel),
      y: -(forward.position.y - point.position.y) / (2 ** initialLevel),
    }
    : {x: 0, y: 0};
  const backward = await trackPointLK(
    target,
    source,
    forward.position,
    config.windowSize,
    config.maxIterations,
    config.epsilon,
    config.minEigenvalue,
    signal,
    backwardInitial,
    config.coarseSearchEnabled ? initialLevel : topLevel,
    true,
  );
  if (signal.aborted) throw abortError();
  if (!backward.ok) {
    return lost(point, `backward-${backward.reason}`, {
      forwardStatus: true,
      backwardStatus: false,
      fbError: null,
      levelsUsed: forward.levelsUsed,
      iterations: forward.iterations + backward.iterations,
      failedLevel: backward.failedLevel,
      coarseMatchMargin,
      forwardIterationsByLevel: forward.iterationsByLevel,
      backwardIterationsByLevel: backward.iterationsByLevel,
    });
  }

  const fbError = forwardBackwardError(point.position, backward.position);
  if (!passesForwardBackwardCheck(fbError, config.fbThreshold)) {
    return lost(point, "forward-backward-inconsistent", {
      forwardStatus: true,
      backwardStatus: true,
      fbError,
      levelsUsed: forward.levelsUsed,
      iterations: forward.iterations + backward.iterations,
      failedLevel: null,
      coarseMatchMargin,
      forwardIterationsByLevel: forward.iterationsByLevel,
      backwardIterationsByLevel: backward.iterationsByLevel,
    });
  }
  return proposed(point, forward.position, null, {
    forwardStatus: true,
    backwardStatus: true,
    fbError,
    levelsUsed: forward.levelsUsed,
    iterations: forward.iterations + backward.iterations,
    failedLevel: null,
    coarseMatchMargin,
    forwardIterationsByLevel: forward.iterationsByLevel,
    backwardIterationsByLevel: backward.iterationsByLevel,
  });
}

export async function runOpenLoopSequence({
  frameCount,
  getFramePixels,
  reviewedSeed,
  method,
  options = {},
  signal = new AbortController().signal,
}) {
  if (!Number.isSafeInteger(frameCount) || frameCount < 2 || typeof getFramePixels !== "function") {
    throw new TypeError("Research sequence requires at least two frames and a frame reader");
  }
  if (!["M0", "M1", "M2"].includes(method)) {
    throw new RangeError(`Unsupported research method: ${method}`);
  }
  if (!signal || typeof signal.aborted !== "boolean") {
    throw new TypeError("Research sequence requires an AbortSignal");
  }

  const config = createLKConfig({...DEFAULT_LK_CONFIG, ...options});
  const startIndex = reviewedSeed?.key?.frameIndex;
  if (!Number.isSafeInteger(startIndex) || startIndex < 0) {
    throw new TypeError("Reviewed seed must have a valid frame identity");
  }
  const firstPixels = await getFramePixels(startIndex);
  const secondPixels = await getFramePixels(startIndex + 1);
  if (!validPixels(firstPixels) || !validPixels(secondPixels)) {
    throw new TypeError("Research frame reader returned invalid RGBA pixels or identity");
  }
  if (secondPixels.sourceFrameIndex !== firstPixels.sourceFrameIndex + 1 ||
      secondPixels.imageId === firstPixels.imageId) {
    throw new RangeError("Original frame mapping must be consecutive and identify distinct images");
  }
  const initialError = validateTrackPair({
    previous: firstPixels,
    next: secondPixels,
    seed: reviewedSeed,
  }, signal);
  if (initialError) throw new RangeError(`Invalid reviewed seed or initial frame pair: ${initialError}`);

  const seedKey = {...reviewedSeed.key};
  const algorithmVersion = method === "M0"
    ? "copy-open-loop-research-v2"
    : method === "M1"
      ? "lucas-kanade-open-loop-research-v2"
      : "lucas-kanade-fb-open-loop-research-v2";
  const predictions = [];
  let sourceDraft = reviewedSeed;
  let previousPixels = firstPixels;
  let previousPyramid = method === "M0" ? null : await buildFramePyramid(firstPixels, config, signal);
  const seenImageIds = new Set([firstPixels.imageId]);

  for (let frameIndex = startIndex + 1; frameIndex < startIndex + frameCount; frameIndex++) {
    if (signal.aborted) throw abortError();
    const nextPixels = frameIndex === startIndex + 1 ? secondPixels : await getFramePixels(frameIndex);
    if (!validPixels(nextPixels) ||
        nextPixels.key.sequenceId !== seedKey.sequenceId ||
        nextPixels.key.frameIndex !== frameIndex ||
        nextPixels.sourceFrameIndex !== previousPixels.sourceFrameIndex + 1 ||
        seenImageIds.has(nextPixels.imageId) ||
        nextPixels.width !== firstPixels.width ||
        nextPixels.height !== firstPixels.height) {
      throw new RangeError(`Frame identity or dimensions differ at sequence index ${frameIndex}`);
    }
    seenImageIds.add(nextPixels.imageId);
    if (sourceDraft.key.frameIndex !== previousPixels.key.frameIndex ||
        !sameFrameKey(sourceDraft.key, previousPixels.key) ||
        nextPixels.key.frameIndex !== previousPixels.key.frameIndex + 1) {
      throw new RangeError(`Draft lineage is not adjacent at sequence index ${frameIndex}`);
    }

    const started = performance.now();
    let nextPyramid = null;
    if (method !== "M0") nextPyramid = await buildFramePyramid(nextPixels, config, signal);
    const diagnostics = [];
    const faces = [];
    for (const face of sourceDraft.faces) {
      const points = [];
      for (const point of face.points) {
        const result = method === "M0"
          ? point.position === null ? lost(point, "source-point-lost") : proposed(point, point.position)
          : await trackPoint(previousPyramid, nextPyramid, point, method, config, signal);
        points.push(result.point);
        diagnostics.push({
          faceId: face.faceId,
          semanticId: point.semanticId,
          reason: result.reason,
          ...result.diagnostic,
        });
      }
      faces.push({...face, points});
    }

    const frame = {
      ...sourceDraft,
      key: {...nextPixels.key},
      width: nextPixels.width,
      height: nextPixels.height,
      algorithm: algorithmVersion,
      faces,
    };
    const runtimeMs = performance.now() - started;
    predictions.push({
      frame,
      sourceDraftKey: {...sourceDraft.key},
      sourceFrameIndex: nextPixels.sourceFrameIndex ?? null,
      imageId: nextPixels.imageId ?? null,
      runtimeMs,
      diagnostics,
    });

    sourceDraft = frame;
    previousPixels = nextPixels;
    previousPyramid = nextPyramid;
  }

  return {
    method,
    algorithmVersion,
    lineage: {reviewedSeedKey: seedKey},
    reviewedSeed: structuredClone(reviewedSeed),
    predictions,
  };
}
