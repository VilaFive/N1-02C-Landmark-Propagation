import { assertHumanSeedFrame, contentHash, createHumanSeed } from "./lineage.js";
import { LOCAL_ORIGINS } from "./permission.js";
export const APPROVAL_KEY = "vfSeedApprovalsV1";
const record = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const digest = (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
const integer = (x, min = 0) => Number.isSafeInteger(x) && Number(x) >= min;
const check = (x) => { if (!x)
    throw Error("Gói seed reviewed không hợp lệ hoặc thiếu quyết định độc lập"); };
async function hash(raw) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", raw))].map(x => x.toString(16).padStart(2, "0")).join(""); }
/** Only hashes and review evidence cross storage/MAIN-world; never landmark coordinates or gold. */
export function parseApprovals(value) {
    check(record(value));
    const v = value;
    check(LOCAL_ORIGINS.some(o => o === v.origin) && Array.isArray(v.entries) && v.entries.length <= 200);
    const entries = [], seen = new Set();
    for (const item of v.entries) {
        check(record(item));
        const e = item;
        check(Object.keys(e).sort().join() === ['jobId', 'taskId', 'cvatFrame', 'originalFrame', 'sequenceId', 'width', 'height', 'contentHash', 'approvedBy', 'approvedAtMs', 'decisionHash', 'manifestHash', 'normalizedHash'].sort().join());
        check(integer(e.jobId, 1) && integer(e.taskId, 1) && integer(e.cvatFrame) && integer(e.originalFrame) && integer(e.width, 1) && integer(e.height, 1));
        check(typeof e.sequenceId === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(e.sequenceId) && /^reviewer:[a-f0-9]{64}$/.test(e.approvedBy));
        check([e.contentHash, e.decisionHash, e.manifestHash, e.normalizedHash].every(digest) && Number.isFinite(e.approvedAtMs) && e.approvedAtMs >= 0);
        const key = `${e.jobId}:${e.cvatFrame}`;
        check(!seen.has(key));
        seen.add(key);
        entries.push(structuredClone(e));
    }
    return { origin: v.origin, entries };
}
/** Local, explicit import of a reviewed handoff; not a claim of a signed reviewer identity. */
export async function importReviewedSeed(manifestBytes, normalizedBytes, permission) {
    const m = JSON.parse(new TextDecoder().decode(manifestBytes)), rows = JSON.parse(new TextDecoder().decode(normalizedBytes));
    check(record(m) && m.guideline === "VF50-BP1" && m.review_status === "reviewed" && m.seed_approved === true && m.checked_twice === true);
    check(typeof m.reviewer === "string" && m.reviewer.trim() && typeof m.annotator === "string" && m.annotator.trim() && m.reviewer !== m.annotator);
    check(digest(m.review_decision_sha256) && digest(m.native_annotation_sha256) && digest(m.normalized_sha256));
    check(m.normalized_sha256 === await hash(normalizedBytes));
    const grant = permission.jobs[m.job_id];
    check(grant?.readPixels === true && grant.sequenceId === m.adapter_sequence_id && grant.originalFrames[m.cvat_frame_index] === m.original_frame);
    check(Array.isArray(rows) && rows.length === 1);
    const r = rows[0];
    check(r.schema === "vf50" && r.sequence_id === m.sequence_id && r.frame_index === m.tracking_frame_index && r.image_id === m.filename && r.width === m.width && r.height === m.height && Array.isArray(r.points) && r.points.length === 50);
    const frame = { key: { sequenceId: m.adapter_sequence_id, frameIndex: r.frame_index, revision: "review-import" }, source: "live", profile: "vf50", width: r.width, height: r.height, algorithm: "reviewed-human",
        faces: [{ faceId: r.object_id, points: r.points.map((p, semanticId) => {
                    check(p && (p.x === null) === (p.y === null));
                    return { semanticId, position: p.x === null ? null : { x: p.x, y: p.y }, visibility: p.visibility, state: "seed" };
                }) }] };
    const driver = grant.ungroupedDriverId === r.object_id || Object.values(grant.groupFaces ?? {}).includes(r.object_id);
    check(driver);
    assertHumanSeedFrame(frame);
    const entry = { jobId: m.job_id, taskId: m.task_id, cvatFrame: m.cvat_frame_index, originalFrame: m.original_frame, sequenceId: frame.key.sequenceId, width: frame.width, height: frame.height,
        contentHash: await contentHash(frame), approvedBy: "reviewer:" + await hash(new TextEncoder().encode(m.reviewer)), approvedAtMs: Date.parse(m.reviewed_at), decisionHash: m.review_decision_sha256, manifestHash: await hash(manifestBytes), normalizedHash: m.normalized_sha256 };
    return parseApprovals({ origin: permission.origin, entries: [entry] }).entries[0];
}
/** Seed namespaces. "reviewer:" = independent review evidence (imported package / native receipt).
 * "self:" = the annotator's own confirmation. A self seed is NEVER independent evidence. */
export const SELF_PREFIX = "self:", REVIEWER_PREFIX = "reviewer:";
export const isSelfSeed = (seed) => seed.approvedBy.startsWith(SELF_PREFIX);
export class LocalApprovalProvider {
    config;
    constructor(config) { this.config = parseApprovals(config); }
    async resolve(frame, meta) {
        const e = this.config.entries.find(e => e.jobId === meta.jobId && e.taskId === meta.taskId && e.cvatFrame === meta.currentCvatFrame && e.originalFrame === meta.originalFrame && e.sequenceId === frame.key.sequenceId && e.width === frame.width && e.height === frame.height);
        if (!e || e.contentHash !== await contentHash(frame))
            return null;
        const approved = { ...structuredClone(frame), faces: frame.faces.map(face => ({ ...face, points: face.points.map(point => ({ ...point, state: "seed" })) })) };
        return createHumanSeed(approved, { confirmed: true, approvedBy: e.approvedBy, approvedAtMs: e.approvedAtMs, originalFrame: e.originalFrame, cvatFrame: e.cvatFrame });
    }
}
