export const GRANT_KEY = "vfLocalPermissionV1";
export const LOCAL_ORIGINS = ["http://localhost:8080", "http://127.0.0.1:8080"];
const record = (x) => !!x && typeof x === "object" && !Array.isArray(x);
function check(x) { if (!x)
    throw new Error("Tệp cấp quyền local không hợp lệ"); }
function keys(x, allowed) { check(Object.keys(x).every(k => allowed.includes(k))); }
const name = (x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(x);
const index = (k) => /^(0|[1-9]\d*)$/.test(k) && Number.isSafeInteger(Number(k));
/** Only identifiers/mapping, never credentials, annotations, pixels or arbitrary URLs. */
export function parsePermission(value) {
    check(record(value));
    keys(value, ["origin", "version", "jobs"]);
    check(LOCAL_ORIGINS.some(o => o === value.origin) && value.version === "2.83.0" && record(value.jobs));
    const jobs = {};
    const entries = Object.entries(value.jobs);
    check(entries.length <= 200);
    for (const [id, job] of entries) {
        check(index(id) && Number(id) > 0 && record(job));
        keys(job, ["sequenceId", "ungroupedDriverId", "groupFaces", "originalFrames", "readPixels", "seedMode"]);
        check(job.seedMode === undefined || job.seedMode === "self" || job.seedMode === "independent");
        check(job.seedMode !== "self" || job.readPixels === true);
        check(job.readPixels === undefined || typeof job.readPixels === "boolean");
        check(name(job.sequenceId));
        check(job.ungroupedDriverId === undefined || name(job.ungroupedDriverId));
        const groupFaces = {};
        if (job.groupFaces !== undefined) {
            check(record(job.groupFaces));
            for (const [g, f] of Object.entries(job.groupFaces)) {
                check(index(g) && Number(g) > 0 && name(f));
                groupFaces[Number(g)] = f;
            }
        }
        check(job.ungroupedDriverId !== undefined || Object.keys(groupFaces).length > 0);
        check(record(job.originalFrames));
        const frames = Object.entries(job.originalFrames);
        check(frames.length > 0 && frames.length <= 100000);
        const originalFrames = {};
        let previous = -1;
        for (const [cv, original] of frames.sort(([a], [b]) => Number(a) - Number(b))) {
            check(index(cv) && Number.isSafeInteger(original) && Number(original) >= 0 && Number(original) > previous);
            originalFrames[Number(cv)] = Number(original);
            previous = Number(original);
        }
        jobs[Number(id)] = { sequenceId: job.sequenceId, originalFrames, ...(job.ungroupedDriverId ? { ungroupedDriverId: job.ungroupedDriverId } : {}), ...(Object.keys(groupFaces).length ? { groupFaces } : {}), ...(job.readPixels !== undefined ? { readPixels: job.readPixels } : {}), ...(job.seedMode !== undefined ? { seedMode: job.seedMode } : {}) };
    }
    return { origin: value.origin, version: "2.83.0", jobs };
}
export function noPermission(origin) { return { origin, version: "2.83.0", jobs: {} }; }
