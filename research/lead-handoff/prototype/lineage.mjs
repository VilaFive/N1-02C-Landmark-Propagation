// PROTOTYPE of the proposed shared contract for multi-frame propagation with draft lineage.
// Not production code. Wraps the UNCHANGED VF-046 PairwiseTracker to show the contract works;
// the one shim (toTrackerReference) is exactly what the proposed contract change removes.
//
// Contract (proposed for packages/qc-core/src/contracts/lineage.ts, needs Lead approval):
//
//   HumanSeed  = { sequenceId, originalFrame, cvatFrame, contentHash, guideline:"VF50-BP1",
//                  reviewStatus:"reviewed", frame: LandmarkFrame /* states seed|corrected only */ }
//   DraftPoint = { semanticId, position: XY|null, visibility:"unknown", state:"proposed"|"lost",
//                  seedVisibility: Visibility, lostAt: number|null, reason: string|null }
//   DraftFrame = { sequenceId, originalFrame, cvatFrame, method, algorithm, configHash,
//                  humanSeed:{originalFrame, contentHash}, parentOriginalFrame, hops, generation,
//                  faces:[{faceId, points: DraftPoint[]}] }
//   Invariants: (1) a DraftFrame is never a HumanSeed; (2) hops = originalFrame - seed.originalFrame
//   (stride 1); (3) lost is absorbing in open-loop; (4) seed Outside stays null and is NOT a loss;
//   (5) a draft is valid only while humanSeed.contentHash equals the session's current seed hash.
import {createHash} from "node:crypto";

export const STEP_OK = "ok";

/** Content hash of reviewed annotations, independent of session/revision counters (fixes C2/I3). */
export function contentHash(frame) {
  const pts = frame.faces.flatMap(f => f.points.map(p => [f.faceId, p.semanticId,
    p.position ? Math.round(p.position.x * 1000) : null, p.position ? Math.round(p.position.y * 1000) : null, p.visibility]))
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || a[1] - b[1]);
  return createHash("sha256").update(JSON.stringify([frame.width, frame.height, pts])).digest("hex").slice(0, 16);
}

export function makeHumanSeed(frame, {originalFrame, cvatFrame}) {
  if (frame.faces.some(f => f.points.some(p => p.state !== "seed" && p.state !== "corrected"))) throw new Error("HumanSeed requires reviewed states");
  return Object.freeze({sequenceId: frame.key.sequenceId, originalFrame, cvatFrame, contentHash: contentHash(frame),
    guideline: "VF50-BP1", reviewStatus: "reviewed", frame: structuredClone(frame)});
}

function draftFromSeed(seed) {
  return {faces: seed.frame.faces.map(f => ({faceId: f.faceId, points: f.points.map(p => ({semanticId: p.semanticId,
    position: p.visibility === "outside" ? null : p.position && {...p.position}, visibility: "unknown",
    state: p.visibility === "outside" ? "lost" : "proposed", seedVisibility: p.visibility,
    lostAt: null, reason: p.visibility === "outside" ? "seed-outside" : null}))}))};
}

// SHIM — the only workaround: VF-046 validateTrackPair accepts state seed|corrected only.
// Proposed contract: TrackPairInput.reference (seed|corrected|proposed) + TrackPairInput.humanSeedKey.
// The shim never leaves this module and is never shown/applied as reviewed.
function toTrackerReference(draft, key, width, height) {
  return {key, source: "offline", profile: "vf50", width, height, algorithm: "draft-reference",
    faces: draft.faces.map(f => ({faceId: f.faceId, points: f.points
      .filter(p => p.position !== null)
      .map(p => {
        const inside = p.position.x >= 0 && p.position.x < width && p.position.y >= 0 && p.position.y < height;
        return inside ? {semanticId: p.semanticId, position: p.position, visibility: "unknown", state: "seed"} : null;
      }).filter(Boolean)}))};
}

/**
 * Open-loop propagation over consecutive frames. readFrame(i) -> {originalFrame, cvatFrame, width, height, rgba}.
 * Holds at most two RGBA buffers. Yields DraftFrames; aborts promptly through signal.
 */
