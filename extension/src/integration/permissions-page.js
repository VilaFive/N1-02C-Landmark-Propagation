import { parsePermission, GRANT_KEY } from "./permission.js";
import { APPROVAL_KEY, importReviewedSeed, parseApprovals } from "./approval.js";
import { APPLY_KEY, parseApplyGrant } from "./apply-permission.js";
const status = document.getElementById("status");
const file = document.getElementById("grant");
async function show() {
    try {
        const stored = await chrome.storage.local.get(GRANT_KEY), grant = parsePermission(stored[GRANT_KEY]);
        status.textContent = `Đã cấp quyền ${Object.keys(grant.jobs).length} job trên ${grant.origin}.`;
    }
    catch {
        status.textContent = "Chưa cấp quyền job local.";
    }
}
document.getElementById("save").addEventListener("click", async () => {
    try {
        const selected = file.files?.[0];
        if (!selected || selected.size > 4_000_000)
            throw new Error();
        const grant = parsePermission(JSON.parse(await selected.text()));
        await chrome.storage.local.set({ [GRANT_KEY]: grant });
        await show();
        status.textContent += " Làm mới tab CVAT để dùng quyền này.";
    }
    catch {
        status.textContent = "Tệp không hợp lệ. Chỉ nhận quyền và mapping CVAT local 2.83.0.";
    }
});
document.getElementById("revoke").addEventListener("click", async () => {
    await chrome.storage.local.remove(GRANT_KEY);
    status.textContent = "Đã thu hồi quyền. Làm mới tab CVAT.";
});
void show();
document.getElementById("apply-import").addEventListener("click", async () => {
    const status = document.getElementById("apply-status");
    try {
        const f = document.getElementById("apply-file").files?.[0];
        if (!f || f.size > 100_000)
            throw Error();
        const grant = parseApplyGrant(JSON.parse(await f.text()));
        await chrome.storage.local.set({ [APPLY_KEY]: grant });
        status.textContent = "Đã nạp quyền Apply synthetic riêng. Làm mới CVAT; mỗi Apply cần xác nhận.";
    }
    catch {
        status.textContent = "Quyền Apply không hợp lệ; chỉ synthetic local 2.83.0.";
    }
});
document.getElementById("apply-revoke").addEventListener("click", async () => {
    await chrome.storage.local.remove(APPLY_KEY);
    document.getElementById("apply-status").textContent = "Đã thu hồi Apply. Làm mới CVAT.";
});
const seedStatus = document.getElementById("seed-status");
document.getElementById("seed-import").addEventListener("click", async () => {
    seedStatus.textContent = "Đang kiểm tra gói seed reviewed…";
    try {
        const files = Array.from(document.getElementById("seed-files").files ?? []);
        if (files.length !== 2 || files.some(f => f.size > 1_000_000))
            throw Error();
        const manifest = files.find(f => f.name === "manifest.reviewed.json"), normalized = files.find(f => f.name === "seed.normalized.reviewed.json");
        if (!manifest || !normalized)
            throw Error();
        const stored = await chrome.storage.local.get(GRANT_KEY), permission = parsePermission(stored[GRANT_KEY]);
        const entry = await importReviewedSeed(new Uint8Array(await manifest.arrayBuffer()), new Uint8Array(await normalized.arrayBuffer()), permission);
        let entries = [];
        try {
            const old = await chrome.storage.local.get(APPROVAL_KEY), config = parseApprovals(old[APPROVAL_KEY]);
            if (config.origin === permission.origin)
                entries = [...config.entries];
        }
        catch { /* start empty */ }
        entries = entries.filter(e => e.jobId !== entry.jobId || e.cvatFrame !== entry.cvatFrame);
        entries.push(entry);
        await chrome.storage.local.set({ [APPROVAL_KEY]: parseApprovals({ origin: permission.origin, entries }) });
        seedStatus.textContent = "Đã nạp bằng chứng seed reviewed. Làm mới CVAT; nội dung native phải khớp. Không lưu tọa độ tại đây.";
    }
    catch {
        seedStatus.textContent = "Không nạp được: kiểm tra hai file reviewed, hash, mapping và quyền pixel. Không tự duyệt seed.";
    }
});
document.getElementById("seed-revoke").addEventListener("click", async () => {
    await chrome.storage.local.remove(APPROVAL_KEY);
    seedStatus.textContent = "Đã gỡ approval seed. Làm mới CVAT.";
});
