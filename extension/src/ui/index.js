import { derive, overlayGroups, sameKey, sameViewport, clampPos, DragTracker, MARGIN } from "./model.js";
import { CSS, GROUP_COLORS } from "./styles.js";
const SVGNS = "http://www.w3.org/2000/svg";
const D_VIEW = 1, D_OVERLAY = 2, D_PLACE = 4;
const fx = (n) => String(Math.round(n * 10) / 10);
/** Overlay colour slot per taxonomy order (same as the swatches in the group list). */
const TAXONOMY = ["longmaytrai", "longmayphai", "songmui", "mattrai", "matphai", "moingoai", "moitrong"];
const STATUS_TEXT = { ready: "Sẵn sàng", lost: "Thiếu điểm", native: "Native", applied: "Đã Apply", stale: "Cũ", none: "—" };
/** apply is only offered when the controls really implement it. */
const sessionOf = (c) => { const s = c.getState(); return s.canApply === true && typeof c.apply !== "function" ? { ...s, canApply: false } : s; };
/**
 * VF-FINAL panel: draggable V + compact annotator panel + passive proposal overlay coloured by group.
 * DOM is built once; updates touch only changed text/attributes, coalesced in one rAF.
 * Never reads CVAT DOM/state; consumes ReadOnlyAdapter and the injected controls only.
 */
