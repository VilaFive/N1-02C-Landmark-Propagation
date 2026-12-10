import { sameFrameKey } from "../adapter/pixels.js";
import { LineageBook, propagate } from "./lineage.js";
import { isSelfSeed } from "./approval.js";
import { describeLoss } from "./loss.js";
import { nativeSignature, groupSignature } from "./apply.js";
/** Display order and Vietnamese names of the VF50-BP1 groups. Left/right are the driver's anatomical sides. */
export const GROUP_NAMES = { songmui: "Sống mũi", longmaytrai: "Lông mày trái", longmayphai: "Lông mày phải", mattrai: "Mắt trái", matphai: "Mắt phải", moingoai: "Môi ngoài", moitrong: "Môi trong" };
const ORDER = Object.keys(GROUP_NAMES);
const sameRef = (a, b) => a.ref.cvatFrame === b.ref.cvatFrame && a.ref.contentHash === b.ref.contentHash && a.ref.sequenceId === b.ref.sequenceId;
/**
 * VF-FINAL continuous annotator workflow over the TV4 StepTracker (unchanged).
 * - A confirmed anchor (human seed) starts a lineage segment; "Xác nhận frame & tiếp tục" on any complete
 *   frame starts the next one. Earlier segments keep their proposals for earlier frames.
 * - An annotator native change at frame k marks proposals after k (from anchors <= k) stale; the proposal of
 *   frame k itself stays, native wins per group. No automatic reseed and nothing is deleted.
 * - VilaFive's own Apply writes are recognised by exact content and never count as annotator edits.
 * - Apply writes only chosen, fully proposed groups without native labels; never Save.
 */
