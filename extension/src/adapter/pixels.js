export const sameFrameKey = (a, b) => a.sequenceId === b.sequenceId && a.frameIndex === b.frameIndex && a.revision === b.revision;
const abortError = () => new DOMException("Phiên pixel đã thay đổi", "AbortError");
/** Public REST frame endpoint with quality=original. No display-canvas capture or navigation. */
export class CvatPixelReader {
    adapter;
    port;
    active = true;
    controllers = new Set();
    off;
    key = null;
    pins = new Set();
    permission;
    constructor(adapter, permission, port) {
        this.adapter = adapter;
        this.port = port;
        this.permission = structuredClone(permission);
        const s = adapter.getState();
        this.key = s.status === "ready" ? s.frame.key : null;
        this.off = adapter.subscribe(state => {
            const next = state.status === "ready" ? state.frame.key : null;
            if (!next || !this.key || !sameFrameKey(next, this.key))
                this.cancel();
            this.key = next;
        });
    }
    context(requirePair = true) {
        if (!this.active)
            throw Error("Pixel reader đã đóng");
        const state = this.adapter.getState(), meta = this.adapter.getMetadata();
        if (state.status !== "ready" || !meta)
            throw Error("Chưa xác minh job/frame");
        if (!["http://localhost:8080", "http://127.0.0.1:8080"].includes(this.permission.origin) || this.permission.version !== "2.83.0" || this.port.origin() !== this.permission.origin || meta.cvatVersion !== this.permission.version ||
            (this.port.path() !== `/tasks/${meta.taskId}/jobs/${meta.jobId}` && this.port.path() !== `/tasks/${meta.taskId}/jobs/${meta.jobId}/`))
            throw Error("Phiên CVAT không còn phù hợp");
        const grant = this.permission.jobs[meta.jobId];
        if (grant?.readPixels !== true)
            throw Error("Chưa cấp quyền đọc pixel gốc");
        if (grant.sequenceId !== state.frame.key.sequenceId)
            throw Error("Danh tính chuỗi pixel không khớp");
        const i = state.frame.key.frameIndex, numbers = meta.frameNumbers;
        if (numbers[i] !== meta.currentCvatFrame || requirePair && i + 1 >= numbers.length)
            throw Error("Không có frame liền kề tiếp theo");
        const previous = numbers[i], next = numbers[i + 1];
        if (meta.deletedCvatFrames?.some(n => n === previous || requirePair && n === next))
            throw Error("Frame trong cặp đã bị xóa; không tự bỏ qua");
        if (requirePair && (next !== previous + 1 || grant.originalFrames[next] !== grant.originalFrames[previous] + 1))
            throw Error("Hai frame không liên tiếp trong nguồn gốc");
        return { state, meta, previous, next };
    }
    reason() { try {
        this.context();
        return null;
    }
    catch (e) {
        return e instanceof Error ? e.message : "Pixel không khả dụng";
    } }
    /** Access check for a cached display, independent of whether another pair exists. */
    accessReason() { try {
        this.context(false);
        return null;
    }
    catch (e) {
        return e instanceof Error ? e.message : "Pixel không khả dụng";
    } }
    /** Pin authorized sequence identity, not the viewer frame. Native navigation may continue. */
    openSequence() {
        const anchor = this.context(false), { meta, state } = anchor, grant = this.permission.jobs[meta.jobId];
        const pending = new Set();
        let active = true;
        const check = () => {
            if (!active || !this.active)
                throw abortError();
            if (this.port.origin() !== this.permission.origin || !['/tasks/' + meta.taskId + '/jobs/' + meta.jobId, '/tasks/' + meta.taskId + '/jobs/' + meta.jobId + '/'].includes(this.port.path()) || grant.readPixels !== true)
                throw Error("Quyền/route chuỗi pixel đã đổi");
            const now = this.adapter.getState(), m = this.adapter.getMetadata();
            if (now.status !== "ready") {
                if (["Đang chuyển job/frame hoặc nạp annotation", "Đang chuyển job"].includes(now.reason))
                    return;
                throw Error(now.reason);
            }
            if (!m || m.jobId !== meta.jobId || m.taskId !== meta.taskId || now.frame.key.sequenceId !== state.frame.key.sequenceId || now.frame.width !== state.frame.width || now.frame.height !== state.frame.height ||
                JSON.stringify(m.frameNumbers) !== JSON.stringify(meta.frameNumbers) || JSON.stringify(m.deletedCvatFrames ?? []) !== JSON.stringify(meta.deletedCvatFrames ?? []) ||
                now.frame.key.frameIndex === state.frame.key.frameIndex && !sameFrameKey(now.frame.key, state.frame.key))
                throw Error("Identity/mapping/seed revision đã đổi");
        };
        const cancel = () => { for (const c of pending)
            c.abort(); };
        const off = this.adapter.subscribe(() => { try {
            check();
        }
        catch {
            dispose();
        } });
        const dispose = () => { if (!active)
            return; active = false; cancel(); off(); this.pins.delete(dispose); };
        this.pins.add(dispose);
        return { reason: () => { try {
                check();
                return null;
            }
            catch (e) {
                return e instanceof Error ? e.message : "Pixel không khả dụng";
            } }, dispose,
            readFrame: async (cvatFrame, signal) => {
                check();
                const index = meta.frameNumbers.indexOf(cvatFrame), start = state.frame.key.frameIndex;
                if (index < start)
                    throw Error("Frame ngoài chuỗi seed được ghim");
                const range = meta.frameNumbers.slice(start, index + 1);
                if (index < 0 || range.some((n, i) => meta.deletedCvatFrames?.includes(n) || i > 0 && (n !== range[i - 1] + 1 || grant.originalFrames[n] !== grant.originalFrames[range[i - 1]] + 1)))
                    throw Error("Mapping/frame xóa không liên tiếp");
                const controller = new AbortController(), abort = () => controller.abort();
                signal.addEventListener('abort', abort, { once: true });
                pending.add(controller);
                if (signal.aborted)
                    abort();
                const guard = () => { if (controller.signal.aborted)
                    throw abortError(); check(); };
                try {
                    guard();
                    const url = new URL(`/api/jobs/${meta.jobId}/data`, this.permission.origin);
                    url.search = new URLSearchParams({ type: 'frame', quality: 'original', number: String(cvatFrame) }).toString();
                    const response = await this.port.fetch(url.href, { method: 'GET', credentials: 'same-origin', redirect: 'error', cache: 'no-store', signal: controller.signal });
                    guard();
                    if (!response.ok)
                        throw Error(`Không đọc được pixel gốc (HTTP ${response.status})`);
                    if (!response.headers.get('content-type')?.toLowerCase().startsWith('image/'))
                        throw Error('CVAT không trả ảnh gốc');
                    const blob = await response.blob();
                    guard();
                    const { width, height } = state.frame, rgba = await this.port.decode(blob, width, height);
                    guard();
                    if (!(rgba instanceof Uint8ClampedArray) || rgba.length !== width * height * 4)
                        throw Error('Buffer pixel sai kích thước');
                    return { cvatFrame, originalFrame: grant.originalFrames[cvatFrame], pixels: { key: { ...state.frame.key, frameIndex: index }, width, height, rgba } };
                }
                finally {
                    signal.removeEventListener('abort', abort);
                    pending.delete(controller);
                }
            } };
    }
    /** Authorized sequence read, anchored to the observed native frame/revision. No navigation. */
    async readFrame(cvatFrame, signal) {
        const context = this.context(false), numbers = context.meta.frameNumbers;
        const index = numbers.indexOf(cvatFrame), start = numbers.indexOf(context.previous);
        const grant = this.permission.jobs[context.meta.jobId];
        if (index < 0)
            throw Error("Frame ngoài mapping được phép");
        const range = numbers.slice(Math.min(start, index), Math.max(start, index) + 1);
        if (range.some((n, i) => context.meta.deletedCvatFrames?.includes(n) || i > 0 && (n !== range[i - 1] + 1 || grant.originalFrames[n] !== grant.originalFrames[range[i - 1]] + 1)))
            throw Error("Mapping/frame xóa không liên tiếp");
        const controller = new AbortController(), cancel = () => controller.abort();
        signal.addEventListener("abort", cancel, { once: true });
        this.controllers.add(controller);
        if (signal.aborted)
            cancel();
        const guard = () => {
            if (controller.signal.aborted)
                throw abortError();
            const now = this.context(false);
            if (now.meta.jobId !== context.meta.jobId || !sameFrameKey(now.state.frame.key, context.state.frame.key))
                throw abortError();
        };
        try {
            guard();
            const url = new URL(`/api/jobs/${context.meta.jobId}/data`, this.permission.origin);
            url.search = new URLSearchParams({ type: "frame", quality: "original", number: String(cvatFrame) }).toString();
            const response = await this.port.fetch(url.href, { method: "GET", credentials: "same-origin", redirect: "error", cache: "no-store", signal: controller.signal });
            guard();
            if (!response.ok)
                throw Error(`Không đọc được pixel gốc (HTTP ${response.status})`);
            if (!response.headers.get("content-type")?.toLowerCase().startsWith("image/"))
                throw Error("CVAT không trả ảnh gốc");
            const blob = await response.blob();
            guard();
            const { width, height } = context.state.frame;
            const rgba = await this.port.decode(blob, width, height);
            guard();
            if (!(rgba instanceof Uint8ClampedArray) || rgba.length !== width * height * 4)
                throw Error("Buffer pixel sai kích thước");
            return { cvatFrame, originalFrame: grant.originalFrames[cvatFrame], pixels: { key: { ...context.state.frame.key, frameIndex: index }, width, height, rgba } };
        }
        finally {
            signal.removeEventListener("abort", cancel);
            this.controllers.delete(controller);
        }
    }
    async readPair(signal) {
        const context = this.context(), controller = new AbortController();
        const cancel = () => controller.abort();
        signal.addEventListener("abort", cancel, { once: true });
        this.controllers.add(controller);
        if (signal.aborted)
            cancel();
        const guard = () => {
            if (controller.signal.aborted)
                throw abortError();
            const now = this.context();
            if (now.meta.jobId !== context.meta.jobId || !sameFrameKey(now.state.frame.key, context.state.frame.key))
                throw abortError();
        };
        const read = async (frame, index) => {
            guard();
            const url = new URL(`/api/jobs/${context.meta.jobId}/data`, this.permission.origin);
            url.search = new URLSearchParams({ type: "frame", quality: "original", number: String(frame) }).toString();
            const response = await this.port.fetch(url.href, { method: "GET", credentials: "same-origin", redirect: "error", cache: "no-store", signal: controller.signal });
            guard();
            if (!response.ok)
                throw Error(`Không đọc được pixel gốc (HTTP ${response.status})`);
            if (!response.headers.get("content-type")?.toLowerCase().startsWith("image/"))
                throw Error("CVAT không trả ảnh gốc");
            const blob = await response.blob();
            guard();
            const { width, height } = context.state.frame;
            const rgba = await this.port.decode(blob, width, height);
            guard();
            if (!(rgba instanceof Uint8ClampedArray) || rgba.length !== width * height * 4)
                throw Error("Buffer pixel sai kích thước");
            return { key: { ...context.state.frame.key, frameIndex: index }, width, height, rgba };
        };
        try {
            const previous = await read(context.previous, context.state.frame.key.frameIndex);
            const next = await read(context.next, context.state.frame.key.frameIndex + 1);
            guard();
            return { previous, next };
        }
        finally {
            signal.removeEventListener("abort", cancel);
            this.controllers.delete(controller);
        }
    }
    cancel() { for (const c of this.controllers)
        c.abort(); this.controllers.clear(); }
    dispose() { if (!this.active)
        return; this.active = false; this.cancel(); for (const close of [...this.pins])
        close(); this.off(); }
}
/** Detached decode only: native display canvas, zoom, gamma and annotation overlays are irrelevant. */
export async function decodeOriginal(blob, width, height) {
    const bitmap = await createImageBitmap(blob, { imageOrientation: "none", premultiplyAlpha: "none", colorSpaceConversion: "none" });
    try {
        if (bitmap.width !== width || bitmap.height !== height)
            throw Error("Ảnh trả về không đúng độ phân giải gốc");
        const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx)
            throw Error("Không giải mã được pixel gốc");
        ctx.drawImage(bitmap, 0, 0);
        return ctx.getImageData(0, 0, width, height).data;
    }
    finally {
        bitmap.close();
    }
}