export async function* propagate({seed, tracker, method, configHash, frames, readFrame, signal, generation = 1}) {
  if (!seed || seed.reviewStatus !== "reviewed") throw new Error("Propagation requires a reviewed HumanSeed");
  let prev = await readFrame(0);
  if (prev.originalFrame !== seed.originalFrame) throw new Error("First frame is not the seed frame");
  if (prev.width !== seed.frame.width || prev.height !== seed.frame.height) throw new Error("Seed/frame dimensions differ");
  let draft = draftFromSeed(seed), parent = seed.originalFrame;
  for (let i = 1; i < frames; i++) {
    if (signal.aborted) throw new DOMException("Propagation aborted", "AbortError");
    const next = await readFrame(i);
    if (next.originalFrame !== prev.originalFrame + 1) throw new Error(`Gap ${prev.originalFrame}->${next.originalFrame}: stop, do not skip`);
    if (next.width !== prev.width || next.height !== prev.height) throw new Error("Dimension change inside sequence");
    const keyPrev = {sequenceId: seed.sequenceId, frameIndex: i - 1, revision: seed.contentHash};
    const keyNext = {sequenceId: seed.sequenceId, frameIndex: i, revision: seed.contentHash};
    const reference = toTrackerReference(draft, keyPrev, prev.width, prev.height);
    const tracked = new Map();
    let stepReason = null;
    if (reference.faces.every(f => f.points.length === 0)) stepReason = "all-points-lost";
    else {
      const r = await tracker.track({previous: {key: keyPrev, width: prev.width, height: prev.height, rgba: prev.rgba},
        next: {key: keyNext, width: next.width, height: next.height, rgba: next.rgba}, seed: reference}, signal);
      if (signal.aborted) throw new DOMException("Propagation aborted", "AbortError");
      if (r.status !== "available") stepReason = r.reason; // whole-step failure -> every live point lost here
      else for (const f of r.frame.faces) for (const p of f.points) tracked.set(`${f.faceId}:${p.semanticId}`, p);
    }
    draft = {faces: draft.faces.map(f => ({faceId: f.faceId, points: f.points.map(p => {
      if (p.state === "lost") return p; // absorbing; seed-outside stays as-is
      const t = tracked.get(`${f.faceId}:${p.semanticId}`);
      if (t && t.position && t.state === "proposed") return {...p, position: {...t.position}};
      const reason = stepReason ?? (p.position && (p.position.x >= prev.width || p.position.y >= prev.height) ? "edge" : "tracker-lost");
      return {...p, position: null, state: "lost", lostAt: next.originalFrame, reason};
    })}))};
    yield Object.freeze({sequenceId: seed.sequenceId, originalFrame: next.originalFrame, cvatFrame: next.cvatFrame, method,
      algorithm: tracker.algorithm, configHash, humanSeed: {originalFrame: seed.originalFrame, contentHash: seed.contentHash},
      parentOriginalFrame: parent, hops: next.originalFrame - seed.originalFrame, generation, faces: structuredClone(draft.faces)});
    parent = next.originalFrame; prev = next;
  }
}

/**
 * Draft store for display (fixes C2): keyed by (sequenceId, cvatFrame), validated by seed CONTENT hash,
 * not by the adapter's per-visit revision. Rules:
 *   show(frame) iff draft exists && draft.humanSeed.contentHash === currentSeedHash
 *              && frame has no native skeletons (human labels always win) && generation is current.
 *   onSeedFrameEdited(newHash) -> drop all drafts (or recompute after explicit reseed).
 *   onFrameEdited(k) for k > seed -> hide drafts with cvatFrame > k until the user confirms k as a new seed.
 */
export class DraftStore {
  #drafts = new Map(); #seedHash = null; #generation = 0; #hiddenAfter = Infinity;
  begin(seed) { this.#drafts.clear(); this.#seedHash = seed.contentHash; this.#generation++; this.#hiddenAfter = Infinity; return this.#generation; }
  put(d) { if (d.generation === this.#generation && d.humanSeed.contentHash === this.#seedHash) this.#drafts.set(`${d.sequenceId}:${d.cvatFrame}`, d); }
  onSeedFrameObserved(hash) { if (hash !== this.#seedHash) { this.#drafts.clear(); this.#seedHash = null; } }
  onFrameEdited(cvatFrame) { this.#hiddenAfter = Math.min(this.#hiddenAfter, cvatFrame); }
  show(sequenceId, cvatFrame, nativeSkeletonCount) {
    if (nativeSkeletonCount > 0 || cvatFrame > this.#hiddenAfter) return null;
    const d = this.#drafts.get(`${sequenceId}:${cvatFrame}`);
    return d && d.generation === this.#generation && d.humanSeed.contentHash === this.#seedHash ? d : null;
  }
  get size() { return this.#drafts.size; }
}

/** Strict normalized research JSON (CONTRACTS / backend Obj, extra=forbid): 50 ordered points; lost -> null/unknown. */
export function toNormalized(d, {imageId, width, height, faceId = "driver"}) {
  const face = d.faces.find(f => f.faceId === faceId) ?? d.faces[0];
  const byId = new Map(face.points.map(p => [p.semanticId, p]));
  return {schema: "vf50", sequence_id: d.sequenceId, frame_index: d.originalFrame, image_id: imageId, object_id: faceId, width, height,
    points: Array.from({length: 50}, (_, i) => {
      const p = byId.get(i);
      return p && p.position ? {x: p.position.x, y: p.position.y, visibility: "unknown"} : {x: null, y: null, visibility: "unknown"};
    })};
}

/** Sidecar lineage record (kept next to the strict prediction file; never mixed into gold). */
export function lineageRecord(d) {
  const lost = d.faces.flatMap(f => f.points.filter(p => p.state === "lost").map(p => ({id: p.semanticId, lostAt: p.lostAt, reason: p.reason})));
  return {sequence_id: d.sequenceId, frame_index: d.originalFrame, cvat_frame: d.cvatFrame, method: d.method, algorithm: d.algorithm,
    config_hash: d.configHash, seed_original_frame: d.humanSeed.originalFrame, seed_content_hash: d.humanSeed.contentHash,
    parent_frame: d.parentOriginalFrame, hops: d.hops, generation: d.generation, lost};
}
