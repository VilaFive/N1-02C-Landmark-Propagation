import { installCvatPlugin } from "../adapter/cvat-plugin.js";
import { mountUi } from "../ui/index.js";
import { parsePermission, noPermission } from "./permission.js";
import { StepControls } from "./step-session.js";
import { LocalApprovalProvider, parseApprovals } from "./approval.js";
import { createStepTracker } from "../../../packages/qc-core/src/tracking/index.js";
import { CvatPixelReader, decodeOriginal } from "../adapter/pixels.js";
import { parseApplyGrant, parseJobApplyGrant } from "./apply-permission.js";
import { NativeApplyWriter } from "./apply.js";
import { NativeReviewProvider } from "./native-review.js";
import { SelfConfirmedSeedProvider } from "./self-seed.js";
import { SeedModeRouter } from "./seed-mode.js";
const script = Array.from(document.querySelectorAll("script[data-vf-config]"))
    .find(s => s.src === import.meta.url);
let permission = noPermission(location.origin);
try {
    permission = parsePermission(JSON.parse(script?.dataset.vfConfig ?? "null"));
}
catch { /* no permission is the default */ }
const session = script?.dataset.vfSession ?? "";
let handle = null;
let controls = null;
let pixels = null;
let unmount = null, root = null, revoked = false;
function stop() { unmount?.(); unmount = null; controls?.dispose(); controls = null; pixels?.dispose(); pixels = null; handle?.dispose(); handle = null; root?.remove(); root = null; }
async function start() {
    if (handle || revoked)
        return;
    root = document.createElement("div");
    root.id = "vilafive-extension";
    root.dataset.vfEntry = import.meta.url;
    root.hidden = !/^\/tasks\/\d+\/jobs\/\d+\/?$/.test(location.pathname);
    document.body.append(root);
    handle = installCvatPlugin(window, permission, { onRoute: path => { if (root)
            root.hidden = !/^\/tasks\/\d+\/jobs\/\d+\/?$/.test(path); } });
    pixels = new CvatPixelReader(handle.adapter, permission, { origin: () => location.origin, path: () => location.pathname, fetch: (url, options) => window.fetch(url, options), decode: decodeOriginal });
    const installed = handle, reader = pixels, element = root;
    let approvals = new LocalApprovalProvider({ origin: permission.origin, entries: [] });
    try {
        const config = parseApprovals(JSON.parse(script?.dataset.vfApprovals ?? "null"));
        if (config.origin === permission.origin)
            approvals = new LocalApprovalProvider(config);
    }
    catch { /* no approval by default */ }
    // Use the TV4 defaults/config hash unchanged; no research thresholds or tracking implementation here.
    let tracker = null;
    try {
        tracker = await createStepTracker("m2");
    }
    catch { /* capability remains disabled */ }
    if (handle !== installed || revoked)
        return;
    let applyGrant = null;
    try {
        applyGrant = parseApplyGrant(JSON.parse(script?.dataset.vfApply ?? "null"));
    }
    catch { /* no Apply grant by default */ }
    let jobGrant = null;
    try {
        jobGrant = parseJobApplyGrant(JSON.parse(script?.dataset.vfJobApply ?? "null"));
    }
    catch { /* no per-job Apply grant by default */ }
    const writer = new NativeApplyWriter(installed.adapter, permission, { synthetic: applyGrant, job: jobGrant }, installed.publicContext, () => ({ origin: location.origin, path: location.pathname }), text => window.confirm(text), reader, (url, options) => window.fetch(url, options));
    const nativeApprovals = new NativeReviewProvider(installed.adapter, permission, installed.publicContext, () => ({ origin: location.origin, path: location.pathname }), (url, options) => window.fetch(url, options), reader, text => window.confirm(text), approvals);
    const selfApprovals = new SelfConfirmedSeedProvider(installed.adapter, permission, installed.publicContext, () => ({ origin: location.origin, path: location.pathname }));
    // Per-job operator configuration (permission seedMode) picks the workflow; there is no fallback between them.
    const seedApprovals = new SeedModeRouter(installed.adapter, permission, nativeApprovals, selfApprovals);
    controls = new StepControls(installed.adapter, { pixels: reader, approvals: seedApprovals, tracker, method: "M2", writer, originalFrames: Object.fromEntries(Object.entries(permission.jobs).map(([id, g]) => [id, g.originalFrames])) });
    unmount = mountUi(element, installed.adapter, { controls, human: controls, annotator: controls });
}
function revoke(event) {
    if (event.detail !== session)
        return;
    revoked = true;
    stop();
}
document.addEventListener("vilafive.permission-changed", revoke);
window.addEventListener("pagehide", stop);
window.addEventListener("pageshow", start);
start();
/** Read-only integration diagnostics, also exercised by the packaged-browser checks. */
export function getRuntime() { return handle ? { adapter: handle.adapter, controls, pixels } : null; }
