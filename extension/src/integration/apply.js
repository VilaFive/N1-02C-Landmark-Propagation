import { CvatReadOnlyAdapter } from "../adapter/live.js";
import { readLabels, readSkeleton } from "../adapter/cvat-plugin.js";
import { contentHash } from "./lineage.js";
import { parseApplyGrant } from "./apply-permission.js";
import { FIXTURE_WIDTH, FIXTURE_HEIGHT, FIXTURE_FRAMES, verifyFixturePixels } from "./synthetic-fixture.js";
const requireValue = (ok, message) => { if (!ok)
    throw Error(message); };
const signature = (states) => JSON.stringify(states.map(readSkeleton));
const semantic = (f) => JSON.stringify([...f.faces].sort((a, b) => a.faceId < b.faceId ? -1 : a.faceId > b.faceId ? 1 : 0)
    .map(face => [face.faceId, [...face.points].sort((a, b) => a.semanticId - b.semanticId).map(p => [p.semanticId, p.position?.x ?? null, p.position?.y ?? null, p.visibility])]));
/** The only native writer. No save API, REST mutation, raw Redux action or private hook. */
export class SyntheticApplyWriter {
    adapter;
    permission;
    context;
    route;
    confirm;
    pixels;
    grant;
    busy = false;
    applied = new Map();
    history = null;
    historyJob = "";
    visit = 0;
    viewer = "";
    visibility = new Map();
    decisionKey(draft) { const s = this.adapter.getState(); return JSON.stringify([s.status === "ready" ? s.frame.key : null, draft]); }
    choices(draft) { const entry = this.visibility.get(draft.target.cvatFrame); return entry?.key === this.decisionKey(draft) ? entry.values : new Map(); }
    pointBlock(p, width, height) {
        if (p.state !== "proposed" || p.reason !== null)
            return p.reason ?? p.state;
        if (p.seedVisibility === "outside")
            return "Outside";
        if (!p.position)
            return "null";
        if (!Number.isFinite(p.position.x) || !Number.isFinite(p.position.y) || p.position.x < 0 || p.position.y < 0 || p.position.x >= width || p.position.y >= height)
            return "ngoài biên";
        return p.visibility !== "unknown" ? "prediction visibility không hợp lệ" : null;
    }
    /** IDs a bulk Visible must not touch: Occluded in the reviewed seed, or currently decided
     * Occluded on this frame/proposal. Seed visibility is shown, never copied into the target. */
    guarded(draft, values) {
        return new Set(draft.faces.flatMap(f => f.points.filter(p => p.seedVisibility === "occluded" || values.get(p.semanticId) === "occluded").map(p => p.semanticId)));
    }
    visibilityState(draft) {
        if (!draft || !this.grant?.jobs[this.adapter.getMetadata()?.jobId ?? -1])
            return null;
        const values = this.choices(draft), m = this.adapter.getMetadata(), s = this.adapter.getState();
        if (s.status !== "ready")
            return null;
        const guarded = this.guarded(draft, values);
        return { token: this.decisionKey(draft), groups: m.taxonomy.map(g => ({ name: String(g.labelId), ids: g.points.map(p => p.semanticId) })), points: draft.faces.flatMap(f => f.points.map(p => ({ id: p.semanticId, value: values.get(p.semanticId) ?? null,
                blocked: this.pointBlock(p, s.frame.width, s.frame.height), seed: p.seedVisibility, guarded: guarded.has(p.semanticId) }))) };
    }
    /** Returns IDs skipped by a multi-ID Visible. A guarded ID changes to Visible only when it is
     * the single selected ID, i.e. checked and confirmed separately on this frame/proposal. */
    confirmVisibility(draft, ids, value) {
        if (!["visible", "occluded"].includes(value) || !ids.length || ids.some(id => !Number.isInteger(id) || id < 0 || id > 49))
            throw Error("Visibility selection invalid");
        const values = this.choices(draft), guarded = this.guarded(draft, values), bulk = new Set(ids).size > 1, skipped = [];
        for (const id of new Set(ids)) {
            if (value === "visible" && bulk && guarded.has(id)) {
                skipped.push(id);
                continue;
            }
            values.set(id, value);
        }
        this.visibility.set(draft.target.cvatFrame, { key: this.decisionKey(draft), values });
        return skipped.sort((a, b) => a - b);
    }
    listeners = new Set();
    subscribe(listener) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
    emit(e, kind, hasNative) { for (const fn of [...this.listeners])
        try {
            fn({ job: e.job, frame: e.frame, kind, hasNative });
        }
        catch { /* isolated consumer */ } }
    constructor(adapter, permission, grant, context, route, confirm, pixels) {
        this.adapter = adapter;
        this.permission = permission;
        this.context = context;
        this.route = route;
        this.confirm = confirm;
        this.pixels = pixels;
        this.permission = structuredClone(permission);
        this.grant = grant ? parseApplyGrant(grant) : null;
    }
    reason(draft) {
        const s = this.adapter.getState(), m = this.adapter.getMetadata(), r = this.route();
        if (this.busy)
            return "Đang Apply; chờ CVAT cập nhật";
        if (!m || s.status !== "ready" || !draft)
            return "Chưa có draft tại frame này";
        const g = this.grant?.jobs[m.jobId], p = this.permission.jobs[m.jobId];
        if (!g || this.grant?.origin !== r.origin || r.origin !== this.permission.origin || m.cvatVersion !== this.grant.version || r.path !== `/tasks/${m.taskId}/jobs/${m.jobId}` || g.taskId !== m.taskId || g.sequenceId !== s.frame.key.sequenceId || p?.sequenceId !== g.sequenceId || p.readPixels !== true || !p.ungroupedDriverId || !g.frames.includes(m.currentCvatFrame))
            return "Apply chỉ được cấp riêng cho frame synthetic";
        if (!this.context())
            return "Chưa có public CVAT writer";
        if (!this.pixels || s.frame.width !== FIXTURE_WIDTH || s.frame.height !== FIXTURE_HEIGHT || m.frameNumbers.length !== FIXTURE_FRAMES || m.frameNumbers.some((n, i) => n !== i || p.originalFrames[n] !== i))
            return "Chưa khớp cấu trúc fixture synthetic đã biết";
        const committed = this.applied.get(m.currentCvatFrame);
        if (committed?.job === m.jobId && committed.pending)
            return "Đã thêm annotation; chờ đồng bộ CVAT, không Apply lại";
        if ([...this.applied.values()].some(e => e.job === m.jobId && e.pending && !e.verified))
            return "Chờ xác minh collection sau Apply; chưa ghi thêm";
        if (m.skeletons.length || s.frame.faces.length)
            return "Target đã có nhãn native; không ghi đè";
        if (draft.target.cvatFrame !== m.currentCvatFrame || draft.target.originalFrame !== m.originalFrame || draft.target.sequenceId !== g.sequenceId || draft.faces.length !== 1 || draft.faces[0].faceId !== p.ungroupedDriverId)
            return "Draft/mapping/driver không khớp";
        const pts = draft.faces[0].points;
        if (pts.length !== 50 || new Set(pts.map(p => p.semanticId)).size !== 50 || pts.some(p => !Number.isInteger(p.semanticId) || p.semanticId < 0 || p.semanticId > 49))
            return "Apply cần đủ 50 điểm và ID duy nhất";
        const blocked = pts.map(p => ({ id: p.semanticId, reason: this.pointBlock(p, s.frame.width, s.frame.height) })).filter(p => p.reason);
        if (blocked.length)
            return `Apply cần đủ 50 điểm; bị chặn: ${blocked.map(p => `ID ${p.id} (${p.reason})`).join(", ")}. Sửa native rồi review/reseed`;
        const missing = pts.filter(p => !this.choices(draft).has(p.semanticId)).map(p => p.semanticId).sort((a, b) => a - b);
        if (missing.length)
            return `Chưa xác nhận visibility: ID ${missing.join(", ")}`;
        return null;
    }
    /** Follow the public global history, including transitions on other/empty frames.
     * A recorded Apply owns its creation prefix; a later revisit must never replace it.
     * Missing/ambiguous history cannot prove an Undo. Exact IDs/content are still checked below.
     */
    observeHistory(history, job) {
        if (this.historyJob !== job) {
            this.history = null;
            this.historyJob = job;
        }
        this.history = history ? structuredClone(history) : null;
        if (!history)
            return;
        for (const e of this.applied.values()) {
            const owned = e.history?.undo;
            if (!owned)
                continue;
            const count = owned.length - history.undo.length;
            if (e.state !== "undo" && count > 0 && JSON.stringify(history.undo) === JSON.stringify(owned.slice(0, -count)) &&
                JSON.stringify(history.redo.slice(-count)) === JSON.stringify(owned.slice(-count).reverse())) {
                e.state = "undo";
                e.undoHistory = structuredClone(history);
            }
        }
    }
    /** Preserve exact Apply deltas across visits/Save. Only a proven native Undo may remove them. */
    observeNative() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (s.status !== "ready" || !m)
            return null;
        const viewer = `${m.taskId}/${m.jobId}/${m.currentCvatFrame}`;
        if (viewer !== this.viewer) {
            this.viewer = viewer;
            this.visit++;
        }
        const history = this.context()?.store.getState().annotation.annotations.history;
        // UI history can lag the collection after a failed refresh; it is a retry hint only.
        const e = this.applied.get(m.currentCvatFrame);
        if (!e || e.job !== m.jobId || e.task !== m.taskId)
            return null;
        if (e.checking)
            return "pending";
        if (e.pending && !e.verified) {
            const observed = JSON.stringify([this.visit, s.frame.key, history]);
            if (observed !== e.observed) {
                const api = this.context(), job = api?.store.getState().annotation.job.instance;
                if (api && job)
                    void this.reconcile(e, api, job);
            }
            return "pending";
        }
        if (m.skeletons.length === 7 && m.skeletons.map(s => s.clientId).sort((a, b) => a - b).join() === e.ids.join() && semantic(s.frame) === e.content) {
            e.state = "applied";
            e.undoHistory = null;
            e.pending = false;
            e.verified = true;
            return "applied";
        }
        if (!m.skeletons.length && !s.frame.faces.length) {
            if (e.state === "undo" && e.verified && !e.pending && e.observed === JSON.stringify([this.visit, s.frame.key, history]))
                return "undo";
            e.pending = true;
            e.verified = false;
            const api = this.context(), job = api?.store.getState().annotation.job.instance;
            if (api && job)
                void this.reconcile(e, api, job);
            return "pending";
        }
        // The adapter may still show the pre-put snapshot or an incomplete refresh. Do not
        // mistake it for a correction: compare the authoritative public collection first.
        if (e.pending) {
            const observed = JSON.stringify([this.visit, s.frame.key, history]);
            if (!e.checking && observed !== e.observed) {
                const api = this.context(), job = api?.store.getState().annotation.job.instance;
                if (api && job)
                    void this.reconcile(e, api, job);
            }
            return "pending";
        }
        this.invalidateFrom(m.currentCvatFrame);
        return null;
    }
    status() {
        const m = this.adapter.getMetadata();
        if (!m)
            return "";
        const e = this.applied.get(m.currentCvatFrame);
        return e && e.job === m.jobId && e.task === m.taskId ? (e.pending ? `Đã thêm annotation; chờ đồng bộ CVAT${e.refreshError ? " (refresh lỗi)" : ""}. Đổi frame rồi quay lại; không Apply lại` : e.state === "applied" ? "Đã Apply · proposal chưa duyệt; Undo/Save native" : "Đã Undo Apply · draft gốc còn nguyên") : "";
    }
    async reconcile(e, api, job) {
        e.checking = true;
        e.verified = false;
        const observed = this.adapter.getState();
        e.observed = JSON.stringify([this.visit, observed.status === "ready" ? observed.frame.key : null, api.store.getState().annotation.annotations.history]);
        const current = () => this.applied.get(e.frame) === e && this.context() === api && api.store.getState().annotation.job.instance === job && job.id === e.job && this.route().path === `/tasks/${e.task}/jobs/${e.job}`;
        try {
            const history = job.actions?.get ? await job.actions.get() : undefined;
            if (!current())
                return;
            const raw = await job.annotations.get(e.frame, true, []);
            if (!current())
                return;
            const after = job.actions?.get ? await job.actions.get() : undefined;
            if (!current())
                return;
            if (JSON.stringify(history) !== JSON.stringify(after))
                throw Error("Collection history changed during readback");
            this.observeHistory(history, `${e.task}/${e.job}`);
            const checker = new CvatReadOnlyAdapter(this.permission);
            checker.update(this.permission.origin, { ...e.snapshot, skeletons: raw.map(readSkeleton) });
            const state = checker.getState();
            checker.dispose();
            const exact = state.status === "ready" && raw.length === 7 && raw.map(s => s.clientID).sort((a, b) => a - b).join() === e.ids.join() && semantic(state.frame) === e.content;
            let editedAfterUndo = false;
            if (e.state === "undo" && e.undoHistory && history) {
                let prefix = 0;
                while (prefix < e.undoHistory.undo.length && prefix < history.undo.length && JSON.stringify(e.undoHistory.undo[prefix]) === JSON.stringify(history.undo[prefix]))
                    prefix++;
                editedAfterUndo = history.undo.slice(prefix).some(action => action[1] === e.frame);
            }
            if (!exact && !(raw.length === 0 && e.state === "undo" && e.undoHistory && history && !editedAfterUndo)) {
                this.invalidateFrom(e.frame);
                this.emit(e, "correction", raw.length > 0);
                return;
            }
            e.verified = true;
            if (exact) {
                e.state = "applied";
                e.undoHistory = null;
                const live = this.adapter.getState(), meta = this.adapter.getMetadata();
                if (live.status === "ready" && meta?.currentCvatFrame === e.frame && meta.skeletons.map(s => s.clientId).sort((a, b) => a - b).join() === e.ids.join() && semantic(live.frame) === e.content)
                    e.pending = false;
            }
            else if (e.state === "undo")
                e.pending = false;
            if (exact && !e.history && history?.undo.at(-1)?.[0] === "Created objects" && history.undo.at(-1)?.[1] === e.frame)
                e.history = structuredClone(history);
            const observed = this.adapter.getState();
            e.observed = JSON.stringify([this.visit, observed.status === "ready" ? observed.frame.key : null, api.store.getState().annotation.annotations.history]);
            this.emit(e, "pending", raw.length > 0);
        }
        catch {
            if (current()) {
                e.verified = false;
                this.emit(e, "pending", false);
            } /* Retry only on a new native visit/history observation, never retry put. */
        }
        finally {
            e.checking = false;
        }
    }
    invalidateFrom(frame) { for (const n of this.visibility.keys())
        if (n >= frame)
            this.visibility.delete(n); for (const n of this.applied.keys())
        if (n >= frame)
            this.applied.delete(n); }
    reset() { this.visibility.clear(); this.applied.clear(); this.history = null; this.historyJob = ""; this.viewer = ""; this.visit++; }
    async apply(input) {
        const reason = this.reason(input.draft);
        if (reason)
            throw Error(reason);
        requireValue(!input.signal?.aborted && input.isCurrent(), "Draft stale");
        const seed = structuredClone(input.seed), draft = structuredClone(input.draft), m = this.adapter.getMetadata(), s = this.adapter.getState();
        if (s.status !== "ready")
            throw Error("Target không sẵn sàng");
        requireValue(seed.guideline === "VF50-BP1" && seed.ref.sequenceId === s.frame.key.sequenceId && seed.frame.key.sequenceId === s.frame.key.sequenceId && seed.frame.width === s.frame.width && seed.frame.height === s.frame.height && seed.ref.cvatFrame < m.currentCvatFrame, "Seed identity/dimensions không khớp target");
        const sourceIndex = m.frameNumbers.indexOf(seed.ref.cvatFrame), targetIndex = m.frameNumbers.indexOf(m.currentCvatFrame), mapping = this.permission.jobs[m.jobId].originalFrames;
        requireValue(sourceIndex >= 0 && targetIndex > sourceIndex && m.frameNumbers.slice(sourceIndex, targetIndex + 1).every((n, i, ns) => !m.deletedCvatFrames?.includes(n) && (!i || n === ns[i - 1] + 1 && mapping[n] === mapping[ns[i - 1]] + 1)), "Mapping seed-target có gap/frame xóa");
        const targetKey = JSON.stringify(s.frame.key), generation = draft.generation, visibility = new Map(this.choices(input.draft));
        const visibilityKey = this.decisionKey(input.draft);
        requireValue(draft.humanSeed.contentHash === seed.ref.contentHash && draft.humanSeed.sequenceId === seed.ref.sequenceId && draft.humanSeed.cvatFrame === seed.ref.cvatFrame && draft.humanSeed.originalFrame === seed.ref.originalFrame && draft.hops === draft.target.originalFrame - seed.ref.originalFrame && draft.parentOriginalFrame === draft.target.originalFrame - 1 && Number.isSafeInteger(generation) && generation > 0, "Lineage không khớp seed");
        requireValue(draft.faces.every(f => f.points.every(p => p.seedVisibility === seed.frame.faces.find(h => h.faceId === f.faceId)?.points.find(h => h.semanticId === p.semanticId)?.visibility)), "Seed visibility không khớp lineage");
        const viewer = `${m.taskId}/${m.jobId}/${m.currentCvatFrame}`;
        if (viewer !== this.viewer) {
            this.viewer = viewer;
            this.visit++;
        }
        this.busy = true;
        try {
            const api = this.context();
            if (!api)
                throw Error("Public API đã đóng");
            const job = api.store.getState().annotation.job.instance;
            const guard = () => {
                const now = this.adapter.getState(), a = api.store.getState().annotation, r = this.route(), g = this.grant?.jobs[m.jobId];
                requireValue(visibilityKey === this.decisionKey(input.draft) && JSON.stringify([...visibility]) === JSON.stringify([...this.choices(input.draft)]) && !input.signal?.aborted && input.isCurrent() && this.context() === api && a.job.instance === job && job.id === m.jobId && job.taskId === m.taskId && now.status === "ready" && JSON.stringify(now.frame.key) === targetKey && !a.job.fetching && !a.player.frame.fetching && a.annotations.initialized && !a.annotations.filters.length && a.player.frame.number === m.currentCvatFrame && !a.annotations.states.length && r.origin === this.grant?.origin && r.path === `/tasks/${m.taskId}/jobs/${m.jobId}` && g?.frames.includes(m.currentCvatFrame), "Seed/target/quyền đã đổi; hủy Apply");
            };
            guard();
            for (const n of [seed.ref.cvatFrame, m.currentCvatFrame]) {
                const read = await this.pixels.readFrame(n, input.signal ?? new AbortController().signal);
                guard();
                requireValue(read.cvatFrame === n && read.originalFrame === n, "Fixture frame mapping không khớp");
                await verifyFixturePixels(n, read.pixels);
                guard();
            }
            const rawSeed = await job.annotations.get(seed.ref.cvatFrame, true, []);
            guard();
            const seedSignature = signature(rawSeed);
            const frameNumbers = [...m.frameNumbers], snapshot = { version: m.cvatVersion, jobId: m.jobId, taskId: m.taskId, frame: seed.ref.cvatFrame, startFrame: job.startFrame, stopFrame: job.stopFrame, frameNumbers, width: seed.frame.width, height: seed.frame.height, filename: "apply-seed-check", loading: false, annotationsReady: true, filtersActive: false, deleted: false, deletedFrames: [...(m.deletedCvatFrames ?? [])], labels: readLabels(job.labels), skeletons: rawSeed.map(readSkeleton) };
            const checker = new CvatReadOnlyAdapter(this.permission);
            checker.update(this.permission.origin, snapshot);
            const checked = checker.getState();
            checker.dispose();
            requireValue(checked.status === "ready" && this.permission.jobs[m.jobId].originalFrames[seed.ref.cvatFrame] === seed.ref.originalFrame && await contentHash(checked.frame) === seed.ref.contentHash, "Seed native không còn khớp review");
            guard();
            // Re-read both collections after the asynchronous digest. Final checks/put share a JS turn.
            const seedAgain = await job.annotations.get(seed.ref.cvatFrame, true, []);
            guard();
            requireValue(signature(seedAgain) === seedSignature, "Seed đã đổi trong lúc kiểm");
            const target = await job.annotations.get(m.currentCvatFrame, true, []);
            guard();
            requireValue(!target.length, "Target đã có annotation; không ghi đè");
            const chosen = (v) => [...visibility].filter(e => e[1] === v).map(e => e[0]).sort((a, b) => a - b);
            const seedOccluded = draft.faces.flatMap(f => f.points.filter(p => p.seedVisibility === "occluded").map(p => p.semanticId)).sort((a, b) => a - b);
            const madeVisible = seedOccluded.filter(id => visibility.get(id) === "visible");
            if (!this.confirm(`Apply SYNTHETIC đã kiểm pixel, job ${m.jobId}, frame ${m.currentCvatFrame}, 50 điểm, generation ${generation}?\nSeed frame ${seed.ref.cvatFrame}, hash ${seed.ref.contentHash.slice(0, 12)}; ${draft.algorithm}.\n${chosen("visible").length} Visible, ${chosen("occluded").length} Occluded${chosen("occluded").length ? ` (ID ${chosen("occluded").join(", ")})` : ""} do người gán xác nhận${madeVisible.length ? `; seed Occluded được xác nhận riêng là Visible: ID ${madeVisible.join(", ")}` : ""}; lost/Outside bị chặn. Proposal vẫn chưa duyệt; Undo/Save native, không tự Save.`))
                return "cancelled";
            const make = (value) => new api.core.classes.ObjectState({ objectType: "shape", frame: m.currentCvatFrame, attributes: {}, zOrder: 0, occluded: false, outside: false, source: "auto", ...value });
            const objects = m.taxonomy.map(binding => {
                const label = job.labels.find(l => l.id === binding.labelId);
                return make({ shapeType: "skeleton", label, points: [], elements: binding.points.map(b => {
                        const p = draft.faces[0].points.find(p => p.semanticId === b.semanticId);
                        return make({ shapeType: "points", label: label.structure.sublabels.find(l => l.id === b.labelId), points: [p.position.x, p.position.y], occluded: visibility.get(p.semanticId) === "occluded" });
                    }) });
            });
            guard();
            requireValue(input.revalidate && await input.revalidate(), "Bằng chứng review đã thu hồi hoặc không còn khớp");
            guard();
            const finalSeed = await job.annotations.get(seed.ref.cvatFrame, true, []);
            guard();
            requireValue(signature(finalSeed) === seedSignature, "Seed đổi sau kiểm review");
            const finalTarget = await job.annotations.get(m.currentCvatFrame, true, []);
            guard();
            requireValue(!finalTarget.length, "Target đã có annotation; không ghi đè");
            input.onWriting?.();
            const ids = await job.annotations.put(objects);
            const committed = { job: m.jobId, task: m.taskId, frame: m.currentCvatFrame, ids: [...ids].sort((a, b) => a - b), state: "applied", history: null, undoHistory: null, pending: true, verified: false, checking: true, observed: "", refreshError: false,
                snapshot: { ...snapshot, frame: m.currentCvatFrame }, content: semantic({ ...seed.frame, faces: draft.faces.map(f => ({ faceId: f.faceId, points: f.points.map(p => ({ ...p, visibility: visibility.get(p.semanticId) })) })) }) };
            this.applied.set(m.currentCvatFrame, committed);
            try {
                const history = job.actions?.get ? await job.actions.get() : undefined;
                if (history?.undo.at(-1)?.[0] === "Created objects" && history.undo.at(-1)?.[1] === m.currentCvatFrame) {
                    committed.history = structuredClone(history);
                    this.observeHistory(history, `${m.taskId}/${m.jobId}`);
                }
            }
            catch { /* Missing history cannot prove Undo; readback still stays pending. */ }
            // Refresh only the same live job/frame. A late completion must not navigate a different job.
            const a = api.store.getState().annotation, r = this.route();
            try {
                if (this.context() === api && a.job.instance === job && a.player.frame.number === m.currentCvatFrame && r.path === `/tasks/${m.taskId}/jobs/${m.jobId}`)
                    await api.dispatch(api.actionCreators.changeFrameAsync(m.currentCvatFrame, false, undefined, true));
            }
            catch {
                committed.refreshError = true;
            }
            // A successful put must not be reported as an uncommitted retryable failure.
            if (committed.pending)
                await this.reconcile(committed, api, job);
            else
                committed.checking = false;
            return committed.pending ? "pending" : "applied";
        }
        finally {
            this.busy = false;
        }
    }
}
