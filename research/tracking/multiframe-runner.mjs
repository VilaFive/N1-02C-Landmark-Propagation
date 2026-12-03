import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {createHumanSeed, contentHash, assertHumanSeedFrame, propagate} from "../../dist/extension/src/integration/lineage.js";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";
import {validateStepInput, validateStepOutput} from "../../dist/packages/qc-core/src/tracking/validation.js";

const SHA256 = /^[0-9a-f]{64}$/i;

export function hashRgba(rgba) {
  if (!(rgba instanceof Uint8ClampedArray)) throw new TypeError("RGBA buffer is required for hashing");
  return createHash("sha256")
    .update(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength))
    .digest("hex");
}

function validPixels(frame) {
  return frame && frame.key && typeof frame.key.sequenceId === "string" &&
    Number.isSafeInteger(frame.key.frameIndex) && frame.key.frameIndex >= 0 &&
    typeof frame.key.revision === "string" && frame.key.revision.length > 0 &&
    Number.isSafeInteger(frame.sourceFrameIndex) && frame.sourceFrameIndex >= 0 &&
    typeof frame.imageId === "string" && frame.imageId.length > 0 &&
    Number.isSafeInteger(frame.width) && frame.width > 0 &&
    Number.isSafeInteger(frame.height) && frame.height > 0 &&
    frame.rgba instanceof Uint8ClampedArray &&
    frame.rgba.length === frame.width * frame.height * 4 &&
    typeof frame.expectedRgbaSha256 === "string" && SHA256.test(frame.expectedRgbaSha256);
}

function createCopyStepTracker() {
  const algorithm = "copy-open-loop-research-v3";
  const configHash = createHash("sha256")
    .update(JSON.stringify({method: "M0", algorithm, options: {}}))
    .digest("hex");
  return {
    algorithm,
    configHash,
    async track(input, signal) {
      const invalid = validateStepInput(input, signal);
      if (invalid) return {status: "unavailable", reason: invalid};
      const reasons = {};
      const frame = {
        ...input.reference,
        key: {...input.next.key},
        width: input.next.width,
        height: input.next.height,
        algorithm,
        faces: input.reference.faces.map(face => ({
          ...face,
          points: face.points.map(point => {
            const key = `${face.faceId}:${point.semanticId}`;
            if (point.position === null) {
              reasons[key] = point.visibility === "outside" ? "seed-outside" : "tracker-lost";
              return {...point, position: null, visibility: "unknown", state: "lost"};
            }
            return {
              ...point,
              position: {x: point.position.x, y: point.position.y},
              visibility: "unknown",
              state: "proposed",
            };
          }),
        })),
      };
      const outputError = validateStepOutput(frame, input, algorithm, reasons);
      return outputError
        ? {status: "unavailable", reason: outputError}
        : {status: "available", frame, reasons};
    },
  };
}

function frameFromDraft(draft, seedFrame) {
  return {
    key: {
      sequenceId: draft.target.sequenceId,
      frameIndex: draft.target.cvatFrame,
      revision: seedFrame.key.revision,
    },
    source: seedFrame.source,
    profile: seedFrame.profile,
    width: seedFrame.width,
    height: seedFrame.height,
    algorithm: draft.algorithm,
    faces: draft.faces.map(face => ({
      faceId: face.faceId,
      points: face.points.map(point => ({
        semanticId: point.semanticId,
        position: point.position ? {x: point.position.x, y: point.position.y} : null,
        visibility: point.visibility,
        state: point.state,
      })),
    })),
  };
}

export async function makeSyntheticHumanSeed(frame, originalFrame) {
  return createHumanSeed(frame, {
    confirmed: true,
    approvedBy: "synthetic-fixture-review",
    approvedAtMs: 0,
    originalFrame,
    cvatFrame: frame.key.frameIndex,
  });
}

