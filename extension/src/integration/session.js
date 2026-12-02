import { sameFrameKey } from "../adapter/pixels.js";
function owned(value) {
    const copy = structuredClone(value);
    function freeze(x) { if (x && typeof x === "object") {
        Object.values(x).forEach(freeze);
        Object.freeze(x);
    } }
    freeze(copy);
    return copy;
}
function ids(frame) { return frame.faces.flatMap(f => f.points.map(p => f.faceId + ":" + p.semanticId)).sort(); }
function seedValid(seed, current) {
    if (!sameFrameKey(seed.key, current.key) || seed.profile !== "vf50" || seed.source !== current.source || seed.width !== current.width || seed.height !== current.height || !seed.faces.length)
        return false;
    const found = ids(seed);
    if (new Set(found).size !== found.length || JSON.stringify(found) !== JSON.stringify(ids(current)))
        return false;
    return seed.faces.every(face => face.points.length === 50 && face.points.every(p => {
        const native = current.faces.find(f => f.faceId === face.faceId)?.points.find(n => n.semanticId === p.semanticId);
        const valid = p.position === null ? p.visibility !== "visible" && p.visibility !== "occluded" :
            p.visibility !== "outside" && Number.isFinite(p.position.x) && Number.isFinite(p.position.y) && p.position.x >= 0 && p.position.x < seed.width && p.position.y >= 0 && p.position.y < seed.height;
        return valid && Number.isInteger(p.semanticId) && p.semanticId >= 0 && p.semanticId < 50 && ["seed", "corrected"].includes(p.state) && native && p.visibility === native.visibility && JSON.stringify(p.position) === JSON.stringify(native.position);
    }));
}
export function validateResult(result, pair, seed, algorithm) {
    if (result.status !== "available")
        throw Error(result.reason);
    const frame = result.frame;
    if (!sameFrameKey(frame.key, pair.next.key) || frame.width !== pair.next.width || frame.height !== pair.next.height || frame.profile !== "vf50" || frame.source !== seed.source || frame.algorithm !== algorithm || JSON.stringify(ids(frame)) !== JSON.stringify(ids(seed)) || frame.faces.length !== seed.faces.length || new Set(frame.faces.map(f => f.faceId)).size !== frame.faces.length)
        throw Error("Tracker trả sai frame/danh tính");
    for (const f of frame.faces)
        for (const p of f.points) {
            const human = seed.faces.find(x => x.faceId === f.faceId)?.points.find(x => x.semanticId === p.semanticId);
            // PairwiseTracker and copyBaseline deliberately return unknown, not inferred human visibility.
            if (!human || p.visibility !== "unknown" && p.visibility !== human.visibility)
                throw Error("Tracker không được tự suy visibility của người gán");
            if (!["proposed", "review", "lost"].includes(p.state) || !["visible", "occluded", "outside", "unknown"].includes(p.visibility))
                throw Error("Tracker trả sai trạng thái proposal");
            if ((p.state === "lost" || p.visibility === "outside") && p.position !== null)
                throw Error("Điểm mất dấu/outside phải null");
            if (p.state === "lost" && p.visibility !== "unknown")
                throw Error("Điểm lost phải có visibility unknown");
            if (p.position && (!Number.isFinite(p.position.x) || !Number.isFinite(p.position.y)))
                throw Error("Tracker trả tọa độ không hợp lệ");
            if (p.state !== "lost" && p.position === null && human.visibility !== "outside")
                throw Error("Proposal thiếu tọa độ mà không có trạng thái lost");
            if (human.visibility === "outside" && p.position !== null)
                throw Error("Tracker không được khôi phục điểm Outside của seed");
        }
    return owned({ ...frame, faces: frame.faces.map(f => ({ ...f, points: f.points.map(p => {
                const xy = p.position;
                return xy && (xy.x < 0 || xy.y < 0 || xy.x >= frame.width || xy.y >= frame.height) ? { ...p, position: null, visibility: "unknown", state: "lost" } : p;
            }) })) });
}
/** One approved seed -> one adjacent frame using the unchanged TV4 PairwiseTracker.
 * Never propagates an unreviewed draft as a reviewed seed, applies or saves annotations.
 * Production has no tracker/review-approval provider yet, so its Start stays disabled.
 */
