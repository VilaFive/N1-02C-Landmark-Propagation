import { CvatReadOnlyAdapter } from "./live.js";
function readLabels(labels) {
    return labels.map(label => {
        const svg = label.structure?.svg;
        return { id: label.id, name: label.name, type: label.type,
            children: (label.structure?.sublabels ?? []).map(c => ({ id: c.id, name: c.name, type: c.type })),
            nodes: svg ? Array.from(svg.querySelectorAll("circle")).map(n => ({ nodeId: n.getAttribute("data-node-id") ?? "",
                labelId: Number(n.getAttribute("data-label-id")) })) : [],
            edges: svg ? Array.from(svg.querySelectorAll("line")).map(n => [
                n.getAttribute("data-node-from") ?? "", n.getAttribute("data-node-to") ?? ""
            ]) : [] };
    });
}
function readSkeleton(s) {
    return { labelId: s.label.id, clientId: s.clientID, serverId: s.serverID ?? null, groupId: s.group?.id ?? 0,
        frame: s.frame, shapeType: s.shapeType, objectType: s.objectType, outside: s.outside,
        elements: (s.elements ?? []).map(p => ({ labelId: p.label.id, clientId: p.clientID, serverId: p.serverID ?? null,
            points: [...p.points], outside: p.outside, occluded: p.occluded, hidden: p.hidden })) };
}
/** Install in the page MAIN world with an explicit localhost/job allowlist.
 * This reads native unsaved edits through globalStateDidUpdate. It never invokes dispatch,
 * annotation mutation/save, private stores, cookies/tokens, or data exports.
 */
export function installCvatPlugin(win, permission) {
    permission = structuredClone(permission);
    const adapter = new CvatReadOnlyAdapter(permission);
    let active = true;
    let registered = false;
    let version = "";
    const update = (state) => {
        if (!active)
            return;
        try {
            const route = /^\/tasks\/(\d+)\/jobs\/(\d+)\/?$/.exec(win.location.pathname);
            if (!route || !permission.jobs[Number(route[2])]) {
                adapter.unavailable("Job chưa được phép (gold không được đọc)");
                return;
            }
            const a = state.annotation;
            const job = a.job.instance;
            if (!job || job.id !== Number(route[2]) || job.taskId !== Number(route[1])) {
                adapter.unavailable("Đang chuyển job");
                return;
            }
            const frame = a.player.frame;
            const snapshot = { version, jobId: job.id, taskId: job.taskId,
                startFrame: job.startFrame, stopFrame: job.stopFrame, frame: frame.number,
                frameNumbers: [...a.job.frameNumbers], width: frame.data?.width ?? 0, height: frame.data?.height ?? 0,
                filename: frame.filename, loading: a.job.fetching || frame.fetching,
                annotationsReady: a.annotations.initialized, filtersActive: a.annotations.filters.length > 0,
                deleted: Boolean(a.job.meta?.deletedFrames[frame.number]),
                labels: readLabels(job.labels), skeletons: a.annotations.states.map(readSkeleton) };
            adapter.update(win.location.origin, snapshot);
        }
        catch {
            adapter.unavailable("Giao diện CVAT không khớp phiên bản đã kiểm chứng");
        }
    };
    const register = () => {
        if (!active || registered || !version || !win.cvatUI)
            return;
        registered = true;
        win.cvatUI.registerComponent(({ store }) => {
            update(store.getState());
            return { name: "VilaFive VF-043 read-only", destructor: () => dispose(), globalStateDidUpdate: update };
        });
    };
    const dispose = () => {
        if (!active)
            return;
        active = false;
        win.document.removeEventListener("plugins.ready", register);
        win.removeEventListener("pagehide", dispose);
        adapter.dispose();
    };
    win.document.addEventListener("plugins.ready", register);
    win.addEventListener("pagehide", dispose);
    const ready = (async () => {
        if (win.location.origin !== permission.origin || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(permission.origin)) {
            adapter.unavailable("CVAT origin chưa được phép");
            return;
        }
        try {
            const response = await win.fetch(new URL("/api/server/about", permission.origin), { credentials: "same-origin", redirect: "error" });
            if (!active)
                return;
            if (!response.ok)
                throw new Error();
            const about = await response.json();
            if (about.version !== permission.version) {
                adapter.unavailable("Phiên bản CVAT chưa hỗ trợ");
                return;
            }
            version = about.version;
            register();
            if (!registered)
                adapter.unavailable("Đang chờ CVAT plugin entrypoint");
        }
        catch {
            if (active)
                adapter.unavailable("Không xác minh được phiên bản CVAT");
        }
    })();
    return { adapter, dispose, ready };
}
