import { sameFrameKey } from "../adapter/pixels.js";
import { SessionDraftStore, propagate } from "./lineage.js";
import { isSelfSeed } from "./approval.js";
import { describeLoss } from "./loss.js";
/** Viewer position is independent of tracking. Optional separately authorized native writer. */
export class StepControls {
    adapter;
    deps;
    off;
    offWriter;
    listeners = new Set();
    store = new SessionDraftStore();
    seed = null;
    pin = null;
    key = null;
    job;
    controller = null;
    epoch = 0;
    observation = 0;
    disposed = false;
    projecting = false;
    authorizing = null;
    nativeKeys = new Map();
    barriers = new Set();
    /** Self mode: frames seen with native labels. Tracking never runs over a labelled frame ahead of the seed. */
    labelled = new Set();
    applyFeedback = new Map();
    applying = false;
    pendingApply = null;
    candidate = null;
    reviewAllowed = false;
    reviewing = false;
    reviewHint = "";
    explicitReseed = false;
    message = "";
    paused = false;
    restartReady = false;
    requiresRestart = false;
    total = 0;
    frames = [];
    config = "";
    /** Unverified authority notice; blocks nothing by itself and never clears the session. */
    authority = "";
    /** Read-only snapshots of proposals from the current reviewed seed, per CVAT frame. Separate
     * from the draft store: survive native correction/downstream invalidation for reference only,
     * never become a seed, never pass the Apply gate. Cleared with the seed/job/lineage. */
    references = new Map();
    constructor(adapter, deps) {
        this.adapter = adapter;
        this.deps = deps;
        this.off = adapter.subscribe(() => this.observe());
        this.offWriter = deps.writer?.subscribe?.(event => {
            if (this.disposed || this.adapter.getMetadata()?.jobId !== event.job)
                return;
            if (event.kind === "correction")
                this.nativeEdited(event.frame, event.hasNative);
            this.display();
            this.emit();
        });
        this.observe();
    }
    /** Fixed per job by operator configuration; self never mixes with independent review evidence. */
    selfMode(jobId) { const id = jobId ?? this.adapter.getMetadata()?.jobId; return this.deps.approvals.modeOf?.(id) === "self"; }
    get done() { return this.store.latest()?.hops ?? 0; }
    emit() { for (const fn of [...this.listeners])
        try {
            fn();
        }
        catch { /* isolated consumer */ } }
    cancel() { this.epoch++; this.controller?.abort(); this.controller = null; }
    clear() { this.authority = ""; this.cancel(); this.pendingApply?.controller.abort(); this.pin?.dispose(); this.pin = null; this.seed = null; this.store.onSeedFrameObserved(""); this.candidate = null; this.reviewAllowed = false; this.reviewHint = ""; this.nativeKeys.clear(); this.applyFeedback.clear(); this.references.clear(); this.authority = ""; this.deps.writer?.reset(); this.total = 0; this.paused = false; this.restartReady = false; this.requiresRestart = false; }
    adopt(seed) {
        const m = this.adapter.getMetadata();
        this.seed = seed;
        this.store.begin(seed);
        this.total = m.frameNumbers.length - seed.frame.key.frameIndex - 1;
        this.message = "";
        this.frames = m.frameNumbers.slice(seed.frame.key.frameIndex).map(cvatFrame => ({ cvatFrame, originalFrame: this.deps.originalFrames[m.jobId]?.[cvatFrame] }));
        for (const n of this.barriers)
            if (n <= m.currentCvatFrame)
                this.barriers.delete(n);
    }
    access() { return this.pin ? this.pin.reason() : this.deps.pixels.accessReason(); }
    /** edited: a revision change was observed (or the writer proved a correction). Labels that
     * already existed when first viewed still bar the lineage but are not evidence of an edit,
     * so they never revoke a review proof for that frame. */
    nativeEdited(frame, hasNative, edited = true) {
        if (edited)
            this.deps.approvals.invalidate?.(frame);
        this.deps.writer?.invalidateFrom(frame);
        for (const n of this.applyFeedback.keys())
            if (n >= frame)
                this.applyFeedback.delete(n);
        this.cancel();
        this.store.onFrameEdited(frame);
        this.paused = true;
        this.requiresRestart = true;
        if (hasNative)
            this.barriers.add(frame);
        else
            this.barriers.delete(frame);
        this.message = `Frame ${frame} có nhãn native thay đổi; draft phụ thuộc bị loại${this.selfMode() ? " · đứng tại frame đã chỉnh đủ 50 điểm rồi bấm Bắt đầu để tiếp tục từ đó" : ""}`;
    }
    observe() {
        if (this.disposed || this.projecting)
            return;
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (s.status !== "ready" || !m) {
            this.observation++;
            const loading = s.status === "unavailable" && ["Đang chuyển job/frame hoặc nạp annotation", "Đang chuyển job"].includes(s.reason);
            if (!loading || this.pin?.reason()) {
                this.clear();
                this.barriers.clear();
                this.labelled.clear();
            }
            this.key = null;
            this.emit();
            return;
        }
        if (this.job !== undefined && m.jobId !== this.job) {
            this.clear();
            this.explicitReseed = false;
            this.barriers.clear();
            this.labelled.clear();
        }
        const nativeEffect = this.deps.writer?.observeNative();
        const changed = !this.key || !sameFrameKey(this.key, s.frame.key);
        this.job = m.jobId;
        this.key = s.frame.key;
        if (changed) {
            const observation = ++this.observation;
            if (this.selfMode(m.jobId)) {
                if (s.frame.faces.length)
                    this.labelled.add(m.currentCvatFrame);
                else
                    this.labelled.delete(m.currentCvatFrame);
            }
            if (this.seed && (s.frame.key.sequenceId !== this.seed.ref.sequenceId || m.currentCvatFrame === this.seed.ref.cvatFrame && !sameFrameKey(s.frame.key, this.seed.frame.key))) {
                const self = this.selfMode();
                this.deps.approvals.invalidate?.(m.currentCvatFrame);
                if (!self && this.deps.approvals.invalidate)
                    this.explicitReseed = true;
                this.clear();
                this.message = self ? "Seed đã đổi; bấm Bắt đầu để dùng nhãn hiện tại làm seed" : "Seed đã đổi; cần bằng chứng review khớp revision";
            }
            const previous = this.nativeKeys.get(m.currentCvatFrame);
            // Frames before the seed are outside this lineage: viewing their saved labels is not a
            // correction. An observed edit there still invalidates proofs accepted for that frame.
            if (this.seed && m.currentCvatFrame < this.seed.ref.cvatFrame) {
                if (previous !== undefined && previous !== s.frame.key.revision)
                    this.deps.approvals.invalidate?.(m.currentCvatFrame);
            }
            else if (this.seed && m.currentCvatFrame !== this.seed.ref.cvatFrame && (s.frame.faces.length || previous !== undefined && previous !== s.frame.key.revision)) {
                const effect = nativeEffect;
                if (effect === "applied" || effect === "undo" || effect === "pending") {
                    this.barriers.delete(m.currentCvatFrame);
                    this.labelled.delete(m.currentCvatFrame);
                }
                else {
                    this.nativeEdited(m.currentCvatFrame, s.frame.faces.length > 0, previous !== undefined && previous !== s.frame.key.revision);
                }
            }
            this.nativeKeys.set(m.currentCvatFrame, s.frame.key.revision);
            if (this.seed && m.currentCvatFrame === this.seed.ref.cvatFrame && this.done === this.total && !this.paused)
                this.restartReady = true;
            this.candidate = null;
            this.reviewAllowed = false;
            this.reviewHint = "";
            if (s.frame.faces.length)
                void Promise.all([this.deps.approvals.resolve(s.frame, m), this.deps.approvals.eligibility?.(s.frame, m)]).then(([seed, review]) => {
                    const now = this.adapter.getState();
                    if (this.disposed || observation !== this.observation || now.status !== "ready" || !sameFrameKey(now.frame.key, s.frame.key) || this.deps.pixels.accessReason())
                        return;
                    this.candidate = seed;
                    this.reviewAllowed = review?.canReview === true;
                    this.reviewHint = review?.reason ?? "";
                    if (seed && !this.seed && !this.explicitReseed)
                        this.adopt(seed);
                    this.display();
                    this.emit();
                }).catch(error => { if (observation === this.observation && !this.disposed) {
                    this.clear();
                    this.message = error instanceof Error ? error.message : "Seed cần QC";
                    this.display();
                    this.emit();
                } });
        }
        if (this.pin?.reason()) {
            this.cancel();
            this.paused = true;
            this.message = this.pin.reason() ?? "Quyền pixel không còn phù hợp";
        }
        this.display();
        this.emit();
    }
    getDraft() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (this.disposed || !this.seed || s.status !== "ready" || !m || m.jobId !== this.job || this.access())
            return null;
        return this.store.show(s.frame.key.sequenceId, m.currentCvatFrame, s.frame.faces.length);
    }
    display() {
        if (this.projecting)
            return;
        const s = this.adapter.getState();
        if (s.status !== "ready")
            return;
        const draft = this.getDraft();
        this.projecting = true;
        try {
            this.adapter.setProposals(draft ? { ...draft.originalPrediction, key: s.frame.key, faces: draft.faces.map(f => ({ faceId: f.faceId, points: f.points.map(p => ({ semanticId: p.semanticId, position: p.position, visibility: p.visibility, state: p.state })) })) } : null);
        }
        finally {
            this.projecting = false;
        }
    }
    getState() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata(), disabled = { canStart: false, canResume: false, canApply: false };
        const progress = { done: this.done, total: this.total };
        if (this.controller && !this.access() && (s.status !== "ready" || !m))
            return { phase: "running", reason: "Đang nạp frame native", progress, jobId: this.job, ...disabled };
        if (this.disposed || s.status !== "ready" || !m)
            return { phase: "unsupported", reason: this.disposed ? "Phiên đã đóng" : s.status === "unavailable" ? s.reason : "Chưa xác minh job", ...disabled };
        const context = { key: s.frame.key, jobId: m.jobId, currentFrame: m.currentCvatFrame, range: { first: m.frameNumbers[0], last: m.frameNumbers[m.frameNumbers.length - 1] }, progress };
        const access = this.access();
        if (access || !this.deps.tracker)
            return { phase: "blocked", reason: access ?? "Chưa có StepTracker", ...context, ...disabled };
        const barrier = [...this.barriers, ...(this.selfMode() ? this.labelled : [])].filter(n => this.seed && n > this.seed.ref.cvatFrame).sort((a, b) => a - b)[0];
        const configChanged = this.pin && this.config !== this.deps.tracker.algorithm + ":" + this.deps.tracker.configHash;
        const ready = !this.controller && !!this.seed && this.total > 0 && sameFrameKey(s.frame.key, this.seed.frame.key) && (!this.done || this.restartReady) && !this.paused && barrier === undefined;
        // Self mode: the labelled frame on screen can be Started even when it is not the seed in use (after a native
        // correction). Nothing changes until Start; proposals and "+" references stay visible until then.
        const cand = this.selfMode() && !this.controller && !this.starting && this.candidate && sameFrameKey(s.frame.key, this.candidate.frame.key) ? this.candidate : null;
        const other = !!cand && (!this.seed || this.requiresRestart || cand.ref.cvatFrame !== this.seed.ref.cvatFrame || cand.ref.contentHash !== this.seed.ref.contentHash);
        const candBarrier = other ? [...this.barriers, ...this.labelled].filter(n => n > cand.ref.cvatFrame).sort((a, b) => a - b)[0] : undefined;
        const fromCandidate = other && candBarrier === undefined && m.frameNumbers.length - m.frameNumbers.indexOf(m.currentCvatFrame) - 1 > 0 && !access;
        const resume = !this.controller && !!this.seed && !!this.pin && this.paused && this.done < this.total && barrier === undefined && !configChanged && !this.requiresRestart;
        const phase = !this.seed ? "no-seed" : this.paused ? "needs-seed" : ready ? "ready" : this.done >= this.total ? "done" : "needs-seed";
        const shownBarrier = other ? candBarrier : barrier;
        const message = this.requiresRestart && this.message ? this.message : shownBarrier !== undefined ? `Frame ${shownBarrier} có nhãn native; cần seed được duyệt tại đó` : configChanged ? "Tracker/config đã đổi; cần bắt đầu phiên mới" : this.message || (!this.seed ? this.selfMode() ? this.reviewHint || "Gán đủ 50 điểm rồi bấm Bắt đầu" : this.candidate ? "Seed đã review; chọn Dùng seed đã duyệt" : this.reviewHint || "Chưa có seed reviewed khớp nội dung" : "Apply chưa được cấp quyền");
        const draft = this.getDraft(), applyReason = this.deps.writer?.reason(draft) ?? "Apply chưa được cấp quyền";
        const canApply = !!this.deps.writer && !!draft && this.deps.writer.reason(draft) === null && !this.requiresRestart && !configChanged && !this.applying;
        const feedback = this.applyFeedback.get(m.currentCvatFrame) || this.deps.writer?.status();
        const reason = [describeLoss(draft), feedback, this.authority, this.requiresRestart ? message : draft && !canApply ? applyReason : !draft && !feedback && !this.authority ? message : ""].filter(Boolean).join(" · ");
        return { phase: this.controller ? "running" : fromCandidate ? "ready" : phase, reason, ...context, ...disabled, canStart: ready || fromCandidate, canResume: resume, canApply };
    }
    subscribe(fn) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
    start() {
        if (!this.getState().canStart)
            return;
        if (this.selfMode() && this.deps.approvals.confirmSeed)
            void this.startSelf();
        else
            void this.run(false);
    }
    /** Self mode: pressing Start IS the confirmation. Bind exactly the labels on screen now; a different
     * frame/content than the seed in use starts a new lineage (generation), a same seed just re-binds. */
    starting = false;
    async startSelf() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (this.starting || !this.deps.tracker || s.status !== "ready" || !m)
            return;
        // Preparing is part of the normal cancellation lifecycle: Stop, navigation and dispose abort it, and a late
        // confirmation is discarded. While it waits the session is "running" (Stop available, no duplicate Start).
        this.cancel();
        const epoch = this.epoch, controller = new AbortController();
        this.controller = controller;
        this.authorizing = controller;
        this.starting = true;
        const observation = this.observation, key = s.frame.key;
        this.message = "Đang chuẩn bị tracking";
        this.emit();
        let go = false;
        try {
            const fresh = await this.deps.approvals.confirmSeed(s.frame, m), now = this.adapter.getState();
            if (this.disposed || controller.signal.aborted || epoch !== this.epoch || observation !== this.observation || now.status !== "ready" || !sameFrameKey(now.frame.key, key))
                return;
            if (!fresh) {
                this.message = "Gán đủ 50 điểm trên frame này rồi bấm Bắt đầu";
                return;
            }
            const same = !!this.seed && !this.requiresRestart && this.seed.ref.cvatFrame === fresh.ref.cvatFrame && this.seed.ref.contentHash === fresh.ref.contentHash;
            if (same)
                this.seed = fresh;
            else {
                this.clear();
                this.adopt(fresh);
            }
            go = true;
        }
        catch {
            this.message = "Không xác nhận được seed; kiểm frame rồi bấm Bắt đầu lại";
        }
        finally {
            this.starting = false;
            if (this.authorizing === controller)
                this.authorizing = null;
            if (!go && this.controller === controller)
                this.controller = null;
            this.display();
            this.emit();
        }
        if (go)
            void this.run(false);
    }
    resume() { if (this.getState().canResume)
        void this.run(true); }
    stop() {
        if (this.disposed)
            return;
        const authorizing = this.controller === this.authorizing && !!this.authorizing;
        this.cancel();
        if (!authorizing)
            this.paused = true;
        this.message = "Đã tạm dừng; Tiếp tục từ draft cuối";
        const pending = this.pendingApply;
        if (pending) {
            pending.stopped = true;
            pending.controller.abort();
            this.applyFeedback.set(pending.frame, pending.writing ? "Đã Dừng tracking; Apply đang hoàn tất trong CVAT, kiểm tra Undo native" : "Đã hủy kiểm tra Apply do Dừng; chưa ghi annotation");
        }
        this.display();
        this.emit();
    }
    async apply() {
        const seed = this.seed, draft = this.getDraft(), writer = this.deps.writer;
        if (!seed || !draft || !writer || !this.getState().canApply)
            return;
        const epoch = this.epoch, generation = this.store.generation;
        const config = this.config;
        const pending = { controller: new AbortController(), frame: draft.target.cvatFrame, stopped: false, writing: false };
        this.pendingApply = pending;
        this.applying = true;
        this.applyFeedback.set(draft.target.cvatFrame, "Đang kiểm tra và Apply…");
        this.emit();
        // Pre-put authority: unverified throws a retryable error before any put; invalid/revoked
        // has already cleared the session. A late answer after Stop is stale and refuses the put.
        const revalidate = async () => {
            const check = await this.checkApproval(seed, () => !this.disposed && this.epoch === epoch && this.seed === seed && !pending.controller.signal.aborted);
            if (check?.status === "unverified")
                throw Error(`Chưa xác minh được bằng chứng review (${check.reason}); chưa ghi annotation. Bấm Apply lại để kiểm mới`);
            return check?.status === "valid";
        };
        try {
            const result = await writer.apply({ seed, draft, signal: pending.controller.signal, onWriting: () => { pending.writing = true; }, revalidate, isCurrent: () => !this.disposed && this.epoch === epoch && this.seed === seed && this.store.generation === generation && this.getDraft() === draft && this.config === config && this.config === this.deps.tracker?.algorithm + ":" + this.deps.tracker?.configHash });
            if (result === "cancelled")
                this.applyFeedback.set(draft.target.cvatFrame, "Đã hủy Apply");
            else
                this.applyFeedback.delete(draft.target.cvatFrame);
        }
        catch (error) {
            if (this.seed === seed && this.store.generation === generation)
                this.applyFeedback.set(draft.target.cvatFrame, pending.stopped && !pending.writing ? "Đã hủy kiểm tra Apply do Dừng; chưa ghi annotation" : "Lỗi Apply: " + (error instanceof Error ? error.message : "Apply bị chặn"));
        }
        finally {
            if (this.pendingApply === pending)
                this.pendingApply = null;
            this.applying = false;
        }
        this.display();
        this.emit();
    }
    getVisibilityState() { return this.deps.writer?.visibilityState(this.getDraft()) ?? null; }
    confirmVisibility(ids, value, token) { const draft = this.getDraft(); if (!draft || this.applying || this.deps.writer?.visibilityState(draft)?.token !== token)
        return []; const skipped = this.deps.writer?.confirmVisibility(draft, ids, value) ?? []; this.emit(); return skipped; }
    /** Read-only proposal reference for the viewed frame when no active draft is shown there
     * (native correction started, or downstream of one). Lost stays null; nothing is written. */
    getReferenceState() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (this.disposed || !this.seed || s.status !== "ready" || !m || m.jobId !== this.job || this.access() || this.getDraft())
            return null;
        const ref = this.references.get(m.currentCvatFrame);
        if (!ref || ref.target.sequenceId !== s.frame.key.sequenceId || ref.humanSeed.contentHash !== this.seed.ref.contentHash || ref.humanSeed.cvatFrame !== this.seed.ref.cvatFrame)
            return null;
        return { key: { sequenceId: s.frame.key.sequenceId, frameIndex: s.frame.key.frameIndex }, frame: m.currentCvatFrame, generation: ref.generation, seedFrame: ref.humanSeed.cvatFrame,
            groups: m.taxonomy.map(g => ({ name: String(g.labelId), ids: g.points.map(p => p.semanticId) })),
            points: ref.faces.flatMap(f => f.points.map(p => ({ id: p.semanticId, position: p.position ? { x: p.position.x, y: p.position.y } : null,
                status: p.state === "proposed" ? "proposed" : p.reason === "seed-outside" ? "seed-outside" : "lost", seed: p.seedVisibility }))).sort((a, b) => a.id - b.id) };
    }
    getReviewState() {
        const s = this.adapter.getState(), ready = !this.disposed && s.status === "ready" && !this.access() && !this.reviewing && !this.applying;
        return { authority: this.authority, canReview: ready && this.reviewAllowed && !!this.deps.approvals.review, canReseed: ready && !this.selfMode() && !!this.candidate && (this.explicitReseed || !this.seed || this.requiresRestart || this.seed.ref.cvatFrame !== this.candidate.ref.cvatFrame || this.seed.ref.contentHash !== this.candidate.ref.contentHash) };
    }
    async reviewCurrent() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (!this.getReviewState().canReview || s.status !== "ready" || !m || !this.deps.approvals.review)
            return;
        const epoch = this.epoch, key = s.frame.key;
        this.reviewing = true;
        this.explicitReseed = true;
        this.emit();
        const current = () => { const now = this.adapter.getState(); return !this.disposed && epoch === this.epoch && now.status === "ready" && sameFrameKey(key, now.frame.key) && !this.deps.pixels.accessReason(); };
        try {
            const issue = await this.deps.approvals.review(s.frame, m, current);
            if (!current())
                return;
            const candidate = await this.deps.approvals.resolve(s.frame, m);
            if (!current())
                return;
            this.candidate = candidate;
            this.reviewAllowed = false;
            this.message = `Đã review độc lập · bằng chứng CVAT issue #${issue}; chọn Dùng seed đã duyệt`;
        }
        catch (error) {
            if (current())
                this.message = error instanceof Error ? error.message : "Không xác minh được review; dùng gói reviewed";
        }
        finally {
            this.reviewing = false;
            this.display();
            this.emit();
        }
    }
    async reseed() {
        if (this.disposed)
            return;
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        this.clear();
        this.explicitReseed = true;
        this.message = "Cần seed reviewed khớp nội dung";
        if (s.status !== "ready" || !m) {
            this.key = null;
            this.observe();
            return;
        }
        const epoch = this.epoch, observation = ++this.observation;
        this.key = s.frame.key;
        this.display();
        this.emit();
        try {
            const seed = await this.deps.approvals.resolve(s.frame, m), now = this.adapter.getState();
            if (this.disposed || observation !== this.observation || epoch !== this.epoch || now.status !== "ready" || !sameFrameKey(s.frame.key, now.frame.key) || this.deps.pixels.accessReason())
                return;
            if (seed) {
                this.candidate = seed;
                this.explicitReseed = false;
                this.adopt(seed);
            }
        }
        catch (error) {
            this.message = error instanceof Error ? error.message : "Cần review lại seed";
        }
        this.display();
        this.emit();
    }
    /** Fresh authority check; null when the caller became stale (Stop/navigation/reseed). Only
     * invalid/revoked clears the session. Unverified keeps seed, drafts and references so a later
     * explicit retry re-reads everything; it is never converted into a revocation here. */
    async checkApproval(seed, current) {
        const meta = this.adapter.getMetadata();
        if (!meta || !current())
            return null;
        const approvals = this.deps.approvals;
        let result;
        const self = this.selfMode(meta.jobId);
        try {
            // Namespaces never cross: a self seed is not review evidence, and review evidence is not a self seed.
            if (self !== isSelfSeed(seed))
                result = { status: "invalid", reason: self ? "seed không phải self-confirmed" : "seed tự xác nhận không phải bằng chứng review độc lập" };
            else if (approvals.check)
                result = await approvals.check(seed, meta);
            else {
                let valid;
                if (approvals.validate)
                    valid = await approvals.validate(seed, meta);
                else {
                    const fresh = await approvals.resolve(seed.frame, { ...meta, currentCvatFrame: seed.ref.cvatFrame, originalFrame: seed.ref.originalFrame });
                    valid = !!fresh && fresh.ref.contentHash === seed.ref.contentHash && fresh.approvedBy === seed.approvedBy && fresh.approvedAtMs === seed.approvedAtMs;
                }
                result = valid ? { status: "valid", reason: "" } : { status: "invalid", reason: "bằng chứng không còn khớp" };
                // Legacy boolean providers answer only after a completed read: false is a positive answer.
                if (!valid)
                    approvals.invalidate?.(seed.ref.cvatFrame);
            }
        }
        catch (error) {
            result = { status: "unverified", reason: error instanceof Error ? error.message : "lỗi đọc" };
        }
        if (!current())
            return null;
        if (result.status === "valid")
            this.authority = "";
        else if (result.status !== "unverified") {
            this.clear();
            if (!self)
                this.explicitReseed = true;
            this.message = self ? `Seed không còn hiệu lực (${result.reason}); đứng tại frame có nhãn đủ rồi bấm Bắt đầu` : result.status === "revoked" ? "Bằng chứng review đã thu hồi; cần review độc lập và reseed" : `Bằng chứng review đã thu hồi hoặc không còn khớp (${result.reason}); cần review độc lập và reseed`;
            this.display();
            this.emit();
        }
        return result;
    }
    async run(resume) {
        if (!this.seed || !this.deps.tracker)
            return;
        const chosen = this.seed;
        const tracker = this.deps.tracker;
        this.cancel();
        const epoch = this.epoch, controller = new AbortController();
        this.controller = controller;
        this.message = this.selfMode() ? "Đang kiểm nhãn native của seed" : "Đang kiểm lại bằng chứng review";
        this.emit();
        this.authorizing = controller;
        const seed = chosen;
        const live = () => !this.disposed && !controller.signal.aborted && epoch === this.epoch && this.seed === seed && !this.access();
        try {
            const check = await this.checkApproval(seed, live);
            if (check?.status === "unverified" && live()) {
                // Keep Start/Resume available: the next click performs a complete fresh check.
                this.message = "";
                this.authority = `${this.selfMode() ? "Chưa đọc được nhãn native của seed" : "Chưa xác minh được bằng chứng review"} (${check.reason}); chưa chạy tracking. Bấm ${resume ? "Tiếp tục" : "Bắt đầu"} lại để kiểm mới`;
            }
            if (check?.status !== "valid" || !live())
                return;
            if (this.authorizing === controller)
                this.authorizing = null;
            if (!resume) {
                this.pin?.dispose();
                this.pin = this.deps.pixels.openSequence();
                this.store.begin(seed);
                this.references.clear();
                this.config = tracker.algorithm + ":" + tracker.configHash;
            }
            const pin = this.pin;
            if (!pin)
                return;
            const resumeFrom = resume ? this.store.latest() : null, generation = this.store.generation;
            this.paused = false;
            this.restartReady = false;
            this.message = "";
            this.display();
            this.emit();
            const current = () => !this.disposed && !controller.signal.aborted && epoch === this.epoch && this.seed === seed && !pin.reason();
            try {
                for await (const draft of propagate({ seed, tracker, method: this.deps.method, generation, frames: this.frames, signal: controller.signal, isCurrent: current, resumeFrom, readFrame: (n, signal) => pin.readFrame(n, signal) })) {
                    if (!current())
                        return;
                    this.store.put(draft);
                    this.references.set(draft.target.cvatFrame, draft);
                    this.display();
                    this.emit();
                }
                if (current())
                    this.message = "Đề xuất chưa duyệt; Apply chưa được cấp quyền";
            }
            catch (error) {
                if (current()) {
                    this.paused = true;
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
        catch (error) {
            this.cancel();
            this.paused = true;
            this.message = error instanceof Error ? error.message : "Không mở được chuỗi pixel";
            this.emit();
        }
        finally {
            if (this.authorizing === controller)
                this.authorizing = null;
            if (epoch === this.epoch) {
                this.controller = null;
                this.display();
                this.emit();
            }
        }
    }
    dispose() { if (this.disposed)
        return; this.disposed = true; this.observation++; this.clear(); this.display(); this.off(); this.offWriter?.(); this.listeners.clear(); }
}