export function mountUi(root, adapter, options = {}) {
    const doc = root.ownerDocument, win = doc.defaultView;
    const controls = options.controls, human = options.human, annot = options.annotator;
    const el = (tag, cls = "", text = "") => { const e = doc.createElement(tag); if (cls)
        e.className = cls; if (text)
        e.textContent = text; return e; };
    const button = (cls, text) => { const b = el("button", cls, text); b.type = "button"; return b; };
    /* ---- DOM (created once) ---- */
    const host = doc.createElement("div");
    const shadow = host.attachShadow({ mode: "open" });
    const sheet = win.CSSStyleSheet;
    if (sheet && "adoptedStyleSheets" in shadow) {
        const s = new sheet();
        s.replaceSync(CSS);
        shadow.adoptedStyleSheets = [s];
    }
    else {
        const st = doc.createElement("style");
        st.textContent = CSS;
        shadow.append(st);
    }
    const svg = doc.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "ov");
    svg.setAttribute("aria-hidden", "true");
    const rings = TAXONOMY.map((_, i) => { const h = doc.createElementNS(SVGNS, "path"), r = doc.createElementNS(SVGNS, "path"); h.setAttribute("class", "halo"); r.setAttribute("class", "ring"); r.setAttribute("stroke", GROUP_COLORS[i]); svg.append(h, r); return { h, r }; });
    // legacy single path (proposals without a known taxonomy, e.g. mock adapter)
    const halo = doc.createElementNS(SVGNS, "path");
    halo.setAttribute("class", "halo");
    const ring = doc.createElementNS(SVGNS, "path");
    ring.setAttribute("class", "ring");
    ring.setAttribute("stroke", "#ffffff");
    const labels = doc.createElementNS(SVGNS, "g");
    svg.append(halo, ring, labels);
    const box = el("div", "box");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "VilaFive");
    const hd = el("div", "hd");
    hd.tabIndex = 0;
    hd.setAttribute("role", "button");
    const logo = el("span", "logo", "V"), title = el("span", "title"), name = el("span", "name", "VilaFive"), sub = el("span", "sub");
    title.append(name, sub);
    const tag = el("span", "tag", "Mô phỏng");
    tag.hidden = true;
    const st = el("span", "st");
    st.setAttribute("role", "status");
    hd.append(logo, title, tag, st);
    const bd = el("div", "bd");
    const bar = el("div", "bar");
    const fill = el("i");
    bar.append(fill);
    const banner = el("p", "banner");
    banner.hidden = true;
    // summary chips
    const chips = el("div", "chips");
    const chip = (label) => { const c = el("div", "chip"), b = el("b", "", "0"), s = el("span", "", label); c.append(b, s); chips.append(c); return b; };
    const cProposed = chip("Đề xuất"), cLost = chip("Lost/thiếu"), cSelected = chip("Đã chọn"), cNative = chip("Nhóm native");
    // group selector
    const gsec = el("div", "sec");
    const gh = el("div", "sec-h");
    const ghText = el("span", "", "Nhóm landmark");
    const selAll = button("link", "Chọn tất cả");
    gh.append(ghText, selAll);
    const list = el("ul", "groups");
    gsec.append(gh, list);
    const rows = TAXONOMY.map(() => {
        const li = el("li", "row"), cb = el("input"), sw = el("span", "sw"), nm = el("span", "gname"), ct = el("span", "gcount"), bg = el("span", "badge");
        cb.type = "checkbox";
        li.append(cb, sw, nm, ct, bg);
        list.append(li);
        return { li, cb, sw, nm, ct, bg, name: "" };
    });
    // primary action
    const act = button("btn primary act", "Bắt đầu tracking");
    const why = el("p", "why");
    why.id = "vf-why";
    // apply section
    const asec = el("div", "sec");
    const ah = el("div", "sec-h");
    ah.append(el("span", "", "Apply vào CVAT"));
    const grant = el("p", "grant"), visNote = el("p", "visnote");
    const pair = el("div", "pair");
    const applySel = button("btn", "Apply nhóm đã chọn"), applyAll = button("btn", "Apply cả frame");
    pair.append(applySel, applyAll);
    const legacy = button("btn", "Áp dụng frame này");
    legacy.hidden = true;
    legacy.disabled = true;
    const applyWhy = el("p", "why");
    const det = el("details");
    const sum = el("summary", "", " Apply nhiều frame");
    det.append(sum);
    const scope = el("div", "scope");
    const radio = (value, text) => { const l = el("label"), r = el("input"); r.type = "radio"; r.name = "vf-scope"; r.value = value; l.append(r, doc.createTextNode ? doc.createTextNode(text) : el("span", "", text)); scope.append(l); return { l, r }; };
    const rAll = radio("all", "Toàn bộ đoạn đã tracking"), rFrom = radio("from-current", "Từ frame hiện tại đến cuối"), rRange = radio("range", "Khoảng frame");
    rAll.r.checked = true;
    const rangeRow = el("label");
    const from = el("input"), to = el("input");
    from.type = "number";
    to.type = "number";
    from.setAttribute("aria-label", "Từ frame");
    to.setAttribute("aria-label", "Đến frame");
    rangeRow.append(from, el("span", "", "→"), to);
    scope.append(rangeRow);
    const preview = el("p", "preview");
    const batchBtn = button("btn primary", "Apply hàng loạt");
    const batchStop = button("btn danger", "Dừng Apply");
    batchStop.hidden = true;
    det.append(scope, preview, batchBtn, batchStop);
    asec.append(ah, grant, visNote, pair, legacy, applyWhy, det);
    // feedback + review
    const fb = el("div", "fb");
    fb.setAttribute("role", "status");
    const fbText = el("p");
    const fbX = button("x", "×");
    fbX.setAttribute("aria-label", "Đóng thông báo");
    fb.append(fbText, fbX);
    fb.hidden = true;
    const review = button("btn review", "");
    review.hidden = true;
    review.disabled = true;
    const note = el("p", "foot note");
    bd.append(bar, banner, chips, gsec, act, why, asec, fb, review, note);
    box.append(hd, bd);
    shadow.append(svg, box);
    root.append(host);
    /* ---- state ---- */
    let open = false, disposed = false, raf = 0, dirty = 0;
    let pos = { x: Math.max(MARGIN, win.innerWidth - 48), y: 64 };
    let size = { w: 40, h: 40 };
    let lastAdapter = null, drawnKey = null, drawnFrameKey = null, drawnVp = null, drawnSig = "";
    let overlayCount = 0;
    let vm = null, view = null, hover = "";
    const drag = new DragTracker();
    const set = (e, v) => { if (e.textContent !== v)
        e.textContent = v; };
    const show = (e, v) => { if (e.hidden === v)
        e.hidden = !v; };
    const attr = (e, k, v) => { if (e.getAttribute(k) !== v)
        e.setAttribute(k, v); };
    const place = () => {
        const r = box.getBoundingClientRect();
        size = { w: r.width || size.w, h: r.height || size.h };
        const c = clampPos(pos.x, pos.y, size.w, size.h, win.innerWidth, win.innerHeight);
        box.style.transform = `translate(${c.x}px,${c.y}px)`;
    };
    const setOpen = (v) => {
        open = v;
        box.setAttribute("data-open", String(v));
        hd.setAttribute("aria-expanded", String(v));
        hd.setAttribute("aria-label", v ? "Thu gọn VilaFive" : "Mở VilaFive");
        bd.hidden = !v;
        dirty |= D_PLACE;
        schedule();
    };
    const clearOverlay = () => {
        if (drawnKey === null && overlayCount === 0)
            return;
        for (const x of rings) {
            x.h.setAttribute("d", "");
            x.r.setAttribute("d", "");
        }
        halo.setAttribute("d", "");
        ring.setAttribute("d", "");
        labels.textContent = "";
        drawnKey = null;
        drawnFrameKey = null;
        drawnVp = null;
        drawnSig = "";
        overlayCount = 0;
    };
    const drawOverlay = (s) => {
        if (s.status !== "ready" || !s.viewport) {
            clearOverlay();
            return;
        }
        const overlay = s.proposals ?? (s.frame.source === "mock" ? s.frame : null);
        if (!overlay || !sameKey(overlay.key, s.frame.key)) {
            clearOverlay();
            return;
        }
        const groupOf = new Map();
        for (const g of view?.groups ?? []) {
            const i = TAXONOMY.indexOf(g.name);
            for (const id of g.ids)
                groupOf.set(id, i);
        }
        const selected = (view?.groups ?? []).filter(g => g.selected).map(g => g.name).join();
        const sig = JSON.stringify([selected, hover, !!s.proposalsStale, groupOf.size]);
        if (overlay === drawnKey && sameViewport(s.viewport, drawnVp) && sig === drawnSig)
            return;
        attr(svg, "data-stale", String(!!s.proposalsStale));
        labels.textContent = "";
        if (groupOf.size) {
            const { d, count, points } = overlayGroups(overlay, s.viewport, groupOf, TAXONOMY.length);
            rings.forEach((x, i) => { x.h.setAttribute("d", d[i]); x.r.setAttribute("d", d[i]); const name = TAXONOMY[i], hl = name === hover || (view?.groups.find(g => g.name === name)?.selected ?? false); x.r.setAttribute("class", hl ? "ring hl" : "ring"); });
            halo.setAttribute("d", "");
            ring.setAttribute("d", "");
            overlayCount = count;
            for (const p of points.filter(p => TAXONOMY[p.group] === hover)) {
                const t = doc.createElementNS(SVGNS, "text");
                t.setAttribute("class", "lbl");
                t.setAttribute("x", fx(p.x + 5));
                t.setAttribute("y", fx(p.y - 5));
                t.textContent = String(p.id);
                labels.append(t);
            }
        }
        else {
            const { d, count } = overlayGroups(overlay, s.viewport, new Map(overlay.faces.flatMap(f => f.points.map(p => [p.semanticId, 0]))), 1);
            for (const x of rings) {
                x.h.setAttribute("d", "");
                x.r.setAttribute("d", "");
            }
            halo.setAttribute("d", d[0]);
            ring.setAttribute("d", d[0]);
            overlayCount = count;
        }
        drawnKey = overlay;
        drawnFrameKey = s.frame.key;
        drawnVp = s.viewport;
        drawnSig = sig;
    };
    const scopeOf = () => rRange.r.checked ? { kind: "range", first: Number(from.value), last: Number(to.value) } : rFrom.r.checked ? { kind: "from-current" } : { kind: "all" };
    const renderView = (s) => {
        vm = derive(s, adapter.mode, controls ? sessionOf(controls) : null, controls?.simulated === true, overlayCount);
        view = annot?.getFrameView() ?? null;
        // header
        const v = view;
        set(sub, v ? `Frame ${v.frame} · ${v.index + 1}/${v.count}${v.anchor ? ` · anchor ${v.anchor.frame}` : ""}` : vm.meta);
        set(st, vm.status);
        attr(st, "data-tone", vm.tone);
        show(tag, vm.mock);
        show(bar, vm.progress !== null);
        if (vm.progress !== null)
            fill.style.transform = `scaleX(${vm.progress})`;
        // banner: proposal state for this frame
        let btone = "", btext = "";
        if (v) {
            const p = v.proposal;
            if (p.state === "current") {
                btone = "ok";
                btext = `Proposal từ anchor frame ${p.anchorFrame} · chưa duyệt${p.loss && !/Mất dấu 0 điểm$/.test(p.loss) ? ` · ${p.loss}` : ""}`;
            }
            else if (p.state === "stale") {
                btone = "warn";
                btext = p.reason;
            }
            else if (p.state === "pending") {
                btone = "busy";
                btext = v.anchor ? `Đang tính proposal… ${v.anchor.done}/${v.anchor.total}` : "Đang tính proposal…";
            }
            else if (v.anchor || p.reason) {
                btone = "";
                btext = p.reason;
            }
        }
        set(banner, btext);
        attr(banner, "data-tone", btone);
        show(banner, !!btext);
        // chips
        show(chips, !!v);
        if (v) {
            set(cProposed, String(v.counts.proposed));
            set(cLost, String(v.counts.lost));
            set(cSelected, `${v.counts.selectedGroups}`);
            set(cNative, `${v.counts.nativeGroups}/7`);
        }
        // groups
        show(gsec, !!v && v.groups.length > 0);
        if (v) {
            v.groups.forEach((g, i) => {
                const r = rows[i];
                if (!r)
                    return;
                r.name = g.name;
                set(r.nm, g.label);
                set(r.ct, g.status === "lost" ? `${g.proposed}/${g.count}` : String(g.count));
                set(r.bg, STATUS_TEXT[g.status]);
                attr(r.bg, "data-s", g.status);
                r.sw.style.background = GROUP_COLORS[TAXONOMY.indexOf(g.name)] ?? "#999";
                r.cb.checked = g.selected;
                r.cb.disabled = !g.selectable;
                attr(r.li, "data-sel", String(g.selected));
                attr(r.li, "data-dis", String(!g.selectable));
                attr(r.li, "title", g.reason || `${g.label}: ID ${g.ids[0]}–${g.ids[g.ids.length - 1]}`);
                r.cb.setAttribute("aria-label", `${g.label}, ${STATUS_TEXT[g.status]}${g.reason ? `: ${g.reason}` : ""}`);
            });
            const any = v.groups.some(g => g.selectable), all = any && v.groups.filter(g => g.selectable).every(g => g.selected);
            set(selAll, all ? "Bỏ chọn" : "Chọn tất cả");
            selAll.disabled = !any;
        }
        // primary action
        const a = vm.action;
        let label = a?.label ?? "", enabled = !!a?.enabled;
        const confirmMode = a?.id === "start" && !!v?.anchor;
        if (confirmMode)
            label = "Xác nhận frame & tiếp tục";
        // Reviewing Applied frames: re-anchoring is optional, so emphasise it only where the frame was edited or proposals are stale.
        const actCls = !confirmMode || !!v && (v.proposal.state === "stale" || v.groups.some(g => g.status === "native" || g.status === "stale")) ? "btn primary act" : "btn act";
        if (act.className !== actCls)
            act.className = actCls;
        show(act, !!a);
        set(act, label);
        if (act.disabled === enabled)
            act.disabled = !enabled;
        let whyText = vm.why;
        if (a?.id === "start" && !enabled && v && v.anchor && !v.running) {
            whyText = v.frameComplete ? whyText : `Để tiếp tục từ frame này: hoàn thiện ${v.missingGroups.join(", ")} bằng CVAT hoặc Apply`;
        }
        // Partly labelled frame after tracking ended: say what makes it a valid anchor instead of showing nothing.
        else if (!a && v && v.anchor && !v.running && v.missingGroups.length && v.missingGroups.length < v.groups.length)
            whyText = `Để tracking tiếp từ frame này: hoàn thiện ${v.missingGroups.join(", ")} (${v.apply.granted ? "Apply hoặc " : ""}công cụ CVAT), rồi Xác nhận frame & tiếp tục`;
        const h = human?.getReviewState();
        if (h?.authority && !whyText.includes(h.authority))
            whyText = [whyText, h.authority].filter(Boolean).join(" · ");
        set(why, whyText);
        show(why, !!whyText);
        if (whyText)
            act.setAttribute("aria-describedby", "vf-why");
        else
            act.removeAttribute("aria-describedby");
        // apply section
        show(asec, !!v || !!vm.secondaryAction);
        if (v) {
            const ap = v.apply;
            show(pair, true);
            show(det, ap.granted);
            show(legacy, false);
            set(grant, ap.granted ? `Quyền: ${ap.grant}${ap.access === "denied" ? " · tài khoản không đủ quyền" : ap.access === "checking" ? " · đang kiểm tài khoản" : ""}` : "Job này chưa được Lead cấp quyền Apply; proposal chỉ để tham khảo");
            set(applySel, `Apply nhóm đã chọn${v.counts.selectedGroups ? ` (${v.counts.selectedGroups})` : ""}`);
            applySel.disabled = !ap.canSelected;
            applyAll.disabled = !ap.canFrame;
            set(applyAll, `Apply cả frame${v.counts.readyGroups ? ` (${v.counts.readyGroups})` : ""}`);
            set(visNote, ap.notice);
            show(visNote, !!ap.notice);
            const aw = ap.granted && ap.reason && !v.batch ? ap.reason : "";
            set(applyWhy, aw);
            show(applyWhy, !!aw);
            if (ap.granted && det.open && annot) {
                const p = annot.previewBatch(scopeOf());
                set(preview, p.frames ? `${p.frames} frame (${p.first}–${p.last}) · ${p.groups} nhóm · ${p.points} landmark\nBỏ qua: ${p.lost} nhóm thiếu/lost · ${p.nativeKnown} nhóm đã có native${p.stale ? ` · ${p.stale} frame proposal cũ` : ""}${p.outside ? ` · ${p.outside} frame ngoài quyền` : ""}` : p.reason);
                batchBtn.disabled = !ap.canBatch || !p.frames || !p.groups;
            }
            if (!ap.canBatch)
                batchBtn.disabled = true;
            if (v.batch) {
                set(batchBtn, `Đang ghi frame ${v.batch.frame} · ${Math.min(v.batch.done + 1, v.batch.total)}/${v.batch.total}`);
                batchBtn.disabled = true;
                show(batchStop, true);
            }
            else {
                set(batchBtn, "Apply hàng loạt");
                show(batchStop, false);
            }
            if (!from.value && v.anchor) {
                from.value = String(v.anchor.frame + 1);
                to.value = String(v.last);
            }
        }
        else {
            show(pair, false);
            show(det, false);
            set(grant, "");
            set(visNote, "");
            show(visNote, false);
            show(applyWhy, false);
            const sec = vm.secondaryAction;
            show(legacy, !!sec);
            legacy.disabled = !sec?.enabled;
        }
        // feedback
        const f = v?.feedback ?? null;
        show(fb, !!f);
        if (f) {
            set(fbText, f.text);
            attr(fb, "data-tone", f.tone);
        }
        // independent review
        const humanMode = h?.canReseed ? 2 : h?.canReview ? 1 : 0;
        show(review, humanMode > 0);
        review.disabled = humanMode === 0;
        set(review, humanMode === 2 ? "Dùng seed đã duyệt" : humanMode === 1 ? "Xác nhận review độc lập" : "");
        set(note, v ? "Proposal là đề xuất chưa duyệt, không phải gold/QC. Không tự Save." : vm.note);
        show(note, !!(v || vm.note));
        if (open)
            dirty |= D_PLACE;
    };
    const flush = () => {
        if (raf)
            win.cancelAnimationFrame(raf);
        raf = 0;
        if (disposed)
            return;
        const s = adapter.getState();
        const d = dirty;
        dirty = 0;
        if (d & D_VIEW || vm === null || d & D_OVERLAY || lastAdapter !== s)
            renderView(s);
        if (d & D_OVERLAY || d & D_VIEW || lastAdapter !== s) {
            lastAdapter = s;
            drawOverlay(s);
        }
        if (dirty & D_PLACE || d & D_PLACE) {
            dirty &= ~D_PLACE;
            place();
        }
    };
    const schedule = () => { if (!raf && !disposed)
        raf = win.requestAnimationFrame(flush); };
    /* ---- inputs ---- */
    const onAdapter = (s) => {
        if (disposed || s === lastAdapter)
            return;
        if (s.status !== "ready" || !s.viewport || !sameKey(s.frame.key, drawnFrameKey))
            clearOverlay();
        dirty |= D_OVERLAY | D_VIEW;
        schedule();
    };
    const onControls = () => { if (!disposed) {
        dirty |= D_VIEW;
        schedule();
    } };
    const offAdapter = adapter.subscribe(onAdapter);
    const offControls = controls ? controls.subscribe(onControls) : null;
    const offHuman = human && human !== controls ? human.subscribe(onControls) : null;
    const offAnnot = annot && annot !== controls && annot !== human ? annot.subscribe(onControls) : null;
    const onAct = () => {
        const a = vm?.action;
        if (!a || !a.enabled || !controls)
            return;
        const id = a.id;
        if (id === "start") {
            if (view?.anchor && annot)
                annot.confirmAndContinue();
            else
                controls.start();
        }
        else if (id === "stop")
            controls.stop();
        else if (id === "resume")
            controls.resume();
    };
    act.addEventListener("click", onAct);
    legacy.addEventListener("click", () => { if (vm?.secondaryAction?.enabled && controls?.getState().canApply === true)
        controls.apply?.(); });
    rows.forEach(r => {
        r.cb.addEventListener("change", () => { if (r.name)
            annot?.toggleGroup(r.name, r.cb.checked); });
        r.li.addEventListener("click", (e) => { if (e.target === r.cb || !r.name)
            return; const g = view?.groups.find(x => x.name === r.name); if (g?.selectable)
            annot?.toggleGroup(r.name, !g.selected); });
        const enter = () => { hover = r.name; dirty |= D_OVERLAY; schedule(); }, leave = () => { if (hover === r.name) {
            hover = "";
            dirty |= D_OVERLAY;
            schedule();
        } };
        r.li.addEventListener("pointerenter", enter);
        r.li.addEventListener("pointerleave", leave);
        r.cb.addEventListener("focus", enter);
        r.cb.addEventListener("blur", leave);
    });
    selAll.addEventListener("click", () => { const v = view; if (!v)
        return; const sel = v.groups.filter(g => g.selectable); annot?.selectAll(!(sel.length && sel.every(g => g.selected))); });
    applySel.addEventListener("click", () => { if (view?.apply.canSelected)
        void annot?.applySelected(); });
    applyAll.addEventListener("click", () => { if (view?.apply.canFrame)
        void annot?.applyFrame(); });
    batchBtn.addEventListener("click", () => { if (view?.apply.canBatch)
        void annot?.applyBatch(scopeOf()); });
    batchStop.addEventListener("click", () => annot?.stopBatch());
    for (const x of [rAll.r, rFrom.r, rRange.r, from, to])
        x.addEventListener("change", () => { dirty |= D_VIEW; schedule(); });
    det.addEventListener("toggle", () => { dirty |= D_VIEW | D_PLACE; schedule(); });
    fbX.addEventListener("click", () => annot?.dismissFeedback());
    review.addEventListener("click", () => { const h = human?.getReviewState(); if (h?.canReseed)
        human.reseed();
    else if (h?.canReview)
        human.reviewCurrent(); });
    const onDown = (e) => { if (e.button !== 0)
        return; place(); const r = box.getBoundingClientRect(); drag.begin(e.clientX, e.clientY, r.left, r.top); hd.setPointerCapture(e.pointerId); };
    const onMove = (e) => { if (!drag.isActive || !drag.move(e.clientX, e.clientY))
        return; const c = clampPos(drag.x, drag.y, size.w, size.h, win.innerWidth, win.innerHeight); pos = { x: c.x, y: c.y }; box.style.transform = `translate(${c.x}px,${c.y}px)`; };
    const onUp = (e) => { if (!drag.isActive)
        return; if (hd.hasPointerCapture(e.pointerId))
        hd.releasePointerCapture(e.pointerId); if (drag.end())
        setOpen(!open); };
    const onCancel = () => { drag.end(); };
    hd.addEventListener("pointerdown", onDown);
    hd.addEventListener("pointermove", onMove);
    hd.addEventListener("pointerup", onUp);
    hd.addEventListener("pointercancel", onCancel);
    const STEP = 12;
    const onKey = (e) => {
        const k = e.key, onHead = e.target === hd;
        if (onHead && (k === "Enter" || k === " ")) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(!open);
            return;
        }
        if (k === "Escape" && open) {
            e.stopPropagation();
            setOpen(false);
            hd.focus();
            return;
        }
        if (onHead && k.startsWith("Arrow")) {
            e.preventDefault();
            e.stopPropagation();
            pos = { x: pos.x + (k === "ArrowRight" ? STEP : k === "ArrowLeft" ? -STEP : 0), y: pos.y + (k === "ArrowDown" ? STEP : k === "ArrowUp" ? -STEP : 0) };
            dirty |= D_PLACE;
            schedule();
        }
        // Keep CVAT shortcuts (e.g. f/d frame navigation) from firing while typing in the panel.
        if (!onHead && e.target?.tagName === "INPUT")
            e.stopPropagation();
    };
    box.addEventListener("keydown", onKey);
    const onResize = () => { dirty |= D_PLACE; schedule(); };
    win.addEventListener("resize", onResize);
    setOpen(false);
    dirty |= D_VIEW | D_OVERLAY;
    flush();
    return () => {
        if (disposed)
            return;
        disposed = true;
        if (raf)
            win.cancelAnimationFrame(raf);
        raf = 0;
        offAdapter();
        offControls?.();
        offHuman?.();
        offAnnot?.();
        win.removeEventListener("resize", onResize);
        host.remove();
    };
}
