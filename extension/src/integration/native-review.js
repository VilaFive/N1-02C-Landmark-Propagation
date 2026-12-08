import { CvatReadOnlyAdapter } from "../adapter/live.js";
import { readLabels, readSkeleton } from "../adapter/cvat-plugin.js";
import { assertHumanSeedFrame, contentHash, createHumanSeed } from "./lineage.js";
import { FIXTURE_ID, FIXTURE_WIDTH, FIXTURE_HEIGHT, FIXTURE_FRAMES, verifyFixturePixels } from "./synthetic-fixture.js";
import { LOCAL_ORIGINS } from "./permission.js";
const need = (ok, message) => { if (!ok)
    throw Error(message); };
class AuthorityError extends Error {
    kind;
    constructor(message, kind) {
        super(message);
        this.kind = kind;
    }
}
const fail = (ok, message, kind) => { if (!ok)
    throw new AuthorityError(message, kind); };
const READ_TIMEOUT_MS = 15_000, PAGE_SIZE = 100, ISSUE_PAGES = 20, COMMENT_PAGES = 5;
const VALID = { status: "valid", reason: "" };
const REVOKED = { status: "revoked", reason: "Bằng chứng review đã thu hồi" };
const stable = (value) => Array.isArray(value) ? value.map(stable) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k])])) : value;
export async function reviewHash(value) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(stable(value)))))].map(x => x.toString(16).padStart(2, "0")).join(""); }
// The saved root, including native IDs, is the revision authority. Job-wide updated_date
// changes on unrelated Save. Legacy timestamp receipts remain bound to their exact root hash.
const sameBinding = (a, b) => ["job", "task", "frame", "originalFrame", "sequence", "guideline", "contentHash", "frameHash", "fixture"].every(k => a[k] === b[k]) &&
    (a.revision === b.revision || b.revision === `frame:${b.frameHash}` && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(a.revision));
const nativeSeed = (frame) => ({ ...structuredClone(frame), faces: frame.faces.map(f => ({ ...f, points: f.points.map(p => ({ ...p, state: "seed" })) })) });
/** Synthetic-only review audit. Server-owned native issues carry identity across accounts.
 * Storage/imported JSON can supply pointers, never a trusted actor or an approval by itself.
 * Task owner is the grant authority in this PoC; delegated Lead authority is not inferred.
 */
