import { CvatReadOnlyAdapter } from "../adapter/live.js";
import { readLabels, readSkeleton } from "../adapter/cvat-plugin.js";
import { parseApplyGrant, parseJobApplyGrant, forbiddenName } from "./apply-permission.js";
import { FIXTURE_WIDTH, FIXTURE_HEIGHT, FIXTURE_FRAMES, verifyFixturePixels } from "./synthetic-fixture.js";
const requireValue = (ok, message) => { if (!ok)
    throw Error(message); };
/** Exact semantic content of native faces (IDs, coordinates, visibility), independent of client IDs/order. */
export function nativeSignature(faces) {
    return JSON.stringify([...faces].sort((a, b) => a.faceId < b.faceId ? -1 : a.faceId > b.faceId ? 1 : 0)
        .map(f => [f.faceId, [...f.points].sort((a, b) => a.semanticId - b.semanticId).map(p => [p.semanticId, p.position?.x ?? null, p.position?.y ?? null, p.visibility])]));
}
/** Exact content of one skeleton group inside native faces; "" when the group has no native points. */
export function groupSignature(faces, ids) {
    const set = new Set(ids), pts = faces.flatMap(f => f.points.filter(p => set.has(p.semanticId)).map(p => [f.faceId, p.semanticId, p.position?.x ?? null, p.position?.y ?? null, p.visibility]));
    return pts.length ? JSON.stringify(pts.sort((a, b) => a[1] - b[1])) : "";
}
/**
 * VF-FINAL native writer. The only write is CVAT's public plugin API `job.annotations.put`; no Save, REST
 * mutation, Redux action or private hook. Writes only groups the annotator chose that are fully proposed and
 * have no native skeleton on that frame yet: existing native labels are never overwritten or duplicated and
 * lost points never become coordinates. Visibility of each written point is the anchor's (Visible/Occluded),
 * stated in the single confirmation. Each frame is one put, read back and verified before the next.
 */