export class IntegrationControls {
    adapter;
    dependencies;
    simulated;
    listeners = new Set();
    off;
    disposed = false;
    controller = null;
    generation = 0;
    seed = null;
    draft = null;
    phase = "ready";
    message = "";
    key = null;
    job;
    targetKey = null;
    showing = false;
    constructor(adapter, dependencies) {
        this.adapter = adapter;
        this.dependencies = dependencies;
        this.simulated = dependencies?.simulated === true;
        this.seed = dependencies?.reviewedSeed ? owned(dependencies.reviewedSeed) : null;
        const state = adapter.getState();
        this.key = state.status === "ready" ? state.frame.key : null;
        this.job = adapter.getMetadata()?.jobId;
        this.off = adapter.subscribe(() => this.observe());
    }
    emit() { for (const fn of [...this.listeners]) {
        try {
            fn();
        }
        catch { /* isolate consumers */ }
    } }
    invalidate() { this.generation++; this.controller?.abort(); this.controller = null; this.draft = null; this.targetKey = null; }
    observe() {
        const s = this.adapter.getState(), key = s.status === "ready" ? s.frame.key : null, job = this.adapter.getMetadata()?.jobId;
        if (!key) {
            // Native navigation has a loading interval. Hide proposals and cancel work, but retain
            // completed in-memory lineage until the destination job/frame has been verified.
            const loading = s.status === "unavailable" && ["Đang chuyển job/frame hoặc nạp annotation", "Đang chuyển job"].includes(s.reason);
            if (this.controller) {
                this.invalidate();
                this.phase = "needs-seed";
            }
            if (!loading) {
                this.invalidate();
                this.seed = null;
                this.phase = "needs-seed";
            }
            this.key = null;
            this.emit();
            return;
        }
        const changed = !this.key || !sameFrameKey(key, this.key);
        if (job !== this.job || this.seed && key.sequenceId !== this.seed.key.sequenceId) {
            this.invalidate();
            this.seed = null;
            this.phase = "needs-seed";
        }
        else {
            if (changed && this.controller) {
                this.invalidate();
                this.phase = "needs-seed";
            }
            if (this.seed && key.frameIndex === this.seed.key.frameIndex && !seedValid(this.seed, s.status === "ready" ? s.frame : this.seed)) {
                this.invalidate();
                this.seed = null;
                this.phase = "needs-seed";
            }
            if (this.draft && key.frameIndex === this.draft.frame.key.frameIndex) {
                if (s.status !== "ready" || s.frame.faces.length || s.frame.width !== this.draft.frame.width || s.frame.height !== this.draft.frame.height ||
                    this.targetKey && !sameFrameKey(key, this.targetKey)) {
                    this.invalidate();
                    this.phase = "needs-seed";
                }
                else
                    this.targetKey = { ...key };
            }
        }
        this.key = key;
        this.job = job;
        this.displayDraft();
        this.emit();
    }
    displayDraft() {
        const s = this.adapter.getState(), draft = this.draft;
        const display = !this.disposed && s.status === "ready" && draft && this.seed &&
            draft.generation === this.generation && sameFrameKey(draft.humanSeedKey, this.seed.key) &&
            this.adapter.getMetadata()?.jobId === this.job && this.targetKey && sameFrameKey(s.frame.key, this.targetKey) && !s.frame.faces.length && !this.accessReason();
        // The immutable tracker output retains its original target key. Only this display copy
        // is bound to the verified empty native target revision; UI sameKey stays strict.
        if (!display && !this.showing)
            return;
        this.showing = !!display;
        this.adapter.setProposals?.(display ? { ...draft.frame, key: { ...s.frame.key } } : null);
    }
    seedReady() { const s = this.adapter.getState(); return s.status === "ready" && !!this.seed && seedValid(this.seed, s.frame); }
    accessReason() { const p = this.dependencies?.pixels; return (p?.accessReason ? p.accessReason() : p?.reason()) ?? null; }
    getState() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        const disabled = { canStart: false, canResume: false, canApply: false };
        if (this.disposed || s.status !== "ready" || !m)
            return { phase: "unsupported", reason: this.disposed ? "Phiên đã đóng" : s.status === "unavailable" ? s.reason : "Chưa xác minh job", ...disabled };
        const context = { key: s.frame.key, jobId: m.jobId, currentFrame: m.currentCvatFrame, range: { first: m.frameNumbers[0], last: m.frameNumbers[m.frameNumbers.length - 1] } };
        if (!this.dependencies?.tracker)
            return { phase: "blocked", reason: "Chưa có thuật toán tracking", ...context, ...disabled };
        const access = this.accessReason();
        if (access)
            return { phase: "blocked", reason: access, ...context, ...disabled };
        if (this.draft && this.seed && this.draft.generation === this.generation && this.phase === "done")
            return { phase: "done", reason: this.message, ...context, ...disabled, progress: { done: 1, total: 1 } };
        const reason = this.dependencies.pixels.reason();
        if (reason)
            return { phase: "blocked", reason, ...context, ...disabled };
        if (!this.seedReady())
            return { phase: this.phase === "needs-seed" ? "needs-seed" : "no-seed", reason: "Chưa có seed được duyệt cho revision hiện tại", ...context, ...disabled };
        return { phase: this.phase, reason: this.message, ...context, ...disabled, canStart: this.phase === "ready", canResume: this.phase === "needs-seed", progress: { done: this.phase === "done" ? 1 : 0, total: 1 } };
    }
    subscribe(listener) { if (this.disposed)
        throw Error("Session disposed"); this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
    /** Called only by an explicitly approved upstream review flow; native reads never call this. */
    reseed(reviewedSeed) {
        const s = this.adapter.getState();
        if (this.disposed || s.status !== "ready" || !seedValid(reviewedSeed, s.frame))
            throw Error("Seed không khớp nhãn/revision hiện tại");
        this.invalidate();
        this.seed = owned(reviewedSeed);
        this.phase = "ready";
        this.message = "";
        this.displayDraft();
        this.emit();
    }
    getDraft() { return !this.disposed && this.adapter.getState().status === "ready" && this.adapter.getMetadata()?.jobId === this.job && !this.accessReason() ? this.draft : null; }
    start() { if (this.getState().canStart === true)
        void this.run(); }
    resume() { if (this.getState().canResume === true)
        void this.run(); }
    stop() {
        if (this.disposed)
            return;
        this.invalidate();
        this.phase = "needs-seed";
        this.message = "Đã dừng; kết quả đến muộn bị loại";
        this.displayDraft();
        this.emit();
    }
    async run() {
        if (!this.dependencies?.tracker || !this.seed || !this.seedReady())
            return;
        this.invalidate();
        this.displayDraft();
        const generation = this.generation, controller = new AbortController();
        this.controller = controller;
        const seed = this.seed, tracker = this.dependencies.tracker, job = this.adapter.getMetadata()?.jobId;
        const current = () => !this.disposed && !controller.signal.aborted && generation === this.generation && this.seed === seed && this.seedReady() && this.adapter.getMetadata()?.jobId === job;
        this.phase = "running";
        this.message = "";
        this.emit();
        try {
            const pair = await this.dependencies.pixels.readPair(controller.signal);
            if (!current())
                return;
            if (!sameFrameKey(pair.previous.key, seed.key) || pair.next.key.sequenceId !== seed.key.sequenceId || pair.next.key.revision !== seed.key.revision || pair.next.key.frameIndex !== seed.key.frameIndex + 1 || pair.previous.width !== seed.width || pair.previous.height !== seed.height || pair.next.width !== seed.width || pair.next.height !== seed.height || !(pair.previous.rgba instanceof Uint8ClampedArray) || !(pair.next.rgba instanceof Uint8ClampedArray) || pair.previous.rgba.length !== seed.width * seed.height * 4 || pair.next.rgba.length !== seed.width * seed.height * 4)
                throw Error("Pixel pair không khớp seed/adjacency");
            const result = await tracker.track({ previous: pair.previous, next: pair.next, seed }, controller.signal);
            if (!current())
                return;
            const frame = validateResult(result, pair, seed, tracker.algorithm);
            this.draft = owned({ frame, originalPrediction: result.status === "available" ? result.frame : frame, humanSeedKey: seed.key, algorithm: tracker.algorithm, generation });
            this.phase = "done";
        }
        catch (e) {
            if (current()) {
                this.draft = null;
                this.phase = "needs-seed";
                this.message = e instanceof Error ? e.message : "Tracking không khả dụng";
            }
        }
        finally {
            if (generation === this.generation) {
                this.controller = null;
                this.emit();
            }
        }
    }
    dispose() { if (this.disposed)
        return; this.invalidate(); this.seed = null; this.disposed = true; this.off(); this.displayDraft(); this.listeners.clear(); }
}
