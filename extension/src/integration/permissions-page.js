import { parsePermission, GRANT_KEY } from "./permission.js";
import { APPROVAL_KEY, importReviewedSeed, parseApprovals } from "./approval.js";
import { APPLY_KEY, parseApplyGrant, JOB_APPLY_KEY, parseJobApplyGrant, grantHash, attestationsFor, USE_LABEL, APPLY_USES } from "./apply-permission.js";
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
/* ---- VF-FINAL: per-job Apply grant issued by the Lead ---- */
const jobStatus = document.getElementById("job-status"), jobList = document.getElementById("job-list"), jobSelect = document.getElementById("job-id");
const att = document.getElementById("job-att");
const useSelect = document.getElementById("job-use");
const useNow = () => APPLY_USES.includes(useSelect.value) ? useSelect.value : "test";
/** Attestations differ by use; changing the use clears every tick so none carries over by accident. */
function renderAttestations() { att.textContent = ""; for (const [key, text] of Object.entries(attestationsFor(useNow()))) {
    const l = document.createElement("label"), c = document.createElement("input");
    c.type = "checkbox";
    c.dataset.att = key;
    l.append(c, document.createTextNode(text));
    att.append(l);
} }
useSelect.addEventListener("change", renderAttestations);
renderAttestations();
const value = (id) => document.getElementById(id).value;
async function currentJobGrant() { try {
    return parseJobApplyGrant((await chrome.storage.local.get(JOB_APPLY_KEY))[JOB_APPLY_KEY]);
}
catch {
    return null;
} }
async function showJobs() {
    jobSelect.textContent = "";
    try {
        const grant = parsePermission((await chrome.storage.local.get(GRANT_KEY))[GRANT_KEY]);
        for (const [id, j] of Object.entries(grant.jobs)) {
            const o = document.createElement("option");
            o.value = id;
            o.textContent = `${id} · ${j.sequenceId}${j.readPixels ? "" : " (chưa có quyền đọc pixel)"}`;
            o.disabled = j.readPixels !== true;
            jobSelect.append(o);
        }
    }
    catch { /* no read grant */ }
    if (!jobSelect.options.length) {
        const o = document.createElement("option");
        o.textContent = "Chưa có job trong tệp cấp quyền đọc";
        o.value = "";
        jobSelect.append(o);
    }
    const g = await currentJobGrant();
    jobList.textContent = "";
    if (!g) {
        jobStatus.textContent = "Chưa cấp Apply theo job nào. Mặc định khóa Apply.";
        return;
    }
    const hash = await grantHash(g);
    jobStatus.textContent = `Mục đích sử dụng: ${USE_LABEL[g.use]}\nĐang cấp bởi ${g.grantedBy} lúc ${new Date(g.grantedAt).toLocaleString()} · mục đích: ${g.purpose}\nMã kiểm tra (SHA-256): ${hash}`;
    const ul = document.createElement("ul");
    for (const [id, j] of Object.entries(g.jobs)) {
        const li = document.createElement("li"), b = document.createElement("button");
        li.textContent = `Job ${id} · task ${j.taskId} · ${j.sequenceId} · frame ${j.first}–${j.last} `;
        b.type = "button";
        b.textContent = "Thu hồi";
        b.addEventListener("click", async () => {
            const now = await currentJobGrant();
            if (!now)
                return;
            const jobs = { ...now.jobs };
            delete jobs[Number(id)];
            if (Object.keys(jobs).length)
                await chrome.storage.local.set({ [JOB_APPLY_KEY]: parseJobApplyGrant({ ...now, jobs }) });
            else
                await chrome.storage.local.remove(JOB_APPLY_KEY);
            await showJobs();
            jobStatus.textContent += "\nĐã thu hồi job " + id + ". Làm mới tab CVAT.";
        });
        li.append(b);
        ul.append(li);
    }
    jobList.append(ul);
}
document.getElementById("job-issue").addEventListener("click", async () => {
    try {
        const read = parsePermission((await chrome.storage.local.get(GRANT_KEY))[GRANT_KEY]);
        const id = Number(jobSelect.value), job = read.jobs[id];
        if (!job || job.readPixels !== true)
            throw Error("Chọn job đã có quyền đọc pixel");
        const checks = Array.from(att.querySelectorAll("input[data-att]"));
        if (checks.some(c => !c.checked))
            throw Error(`Cần xác nhận đủ ${checks.length} mục`);
        const first = Number(value("job-first")), last = Number(value("job-last")), taskId = Number(value("job-task"));
        if (value("job-first") === "" || value("job-last") === "")
            throw Error("Nhập khoảng frame rõ ràng; không cấp mặc định cả job");
        const use = useNow(), prior = await currentJobGrant();
        // One grant has one use: never mix test and pilot jobs under the same attestations. Changing the use replaces the grant.
        const now = prior && prior.use === use ? prior : null, replaced = !!prior && !now;
        const grant = parseJobApplyGrant({ origin: read.origin, version: "2.83.0", kind: "job", use, grantedBy: value("job-by"), grantedAt: new Date().toISOString(), purpose: value("job-purpose"),
            confirm: Object.fromEntries(checks.map(c => [c.dataset.att, true])), jobs: { ...(now?.origin === read.origin ? now.jobs : {}), [id]: { taskId, sequenceId: job.sequenceId, first, last } } });
        await chrome.storage.local.set({ [JOB_APPLY_KEY]: grant });
        await showJobs();
        jobStatus.textContent += "\nĐã cấp. Làm mới tab CVAT để dùng." + (replaced ? "\nMục đích khác với quyền đang có nên quyền cũ đã được thay thế." : "");
    }
    catch (e) {
        jobStatus.textContent = "Chưa cấp: " + (e instanceof Error && e.message ? e.message : "kiểm Job/Task/khoảng frame, tên người cấp, mục đích và các xác nhận; job Manual/gold/QC/R02 không được cấp");
    }
});
document.getElementById("job-revoke-all").addEventListener("click", async () => { await chrome.storage.local.remove(JOB_APPLY_KEY); await showJobs(); jobStatus.textContent = "Đã thu hồi toàn bộ Apply theo job. Làm mới tab CVAT."; });
document.getElementById("job-export").addEventListener("click", async () => {
    const g = await currentJobGrant();
    if (!g) {
        jobStatus.textContent = "Chưa có quyền để tải";
        return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(g, null, 2)], { type: "application/json" }));
    a.download = `vilafive-apply-${Object.keys(g.jobs).join("-")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
document.getElementById("job-import").addEventListener("click", async () => {
    try {
        const f = document.getElementById("job-file").files?.[0];
        if (!f || f.size > 100_000)
            throw Error();
        const g = parseJobApplyGrant(JSON.parse(await f.text()));
        await chrome.storage.local.set({ [JOB_APPLY_KEY]: g });
        await showJobs();
        jobStatus.textContent += "\nĐã nạp. Đối chiếu mã kiểm tra với Lead, rồi làm mới tab CVAT.";
    }
    catch {
        jobStatus.textContent = "Tệp quyền Apply theo job không hợp lệ.";
    }
});
void showJobs();