export class StepControls {
    adapter;
    deps;
    off;
    offWriter;
    listeners = new Set();
    book = new LineageBook();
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
    starting = false;
    /** Native content accounted for per frame: first observation, then VilaFive writes. Anything else is an annotator edit. */
    known = new Map();
    writingFrames = new Set();
    writeBase = new Map();
    candidate = null;
    reviewAllowed = false;
    reviewing = false;
    reviewHint = "";
    explicitReseed = false;
    message = "";
    paused = false;
    restartReady = false;
    total = 0;
    frames = [];
    config = "";
    authority = "";
    selection = new Map();
    feedback = null;
    applying = false;
    batch = null;
    constructor(adapter, deps) {
        this.adapter = adapter;
        this.deps = deps;
        this.off = adapter.subscribe(() => this.observe());
        this.offWriter = deps.writer?.subscribe(e => {
            if (this.disposed || this.adapter.getMetadata()?.jobId !== e.job)
                return;
            const k = this.known.get(e.frame);
            if (e.phase === "begin") {
                this.writingFrames.add(e.frame);
                if (!k && e.signature !== undefined)
                    this.known.set(e.frame, { accepted: new Set([e.signature]), latest: e.signature });
                const base = this.known.get(e.frame);
                if (base)
                    this.writeBase.set(e.frame, { accepted: new Set(base.accepted), latest: base.latest });
            }
            else {
                this.writingFrames.delete(e.frame);
                // A write that did not verify must not leave "own write" signatures behind: whatever the frame shows afterwards is a change.
                const base = this.writeBase.get(e.frame);
                this.writeBase.delete(e.frame);
                if (e.phase === "failed" && base)
                    this.known.set(e.frame, base);
                if (e.phase === "done" && e.signature !== undefined) {
                    const now = this.known.get(e.frame);
                    if (now) {
                        now.accepted.add(e.signature);
                        now.latest = e.signature;
                    }
                    else
                        this.known.set(e.frame, { accepted: new Set([e.signature]), latest: e.signature });
                }
            }
        });
        this.observe();
    }
    selfMode(jobId) { const id = jobId ?? this.adapter.getMetadata()?.jobId; return this.deps.approvals.modeOf?.(id) === "self"; }
    get active() { return this.book.anchor; }
    get done() { const l = this.book.latest(); return this.active && this.seed && sameRef(this.active, this.seed) ? l?.hops ?? 0 : 0; }
    emit() { for (const fn of [...this.listeners])
        try {
            fn();
        }
        catch { /* isolated consumer */ } }
    cancel() { this.epoch++; this.controller?.abort(); this.controller = null; }
    clear() {
        this.authority = "";
        this.cancel();
        this.batch?.controller.abort();
        this.batch = null;
        this.pin?.dispose();
        this.pin = null;
        this.seed = null;
        this.book.clear();
        this.candidate = null;
        this.reviewAllowed = false;
        this.reviewHint = "";
        this.known.clear();
        this.writingFrames.clear();
        this.writeBase.clear();
        this.selection.clear();
        this.feedback = null;
        this.deps.writer?.reset();
        this.total = 0;
        this.paused = false;
        this.restartReady = false;
    }
    adopt(seed) {
        const m = this.adapter.getMetadata();
        this.seed = seed;
        this.total = m.frameNumbers.length - m.frameNumbers.indexOf(seed.ref.cvatFrame) - 1;
        this.message = "";
        this.frames = m.frameNumbers.slice(m.frameNumbers.indexOf(seed.ref.cvatFrame)).map(cvatFrame => ({ cvatFrame, originalFrame: this.deps.originalFrames[m.jobId]?.[cvatFrame] }));
    }
    // While a run holds its pixel pin, the pin decides (CVAT loading/navigation does not stop it); otherwise the live reader.
    access() { return this.controller && this.pin ? this.pin.reason() : this.deps.pixels.accessReason(); }
    /** An annotator (not VilaFive) changed native labels at frame k. */
    annotatorEdit(frame) {
        this.book.edited(frame);
        this.deps.approvals.invalidate?.(frame);
        // Independent mode: the reviewed seed no longer matches its frame; drop it so only a (re-)resolved review can be adopted.
        if (!this.selfMode() && this.seed && frame === this.seed.ref.cvatFrame) {
            this.cancel();
            this.pin?.dispose();
            this.pin = null;
            this.seed = null;
            this.paused = false;
            this.restartReady = false;
        }
        const anchor = this.active;
        if (this.controller && !this.starting && anchor && frame >= anchor.ref.cvatFrame) {
            this.cancel();
            this.paused = true;
            this.message = `Đã dừng tracking vì frame ${frame} vừa được chỉnh`;
        }
        else if (anchor && frame >= anchor.ref.cvatFrame && frame <= anchor.ref.cvatFrame + this.total)
            this.message = `Frame ${frame} đã chỉnh · proposal sau frame ${frame} đã cũ`;
        if (this.feedback?.frame !== undefined && this.feedback.frame === frame && this.feedback.tone !== "error")
            this.feedback = null;
    }
    observe() {
        if (this.disposed || this.projecting)
            return;
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (s.status !== "ready" || !m) {
            this.observation++;
            const loading = s.status === "unavailable" && ["Đang chuyển job/frame hoặc nạp annotation", "Đang chuyển job"].includes(s.reason);
            if (!loading) {
                this.clear();
            }
            this.key = null;
            this.emit();
            return;
        }
        if (this.job !== undefined && m.jobId !== this.job) {
            this.clear();
            this.explicitReseed = false;
        }
        const w = this.deps.writer;
        if (w?.grantFor(m.jobId) && w.writeAccess(m.jobId).status === "unknown")
            void w.checkWriteAccess(m).then(() => { if (!this.disposed)
                this.emit(); });
        const changed = !this.key || !sameFrameKey(this.key, s.frame.key);
        this.job = m.jobId;
        this.key = s.frame.key;
        if (changed) {
            const observation = ++this.observation, frame = m.currentCvatFrame, sig = nativeSignature(s.frame.faces), k = this.known.get(frame);
            if (!k)
                this.known.set(frame, { accepted: new Set([sig]), latest: sig });
            else if (k.accepted.has(sig)) {
                if (sig === k.latest)
                    k.accepted = new Set([sig]);
            }
            else if (this.writingFrames.has(frame))
                k.accepted.add(sig);
            else {
                this.known.set(frame, { accepted: new Set([sig]), latest: sig });
                this.annotatorEdit(frame);
            }
            if (this.seed && s.frame.key.sequenceId !== this.seed.ref.sequenceId) {
                this.clear();
                this.message = "Chuỗi đã đổi; bắt đầu lại";
            }
            if (this.seed && frame === this.seed.ref.cvatFrame && this.active === this.seed && this.book.latest()?.hops === this.total && !this.paused)
                this.restartReady = true;
            this.candidate = null;
            this.reviewAllowed = false;
            this.reviewHint = "";
            if (s.frame.faces.length)
                void Promise.all([this.deps.approvals.resolve(s.frame, m), this.deps.approvals.eligibility?.(s.frame, m)]).then(([seed, review]) => {
                    const now = this.adapter.getState();
                    if (this.disposed || observation !== this.observation || now.status !== "ready" || !sameFrameKey(now.frame.key, s.frame.key) || this.access())
                        return;
                    this.candidate = seed;
                    this.reviewAllowed = review?.canReview === true;
                    this.reviewHint = review?.reason ?? "";
                    // Independent mode keeps its explicit reviewed-seed adoption; self mode waits for Start/Confirm.
                    if (seed && !this.seed && !this.explicitReseed && !this.selfMode())
                        this.adopt(seed);
                    this.display();
                    this.emit();
                }).catch(error => { if (observation === this.observation && !this.disposed) {
                    this.message = error instanceof Error ? error.message : "Seed cần QC";
                    this.display();
                    this.emit();
                } });
        }
        if (this.controller && !this.starting && this.pin?.reason()) {
            this.cancel();
            this.paused = true;
            this.message = this.pin.reason() ?? "Quyền pixel không còn phù hợp";
        }
        this.display();
        this.emit();
    }
    entry() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (this.disposed || s.status !== "ready" || !m || m.jobId !== this.job || this.access())
            return null;
        const e = this.book.entry(m.currentCvatFrame);
        return e && e.draft.target.sequenceId === s.frame.key.sequenceId ? e : null;
    }
    /** The current (not stale) proposal for the frame on screen. */
    getDraft() { const e = this.entry(); return e && !e.stale ? e.draft : null; }
    display() {
        if (this.projecting)
            return;
        const s = this.adapter.getState();
        if (s.status !== "ready")
            return;
        const e = this.entry(), native = new Set(s.frame.faces.flatMap(f => f.points.map(p => p.semanticId)));
        this.projecting = true;
        try {
            const faces = e ? e.draft.faces.map(f => ({ faceId: f.faceId, points: f.points.filter(p => !native.has(p.semanticId)).map(p => ({ semanticId: p.semanticId, position: p.position, visibility: p.visibility, state: p.state })) })) : [];
            this.adapter.setProposals(e && faces.some(f => f.points.length) ? { ...e.draft.originalPrediction, key: s.frame.key, faces } : null, !!e?.stale);
        }
        finally {
            this.projecting = false;
        }
    }
    configChanged() { return !!this.pin && this.config !== this.deps.tracker?.algorithm + ":" + this.deps.tracker?.configHash; }
    resumable() {
        return !this.controller && !!this.seed && this.active === this.seed && !!this.pin && !this.pin.reason() && this.paused && this.done < this.total && this.book.activeEditedAt() === null && !this.configChanged();
    }
    /** Self mode: a complete frame on screen can become the next anchor (Start / Confirm & continue). */
    confirmable() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (!this.selfMode() || this.controller || this.starting || !this.candidate || s.status !== "ready" || !m || this.access() || !sameFrameKey(s.frame.key, this.candidate.frame.key))
            return false;
        if (m.frameNumbers.length - m.frameNumbers.indexOf(m.currentCvatFrame) - 1 <= 0)
            return false;
        const a = this.active;
        // Same anchor, unchanged, nothing edited and nothing left: there is nothing to continue.
        if (a && sameRef(a, this.candidate) && this.book.activeEditedAt() === null && (this.resumable() || this.done >= this.total && !this.paused))
            return false;
        return true;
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
        const self = this.selfMode();
        const independentStart = !self && !this.controller && !!this.seed && this.total > 0 && sameFrameKey(s.frame.key, this.seed.frame.key) && (this.active !== this.seed || this.restartReady) && !this.paused;
        const canStart = self ? this.confirmable() : independentStart, canResume = this.resumable();
        const canApply = !!this.deps.writer && !this.applying && !this.batch && this.frameApplyReason() === null;
        const phase = this.controller ? "running" : canStart ? "ready" : !this.seed && !this.active ? "no-seed" : this.paused || this.done < this.total ? "needs-seed" : "done";
        const reason = [this.authority, this.message || this.idleHint()].filter(Boolean).join(" · ");
        return { phase, reason, ...context, ...disabled, canStart, canResume, canApply };
    }
    idleHint() {
        if (this.controller)
            return "";
        if (!this.active && !this.seed)
            return this.selfMode() ? this.reviewHint || "Gán đủ 7 nhóm / 50 điểm trên frame này rồi bấm Bắt đầu tracking" : this.candidate ? "Seed đã review; chọn Dùng seed đã duyệt" : this.reviewHint || "Chưa có seed reviewed khớp nội dung";
        const edited = this.book.activeEditedAt();
        if (edited !== null)
            return `Frame ${edited} đã chỉnh; hoàn thiện frame rồi Xác nhận frame & tiếp tục`;
        return "";
    }
    subscribe(fn) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
    /** Start tracking, or Confirm the complete frame on screen and continue from it (self mode). */
    start() {
        if (!this.getState().canStart)
            return;
        if (this.selfMode() && this.deps.approvals.confirmSeed)
            void this.startSelf();
        else
            void this.run(false);
    }
    /** Explicit alias used by the panel's "Xác nhận frame & tiếp tục". */
    confirmAndContinue() { this.start(); }
    /** Self mode: pressing Start/Confirm IS the confirmation. Bind exactly the labels on screen now. */
    async startSelf() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (this.starting || !this.deps.tracker || s.status !== "ready" || !m)
            return;
        this.cancel();
        const epoch = this.epoch, controller = new AbortController();
        this.controller = controller;
        this.authorizing = controller;
        this.starting = true;
        const observation = this.observation, key = s.frame.key;
        this.message = "Đang đọc lại nhãn native của frame";
        this.emit();
        let go = false;
        try {
            const fresh = await this.deps.approvals.confirmSeed(s.frame, m), now = this.adapter.getState();
            if (this.disposed || controller.signal.aborted || epoch !== this.epoch || observation !== this.observation || now.status !== "ready" || !sameFrameKey(now.frame.key, key))
                return;
            if (!fresh) {
                this.message = "Frame chưa đủ 7 nhóm / 50 điểm hợp lệ; hoàn thiện rồi bấm lại";
                return;
            }
            this.pin?.dispose();
            this.pin = null;
            this.paused = false;
            this.restartReady = false;
            this.adopt(fresh);
            go = true;
        }
        catch {
            this.message = "Không xác nhận được frame; kiểm nhãn rồi bấm lại";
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
        const authorizing = this.controller === this.authorizing && !!this.authorizing, running = !!this.controller;
        this.cancel();
        if (running && !authorizing)
            this.paused = true;
        if (running)
            this.message = authorizing ? "Đã hủy" : "Đã tạm dừng tracking";
        if (this.batch) {
            this.batch.controller.abort();
        }
        this.display();
        this.emit();
    }
    /* ---------------- review (independent mode, unchanged semantics) ---------------- */
    getReviewState() {
        const s = this.adapter.getState(), ready = !this.disposed && s.status === "ready" && !this.access() && !this.reviewing && !this.applying;
        return { authority: this.authority, canReview: ready && this.reviewAllowed && !!this.deps.approvals.review, canReseed: ready && !this.selfMode() && !!this.candidate && (this.explicitReseed || !this.seed || !sameRef(this.seed, this.candidate) || this.book.activeEditedAt() !== null) };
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
        this.cancel();
        this.pin?.dispose();
        this.pin = null;
        this.seed = null;
        this.paused = false;
        this.restartReady = false;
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
    /** Fresh authority answer for one anchor without side effects. */
    async verify(seed) {
        const meta = this.adapter.getMetadata();
        if (!meta)
            return { status: "unverified", reason: "Chưa đọc được job" };
        const approvals = this.deps.approvals, self = this.selfMode(meta.jobId);
        try {
            if (self !== isSelfSeed(seed))
                return { status: "invalid", reason: self ? "seed không phải self-confirmed" : "seed tự xác nhận không phải bằng chứng review độc lập" };
            if (approvals.check)
                return await approvals.check(seed, meta);
            let valid;
            if (approvals.validate)
                valid = await approvals.validate(seed, meta);
            else {
                const fresh = await approvals.resolve(seed.frame, { ...meta, currentCvatFrame: seed.ref.cvatFrame, originalFrame: seed.ref.originalFrame });
                valid = !!fresh && fresh.ref.contentHash === seed.ref.contentHash && fresh.approvedBy === seed.approvedBy && fresh.approvedAtMs === seed.approvedAtMs;
            }
            if (!valid)
                approvals.invalidate?.(seed.ref.cvatFrame);
            return valid ? { status: "valid", reason: "" } : { status: "invalid", reason: "bằng chứng không còn khớp" };
        }
        catch (error) {
            return { status: "unverified", reason: error instanceof Error ? error.message : "lỗi đọc" };
        }
    }
    /** Authority check before tracking. Only invalid/revoked drops the anchor; unverified keeps everything for a retry. */
    async checkApproval(seed, current) {
        if (!this.adapter.getMetadata() || !current())
            return null;
        const result = await this.verify(seed), self = this.selfMode();
        if (!current())
            return null;
        if (result.status === "valid")
            this.authority = "";
        else if (result.status !== "unverified") {
            // Authority gone: nothing derived from it may stay applicable (the writer re-checks too, but the UI must not offer it).
            this.cancel();
            this.pin?.dispose();
            this.pin = null;
            if (this.seed === seed)
                this.seed = null;
            this.book.clear();
            this.selection.clear();
            this.paused = false;
            if (!self)
                this.explicitReseed = true;
            this.message = self ? `Anchor không còn hiệu lực (${result.reason}); đứng tại frame có nhãn đủ rồi bấm Xác nhận frame & tiếp tục` : result.status === "revoked" ? "Bằng chứng review đã thu hồi; cần review độc lập và reseed" : `Bằng chứng review đã thu hồi hoặc không còn khớp (${result.reason}); cần review độc lập và reseed`;
            this.display();
            this.emit();
        }
        return result;
    }
    async run(resume) {
        if (!this.seed || !this.deps.tracker)
            return;
        const seed = this.seed, tracker = this.deps.tracker;
        this.cancel();
        const epoch = this.epoch, controller = new AbortController();
        this.controller = controller;
        this.message = this.selfMode() ? "Đang kiểm nhãn native của anchor" : "Đang kiểm lại bằng chứng review";
        this.emit();
        this.authorizing = controller;
        const live = () => !this.disposed && !controller.signal.aborted && epoch === this.epoch && this.seed === seed && !this.access();
        try {
            const check = await this.checkApproval(seed, live);
            if (check?.status === "unverified" && live()) {
                this.message = "";
                this.authority = `${this.selfMode() ? "Chưa đọc được nhãn native của anchor" : "Chưa xác minh được bằng chứng review"} (${check.reason}); chưa chạy tracking. Bấm ${resume ? "Tiếp tục" : this.book.anchor ? "Xác nhận frame & tiếp tục" : "Bắt đầu"} lại để kiểm mới`;
            }
            if (check?.status !== "valid" || !live())
                return;
            if (this.authorizing === controller)
                this.authorizing = null;
            if (!resume) {
                this.pin?.dispose();
                this.pin = this.deps.pixels.openSequence();
                this.book.begin(seed);
                this.config = tracker.algorithm + ":" + tracker.configHash;
            }
            const pin = this.pin;
            if (!pin)
                return;
            const resumeFrom = resume ? this.book.latest() : null, generation = this.book.generation;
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
                    this.book.put(draft);
                    this.display();
                    this.emit();
                }
                if (current())
                    this.message = "";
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
    /* ---------------- frame view, group selection and Apply ---------------- */
    plans(e) {
        const s = this.adapter.getState(), m = this.adapter.getMetadata(), w = this.deps.writer;
        if (!e || !w || s.status !== "ready" || !m)
            return [];
        return w.plan(e.draft, m.taxonomy, new Set(m.skeletons.map(k => k.labelId)), s.frame.width, s.frame.height);
    }
    frameApplyReason() {
        const w = this.deps.writer, e = this.entry();
        if (!w)
            return "Apply chưa được cấp quyền";
        if (!e)
            return this.controller ? "Đang tính proposal cho frame này" : "Chưa có proposal cho frame này";
        if (e.stale)
            return staleText(e);
        const scope = w.scopeReason(e.draft.target.cvatFrame);
        if (scope)
            return scope;
        if (this.configChanged())
            return "Tracker/config đã đổi; tính lại proposal";
        if (!this.plans(e).some(g => g.status === "ready"))
            return "Không còn nhóm đủ điều kiện ở frame này";
        return null;
    }
    getFrameView() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (this.disposed || s.status !== "ready" || !m)
            return null;
        const frame = m.currentCvatFrame, e = this.entry(), w = this.deps.writer, plans = this.plans(e), chosen = this.selection.get(frame) ?? new Set();
        const nativeLabels = new Set(m.skeletons.map(k => k.labelId)), prov = w?.provenanceOf(m.jobId, frame);
        const groups = [...m.taxonomy].sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name)).map(g => {
            const ids = g.points.map(p => p.semanticId), plan = plans.find(p => p.name === g.name);
            const native = nativeLabels.has(g.labelId), applied = native && !!prov?.groups[g.name] && prov.groups[g.name] === groupSignature(s.frame.faces, ids);
            const pts = e?.draft.faces[0]?.points.filter(p => ids.includes(p.semanticId)) ?? [];
            const proposed = pts.filter(p => p.state === "proposed").length, lost = pts.filter(p => p.state === "lost").map(p => p.semanticId);
            const status = native ? applied ? "applied" : "native" : !e ? "none" : e.stale ? "stale" : plan?.status === "ready" ? "ready" : plan ? "lost" : "ready";
            const selectable = status === "ready" && !!w && !e?.stale && plan?.status === "ready";
            const reason = native ? applied ? "Đã Apply từ proposal · chưa Save/QC" : "Đã có nhãn native · giữ nguyên" : !e ? "Chưa có proposal" : e.stale ? staleText(e) : plan?.reason ?? "";
            return { name: g.name, label: GROUP_NAMES[g.name] ?? g.name, ids, count: ids.length, status, proposed, lost, selected: selectable && chosen.has(g.name), selectable, reason };
        });
        for (const n of [...chosen])
            if (!groups.some(g => g.name === n && g.selectable))
                chosen.delete(n);
        const counts = { proposed: e && !e.stale ? groups.filter(g => g.status === "ready" || g.status === "lost").reduce((n, g) => n + g.proposed, 0) : 0,
            lost: e ? groups.filter(g => g.status === "ready" || g.status === "lost" || g.status === "stale").reduce((n, g) => n + g.lost.length, 0) : 0,
            selectedGroups: groups.filter(g => g.selected).length, selectedPoints: groups.filter(g => g.selected).reduce((n, g) => n + g.count, 0),
            nativeGroups: groups.filter(g => g.status === "native" || g.status === "applied").length, readyGroups: groups.filter(g => g.selectable).length };
        const missing = groups.filter(g => g.status !== "native" && g.status !== "applied").map(g => g.label);
        const anchor = this.active ?? this.seed;
        const proposal = e ? { state: e.stale ? "stale" : "current", anchorFrame: e.seed.ref.cvatFrame, generation: e.draft.generation, reason: e.stale ? staleText(e) : "", loss: describeLoss(e.draft) }
            : { state: this.controller && anchor && frame > anchor.ref.cvatFrame ? "pending" : "none", anchorFrame: null, generation: null,
                reason: !anchor ? "Chưa bắt đầu tracking" : frame <= anchor.ref.cvatFrame && !e ? (frame === anchor.ref.cvatFrame ? "Đây là frame anchor" : "Frame trước anchor; chưa có proposal") : this.controller ? "Đang tính proposal…" : "Chưa có proposal cho frame này", loss: "" };
        const grant = w?.grantFor(m.jobId) ?? null, access = w?.writeAccess(m.jobId);
        const applyReason = this.applying ? "Đang Apply…" : this.batch ? "Đang Apply hàng loạt…" : this.frameApplyReason();
        return { frame, index: m.frameNumbers.indexOf(frame), count: m.frameNumbers.length, first: m.frameNumbers[0], last: m.frameNumbers[m.frameNumbers.length - 1],
            anchor: anchor ? { frame: anchor.ref.cvatFrame, generation: this.active === anchor ? this.book.generation : null, done: this.done, total: this.total } : null,
            proposal, groups, counts, frameComplete: missing.length === 0, missingGroups: missing, canConfirm: this.getState().canStart === true && !!this.active,
            apply: { granted: !!grant, grant: grant ? grant.kind === "job" ? `${grant.use === "assisted-pilot" ? "Assisted pilot" : "Test/demo"} · Job ${m.jobId} · frame ${grant.first}–${grant.last} · cấp bởi ${grant.grantedBy}` : "Fixture synthetic" : "",
                notice: grant && (counts.readyGroups > 0 || groups.some(g => g.status === "applied")) ? VISIBILITY_NOTICE : "",
                access: access?.status ?? "unknown", reason: applyReason, canSelected: !applyReason && counts.selectedGroups > 0, canFrame: !applyReason && counts.readyGroups > 0,
                canBatch: !!w && !!grant && !this.applying && !this.batch && this.book.frames().length > 0 && access?.status !== "denied" },
            batch: this.batch ? { done: this.batch.done, total: this.batch.total, frame: this.batch.frame } : null,
            feedback: this.feedback, running: !!this.controller };
    }
    toggleGroup(name, on) {
        const v = this.getFrameView();
        const g = v?.groups.find(x => x.name === name);
        if (!v || !g || !g.selectable)
            return;
        const set = this.selection.get(v.frame) ?? new Set();
        if (on ?? !set.has(name))
            set.add(name);
        else
            set.delete(name);
        this.selection.set(v.frame, set);
        this.emit();
    }
    selectAll(on = true) { const v = this.getFrameView(); if (!v)
        return; this.selection.set(v.frame, new Set(on ? v.groups.filter(g => g.selectable).map(g => g.name) : [])); this.emit(); }
    /** Items of one frame with the given groups; null if not applicable now. */
    itemFor(frame, groups) {
        const e = this.book.entry(frame);
        if (!e || e.stale)
            return null;
        const names = groups === "ready" ? (this.adapter.getMetadata()?.taxonomy.map(t => t.name) ?? []) : groups;
        return { seed: e.seed, draft: e.draft, groups: [...names] };
    }
    stillCurrent(item) { const e = this.book.entry(item.draft.target.cvatFrame); return !this.disposed && !!e && !e.stale && e.draft === item.draft && !this.configChanged(); }
    async revalidate(items) {
        for (const seed of new Set(items.map(i => i.seed))) {
            const r = await this.verify(seed);
            if (r.status !== "valid")
                throw Error(`Anchor frame ${seed.ref.cvatFrame}: ${r.status === "unverified" ? "chưa kiểm được" : "không còn hợp lệ"} (${r.reason}); chưa ghi annotation`);
        }
        return true;
    }
    summary(items, label) {
        const s = this.adapter.getState(), m = this.adapter.getMetadata(), w = this.deps.writer;
        let groups = 0, points = 0, lost = 0, native = 0, occluded = 0;
        for (const i of items) {
            const nat = i.draft.target.cvatFrame === m.currentCvatFrame ? new Set(m.skeletons.map(k => k.labelId)) : new Set();
            for (const p of w.plan(i.draft, m.taxonomy, nat, s.status === "ready" ? s.frame.width : 0, s.status === "ready" ? s.frame.height : 0).filter(p => i.groups.includes(p.name))) {
                if (p.status === "ready") {
                    groups++;
                    points += p.ids.length;
                    occluded += p.occluded.length;
                }
                else if (p.status === "native")
                    native++;
                else
                    lost++;
            }
        }
        const frames = items.map(i => i.draft.target.cvatFrame), anchors = [...new Set(items.map(i => i.seed.ref.cvatFrame))];
        return { groups, points, lost, native, text: `${label} — Apply vào CVAT, job ${m.jobId} (chưa Save)\n` +
                `${frames.length === 1 ? `Frame ${frames[0]}` : `${frames.length} frame: ${frames[0]}–${frames[frames.length - 1]}`}\n` +
                `Ghi: ${groups} nhóm · ${points} landmark.\nBỏ qua: ${lost} nhóm thiếu/lost${frames.length === 1 || m.skeletons.length ? ` · ${native} nhóm đã có native` : ""}; nhóm native trên frame khác được đọc lại và bỏ qua khi ghi.\n` +
                `Visibility kế thừa từ anchor (${points - occluded} Visible, ${occluded} Occluded), CHƯA được xác minh cho frame này: annotator phải kiểm tra/chỉnh theo VF50-BP1 trước khi hoàn thành.\n` +
                `Nguồn: proposal ${this.deps.tracker?.algorithm ?? ""} từ anchor frame ${anchors.join(", ")}; là đề xuất chưa duyệt, không phải gold/QC.\n` +
                `Không tự Save. Bỏ bằng Undo (Ctrl+Z, mỗi frame một bước) hoặc không Save.` };
    }
    reportText(r) {
        const pts = r.written.reduce((n, w) => n + w.points, 0), grp = r.written.reduce((n, w) => n + w.groups.length, 0), frames = r.written.map(w => w.frame);
        const wrote = frames.length ? `Đã ghi ${grp} nhóm (${pts} điểm) vào ${frames.length} frame${frames.length <= 6 ? ` (${frames.join(", ")})` : ` (${frames[0]}–${frames[frames.length - 1]})`}` : "Chưa ghi nhóm nào";
        const skipped = r.skipped.length ? ` · bỏ qua ${r.skipped.length} nhóm` : "";
        if (r.cancelled)
            return { tone: "info", text: "Đã hủy Apply; chưa ghi annotation" };
        if (r.failed && r.unverified.length)
            return { tone: "error", text: `CHƯA XÁC MINH được ghi frame ${r.unverified.join(", ")}: lệnh ghi đã gửi nên frame có thể đã có nhóm mới trong CVAT. Không báo thành công và không tự ghi lại; kiểm tra frame trên CVAT, Undo nếu cần. Lý do: ${r.failed.reason}.${frames.length ? ` Đã xác minh: ${wrote.replace(/^Đã ghi /, "")}.` : ""}${r.notReached.length ? ` Chưa ghi ${r.notReached.length} frame` : ""}` };
        if (r.failed)
            return { tone: "error", text: `${wrote}${skipped}. Dừng ở frame ${r.failed.frame}: ${r.failed.reason}.${r.notReached.length ? ` Chưa ghi ${r.notReached.length} frame` : ""}` };
        if (r.stopped)
            return { tone: "warn", text: `${wrote}${skipped}. Đã dừng; chưa ghi ${r.notReached.length} frame. Apply lại sẽ bỏ qua nhóm đã có` };
        return { tone: frames.length ? "ok" : "info", text: `${wrote}${skipped}.${frames.length ? ` ${VISIBILITY_NOTICE}` : ""} Kiểm tra, chỉnh nếu cần rồi Save trên CVAT` };
    }
    async applyItems(items, label, batch) {
        const w = this.deps.writer, m = this.adapter.getMetadata();
        if (!w || !m || this.applying || this.batch || !items.length)
            return;
        const sum = this.summary(items, label);
        if (!sum.groups) {
            this.feedback = { tone: "warn", text: `Không có nhóm đủ điều kiện để Apply${sum.lost ? ` (${sum.lost} nhóm thiếu/lost)` : ""}`, frame: m.currentCvatFrame };
            this.emit();
            return;
        }
        const controller = new AbortController();
        this.applying = true;
        if (batch)
            this.batch = { controller, done: 0, total: items.length, frame: items[0].draft.target.cvatFrame };
        this.feedback = { tone: "info", text: "Đang kiểm tra trước khi Apply…", frame: m.currentCvatFrame };
        this.emit();
        try {
            const report = await w.write(items, { summary: sum.text, signal: controller.signal, isCurrent: i => this.stillCurrent(i), revalidate: () => this.revalidate(items),
                onProgress: (done, total, frame) => { if (this.batch) {
                    this.batch.done = done;
                    this.batch.total = total;
                    this.batch.frame = frame;
                } this.emit(); } });
            const t = this.reportText(report);
            this.feedback = { ...t, frame: m.currentCvatFrame };
            for (const x of report.written) {
                const set = this.selection.get(x.frame);
                if (set)
                    for (const g of x.groups)
                        set.delete(g);
            }
        }
        catch (error) {
            this.feedback = { tone: "error", text: `Chưa Apply: ${error instanceof Error ? error.message : "bị chặn"}`, frame: m.currentCvatFrame };
        }
        finally {
            this.applying = false;
            this.batch = null;
            this.display();
            this.emit();
        }
    }
    /** Apply the ticked groups of the frame on screen. */
    async applySelected() { const v = this.getFrameView(); if (!v?.apply.canSelected)
        return; const item = this.itemFor(v.frame, v.groups.filter(g => g.selected).map(g => g.name)); if (item)
        await this.applyItems([item], "Nhóm đã chọn", false); }
    /** Apply every eligible group of the frame on screen. */
    async applyFrame() { const v = this.getFrameView(); if (!v?.apply.canFrame)
        return; const item = this.itemFor(v.frame, v.groups.filter(g => g.selectable).map(g => g.name)); if (item)
        await this.applyItems([item], "Toàn bộ frame", false); }
    /** TrackingControls compatibility: the single Apply button applies the ticked groups, else the whole frame. */
    apply() { const v = this.getFrameView(); if (v?.apply.canSelected)
        void this.applySelected();
    else
        void this.applyFrame(); }
    scopeFrames(scope) {
        const m = this.adapter.getMetadata();
        if (!m)
            return [];
        const all = this.book.frames();
        const lo = scope.kind === "from-current" ? m.currentCvatFrame : scope.kind === "range" ? scope.first : -Infinity, hi = scope.kind === "range" ? scope.last : Infinity;
        const anchors = this.book.anchors();
        return all.filter(n => n >= lo && n <= hi && !anchors.has(n));
    }
    /** Numbers shown before a batch: frames with current proposals, eligible groups/landmarks, lost groups, stale frames. */
    previewBatch(scope) {
        const m = this.adapter.getMetadata(), s = this.adapter.getState(), w = this.deps.writer;
        const out = { frames: 0, groups: 0, points: 0, lost: 0, nativeKnown: 0, stale: 0, outside: 0, first: null, last: null, reason: "" };
        if (!m || !w || s.status !== "ready")
            return { ...out, reason: "Chưa sẵn sàng" };
        for (const n of this.scopeFrames(scope)) {
            const e = this.book.entry(n);
            if (!e)
                continue;
            if (e.stale) {
                out.stale++;
                continue;
            }
            if (w.scopeReason(n)) {
                out.outside++;
                continue;
            }
            const nat = n === m.currentCvatFrame ? new Set(m.skeletons.map(k => k.labelId)) : this.nativeLabelsSeen(n);
            const plans = w.plan(e.draft, m.taxonomy, nat, s.frame.width, s.frame.height), ready = plans.filter(p => p.status === "ready");
            out.groups += ready.length;
            out.points += ready.reduce((k, p) => k + p.ids.length, 0);
            out.lost += plans.filter(p => p.status === "lost" || p.status === "blocked").length;
            out.nativeKnown += plans.filter(p => p.status === "native").length;
            if (ready.length) {
                out.frames++;
                out.first ??= n;
                out.last = n;
            }
        }
        if (!out.frames)
            out.reason = out.nativeKnown && !out.stale ? "Mọi nhóm trong phạm vi đã có nhãn native" : out.stale ? "Proposal trong phạm vi đã cũ; Xác nhận frame & tiếp tục để tính lại" : "Không có frame có proposal hợp lệ trong phạm vi";
        return out;
    }
    /** Native label IDs last observed on a frame (approximation for the preview; the writer re-reads before writing). */
    nativeLabelsSeen(frame) {
        const k = this.known.get(frame), m = this.adapter.getMetadata();
        if (!k || !m)
            return new Set();
        try {
            const faces = JSON.parse(k.latest);
            const ids = new Set(faces.flatMap(f => f[1].map(p => p[0])));
            return new Set(m.taxonomy.filter(t => t.points.some(p => ids.has(p.semanticId))).map(t => t.labelId));
        }
        catch {
            return new Set();
        }
    }
    async applyBatch(scope) {
        const items = this.scopeFrames(scope).map(n => this.itemFor(n, "ready")).filter((x) => !!x && !this.deps.writer?.scopeReason(x.draft.target.cvatFrame));
        if (!items.length) {
            this.feedback = { tone: "warn", text: this.previewBatch(scope).reason || "Không có frame để Apply" };
            this.emit();
            return;
        }
        await this.applyItems(items, "Apply hàng loạt", true);
    }
    stopBatch() { this.batch?.controller.abort(); this.emit(); }
    dismissFeedback() { this.feedback = null; this.emit(); }
    dispose() { if (this.disposed)
        return; this.disposed = true; this.observation++; this.clear(); this.display(); this.off(); this.offWriter?.(); this.listeners.clear(); }
}
/** Shown wherever proposals are applied or applied groups are on screen. Visibility is inherited, never measured. */
export const VISIBILITY_NOTICE = "Visibility kế thừa từ anchor, chưa được xác minh: kiểm tra và chỉnh Visible/Occluded từng điểm theo VF50-BP1 trước khi hoàn thành.";
function staleText(e) {
    if (!e.stale)
        return "";
    return e.stale.kind === "edited" ? `Proposal cũ: frame ${e.stale.frame} đã chỉnh sau khi tính (anchor ${e.seed.ref.cvatFrame}). Xác nhận frame ${e.stale.frame} & tiếp tục để tính lại`
        : `Proposal cũ từ anchor ${e.seed.ref.cvatFrame}; đã có anchor mới tại frame ${e.stale.frame}`;
}
