/** Chooses the seed workflow per job from operator configuration. It never falls back: a job in
 * "independent" mode only ever talks to the independent provider (a failure stays a failure), and a
 * job in "self" mode never reaches review evidence. Default is independent. */
export class SeedModeRouter {
    adapter;
    permission;
    independent;
    self;
    constructor(adapter, permission, independent, self) {
        this.adapter = adapter;
        this.permission = permission;
        this.independent = independent;
        this.self = self;
        this.permission = structuredClone(permission);
    }
    modeOf(jobId) { return jobId !== undefined && this.permission.jobs[jobId]?.seedMode === "self" ? "self" : "independent"; }
    pick(jobId) { return this.modeOf(jobId) === "self" ? this.self : this.independent; }
    resolve(frame, meta) { return this.pick(meta.jobId).resolve(frame, meta); }
    async eligibility(frame, meta) { return await this.pick(meta.jobId).eligibility?.(frame, meta) ?? { canReview: false, reason: "" }; }
    confirmSeed(frame, meta) {
        const p = this.pick(meta.jobId);
        return p.confirmSeed ? p.confirmSeed(frame, meta) : Promise.resolve(null);
    }
    async check(seed, meta) {
        const p = this.pick(meta.jobId);
        if (p.check)
            return p.check(seed, meta);
        const valid = p.validate ? await p.validate(seed, meta) : false;
        return valid ? { status: "valid", reason: "" } : { status: "invalid", reason: "bằng chứng không còn khớp" };
    }
    review(frame, meta, isCurrent) {
        const p = this.pick(meta.jobId);
        if (!p.review)
            return Promise.reject(new Error("Review độc lập không áp dụng cho job này"));
        return p.review(frame, meta, isCurrent);
    }
    invalidate(frame) { this.pick(this.adapter.getMetadata()?.jobId).invalidate?.(frame); }
}