export class NativeReviewProvider {
    adapter;
    permission;
    context;
    route;
    fetcher;
    pixels;
    confirm;
    fallback;
    accepted = new Map();
    invalidated = new Set();
    proofs = new WeakMap();
    remember(key, proof, seed) { const all = this.accepted.get(key) ?? new Set(); all.add(proof); this.accepted.set(key, all); if (seed)
        this.proofs.set(seed, proof); }
    auditPending = Promise.resolve();
    auditFailed = false;
    invalidate(frame) {
        const key = `${this.adapter.getMetadata()?.jobId}/${frame}`, proof = this.accepted.get(key);
        if (proof)
            for (const item of proof)
                this.invalidated.add(item);
        this.accepted.delete(key);
        // Persist a barrier through the authenticated public issue API. No annotation mutation.
        // Imported packages on real jobs retain the read-only fallback; no DMD audit grant exists.
        const meta = this.adapter.getMetadata();
        if (!proof || !meta || !this.scope(meta) || ![...proof].some(p => p.startsWith("issue:")))
            return;
        const api = this.context(), job = api?.store.getState().annotation.job.instance;
        this.auditPending = this.auditPending.then(async () => {
            try {
                need(api && job?.id === meta.jobId && this.context() === api && this.adapter.getMetadata()?.jobId === meta.jobId, "Revocation context changed");
                const [actor, task, j] = await Promise.all([this.read("/api/users/self"), this.read(`/api/tasks/${meta.taskId}`), this.read(`/api/jobs/${meta.jobId}`)]);
                need(task.owner?.id !== j.assignee?.id && (actor.id === task.owner?.id || actor.id === j.assignee?.id) && api.core.classes.Issue && job.openIssue, "Cannot authenticate review revocation");
                const value = { schema: "vf50-review-revoke-v1", job: meta.jobId, task: meta.taskId, frame, annotator: task.owner.id, reviewer: j.assignee.id, proofs: [...proof].filter(p => p.startsWith("issue:")) };
                const image = await this.pixels.readFrame(frame, new AbortController().signal);
                await verifyFixturePixels(frame, image.pixels);
                need(this.context() === api && this.adapter.getMetadata()?.jobId === meta.jobId && this.scope(this.adapter.getMetadata()), "Revocation context changed");
                const issue = await job.openIssue(new api.core.classes.Issue({ job: meta.jobId, frame, position: [0, 0, FIXTURE_WIDTH - 1, FIXTURE_HEIGHT - 1] }), JSON.stringify(value));
                const stored = (await this.records(meta.jobId, frame)).find(r => r.id === issue.id && r.owner === actor.id && r.hash);
                need(stored?.hash === await reviewHash(value), "Revocation not verified");
            }
            catch {
                this.auditFailed = true;
            }
        });
    }
    constructor(adapter, permission, context, route, fetcher, pixels, confirm, fallback) {
        this.adapter = adapter;
        this.permission = permission;
        this.context = context;
        this.route = route;
        this.fetcher = fetcher;
        this.pixels = pixels;
        this.confirm = confirm;
        this.fallback = fallback;
        this.permission = structuredClone(permission);
    }
    scope(meta) {
        const r = this.route(), p = this.permission.jobs[meta.jobId], s = this.adapter.getState();
        return LOCAL_ORIGINS.some(o => o === r.origin) && s.status === "ready" && !!p && p.readPixels === true && r.origin === this.permission.origin && meta.cvatVersion === "2.83.0" && r.path === `/tasks/${meta.taskId}/jobs/${meta.jobId}` &&
            s.frame.width === FIXTURE_WIDTH && s.frame.height === FIXTURE_HEIGHT && meta.frameNumbers.length === FIXTURE_FRAMES && meta.frameNumbers.every((n, i) => n === i && p.originalFrames[n] === i);
    }
    async read(path) {
        need(/^\/api\/(users|tasks|jobs|issues|comments)(\/|\?)/.test(path), "API review không hợp lệ");
        const r = this.route();
        need(r.origin === this.permission.origin, "Origin review đã đổi");
        let response;
        try {
            response = await this.fetcher(new URL(path, r.origin).href, { method: "GET", credentials: "same-origin", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(READ_TIMEOUT_MS) });
        }
        catch (error) {
            throw new AuthorityError(`Không đọc được bằng chứng review (${error instanceof Error && error.name === "TimeoutError" ? "quá thời gian" : "lỗi mạng"})`, "unverified");
        }
        fail(![401, 403, 404].includes(response.status), `Không có quyền đọc bằng chứng review (HTTP ${response.status})`, "invalid");
        fail(response.ok, `Không xác minh được review (HTTP ${response.status})`, "unverified");
        try {
            return await response.json();
        }
        catch {
            throw new AuthorityError("Phản hồi review không đọc được", "unverified");
        }
    }
    /** Follow every page of one filtered list; a missing, foreign or shifting page is unverified.
     * CVAT always sends count and next: a body without them is not proof that the list is complete. */
    async list(path, pages) {
        const first = new URL(path, this.permission.origin), rows = [], filters = [];
        let next = path, count = -1;
        first.searchParams.forEach((v, k) => { if (k !== "page" && k !== "page_size")
            filters.push([k, v]); });
        for (let page = 0; next !== null; page++) {
            fail(page < pages, "Audit review quá nhiều trang; chưa xác minh đủ", "unverified");
            const body = await this.read(next);
            // A page larger than the requested page_size means the server ignored paging: unverified.
            fail(body && Array.isArray(body.results) && body.results.length <= PAGE_SIZE && (body.next === null || typeof body.next === "string") && Number.isSafeInteger(body.count) && body.count >= 0 && (page === 0 || body.count === count), "Audit review không đúng định dạng trang", "unverified");
            count = body.count;
            rows.push(...body.results);
            next = null;
            if (typeof body.next === "string") {
                const u = new URL(body.next, this.permission.origin);
                fail(u.origin === first.origin && u.pathname === first.pathname && filters.every(([k, v]) => u.searchParams.get(k) === v), "Trang audit review không hợp lệ", "unverified");
                next = u.pathname + u.search;
            }
        }
        fail(rows.length === count && new Set(rows.map(r => r?.id)).size === rows.length, "Audit review thiếu hoặc lệch trang; chưa xác minh đủ", "unverified");
        return rows;
    }
    async nativeMatches(frame, meta) {
        const api = this.context(), job = api?.store.getState().annotation.job.instance, r = this.route(), grant = this.permission.jobs[meta.jobId];
        need(job?.id === meta.jobId && job.taskId === meta.taskId && grant?.readPixels && r.origin === this.permission.origin && LOCAL_ORIGINS.some(o => o === r.origin) && r.path === `/tasks/${meta.taskId}/jobs/${meta.jobId}` && grant.originalFrames[meta.currentCvatFrame] === meta.originalFrame, "Review root context changed");
        const raw = await job.annotations.get(meta.currentCvatFrame, true, []), checker = new CvatReadOnlyAdapter(this.permission);
        checker.update(this.permission.origin, { version: meta.cvatVersion, jobId: meta.jobId, taskId: meta.taskId, frame: meta.currentCvatFrame, startFrame: job.startFrame, stopFrame: job.stopFrame, frameNumbers: [...meta.frameNumbers], width: frame.width, height: frame.height, filename: "review-root-check", loading: false, annotationsReady: true, filtersActive: false, deleted: false, deletedFrames: [...(meta.deletedCvatFrames ?? [])], labels: readLabels(job.labels), skeletons: raw.map(readSkeleton) });
        const native = checker.getState();
        checker.dispose();
        return native.status === "ready" && await contentHash(native.frame) === await contentHash(frame);
    }
    async snapshot(frame, meta, allowUnsaved = false) {
        need(this.scope(meta), "Review trực tiếp chỉ được thử trên fixture synthetic; dùng gói reviewed");
        const api = this.context(), job = api?.store.getState().annotation.job.instance;
        need(api && job?.id === meta.jobId && job.taskId === meta.taskId && typeof job.annotations.hasUnsavedChanges === "function" && (allowUnsaved || !job.annotations.hasUnsavedChanges()), "Cần Save native và API công khai trước khi review");
        const source = nativeSeed(frame);
        assertHumanSeedFrame(source);
        if (allowUnsaved)
            fail(await this.nativeMatches(source, meta), "Seed native đã đổi so với bản đã review", "mismatch");
        const [data, jobData, task] = await Promise.all([this.read(`/api/jobs/${meta.jobId}/annotations`), this.read(`/api/jobs/${meta.jobId}`), this.read(`/api/tasks/${meta.taskId}`)]);
        fail(!data.tags?.length && !data.tracks?.length && Array.isArray(data.shapes) && typeof jobData.updated_date === "string" && Number.isSafeInteger(task.owner?.id), "Không xác minh được revision/owner native", "invalid");
        const shapes = data.shapes.filter(s => s.frame === meta.currentCvatFrame);
        const skeletons = shapes.map(s => ({ labelId: s.label_id, clientId: s.id, serverId: s.id, groupId: s.group, frame: s.frame, shapeType: s.type, objectType: "shape", outside: s.outside,
            elements: (s.elements ?? []).map((p) => ({ labelId: p.label_id, clientId: p.id, serverId: p.id, points: p.points, outside: p.outside, occluded: p.occluded, hidden: false })) }));
        const snapshot = { version: meta.cvatVersion, jobId: meta.jobId, taskId: meta.taskId, frame: meta.currentCvatFrame, startFrame: job.startFrame, stopFrame: job.stopFrame, frameNumbers: [...meta.frameNumbers],
            width: frame.width, height: frame.height, filename: "review-saved-check", loading: false, annotationsReady: true, filtersActive: false, deleted: false, deletedFrames: [...(meta.deletedCvatFrames ?? [])], labels: readLabels(job.labels), skeletons };
        const checker = new CvatReadOnlyAdapter(this.permission);
        checker.update(this.permission.origin, snapshot);
        const saved = checker.getState();
        checker.dispose();
        const hash = await contentHash(source);
        fail(saved.status === "ready" && await contentHash(saved.frame) === hash, "Native frame chưa khớp bản Save; không review", "mismatch");
        const binding = { job: meta.jobId, task: meta.taskId, frame: meta.currentCvatFrame, originalFrame: meta.originalFrame, sequence: frame.key.sequenceId, guideline: "VF50-BP1", fixture: FIXTURE_ID, contentHash: hash,
            frameHash: await reviewHash(shapes.map(s => ({ ...s, elements: [...(s.elements ?? [])].sort((a, b) => a.id - b.id) })).sort((a, b) => a.id - b.id)), revision: jobData.updated_date, adapterRevision: frame.key.revision };
        binding.revision = `frame:${binding.frameHash}`;
        return { binding, owner: task.owner.id, assignee: jobData.assignee, api: api, job: job, source };
    }
    /** Complete audit of one frame: every issue page, then every comment page of its issues. */
    async records(job, frame) {
        const rows = [];
        for (const issue of await this.list(`/api/issues?job_id=${job}&page_size=${PAGE_SIZE}`, ISSUE_PAGES)) {
            if (issue.job !== job || issue.frame !== frame || !Number.isSafeInteger(issue.id) || !Number.isSafeInteger(issue.owner?.id))
                continue;
            for (const comment of await this.list(`/api/comments?issue_id=${issue.id}&page_size=${PAGE_SIZE}`, COMMENT_PAGES)) {
                if (comment.issue !== undefined && comment.issue !== issue.id)
                    continue;
                if (comment.owner?.id !== issue.owner.id || typeof comment.message !== "string" || comment.message.length > 20_000)
                    continue;
                let v;
                try {
                    v = JSON.parse(comment.message);
                }
                catch {
                    continue;
                }
                if (!["vf50-review-grant-v1", "vf50-review-decision-v1", "vf50-review-revoke-v1"].includes(v?.schema) || v.job !== job || v.frame !== issue.frame || !Number.isSafeInteger(v.annotator) || !Number.isSafeInteger(v.reviewer) || v.annotator === v.reviewer)
                    continue;
                rows.push({ id: issue.id, owner: issue.owner.id, created: comment.created_date, hash: await reviewHash(v), value: v });
            }
        }
        return rows;
    }
    grant(rows, binding, owner, assignee) {
        const matches = rows.filter(e => e.value.schema === "vf50-review-grant-v1" && e.owner === owner && e.value.annotator === owner && e.value.reviewer !== owner && e.value.reviewer === assignee?.id && sameBinding(e.value, binding));
        return matches.sort((a, b) => b.id - a.id)[0];
    }
    revoked(rows, grant, binding) {
        const revocations = rows.filter(e => e.value.schema === "vf50-review-revoke-v1" && e.value.task === binding.task && e.value.frame === binding.frame &&
            e.value.annotator === grant.value.annotator && e.value.reviewer === grant.value.reviewer && [e.value.annotator, e.value.reviewer].includes(e.owner));
        const revoked = new Set();
        for (const row of revocations) {
            const value = row.value;
            fail(Array.isArray(value.proofs) && value.proofs.length > 0 && value.proofs.length <= 100 && value.proofs.every(p => /^issue:[1-9]\d*:[a-f0-9]{64}$/.test(p)), "Review revocation audit malformed", "invalid");
            for (const proof of value.proofs)
                revoked.add(proof);
        }
        return revoked;
    }
    receipts(rows, grant, binding) {
        const revoked = this.revoked(rows, grant, binding);
        const matches = rows.filter(e => !revoked.has(`issue:${e.id}:${e.hash}`) && !this.invalidated.has(`issue:${e.id}:${e.hash}`) && e.value.schema === "vf50-review-decision-v1" && e.owner === grant.value.reviewer && e.value.reviewer === e.owner && e.value.annotator === grant.value.annotator &&
            e.value.grantIssue === grant.id && e.value.grantHash === grant.hash && e.value.decision === "reviewed" && sameBinding(e.value, binding));
        // Concurrent receipts are ambiguous. A server barrier and a fresh independent decision
        // are required; never choose the first receipt returned by the server.
        return matches;
    }
    decision(rows, grant, binding) {
        const matches = this.receipts(rows, grant, binding);
        return matches.length === 1 ? matches[0] : undefined;
    }
    async eligibility(frame, meta) {
        if (!this.scope(meta))
            return { canReview: false, reason: "Review trực tiếp chưa được cấp cho dữ liệu này; dùng gói reviewed" };
        await this.auditPending;
        if (this.auditFailed)
            return { canReview: false, reason: "Chưa xác minh thu hồi review; cần kiểm tra audit" };
        try {
            const s = await this.snapshot(frame, meta), [actor, rows] = await Promise.all([this.read("/api/users/self"), this.records(meta.jobId, meta.currentCvatFrame)]), grant = this.grant(rows, s.binding, s.owner, s.assignee);
            need(grant && grant.value.reviewer === actor.id && actor.id !== grant.value.annotator, "Cần grant owner cấp cho reviewer độc lập đang đăng nhập");
            need(s.api.core.classes.Issue && s.job.openIssue, "Thiếu API issue công khai; dùng gói reviewed");
            need(this.receipts(rows, grant, s.binding).length < 2, "Nhiều receipt cùng grant; Lead cần cấp grant mới rồi review độc lập");
            need(!this.decision(rows, grant, s.binding), "Revision này đã review; dùng seed đã duyệt");
            return { canReview: true, reason: "Review độc lập cho revision đã Save; chưa dùng làm seed" };
        }
        catch (e) {
            return { canReview: false, reason: e instanceof Error ? e.message : "Không xác minh được reviewer; dùng gói reviewed" };
        }
    }
    /** One-time Lead setup; IDs are supplied once, frame/revision/hash come from CVAT. */
    async createGrant(frame, meta, annotator, reviewer, isCurrent) {
        const s = await this.snapshot(frame, meta), actor = await this.read("/api/users/self");
        need(actor.id === s.owner && Number.isSafeInteger(annotator) && annotator > 0 && Number.isSafeInteger(reviewer) && reviewer > 0 && reviewer !== annotator, "Chỉ owner cấp grant cho hai tài khoản độc lập");
        // Sandbox workers cannot list/read other users. Use the server-owned job assignment,
        // not user names/IDs asserted by localStorage. This PoC only grants owner-authored fixtures.
        need(annotator === actor.id && s.assignee?.id === reviewer && typeof s.assignee.username === "string" && s.assignee.username, "Cần annotator owner và reviewer được CVAT gán job; không suy danh tính từ config");
        const value = { ...s.binding, schema: "vf50-review-grant-v1", annotator, reviewer };
        return this.publish(s, value, actor.id, isCurrent, `Cấp review SYNTHETIC job ${meta.jobId}, frame ${meta.currentCvatFrame}, annotator #${annotator}, reviewer #${reviewer}?`);
    }
    async review(frame, meta, isCurrent) {
        await this.auditPending;
        need(!this.auditFailed, "Review revocation unverified");
        const s = await this.snapshot(frame, meta), [actor, rows] = await Promise.all([this.read("/api/users/self"), this.records(meta.jobId, meta.currentCvatFrame)]), grant = this.grant(rows, s.binding, s.owner, s.assignee);
        need(grant && grant.value.reviewer === actor.id && actor.id !== grant.value.annotator, "Reviewer không được cấp quyền hoặc đang tự review");
        need(this.receipts(rows, grant, s.binding).length < 2, "Nhiều receipt cùng grant; cần barrier hoặc grant mới trước review");
        need(!this.decision(rows, grant, s.binding), "Revision này đã review; dùng seed đã duyệt");
        const value = { ...s.binding, schema: "vf50-review-decision-v1", annotator: grant.value.annotator, reviewer: actor.id, grantIssue: grant.id, grantHash: grant.hash, decision: "reviewed" };
        return this.publish(s, value, actor.id, isCurrent, `Xác nhận đã review độc lập đủ 50 ID/visibility VF50-BP1 trên ảnh gốc SYNTHETIC, job ${meta.jobId}, frame ${meta.currentCvatFrame}?\nChỉ ghi bằng chứng review qua issue CVAT. Không ghi annotation/Save hoặc tự dùng proposal làm seed.`);
    }
    async publish(s, value, actor, isCurrent, message) {
        const guard = () => { const now = this.adapter.getState(); need(isCurrent() && now.status === "ready" && JSON.stringify(now.frame.key) === JSON.stringify(s.source.key) && this.scope(this.adapter.getMetadata()) && this.context() === s.api && !s.job.annotations.hasUnsavedChanges?.(), "Review stale; cần kiểm lại native frame"); };
        guard();
        const read = await this.pixels.readFrame(value.frame, new AbortController().signal);
        await verifyFixturePixels(value.frame, read.pixels);
        guard();
        need(this.confirm(message), "Đã hủy review");
        guard();
        const fresh = await this.snapshot(s.source, this.adapter.getMetadata());
        guard();
        need(sameBinding(fresh.binding, s.binding), "Revision đã đổi; review lại");
        need(value.annotator === fresh.owner && value.reviewer !== fresh.owner && value.reviewer === fresh.assignee?.id, "Owner/assignee đã đổi; không cấp hoặc xác nhận review");
        if (value.schema === "vf50-review-decision-v1") {
            const rows = await this.records(value.job, value.frame), grant = this.grant(rows, fresh.binding, fresh.owner, fresh.assignee);
            guard();
            need(grant?.id === value.grantIssue && grant.hash === value.grantHash, "Grant đã thu hồi hoặc đổi; không ghi quyết định");
        }
        need(s.api.core.classes.Issue && s.job.openIssue, "Thiếu API issue công khai; dùng gói reviewed");
        const issue = await s.job.openIssue(new s.api.core.classes.Issue({ job: value.job, frame: value.frame, position: [0, 0, FIXTURE_WIDTH - 1, FIXTURE_HEIGHT - 1] }), JSON.stringify(value));
        guard();
        const records = await this.records(value.job, value.frame), stored = records.find(e => e.id === issue.id && e.owner === actor && e.hash);
        need(stored && stored.hash === await reviewHash(value), "Server không xác minh đúng tác giả/bằng chứng; không dùng làm seed");
        const after = await this.snapshot(s.source, this.adapter.getMetadata());
        guard();
        need(sameBinding(after.binding, s.binding), "Native revision đã đổi sau review; cần review lại");
        return issue.id;
    }
    /** Recheck the exact consumed proof; never substitute another receipt after revocation.
     * Every call re-reads authority, saved/native seed and the complete audit. A read failure is
     * unverified and leaves no barrier; only a positively observed change invalidates the proof. */
    async check(seed, meta) {
        const proof = this.proofs.get(seed), sourceMeta = { ...meta, currentCvatFrame: seed.ref.cvatFrame, originalFrame: seed.ref.originalFrame };
        await this.auditPending;
        if (!proof)
            return { status: "invalid", reason: "Seed không có bằng chứng review đã pin" };
        if (this.invalidated.has(proof))
            return REVOKED;
        if (this.auditFailed)
            return { status: "unverified", reason: "Chưa ghi xác minh được barrier thu hồi; tải lại trang và kiểm audit" };
        try {
            if (proof.startsWith("import:")) {
                const imported = await this.fallback.resolve(seed.frame, sourceMeta);
                fail(imported && await this.nativeMatches(seed.frame, sourceMeta) && proof === `import:${meta.jobId}/${seed.ref.cvatFrame}:${imported.ref.contentHash}:${imported.approvedBy}:${imported.approvedAtMs}`, "Seed native hoặc gói reviewed không còn khớp", "mismatch");
                return VALID;
            }
            const s = await this.snapshot(seed.frame, sourceMeta, true), rows = await this.records(meta.jobId, seed.ref.cvatFrame), grant = this.grant(rows, s.binding, s.owner, s.assignee);
            fail(grant, "Grant review không còn hiệu lực cho owner/reviewer hiện tại", "mismatch");
            const receipt = rows.find(e => `issue:${e.id}:${e.hash}` === proof);
            fail(receipt, "Receipt review đã pin không còn trên server", "mismatch");
            if (this.revoked(rows, grant, s.binding).has(proof)) {
                this.invalidated.add(proof);
                return REVOKED;
            }
            const matches = this.receipts(rows, grant, s.binding);
            fail(matches.length < 2, "Nhiều receipt cùng grant; cần barrier hoặc grant mới", "mismatch");
            fail(matches[0]?.id === receipt.id && matches[0].hash === receipt.hash, "Receipt đã pin không còn là quyết định hiện hành", "mismatch");
            return VALID;
        }
        catch (error) {
            const message = error instanceof Error ? error.message : "Không xác minh được review";
            if (error instanceof AuthorityError && error.kind === "mismatch") {
                this.invalidate(seed.ref.cvatFrame);
                return { status: "invalid", reason: message };
            }
            if (error instanceof AuthorityError && error.kind === "invalid")
                return { status: "invalid", reason: message };
            return { status: "unverified", reason: message };
        }
    }
    async validate(seed, meta) { return (await this.check(seed, meta)).status === "valid"; }
    async resolve(frame, meta) {
        await this.auditPending;
        if (this.auditFailed)
            return null;
        const key = `${meta.jobId}/${meta.currentCvatFrame}`, imported = await this.fallback.resolve(frame, meta);
        if (imported) {
            const proof = `import:${key}:${imported.ref.contentHash}:${imported.approvedBy}:${imported.approvedAtMs}`;
            if (!this.invalidated.has(proof)) {
                this.remember(key, proof, imported);
                return imported;
            }
        }
        if (!this.scope(meta))
            return null;
        try {
            const s = await this.snapshot(frame, meta), rows = await this.records(meta.jobId, meta.currentCvatFrame), grant = this.grant(rows, s.binding, s.owner, s.assignee);
            if (!grant)
                return null;
            for (const row of rows)
                if (row.value.schema === "vf50-review-decision-v1" && sameBinding(row.value, s.binding))
                    this.remember(key, `issue:${row.id}:${row.hash}`);
            const receipt = this.decision(rows, grant, s.binding);
            if (!receipt)
                return null;
            const image = await this.pixels.readFrame(meta.currentCvatFrame, new AbortController().signal);
            await verifyFixturePixels(meta.currentCvatFrame, image.pixels);
            const proof = `issue:${receipt.id}:${receipt.hash}`;
            const seed = await createHumanSeed(s.source, { confirmed: true, approvedBy: "reviewer:" + await reviewHash(receipt.owner), approvedAtMs: Date.parse(receipt.created), cvatFrame: meta.currentCvatFrame, originalFrame: meta.originalFrame });
            this.remember(key, proof, seed);
            return seed;
        }
        catch {
            return null;
        }
    }
}
