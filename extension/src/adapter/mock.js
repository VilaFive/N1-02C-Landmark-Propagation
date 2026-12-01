/** Explicit synthetic harness, never used as fallback masquerading as live. */
export class MockAdapter {
    mode = "mock";
    state;
    listeners = new Set();
    disposed = false;
    constructor(frame) {
        if (frame && frame.source !== "mock")
            throw new Error("Mock requires synthetic source");
        this.state = frame ? { status: "ready", frame, viewport: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } } : { status: "unavailable", reason: "Chưa nạp fixture mô phỏng" };
    }
    getState() { return this.state; }
    subscribe(listener) {
        if (this.disposed)
            throw new Error("Adapter disposed");
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }
    setState(state) {
        if (this.disposed)
            throw new Error("Adapter disposed");
        if (state.status === "ready" && state.frame.source !== "mock")
            throw new Error("Mock requires synthetic source");
        this.state = state;
        for (const listener of [...this.listeners])
            listener(state);
    }
    dispose() { this.disposed = true; this.listeners.clear(); this.state = { status: "unavailable", reason: "Adapter disposed" }; }
}
