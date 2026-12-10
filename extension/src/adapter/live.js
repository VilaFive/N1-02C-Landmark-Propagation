import { validateTaxonomy } from "./vf50.js";
function requireValue(ok, message) { if (!ok)
    throw new Error(message); }
function freeze(value) {
    if (value && typeof value === "object") {
        for (const item of Object.values(value))
            freeze(item);
        Object.freeze(value);
    }
    return value;
}
/** In-memory read-only adapter. No fetch, mutation, persistence, or automatic review. */
export class CvatReadOnlyAdapter {
    mode = "live";
    state = { status: "unavailable", reason: "Chưa kết nối CVAT được phép" };
    metadata = null;
    listeners = new Set();
    disposed = false;
    signature = "";
    // Revisions identify annotation content per frame, not visits or native client IDs.
    revisions = new Map();
    permission;
    constructor(permission) { this.permission = freeze(structuredClone(permission)); }
    getState() { return this.state; }
    getMetadata() { return this.metadata; }
    setViewport(viewport) {
        if (this.disposed || this.state.status !== "ready")
            return;
        if (viewport && (!Object.values(viewport).every(Number.isFinite) || Math.abs(viewport.a * viewport.d - viewport.b * viewport.c) < 1e-12))
            viewport = null;
        if (JSON.stringify(this.state.viewport) === JSON.stringify(viewport))
            return;
        this.publish({ ...this.state, viewport: viewport ? { ...viewport } : null }, this.metadata);
    }
    /** Display-only projection. Never replaces native annotations or relaxes UI key guards. Native wins per
     * semantic ID: a proposal may only cover IDs with no native point on this frame. stale = shown for reference only. */
    setProposals(frame, stale = false) {
        if (this.disposed || this.state.status !== "ready")
            return;
        const current = this.state.frame, native = new Set(current.faces.flatMap(f => f.points.map(p => p.semanticId)));
        const valid = frame && frame.key.sequenceId === current.key.sequenceId && frame.key.frameIndex === current.key.frameIndex && frame.key.revision === current.key.revision &&
            frame.width === current.width && frame.height === current.height && frame.faces.every(f => f.points.every(p => ["proposed", "review", "lost"].includes(p.state) && !native.has(p.semanticId))) && frame.faces.some(f => f.points.length > 0);
        const proposals = valid ? structuredClone(frame) : undefined, flag = !!proposals && stale;
        if (JSON.stringify(this.state.proposals) === JSON.stringify(proposals) && !!this.state.proposalsStale === flag)
            return;
        const { proposals: previous, proposalsStale: wasStale, ...state } = this.state;
        this.publish(proposals ? { ...state, proposals, ...(flag ? { proposalsStale: true } : {}) } : state, this.metadata);
    }
    subscribe(listener) {
        if (this.disposed)
            throw new Error("Adapter disposed");
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }
    publish(state, metadata) {
        this.state = freeze(state);
        this.metadata = metadata && freeze(metadata);
        for (const listener of [...this.listeners]) {
            // A consumer cannot break CVAT's native dispatch loop.
            try {
                listener(this.state);
            }
            catch { /* isolate consumer */ }
        }
    }
    unavailable(reason) {
        if (this.disposed)
            return;
        const signature = `blocked:${reason}`;
        if (signature === this.signature)
            return;
        this.signature = signature;
        this.publish({ status: "unavailable", reason }, null);
    }
    update(origin, input) {
        if (this.disposed)
            return;
        try {
            requireValue(origin === this.permission.origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin), "CVAT origin chưa được phép");
            requireValue(input.version === this.permission.version, "Phiên bản CVAT chưa hỗ trợ");
            const policy = this.permission.jobs[input.jobId];
            requireValue(policy, "Job chưa được phép (gold không được đọc)");
            requireValue(!input.loading && input.annotationsReady, "Đang chuyển job/frame hoặc nạp annotation");
            requireValue(!input.filtersActive, "Bỏ bộ lọc CVAT để đọc đầy đủ skeleton");
            requireValue(!input.deleted, "Frame đã bị xóa trong CVAT");
            requireValue(Number.isSafeInteger(input.taskId) && input.taskId > 0, "Thiếu task ID");
            requireValue(Number.isSafeInteger(input.width) && input.width > 0 && Number.isSafeInteger(input.height) && input.height > 0, "Thiếu kích thước ảnh gốc");
            const numbers = input.frameNumbers;
            requireValue(numbers.length > 0 && numbers.every((n, i) => Number.isSafeInteger(n) && n >= input.startFrame && n <= input.stopFrame && (!i || n > numbers[i - 1])), "Frame order/range không hợp lệ");
            const frameIndex = numbers.indexOf(input.frame);
            requireValue((input.deletedFrames ?? []).every(n => Number.isSafeInteger(n) && n >= 0), "Danh sách frame xóa không hợp lệ");
            requireValue(frameIndex >= 0 && Number.isSafeInteger(policy.originalFrames[input.frame]), "Thiếu mapping frame gốc");
            requireValue(numbers.every(n => Number.isSafeInteger(policy.originalFrames[n])), "Mapping chuỗi không đầy đủ");
            requireValue(numbers.every((n, i) => !i || policy.originalFrames[n] > policy.originalFrames[numbers[i - 1]]), "Thứ tự frame gốc không hợp lệ");
            const taxonomy = validateTaxonomy(input.labels);
            const faces = new Map();
            const instanceIds = new Set();
            for (const native of input.skeletons) {
                requireValue(native.shapeType === "skeleton" && ["shape", "track"].includes(native.objectType) && native.frame === input.frame, "Annotation không đúng frame/loại");
                requireValue(Number.isSafeInteger(native.clientId) && !instanceIds.has(native.clientId), "Runtime skeleton ID thiếu/trùng");
                instanceIds.add(native.clientId);
                const binding = taxonomy.find(t => t.labelId === native.labelId);
                requireValue(binding, "Skeleton label không thuộc taxonomy");
                const faceId = native.groupId > 0 ? policy.groupFaces?.[native.groupId] : policy.ungroupedDriverId;
                requireValue(faceId, "Cần xác nhận driver/group identity");
                requireValue(native.elements.length === binding.points.length, "Skeleton thiếu hoặc thừa point");
                const points = faces.get(faceId) ?? [];
                for (const bound of binding.points) {
                    const matches = native.elements.filter(e => e.labelId === bound.labelId);
                    requireValue(matches.length === 1 && !points.some(p => p.semanticId === bound.semanticId), "Point runtime/semantic ID thiếu hoặc trùng; cần group face");
                    const p = matches[0];
                    requireValue(Number.isSafeInteger(p.clientId) && !instanceIds.has(p.clientId), "Runtime point ID thiếu/trùng");
                    instanceIds.add(p.clientId);
                    requireValue(typeof native.outside === "boolean" && typeof p.outside === "boolean" && typeof p.occluded === "boolean", "Thiếu native visibility");
                    const outside = native.outside || p.outside;
                    requireValue(outside || (p.points.length === 2 && p.points.every(Number.isFinite) && p.points[0] >= 0 && p.points[0] < input.width && p.points[1] >= 0 && p.points[1] < input.height), "Tọa độ point không hợp lệ; cần QC, không tự sửa biên ảnh");
                    points.push({ semanticId: bound.semanticId, position: outside ? null : { x: p.points[0], y: p.points[1] },
                        visibility: outside ? "outside" : p.occluded ? "occluded" : "visible", state: "review" });
                }
                faces.set(faceId, points);
            }
            // Native instances copied before freezing; never freeze or modify CVAT objects.
            const owned = structuredClone(input);
            const signature = JSON.stringify(owned);
            if (signature === this.signature)
                return;
            this.signature = signature;
            const metadata = { jobId: input.jobId, taskId: input.taskId, cvatVersion: input.version,
                currentCvatFrame: input.frame, originalFrame: policy.originalFrames[input.frame], filename: input.filename,
                frameNumbers: owned.frameNumbers, taxonomy, skeletons: owned.skeletons, deletedCvatFrames: owned.deletedFrames ?? [] };
            const faceList = [...faces].sort(([a], [b]) => a.localeCompare(b)).map(([faceId, points]) => ({ faceId, points: points.sort((a, b) => a.semanticId - b.semanticId) }));
            const frameId = JSON.stringify([input.jobId, input.taskId, input.frame]);
            const content = JSON.stringify([policy.sequenceId, metadata.originalFrame, input.filename, input.width, input.height, owned.frameNumbers,
                [...(owned.deletedFrames ?? [])].sort((a, b) => a - b), taxonomy, faceList]);
            let entry = this.revisions.get(frameId);
            if (!entry || entry.content !== content) {
                entry = { content, revision: crypto.randomUUID() };
                this.revisions.set(frameId, entry);
            }
            this.publish({ status: "ready", frame: { key: { sequenceId: policy.sequenceId, frameIndex, revision: entry.revision },
                    source: "live", profile: "vf50", width: input.width, height: input.height, algorithm: "native-unreviewed", faces: faceList }, viewport: null }, metadata);
        }
        catch (error) {
            this.unavailable(error instanceof Error ? error.message : "CVAT snapshot không hợp lệ");
        }
    }
    dispose() {
        if (this.disposed)
            return;
        this.unavailable("Adapter disposed");
        this.listeners.clear();
        this.revisions.clear();
        this.disposed = true;
    }
}