export async function runOpenLoopSequence({
  frameCount,
  getFramePixels,
  humanSeed,
  reviewStatus,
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
  if (reviewStatus !== "reviewed") {
    throw new Error("Research tracking requires a reviewed seed; pending_review is not usable");
  }
  if (!humanSeed || humanSeed.guideline !== "VF50-BP1" ||
      typeof humanSeed.approvedBy !== "string" || !humanSeed.approvedBy.trim() ||
      !Number.isFinite(humanSeed.approvedAtMs) || humanSeed.approvedAtMs < 0) {
    throw new TypeError("A confirmed VF50-BP1 HumanSeed is required");
  }
  assertHumanSeedFrame(humanSeed.frame);
  if (humanSeed.ref.sequenceId !== humanSeed.frame.key.sequenceId ||
      humanSeed.ref.cvatFrame !== humanSeed.frame.key.frameIndex ||
      !Number.isSafeInteger(humanSeed.ref.originalFrame) || humanSeed.ref.originalFrame < 0 ||
      !SHA256.test(humanSeed.ref.contentHash) ||
      humanSeed.ref.contentHash !== await contentHash(humanSeed.frame)) {
    throw new Error("HumanSeed identity or content hash mismatch");
  }
  if (signal.aborted) throw new Error("Research tracking cancelled");

  const startCvatFrame = humanSeed.ref.cvatFrame;
  const startOriginalFrame = humanSeed.ref.originalFrame;
  const expectedFrames = Array.from({length: frameCount}, (_, index) => ({
    cvatFrame: startCvatFrame + index,
    originalFrame: startOriginalFrame + index,
  }));
  const seenImageIds = new Set();
  const imageIds = new Map();
  const frameCache = new Map();
  let peakCachedRgbaBytes = 0;
  let sampledPeakArrayBuffers = process.memoryUsage().arrayBuffers;
  const runtimeByFrame = new Map();
  const seedFrame = humanSeed.frame;
  const getCheckedFrame = async (cvatFrame, readSignal) => {
    if (readSignal.aborted) throw new Error("Research tracking cancelled");
    const cached = frameCache.get(cvatFrame);
    if (cached) return cached;
    const index = cvatFrame - startCvatFrame;
    const mapping = expectedFrames[index];
    if (!mapping) throw new RangeError(`Frame is outside the declared sequence: ${cvatFrame}`);
    const frame = await getFramePixels(cvatFrame);
    sampledPeakArrayBuffers = Math.max(sampledPeakArrayBuffers, process.memoryUsage().arrayBuffers);
    if (!validPixels(frame)) {
      throw new TypeError(`Invalid RGBA pixels or SHA-256 metadata at CVAT frame ${cvatFrame}`);
    }
    const expectedKey = {
      ...seedFrame.key,
      frameIndex: cvatFrame,
    };
    if (frame.key.sequenceId !== expectedKey.sequenceId ||
        frame.key.frameIndex !== expectedKey.frameIndex ||
        frame.key.revision !== expectedKey.revision ||
        frame.sourceFrameIndex !== mapping.originalFrame) {
      throw new RangeError(`Frame identity, mapping or gap at CVAT frame ${cvatFrame}`);
    }
    if (seenImageIds.has(frame.imageId)) throw new RangeError(`Repeated source image at CVAT frame ${cvatFrame}`);
    if (hashRgba(frame.rgba) !== frame.expectedRgbaSha256.toLowerCase()) {
      throw new Error(`RGBA SHA-256 mismatch at CVAT frame ${cvatFrame}`);
    }
    if (cvatFrame === startCvatFrame &&
        (frame.width !== seedFrame.width || frame.height !== seedFrame.height)) {
      throw new RangeError("HumanSeed and first frame dimensions differ");
    }
    seenImageIds.add(frame.imageId);
    imageIds.set(cvatFrame, frame.imageId);
    const checked = {
      cvatFrame,
      originalFrame: frame.sourceFrameIndex,
      pixels: frame,
    };
    frameCache.set(cvatFrame, checked);
    while (frameCache.size > 1) {
      frameCache.delete(frameCache.keys().next().value);
    }
    peakCachedRgbaBytes = Math.max(
      peakCachedRgbaBytes,
      [...frameCache.values()].reduce((total, item) => total + item.pixels.rgba.byteLength, 0),
    );
    return checked;
  };

  const firstFrame = await getCheckedFrame(startCvatFrame, signal);
  if (firstFrame.originalFrame !== humanSeed.ref.originalFrame ||
      firstFrame.pixels.width !== seedFrame.width || firstFrame.pixels.height !== seedFrame.height) {
    throw new RangeError("HumanSeed and first-frame mapping/dimensions differ");
  }

  const tracker = method === "M0"
    ? createCopyStepTracker()
    : await createStepTracker(method.toLowerCase(), options);
  const measuredTracker = {
    algorithm: tracker.algorithm,
    configHash: tracker.configHash,
    async track(input, trackerSignal) {
      const started = performance.now();
      try {
        return await tracker.track(input, trackerSignal);
      } finally {
        runtimeByFrame.set(input.next.key.frameIndex, performance.now() - started);
        sampledPeakArrayBuffers = Math.max(sampledPeakArrayBuffers, process.memoryUsage().arrayBuffers);
      }
    },
  };
  const drafts = [];
  for await (const draft of propagate({
    seed: humanSeed,
    tracker: measuredTracker,
    method,
    generation: 1,
    frames: expectedFrames,
    readFrame: getCheckedFrame,
    signal,
    isCurrent: () => !signal.aborted,
  })) {
    drafts.push(draft);
  }

  const predictions = drafts.map(draft => ({
    frame: frameFromDraft(draft, seedFrame),
    originalPrediction: draft.originalPrediction,
    sourceDraftKey: {
      ...seedFrame.key,
      frameIndex: draft.target.cvatFrame - 1,
    },
    sourceFrameIndex: draft.parentOriginalFrame,
    imageId: imageIds.get(draft.target.cvatFrame),
    runtimeMs: runtimeByFrame.get(draft.target.cvatFrame) ?? null,
    diagnostics: draft.faces.flatMap(face => face.points
      .filter(point => point.reason !== null)
      .map(point => ({faceId: face.faceId, semanticId: point.semanticId, reason: point.reason}))),
    lineage: {
      humanSeed: draft.humanSeed,
      parentOriginalFrame: draft.parentOriginalFrame,
      hops: draft.hops,
      method: draft.method,
      algorithm: draft.algorithm,
      configHash: draft.configHash,
      generation: draft.generation,
    },
  }));

  return {
    method,
    algorithmVersion: tracker.algorithm,
    configHash: tracker.configHash,
    lineage: {humanSeed: structuredClone(humanSeed.ref)},
    reviewedSeed: structuredClone(seedFrame),
    peakCachedRgbaBytes,
    sampledPeakArrayBuffers,
    predictions,
  };
}
