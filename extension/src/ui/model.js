import { project } from "../adapter/types.js";
const NO_PIPELINE = "Chưa có pipeline tracking";
export function sameKey(a, b) {
    return a === b || (!!a && !!b && a.sequenceId === b.sequenceId && a.frameIndex === b.frameIndex && a.revision === b.revision);
}
export function sameViewport(a, b) {
    return a === b || (!!a && !!b && a.a === b.a && a.b === b.b && a.c === b.c && a.d === b.d && a.e === b.e && a.f === b.f);
}
/** Single status/action derivation. Never claims job/seed validity the adapter or session did not confirm. */
export function derive(adapter, mode, session, simulated, overlayCount) {
    const mock = mode === "mock" || simulated;
    let meta = "";
    if (session?.jobId !== undefined)
        meta = `Job ${session.jobId} · `;
    if (adapter.status === "ready")
        meta += `Frame ${session?.currentFrame ?? adapter.frame.key.frameIndex}`;
    if (session?.range)
        meta += `${meta ? " · " : ""}${session.range.first}–${session.range.last}`;
    const proposal = overlayCount > 0 ? `Đề xuất ${overlayCount} điểm · chưa duyệt` : "";
    const frameReason = adapter.status === "unavailable" ? adapter.reason : "";
    if (!session) {
        return { status: adapter.status === "ready" ? "Chưa xác nhận job/seed" : "Chưa có dữ liệu", meta, progress: null, mock,
            action: { id: "start", label: "Bắt đầu tracking", enabled: false }, why: adapter.status === "ready" ? NO_PIPELINE : frameReason || NO_PIPELINE, note: proposal };
    }
    const reason = session.reason ?? "";
    switch (session.phase) {
        case "blocked":
            return { status: "Đã kết nối CVAT", meta, progress: null, mock, action: { id: "start", label: "Bắt đầu tracking", enabled: false }, why: reason || "Chưa có thuật toán tracking", note: proposal };
        case "detecting":
            return { status: "Đang nhận diện", meta, progress: null, mock, action: { id: "start", label: "Bắt đầu tracking", enabled: false }, why: "Đang nhận diện job", note: proposal };
        case "unsupported":
            return { status: "Job chưa hỗ trợ", meta, progress: null, mock, action: { id: "start", label: "Bắt đầu tracking", enabled: false }, why: reason || "Job không được hỗ trợ", note: proposal };
        case "no-seed":
            return { status: "Chưa có seed", meta, progress: null, mock, action: { id: "start", label: "Bắt đầu tracking", enabled: false }, why: reason || "Cần seed người đã duyệt trong CVAT", note: proposal };
        case "ready": {
            const ok = adapter.status === "ready" && session.canStart === true; // explicit capability only
            return { status: "Sẵn sàng", meta, progress: null, mock, action: { id: "start", label: "Bắt đầu tracking", enabled: ok }, why: ok ? "" : (frameReason || reason || "Chưa đủ điều kiện bắt đầu"), note: proposal };
        }
        case "running": { // Stop is always allowed: it is the safe action.
            const p = session.progress;
            const frac = p && p.total > 0 ? Math.min(1, Math.max(0, p.done / p.total)) : null;
            return { status: "Đang tracking", meta: p ? `${meta}${meta ? " · " : ""}${p.done}/${p.total}` : meta, progress: frac, mock,
                action: { id: "stop", label: "Dừng", enabled: true }, ...(adapter.status === "ready" && session.canApply === true ? { secondaryAction: { id: "apply", label: "Áp dụng frame này", enabled: true } } : {}), why: reason, note: proposal };
        }
        case "needs-seed": {
            const ok = session.canResume === true && adapter.status === "ready";
            return { status: ok ? "Đã tạm dừng" : "Cần seed mới", meta, progress: null, mock, action: { id: "resume", label: "Tiếp tục", enabled: ok }, ...(session.canApply === true && adapter.status === "ready" ? { secondaryAction: { id: "apply", label: "Áp dụng frame này", enabled: true } } : {}), why: reason || (!ok ? "Đặt hoặc duyệt seed mới trong CVAT" : ""), note: proposal };
        }
        case "done": {
            const note = proposal || "Đề xuất chưa duyệt";
            if (session.canApply === true && adapter.status === "ready")
                return { status: "Đã tạo đề xuất", meta, progress: null, mock, action: { id: "apply", label: "Áp dụng đề xuất", enabled: true }, why: reason, note };
            return { status: "Đã tạo đề xuất", meta, progress: null, mock, action: null, why: reason, note: `${note} · kiểm tra bằng CVAT` };
        }
    }
}
/* ---- overlay projection: one SVG path of thin rings ---- */
export const MARK_RADIUS = 3.5;
const fix = (n) => String(Math.round(n * 10) / 10);
/** Only unreviewed proposals; seeds/corrections are drawn natively by CVAT; lost/null never drawn. */
export function overlayPath(frame, vp, r = MARK_RADIUS) {
    let d = "", count = 0;
    const arc = `a${fix(r)} ${fix(r)} 0 1 0 ${fix(2 * r)} 0a${fix(r)} ${fix(r)} 0 1 0 ${fix(-2 * r)} 0`;
    for (const face of frame.faces)
        for (const pt of face.points) {
            if (!pt.position || (pt.state !== "proposed" && pt.state !== "review"))
                continue;
            const p = project(pt.position, vp);
            if (!Number.isFinite(p.x) || !Number.isFinite(p.y))
                continue;
            d += `M${fix(p.x - r)} ${fix(p.y)}${arc}`;
            count++;
        }
    return { d, count };
}
/* ---- drag / position ---- */
export const DRAG_THRESHOLD = 4;
export const MARGIN = 8;
export function clamp(v, lo, hi) { return hi < lo ? lo : Math.min(hi, Math.max(lo, v)); }
/** Keep an element of size w×h fully inside the viewport. */
export function clampPos(x, y, w, h, vw, vh, margin = MARGIN) {
    return { x: clamp(x, margin, vw - w - margin), y: clamp(y, margin, vh - h - margin) };
}
/** Distinguishes click from drag; one instance, no allocation per move. */
export class DragTracker {
    sx = 0;
    sy = 0;
    ox = 0;
    oy = 0;
    active = false;
    dragging = false;
    x = 0;
    y = 0;
    begin(px, py, ox, oy) { this.sx = px; this.sy = py; this.ox = ox; this.oy = oy; this.x = ox; this.y = oy; this.active = true; this.dragging = false; }
    move(px, py) {
        if (!this.active)
            return false;
        const dx = px - this.sx, dy = py - this.sy;
        if (!this.dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD)
            return false;
        this.dragging = true;
        this.x = this.ox + dx;
        this.y = this.oy + dy;
        return true;
    }
    /** Returns true when the gesture was a click (no drag). */
    end() { const click = this.active && !this.dragging; this.active = false; this.dragging = false; return click; }
    get isActive() { return this.active; }
}
