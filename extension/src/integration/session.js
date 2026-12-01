/** Checkpoint 1 has no algorithm, pixel capture, seed approval or writes. */
export class IntegrationControls {
    adapter;
    simulated = false;
    constructor(adapter) {
        this.adapter = adapter;
    }
    getState() {
        const s = this.adapter.getState(), m = this.adapter.getMetadata();
        if (s.status !== "ready" || !m)
            return { phase: "unsupported", reason: s.status === "unavailable" ? s.reason : "Chưa xác minh job", canStart: false, canResume: false, canApply: false };
        return { phase: "blocked", reason: "Chưa có thuật toán tracking", key: s.frame.key, jobId: m.jobId, currentFrame: m.currentCvatFrame,
            range: { first: m.frameNumbers[0], last: m.frameNumbers[m.frameNumbers.length - 1] }, canStart: false, canResume: false, canApply: false };
    }
    subscribe(listener) { return this.adapter.subscribe(() => listener()); }
    start() { }
    stop() { }
    resume() { }
}
