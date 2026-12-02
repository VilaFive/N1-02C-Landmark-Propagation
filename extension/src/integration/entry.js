import { installCvatPlugin } from "../adapter/cvat-plugin.js";
import { mountUi } from "../ui/index.js";
import { parsePermission, noPermission } from "./permission.js";
import { IntegrationControls } from "./session.js";
import { CvatPixelReader, decodeOriginal } from "../adapter/pixels.js";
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
function start() {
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
    controls = new IntegrationControls(handle.adapter, { pixels, tracker: null });
    unmount = mountUi(root, handle.adapter, { controls });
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
