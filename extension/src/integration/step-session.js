import { sameFrameKey } from "../adapter/pixels.js";
import { SessionDraftStore, contentHash, propagate } from "./lineage.js";
/** Multi-frame orchestration only. Predictions come exclusively from the TV4 StepTracker. */
export class StepControls {
    adapter;
    deps;
    off;
    listeners = new Set();
    store = new SessionDraftStore();
    seed = null;
    key = null;
    job;
    controller = null;
    epoch = 0;
    observation = 0;
    disposed = false;
    projecting = false;
    nativeKeys = new Map();
    phase = "no-seed";
    message = "Chưa có seed được duyệt cho nội dung hiện tại";
    done = 0;
    total = 0;
    constructor(adapter, deps) {
        this.adapter = adapter;
        this.deps = deps;
        this.off = adapter.subscribe(() => this.observe());
        this.observe();
    }
    emit() { for (const fn of [...this.listeners])
        try {
            fn();
        }
        catch { /* isolated UI consumer */ } }
    cancel() { this.epoch++; this.controller?.abort(); this.controller = null; }
    clear() { this.cancel(); this.seed = null; this.store = new SessionDraftStore(); this.nativeKeys.clear(); this.done = 0; this.total = 0; }
    observe() {
        if (this.disposed || this.projecting)
            return;
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (s.status !== "ready" || !m) {
            this.observation++;
            if (this.controller)
                this.cancel();
            const loading = s.status === "unavailable" && ["Đang chuyển job/frame hoặc nạp annotation", "Đang chuyển job"].includes(s.reason);
            if (!loading)
                this.clear();
            this.key = null;
            this.phase = this.done ? "done" : "needs-seed";
            this.emit();
            return;
        }
        if (this.job !== undefined && m.jobId !== this.job)
            this.clear();
        const changed = !this.key || !sameFrameKey(this.key, s.frame.key);
        this.job = m.jobId;
        this.key = s.frame.key;
        if (changed) {
            const observation = ++this.observation;
            if (this.controller)
                this.cancel();
            if (this.seed && s.frame.key.sequenceId !== this.seed.ref.sequenceId)
                this.clear();
            // Drop descendants synchronously before async hashing/review resolution. Navigating
            // away while SHA256 is pending must never leave old-seed drafts accessible.
            if (this.seed && m.currentCvatFrame === this.seed.ref.cvatFrame && !sameFrameKey(s.frame.key, this.seed.frame.key)) {
                this.clear();
                this.message = "Seed đã thay đổi; đang kiểm tra bằng chứng review";
            }
            const previous = this.nativeKeys.get(m.currentCvatFrame);
            if (this.seed && m.currentCvatFrame !== this.seed.ref.cvatFrame && (s.frame.faces.length || previous !== undefined && previous !== s.frame.key.revision)) {
                this.store.onFrameEdited(m.currentCvatFrame);
                this.done = Math.min(this.done, Math.max(0, s.frame.key.frameIndex - this.seed.frame.key.frameIndex - 1));
            }
            this.nativeKeys.set(m.currentCvatFrame, s.frame.key.revision);
            this.phase = this.done ? "done" : "no-seed";
            // Every awaited confirmation is tied to this exact observation, job, key and access.
            void this.confirm(observation, s.frame, m).catch(error => {
                if (observation !== this.observation || this.disposed)
                    return;
                this.clear();
                this.phase = "needs-seed";
                this.message = error instanceof Error ? error.message : "Seed cần QC";
                this.display();
                this.emit();
            });
        }
        this.display();
        this.emit();
    }
    async confirm(observation, frame, meta) {
        const current = () => !this.disposed && observation === this.observation && this.adapter.getState().status === "ready" && this.adapter.getMetadata()?.jobId === meta.jobId && !this.deps.pixels.accessReason();
        if (this.seed && meta.currentCvatFrame === this.seed.ref.cvatFrame) {
            const hash = await contentHash(frame);
            if (!current())
                return;
            if (hash !== this.seed.ref.contentHash) {
                this.clear();
                this.message = "Seed đã sửa; cần review độc lập revision mới";
            }
            else {
                // Stable semantic content may have a new native runtime revision after Undo.
                const resolved = await this.deps.approvals.resolve(frame, meta);
                if (!current())
                    return;
                if (!resolved) {
                    this.clear();
                    this.message = "Approval seed không còn hợp lệ";
                }
                else
                    this.seed = resolved;
            }
        }
        if (!this.seed && frame.faces.length) {
            const seed = await this.deps.approvals.resolve(frame, meta);
            if (!current())
                return;
            if (seed) {
                this.seed = seed;
                this.store.begin(seed);
                this.done = 0;
                this.total = meta.frameNumbers.length - frame.key.frameIndex - 1;
                this.message = "";
            }
        }
        if (!current())
            return;
        const atSeed = this.seed && meta.currentCvatFrame === this.seed.ref.cvatFrame;
        this.phase = atSeed ? "ready" : this.done ? "done" : "needs-seed";
        if (!this.seed && !this.message)
            this.message = "Chưa có seed được duyệt cho nội dung hiện tại";
        this.display();
        this.emit();
    }
    display() {
        if (this.projecting)
            return;
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (s.status !== "ready" || !m)
            return;
        const draft = !this.disposed && this.seed && m.jobId === this.job && !this.deps.pixels.accessReason() ? this.store.show(s.frame.key.sequenceId, m.currentCvatFrame, s.frame.faces.length) : null;
        this.projecting = true;
        try {
            this.adapter.setProposals(draft ? { ...draft.originalPrediction, key: s.frame.key, faces: draft.faces.map(f => ({ faceId: f.faceId, points: f.points.map(p => ({ semanticId: p.semanticId, position: p.position, visibility: p.visibility, state: p.state })) })) } : null);
        }
        finally {
            this.projecting = false;
        }
    }
    getDraft() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (this.disposed || !this.seed || s.status !== "ready" || !m || m.jobId !== this.job || this.deps.pixels.accessReason())
            return null;
        return this.store.show(s.frame.key.sequenceId, m.currentCvatFrame, s.frame.faces.length);
    }
    getState() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata(), disabled = { canStart: false, canResume: false, canApply: false };
        if (this.disposed || s.status !== "ready" || !m)
            return { phase: "unsupported", reason: this.disposed ? "Phiên đã đóng" : s.status === "unavailable" ? s.reason : "Chưa xác minh job", ...disabled };
        const context = { key: s.frame.key, jobId: m.jobId, currentFrame: m.currentCvatFrame, range: { first: m.frameNumbers[0], last: m.frameNumbers[m.frameNumbers.length - 1] }, progress: { done: this.done, total: this.total } };
        const access = this.deps.pixels.accessReason();
        if (access || !this.deps.tracker)
            return { phase: "blocked", reason: access ?? "Chưa có StepTracker", ...context, ...disabled };
        if (this.controller)
            return { phase: "running", ...context, ...disabled };
        const atSeed = this.seed && m.currentCvatFrame === this.seed.ref.cvatFrame && sameFrameKey(s.frame.key, this.seed.frame.key) && this.total > 0;
        return { phase: this.phase, reason: this.message || (!this.seed ? "Chưa có seed được duyệt cho nội dung hiện tại" : "Apply chưa được cấp quyền; xem đề xuất và sửa bằng CVAT"), ...context, ...disabled,
            canStart: !!atSeed && this.phase === "ready", canResume: !!atSeed && this.phase === "needs-seed" };
    }
    subscribe(fn) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
    start() { if (this.getState().canStart)
        void this.run(); }
    resume() { if (this.getState().canResume)
        void this.run(); }
    stop() { if (this.disposed)
        return; this.cancel(); this.phase = "needs-seed"; this.message = "Đã dừng; đề xuất hoàn tất được giữ, kết quả muộn bị loại"; this.display(); this.emit(); }
    /** Reseed only through the existing reviewed-package provider, never by trusting native state. */
    async reseed() {
        if (this.disposed)
            return;
        this.clear();
        this.key = null;
        this.phase = "needs-seed";
        this.message = "Cần seed được review độc lập";
        this.observe();
    }
    async run() {
        if (!this.seed || !this.deps.tracker)
            return;
        const m = this.adapter.getMetadata();
        if (!m)
            return;
        const seed = this.seed, tracker = this.deps.tracker, job = m.jobId, key = seed.frame.key;
        this.cancel();
        const epoch = this.epoch, controller = new AbortController();
        this.controller = controller;
        const generation = this.store.begin(seed);
        this.done = 0;
        this.nativeKeys.clear();
        this.nativeKeys.set(m.currentCvatFrame, key.revision);
        const frames = m.frameNumbers.slice(key.frameIndex).map(cvatFrame => ({ cvatFrame, originalFrame: this.deps.originalFrames[job]?.[cvatFrame] }));
        this.total = frames.length - 1;
        this.message = "";
        this.display();
        this.emit();
        const current = () => { const s = this.adapter.getState(); return !this.disposed && !controller.signal.aborted && epoch === this.epoch && this.seed === seed && this.adapter.getMetadata()?.jobId === job && s.status === "ready" && sameFrameKey(s.frame.key, key) && !this.deps.pixels.accessReason(); };
        try {
            for await (const draft of propagate({ seed, tracker, method: this.deps.method, generation, frames, signal: controller.signal, isCurrent: current, readFrame: (n, signal) => this.deps.pixels.readFrame(n, signal) })) {
                if (!current())
                    return;
                this.store.put(draft);
                this.done++;
                this.display();
                this.emit();
            }
            if (current()) {
                this.phase = "done";
                this.message = "Đề xuất chưa duyệt; Apply chưa được cấp quyền";
            }
        }
        catch (error) {
            if (current()) {
                this.phase = "needs-seed";
                this.message = error instanceof Error ? error.message : "Không tạo được proposal";
            }
        }
        finally {
            if (epoch === this.epoch) {
                this.controller = null;
                this.display();
                this.emit();
            }
        }
    }
    dispose() { if (this.disposed)
        return; this.disposed = true; this.observation++; this.clear(); this.display(); this.off(); this.listeners.clear(); }
}