export class NativeApplyWriter {
    adapter;
    permission;
    context;
    route;
    confirm;
    pixels;
    fetcher;
    synthetic;
    jobGrant;
    busy = false;
    provenance = new Map();
    listeners = new Set();
    access = new Map();
    constructor(adapter, permission, grants, context, route, confirm, pixels, fetcher) {
        this.adapter = adapter;
        this.permission = permission;
        this.context = context;
        this.route = route;
        this.confirm = confirm;
        this.pixels = pixels;
        this.fetcher = fetcher;
        this.permission = structuredClone(permission);
        this.synthetic = grants.synthetic ? parseApplyGrant(grants.synthetic) : null;
        this.jobGrant = grants.job ? parseJobApplyGrant(grants.job) : null;
    }
    subscribe(fn) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
    emit(e) { for (const fn of [...this.listeners])
        try {
            fn(e);
        }
        catch { /* isolated consumer */ } }
    get writing() { return this.busy; }
    /** Which grant covers the job on screen (or null). Synthetic needs the known fixture; job grants need the Lead's grant. */
    grantFor(jobId) {
        const s = this.synthetic?.jobs[jobId];
        if (s)
            return { kind: "synthetic", frames: s.frames };
        const j = this.jobGrant?.jobs[jobId];
        return j ? { kind: "job", use: this.jobGrant.use, first: j.first, last: j.last, grantedBy: this.jobGrant.grantedBy, grantedAt: this.jobGrant.grantedAt } : null;
    }
    covers(jobId, frame) {
        const s = this.synthetic?.jobs[jobId];
        if (s)
            return s.frames.includes(frame);
        const j = this.jobGrant?.jobs[jobId];
        return !!j && frame >= j.first && frame <= j.last;
    }
    /** Synchronous scope check for the job on screen; frame optional. null = allowed so far. */
    scopeReason(frame) {
        const s = this.adapter.getState(), m = this.adapter.getMetadata(), r = this.route();
        if (!m || s.status !== "ready")
            return "Chưa đọc được job";
        const p = this.permission.jobs[m.jobId], syn = this.synthetic?.jobs[m.jobId], job = this.jobGrant?.jobs[m.jobId];
        if (!syn && !job)
            return "Job này chưa được Lead cấp quyền Apply";
        const origin = syn ? this.synthetic.origin : this.jobGrant.origin, taskId = syn?.taskId ?? job.taskId, sequenceId = syn?.sequenceId ?? job.sequenceId;
        if (origin !== r.origin || r.origin !== this.permission.origin || m.cvatVersion !== "2.83.0" || r.path !== `/tasks/${m.taskId}/jobs/${m.jobId}` || taskId !== m.taskId)
            return "Quyền Apply không khớp job/task đang mở";
        if (!p || p.readPixels !== true || !p.ungroupedDriverId || p.sequenceId !== sequenceId || sequenceId !== s.frame.key.sequenceId)
            return "Quyền Apply không khớp quyền đọc của job";
        if (syn && (!this.pixels || s.frame.width !== FIXTURE_WIDTH || s.frame.height !== FIXTURE_HEIGHT || m.frameNumbers.length !== FIXTURE_FRAMES || m.frameNumbers.some((n, i) => n !== i || p.originalFrames[n] !== i)))
            return "Chưa khớp cấu trúc fixture synthetic đã biết";
        if (!this.context())
            return "Chưa có CVAT public API";
        if (frame !== undefined && !this.covers(m.jobId, frame))
            return `Frame ${frame} nằm ngoài phạm vi quyền Apply`;
        const a = this.access.get(m.jobId);
        if (a && a.status === "denied")
            return a.reason;
        return null;
    }
    writeAccess(jobId) { return this.access.get(jobId) ?? { status: "unknown", reason: "" }; }
    /** Best-effort check that the logged-in CVAT account may edit this job (owner/assignee/admin). CVAT still decides at Save. */
    inflight = new Map();
    async checkWriteAccess(meta) {
        const cached = this.access.get(meta.jobId);
        if (cached && (cached.status === "ok" || cached.status === "denied"))
            return cached;
        const running = this.inflight.get(meta.jobId);
        if (running)
            return running;
        const p = this.readAccess(meta).finally(() => this.inflight.delete(meta.jobId));
        this.inflight.set(meta.jobId, p);
        return p;
    }
    async readAccess(meta) {
        if (!this.fetcher) {
            const a = { status: "ok", reason: "", user: "" };
            this.access.set(meta.jobId, a);
            return a;
        }
        this.access.set(meta.jobId, { status: "checking", reason: "Đang kiểm quyền ghi của tài khoản CVAT" });
        try {
            const get = async (path) => { const r = await this.fetcher(new URL(path, this.permission.origin).href, { credentials: "same-origin", redirect: "error", headers: { Accept: "application/vnd.cvat+json" } }); if (!r.ok)
                throw Error(`HTTP ${r.status}`); return r.json(); };
            const [user, job, task] = await Promise.all([get("/api/users/self"), get(`/api/jobs/${meta.jobId}`), get(`/api/tasks/${meta.taskId}`)]);
            requireValue(job?.task_id === meta.taskId && task?.id === meta.taskId && Number.isSafeInteger(user?.id), "Thông tin job/task không khớp");
            // Manual, gold, QC and R02 evaluation jobs never receive Apply, whatever the grant says.
            if (this.jobGrant?.jobs[meta.jobId] && (forbiddenName(task?.name) || forbiddenName(job?.name))) {
                const a = { status: "denied", user: String(user.username ?? ""), reason: "Task/job này có tên thuộc nhánh Manual/gold/QC/R02; Apply bị cấm. Nếu đây là job Assisted đúng, nhờ Lead đổi tên task rồi cấp lại" };
                this.access.set(meta.jobId, a);
                return a;
            }
            const me = user.id, admin = user.is_superuser === true || (Array.isArray(user.groups) && user.groups.includes("admin"));
            let ok = admin || task.owner?.id === me || task.assignee?.id === me || job.assignee?.id === me;
            if (!ok && Number.isSafeInteger(task.project_id)) {
                const project = await get(`/api/projects/${task.project_id}`);
                ok = project.owner?.id === me || project.assignee?.id === me;
            }
            const a = ok ? { status: "ok", reason: "", user: String(user.username ?? "") } : { status: "denied", user: String(user.username ?? ""), reason: `Tài khoản CVAT ${user.username ?? ""} không phải chủ task, người được giao job/task hoặc admin; CVAT sẽ từ chối Save. Đăng nhập đúng tài khoản hoặc nhờ Lead giao job` };
            this.access.set(meta.jobId, a);
            return a;
        }
        catch (error) {
            const a = { status: "error", reason: `Chưa kiểm được quyền ghi CVAT (${error instanceof Error ? error.message : "lỗi đọc"}); thử lại` };
            this.access.set(meta.jobId, a);
            return a;
        }
    }
    pointBlock(p, width, height) {
        if (p.state !== "proposed" || p.reason !== null || !p.position)
            return p.reason === "seed-outside" ? "Outside ở anchor" : "lost";
        if (!Number.isFinite(p.position.x) || !Number.isFinite(p.position.y) || p.position.x < 0 || p.position.y < 0 || p.position.x >= width || p.position.y >= height)
            return "ngoài biên";
        if (p.seedVisibility !== "visible" && p.seedVisibility !== "occluded")
            return "visibility anchor không rõ";
        return null;
    }
    /** Per-group eligibility for one draft against the native labels of its frame. Pure. */
    plan(draft, taxonomy, nativeLabelIds, width, height) {
        const face = draft.faces.length === 1 ? draft.faces[0] : null;
        return taxonomy.map(g => {
            const ids = g.points.map(p => p.semanticId);
            if (nativeLabelIds.has(g.labelId))
                return { name: g.name, ids, status: "native", reason: "Đã có nhãn native", proposed: 0, lost: [], occluded: [] };
            if (!face)
                return { name: g.name, ids, status: "blocked", reason: "Chỉ hỗ trợ một người lái", proposed: 0, lost: [], occluded: [] };
            const pts = ids.map(id => face.points.find(p => p.semanticId === id));
            const blocked = pts.map((p, i) => ({ id: ids[i], why: p ? this.pointBlock(p, width, height) : "thiếu" })).filter(x => x.why);
            const lost = blocked.map(x => x.id), proposed = ids.length - lost.length, occluded = pts.filter(p => p?.seedVisibility === "occluded").map(p => p.semanticId);
            if (blocked.length)
                return { name: g.name, ids, status: "lost", reason: `Thiếu ${blocked.length}/${ids.length} điểm (ID ${lost.join(", ")}: ${[...new Set(blocked.map(x => x.why))].join(", ")}); gán nhóm này bằng CVAT`, proposed, lost, occluded };
            return { name: g.name, ids, status: "ready", reason: "", proposed, lost: [], occluded };
        });
    }
    provenanceOf(jobId, frame) { return this.provenance.get(`${jobId}:${frame}`) ?? null; }
    reset() { this.provenance.clear(); this.access.clear(); this.inflight.clear(); }
    /** Native faces of one frame as read from the public collection (same normalization as the live adapter). */
    facesOf(raw, meta, job, frame, width, height) {
        const checker = new CvatReadOnlyAdapter(this.permission);
        checker.update(this.permission.origin, { version: meta.cvatVersion, jobId: meta.jobId, taskId: meta.taskId, frame, startFrame: job.startFrame, stopFrame: job.stopFrame, frameNumbers: [...meta.frameNumbers],
            width, height, filename: "apply-check", loading: false, annotationsReady: true, filtersActive: false, deleted: false, deletedFrames: [...(meta.deletedCvatFrames ?? [])], labels: readLabels(job.labels), skeletons: raw.map(readSkeleton) });
        const state = checker.getState();
        checker.dispose();
        if (state.status !== "ready")
            throw Error(`Nhãn native frame ${frame} không đọc được (${state.reason})`);
        return [...state.frame.faces];
    }
    /**
     * Write the chosen groups of each item, frame by frame. One confirmation for the whole call. Stops at the first
     * failure or on abort and reports exactly what was written. isCurrent(item) must re-check lineage/staleness.
     */
    async write(items, opts) {
        const report = { written: [], skipped: [], failed: null, unverified: [], stopped: false, cancelled: false, notReached: items.map(i => i.draft.target.cvatFrame) };
        // Claimed synchronously, before any await: two concurrent calls can never both reach put.
        requireValue(!this.busy, "Đang Apply; chờ xong");
        this.busy = true;
        try {
            const m = this.adapter.getMetadata(), s = this.adapter.getState();
            requireValue(m && s.status === "ready" && items.length > 0, "Chưa có gì để Apply");
            const scope = this.scopeReason();
            requireValue(scope === null, scope ?? "");
            for (const i of items) {
                const r = this.scopeReason(i.draft.target.cvatFrame);
                requireValue(r === null, r ?? "");
            }
            const meta = m, width = s.status === "ready" ? s.frame.width : 0, height = s.status === "ready" ? s.frame.height : 0, p = this.permission.jobs[meta.jobId];
            const access = await this.checkWriteAccess(meta);
            requireValue(access.status === "ok", access.reason);
            const api = this.context();
            requireValue(api, "Public API đã đóng");
            const job = api.store.getState().annotation.job.instance;
            requireValue(job && job.id === meta.jobId && job.taskId === meta.taskId, "Job đã đổi");
            const guard = () => {
                const a = api.store.getState().annotation, r = this.route();
                requireValue(!opts.signal?.aborted, "aborted");
                requireValue(this.context() === api && a.job.instance === job && r.path === `/tasks/${meta.taskId}/jobs/${meta.jobId}` && r.origin === this.permission.origin, "Job/route đã đổi; dừng Apply");
                requireValue(!a.job.saving, "CVAT đang Save; dừng Apply");
            };
            guard();
            const seeds = new Map();
            for (const item of items) {
                const seed = item.seed, draft = item.draft, frame = draft.target.cvatFrame;
                requireValue(seed.guideline === "VF50-BP1" && s.status === "ready" && seed.ref.sequenceId === s.frame.key.sequenceId && seed.frame.width === width && seed.frame.height === height && seed.ref.cvatFrame < frame, "Seed identity/kích thước không khớp target");
                const si = meta.frameNumbers.indexOf(seed.ref.cvatFrame), ti = meta.frameNumbers.indexOf(frame);
                requireValue(si >= 0 && ti > si && meta.frameNumbers.slice(si, ti + 1).every((n, i, ns) => !meta.deletedCvatFrames?.includes(n) && (!i || n === ns[i - 1] + 1 && p.originalFrames[n] === p.originalFrames[ns[i - 1]] + 1)), "Mapping anchor-target có gap/frame xóa");
                requireValue(draft.humanSeed.contentHash === seed.ref.contentHash && draft.humanSeed.cvatFrame === seed.ref.cvatFrame && draft.humanSeed.originalFrame === seed.ref.originalFrame && draft.target.originalFrame === p.originalFrames[frame] && draft.hops === draft.target.originalFrame - seed.ref.originalFrame && draft.faces.length === 1 && draft.faces[0].faceId === p.ungroupedDriverId, "Lineage/driver không khớp anchor");
                requireValue(draft.faces.every(f => f.points.every(pt => pt.seedVisibility === seed.frame.faces.find(h => h.faceId === f.faceId)?.points.find(h => h.semanticId === pt.semanticId)?.visibility)), "Visibility anchor không khớp lineage");
                seeds.set(String(seed.ref.cvatFrame), seed.ref.contentHash);
            }
            if (this.synthetic?.jobs[meta.jobId]) {
                for (const n of new Set(items.flatMap(i => [i.seed.ref.cvatFrame, i.draft.target.cvatFrame]))) {
                    const read = await this.pixels.readFrame(n, opts.signal ?? new AbortController().signal);
                    guard();
                    requireValue(read.cvatFrame === n && read.originalFrame === n, "Fixture frame mapping không khớp");
                    await verifyFixturePixels(n, read.pixels);
                    guard();
                }
            }
            // Authority of every anchor (self: native seed unchanged; independent: review proof) before any put.
            requireValue(await opts.revalidate(), "Anchor không còn hợp lệ; chưa ghi annotation");
            guard();
            const anchorSig = new Map();
            for (const n of new Set(items.map(i => i.seed.ref.cvatFrame))) {
                anchorSig.set(n, JSON.stringify((await job.annotations.get(n, true, [])).map(readSkeleton)));
                guard();
            }
            if (!this.confirm(opts.summary)) {
                report.cancelled = true;
                return report;
            }
            for (let k = 0; k < items.length; k++) {
                const item = items[k], draft = item.draft, frame = draft.target.cvatFrame;
                try {
                    guard();
                }
                catch (error) {
                    report.stopped = opts.signal?.aborted === true;
                    if (!report.stopped)
                        report.failed = { frame, reason: error instanceof Error ? error.message : "Apply bị chặn" };
                    break;
                }
                if (!opts.isCurrent(item)) {
                    for (const g of item.groups)
                        report.skipped.push({ frame, group: g, reason: "Proposal đã cũ" });
                    report.notReached = report.notReached.filter(n => n !== frame);
                    continue;
                }
                opts.onProgress?.(k, items.length, frame);
                // Every path out of a frame that announced "begin" must announce "done" or "failed" exactly once.
                let begun = false, ended = false, sent = false;
                const finish = (phase, signature) => { if (begun && !ended) {
                    ended = true;
                    this.emit({ job: meta.jobId, frame, phase, signature });
                } };
                try {
                    const before = await job.annotations.get(frame, true, []);
                    guard();
                    const anchorNow = JSON.stringify((await job.annotations.get(item.seed.ref.cvatFrame, true, [])).map(readSkeleton));
                    guard();
                    requireValue(anchorNow === anchorSig.get(item.seed.ref.cvatFrame), `Anchor frame ${item.seed.ref.cvatFrame} đã đổi; dừng Apply`);
                    const nativeLabels = new Set(before.map(o => o.label.id));
                    const plans = this.plan(draft, meta.taxonomy, nativeLabels, width, height);
                    const chosen = plans.filter(g => item.groups.includes(g.name));
                    for (const g of chosen)
                        if (g.status !== "ready")
                            report.skipped.push({ frame, group: g.name, reason: g.reason });
                    const ready = chosen.filter(g => g.status === "ready");
                    report.notReached = report.notReached.filter(n => n !== frame);
                    if (!ready.length)
                        continue;
                    const make = (value) => new api.core.classes.ObjectState({ objectType: "shape", frame, attributes: {}, zOrder: 0, occluded: false, outside: false, source: "auto", ...value });
                    const face = draft.faces[0];
                    const objects = ready.map(g => {
                        const binding = meta.taxonomy.find(t => t.name === g.name), label = job.labels.find(l => l.id === binding.labelId);
                        requireValue(label?.structure, `Thiếu label ${g.name}`);
                        return make({ shapeType: "skeleton", label, points: [], elements: binding.points.map(b => {
                                const pt = face.points.find(x => x.semanticId === b.semanticId);
                                return make({ shapeType: "points", label: label.structure.sublabels.find(l => l.id === b.labelId), points: [pt.position.x, pt.position.y], occluded: pt.seedVisibility === "occluded" });
                            }) });
                    });
                    const beforeFaces = this.facesOf(before, meta, job, frame, width, height);
                    // Authority per frame (a revoked review proof or changed anchor must stop a long batch), then the LAST awaited step:
                    // target and anchor are read together. Everything after it up to put is synchronous, so nothing can change in between.
                    requireValue(await opts.revalidate(), "Anchor không còn hợp lệ; dừng Apply");
                    guard();
                    const [last, anchorLast] = await Promise.all([job.annotations.get(frame, true, []), job.annotations.get(item.seed.ref.cvatFrame, true, [])]);
                    guard();
                    requireValue(JSON.stringify(anchorLast.map(readSkeleton)) === anchorSig.get(item.seed.ref.cvatFrame), `Anchor frame ${item.seed.ref.cvatFrame} đã đổi; dừng Apply`);
                    requireValue(opts.isCurrent(item), "Proposal đã cũ (lineage đổi); dừng Apply");
                    requireValue(this.scopeReason(frame) === null, this.scopeReason(frame) ?? "");
                    requireValue(JSON.stringify(last.map(readSkeleton)) === JSON.stringify(before.map(readSkeleton)), `Frame ${frame} vừa thay đổi; dừng để tránh trùng`);
                    this.emit({ job: meta.jobId, frame, phase: "begin", signature: nativeSignature(beforeFaces) });
                    begun = true;
                    let ids;
                    ids = await job.annotations.put(objects);
                    sent = true;
                    const after = await job.annotations.get(frame, true, []);
                    const afterFaces = this.facesOf(after, meta, job, frame, width, height), groups = {};
                    for (const g of ready) {
                        const binding = meta.taxonomy.find(t => t.name === g.name), mine = after.filter(o => o.label.id === binding.labelId);
                        requireValue(mine.length === 1 && ids.includes(mine[0].clientID), `Readback frame ${frame} nhóm ${g.name}: không thấy đúng một skeleton vừa tạo`);
                        const sig = groupSignature(afterFaces, g.ids), want = groupSignature([{ faceId: face.faceId, points: g.ids.map(id => { const pt = face.points.find(x => x.semanticId === id); return { semanticId: id, position: pt.position, visibility: pt.seedVisibility, state: "review" }; }) }], g.ids);
                        requireValue(sig === want, `Readback frame ${frame} nhóm ${g.name}: tọa độ/visibility không khớp`);
                        groups[g.name] = sig;
                    }
                    for (const g of plans.filter(g => !ready.includes(g)))
                        requireValue(groupSignature(afterFaces, g.ids) === groupSignature(beforeFaces, g.ids), `Readback frame ${frame}: nhóm ${g.name} bị đổi ngoài ý muốn`);
                    const prior = this.provenance.get(`${meta.jobId}:${frame}`);
                    this.provenance.set(`${meta.jobId}:${frame}`, { frame, generation: draft.generation, anchorFrame: item.seed.ref.cvatFrame, contentHash: item.seed.ref.contentHash, algorithm: draft.algorithm, configHash: draft.configHash, atMs: Date.now(), groups: { ...(prior?.groups ?? {}), ...groups } });
                    finish("done", nativeSignature(afterFaces));
                    report.written.push({ frame, groups: ready.map(g => g.name), points: ready.reduce((n, g) => n + g.ids.length, 0) });
                    // Multi-frame: report progress and give the page a task turn so progress paints and Stop stays clickable.
                    if (items.length > 1) {
                        opts.onProgress?.(k + 1, items.length, frame);
                        await new Promise(r => setTimeout(r, 16));
                    }
                }
                catch (error) {
                    finish("failed");
                    const why = error instanceof Error ? error.message : "Apply lỗi";
                    // put returned but readback did not confirm: report it as UNVERIFIED (the frame may already hold the groups); never retried blindly.
                    if (sent)
                        report.unverified.push(frame);
                    report.failed = { frame, reason: why };
                    report.notReached = report.notReached.filter(n => n !== frame);
                    break;
                }
            }
            if (opts.signal?.aborted && report.notReached.length)
                report.stopped = true;
            // Show new objects on the frame on screen through CVAT's own public frame refresh; never navigate elsewhere.
            const a = api.store.getState().annotation, r = this.route(), now = a.player.frame.number;
            if ((report.written.some(w => w.frame === now) || report.unverified.includes(now)) && this.context() === api && a.job.instance === job && r.path === `/tasks/${meta.taskId}/jobs/${meta.jobId}`) {
                try {
                    await api.dispatch(api.actionCreators.changeFrameAsync(now, false, undefined, true));
                }
                catch { /* collection already verified; the next visit shows it */ }
            }
            return report;
        }
        finally {
            this.busy = false;
        }
    }
}
