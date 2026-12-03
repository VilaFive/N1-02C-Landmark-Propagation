import type {FrameKey, LandmarkFrame, Visibility} from "../contracts/types.js";
import type {TrackPairInput} from "../contracts/tracking.js";

const VISIBILITIES = new Set<Visibility>(["visible", "occluded", "outside", "unknown"]);

function validKey(key: FrameKey | null | undefined): key is FrameKey {
  return key !== null && key !== undefined &&
    typeof key.sequenceId === "string" && key.sequenceId.length > 0 &&
    Number.isSafeInteger(key.frameIndex) && key.frameIndex >= 0 &&
    typeof key.revision === "string" && key.revision.length > 0;
}

function sameKey(a: FrameKey, b: FrameKey): boolean {
  return a.sequenceId === b.sequenceId && a.frameIndex === b.frameIndex && a.revision === b.revision;
}

function validFrame(frame: TrackPairInput["previous"] | null | undefined): boolean {
  if (!frame || !validKey(frame.key) ||
      !Number.isSafeInteger(frame.width) || frame.width <= 0 ||
      !Number.isSafeInteger(frame.height) || frame.height <= 0 ||
      !(frame.rgba instanceof Uint8ClampedArray)) {
    return false;
  }
  const bytes = frame.width * frame.height * 4;
  return Number.isSafeInteger(bytes) && frame.rgba.length === bytes;
}

function validSeed(seed: LandmarkFrame | null | undefined): string | null {
  if (!seed || !validKey(seed.key) || seed.profile !== "vf50" ||
      !["mock", "offline", "live"].includes(seed.source) ||
      !Number.isSafeInteger(seed.width) || seed.width <= 0 ||
      !Number.isSafeInteger(seed.height) || seed.height <= 0 ||
      !Array.isArray(seed.faces) || seed.faces.length === 0) {
    return "Invalid VF50 seed frame";
  }
  const faceIds = new Set<string>();
  for (const face of seed.faces) {
    if (!face || typeof face.faceId !== "string" || face.faceId.length === 0 ||
        faceIds.has(face.faceId) || !Array.isArray(face.points)) {
      return "Invalid or duplicate face ID";
    }
    faceIds.add(face.faceId);
    const pointIds = new Set<number>();
    for (const point of face.points) {
      if (!point || !Number.isInteger(point.semanticId) || point.semanticId < 0 || point.semanticId > 49 ||
          pointIds.has(point.semanticId) || !VISIBILITIES.has(point.visibility) ||
          (point.state !== "seed" && point.state !== "corrected")) {
        return "Invalid, duplicate or unreviewed landmark";
      }
      pointIds.add(point.semanticId);
      if (point.position === null) {
        if (point.visibility === "visible" || point.visibility === "occluded") {
          return "Visible or occluded seed landmark is missing its position";
        }
      } else if (!point.position || !Number.isFinite(point.position.x) || !Number.isFinite(point.position.y) ||
          point.position.x < 0 || point.position.x >= seed.width ||
          point.position.y < 0 || point.position.y >= seed.height ||
          point.visibility === "outside") {
        return "Invalid seed landmark coordinate";
      }
    }
  }
  return null;
}

export function validateTrackPair(
  input: TrackPairInput | null | undefined,
  signal: AbortSignal | null | undefined,
): string | null {
  if (!input || !validFrame(input.previous) || !validFrame(input.next)) {
    return "Invalid frame pixels or RGBA buffer length";
  }
  if (!signal || typeof signal.aborted !== "boolean") {
    return "Invalid AbortSignal";
  }
  const seedError = validSeed(input.seed);
  if (seedError) return seedError;

  const {previous, next, seed} = input;
  if (!validKey(previous.key) || !validKey(next.key) || !validKey(seed.key) ||
      !sameKey(previous.key, seed.key) ||
      previous.key.sequenceId !== next.key.sequenceId ||
      next.key.frameIndex !== previous.key.frameIndex + 1) {
    return "Frame identity, sequence or order differs";
  }
  if (previous.width !== next.width || previous.height !== next.height ||
      seed.width !== previous.width || seed.height !== previous.height) {
    return "Frame and seed dimensions differ";
  }
  return null;
}

export function validateStepReference(seed: LandmarkFrame | null | undefined): string | null {
  if (!seed || !validKey(seed.key) || seed.profile !== "vf50" ||
      !["mock", "offline", "live"].includes(seed.source) ||
      !Number.isSafeInteger(seed.width) || seed.width <= 0 ||
      !Number.isSafeInteger(seed.height) || seed.height <= 0 ||
      !Array.isArray(seed.faces) || seed.faces.length === 0) {
    return "Invalid VF50 step reference";
  }
  const faceIds = new Set<string>();
  for (const face of seed.faces) {
    if (!face || typeof face.faceId !== "string" || face.faceId.length === 0 ||
        faceIds.has(face.faceId) || !Array.isArray(face.points)) {
      return "Invalid or duplicate face ID";
    }
    faceIds.add(face.faceId);
    const pointIds = new Set<number>();
    for (const point of face.points) {
      if (!point || !Number.isInteger(point.semanticId) || point.semanticId < 0 || point.semanticId > 49 ||
          pointIds.has(point.semanticId) || !VISIBILITIES.has(point.visibility) ||
          !["seed", "corrected", "proposed", "lost"].includes(point.state)) {
        return "Invalid landmark identity or step state";
      }
      pointIds.add(point.semanticId);
      if (point.position === null) {
        if (point.visibility === "visible" || point.visibility === "occluded") {
          return "Visible or occluded step landmark is missing its position";
        }
        if (point.state !== "lost") {
          return "Null step landmark must be lost";
        }
      } else if (!point.position || !Number.isFinite(point.position.x) || !Number.isFinite(point.position.y) ||
          point.visibility === "outside") {
        return "Invalid step landmark coordinate";
      }
    }
  }
  return null;
}

export function validateStepPair(
  input: TrackPairInput | null | undefined,
  signal: AbortSignal | null | undefined,
): string | null {
  if (!input || !validFrame(input.previous) || !validFrame(input.next)) {
    return "Invalid frame pixels or RGBA buffer length";
  }
  if (!signal || typeof signal.aborted !== "boolean") {
    return "Invalid AbortSignal";
  }
  const seedError = validateStepReference(input.seed);
  if (seedError) return seedError;
  const {previous, next, seed} = input;
  if (!validKey(previous.key) || !validKey(next.key) || !validKey(seed.key) ||
      !sameKey(previous.key, seed.key) ||
      previous.key.sequenceId !== next.key.sequenceId ||
      next.key.frameIndex !== previous.key.frameIndex + 1) {
    return "Frame identity, sequence or order differs";
  }
  if (previous.width !== next.width || previous.height !== next.height ||
      seed.width !== previous.width || seed.height !== previous.height) {
    return "Frame and seed dimensions differ";
  }
  return null;
}
