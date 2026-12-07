import { derive, overlayPath, sameKey, sameViewport, clampPos, DragTracker, MARGIN } from "./model.js";
import { CSS } from "./styles.js";
const SVGNS = "http://www.w3.org/2000/svg";
const D_VIEW = 1, D_OVERLAY = 2, D_PLACE = 4;
/**
 * VF-060: compact draggable V + one-screen panel + passive proposal overlay.
 * DOM is built once; updates touch only changed text/attributes, coalesced in one rAF.
 * Never reads CVAT DOM/state; consumes ReadOnlyAdapter (+ optional injected TrackingControls).
 */
/** apply is only offered when the controls really implement it. */
const sessionOf = (c) => { const s = c.getState(); return s.canApply === true && typeof c.apply !== "function" ? { ...s, canApply: false } : s; };
export function mountUi(root, adapter, options = {}) {
    const doc = root.ownerDocument, win = doc.defaultView;
    const controls = options.controls;
    const human = options.human;
    /* ---- DOM (created once) ---- */
    const host = doc.createElement("div");
    const shadow = host.attachShadow({ mode: "open" });
    const sheet = win.CSSStyleSheet;
    if (sheet && "adoptedStyleSheets" in shadow) { // CSP-safe: no inline <style>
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
    const halo = doc.createElementNS(SVGNS, "path");
    halo.setAttribute("class", "halo");
    const ring = doc.createElementNS(SVGNS, "path");
    ring.setAttribute("class", "ring");
    svg.append(halo, ring);
    const box = doc.createElement("div");
    box.className = "box";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "VilaFive");
    const hd = doc.createElement("div");
    hd.className = "hd";
    hd.tabIndex = 0;
    hd.setAttribute("role", "button");
    const logo = doc.createElement("span");
    logo.className = "logo";
    logo.textContent = "V";
    const name = doc.createElement("span");
    name.className = "name";
    name.textContent = "VilaFive";
    const tag = doc.createElement("span");
    tag.className = "tag";
    tag.textContent = "Mô phỏng";
    tag.hidden = true;
    hd.append(logo, name, tag);
    const bd = doc.createElement("div");
    bd.className = "bd";
    const st = doc.createElement("p");
    st.className = "st";
    st.setAttribute("role", "status");
    const meta = doc.createElement("p");
    meta.className = "meta";
    const bar = doc.createElement("div");
    bar.className = "bar";
    const fill = doc.createElement("i");
    bar.append(fill);
    const act = doc.createElement("button");
    act.type = "button";
    act.className = "act";
    const apply = doc.createElement("button");
    apply.type = "button";
    apply.className = "act";
    apply.textContent = "Áp dụng frame này";
    apply.hidden = true;
    apply.disabled = true;
    const review = doc.createElement("button");
    review.type = "button";
    review.className = "act review";
    review.hidden = true;
    review.disabled = true;
    const why = doc.createElement("p");
    why.className = "why";
    why.id = "vf-why";
    const note = doc.createElement("p");
    note.className = "note";
    const visibility = doc.createElement("div");
    visibility.hidden = true;
    const visibilityLabel = doc.createElement("label");
    visibilityLabel.textContent = "Xác nhận visibility · chọn ID/nhóm";
    const selection = doc.createElement("select");
    selection.multiple = true;
    selection.size = 4;
    selection.setAttribute("aria-label", "ID hoặc nhóm visibility");
    visibilityLabel.append(selection);
    visibility.append(visibilityLabel);
    for (const value of ["visible", "occluded"]) {
        const button = doc.createElement("button");
        button.type = "button";
        button.textContent = value === "visible" ? "Visible" : "Occluded";
        button.addEventListener("click", () => { const ids = [...new Set(Array.from(selection.selectedOptions).flatMap(o => o.value.split(",").map(Number)))]; if (ids.length)
            human?.confirmVisibility?.(ids, value, visibilityToken); });
        visibility.append(button);
    }
    bd.append(st, meta, bar, act, apply, review, visibility, why, note);
    box.append(hd, bd);
    shadow.append(svg, box);
    root.append(host);
    /* ---- state ---- */
    let open = false, disposed = false, raf = 0, dirty = 0;
    let pos = { x: Math.max(MARGIN, win.innerWidth - 48), y: 64 }; // user-chosen V position (in memory only)
    let size = { w: 40, h: 40 };
    let lastAdapter = null;
    let drawnKey = null, drawnFrame = null, drawnVp = null;
    let overlayCount = 0;
    let vm = null;
    let visibilityKey = "";
    let visibilityToken = "";
    const drag = new DragTracker();
    const cache = { status: "", meta: "", why: "", note: "", label: "", progress: -1, enabled: false, hasAction: true, mock: false, open: true, secondary: false, secondaryEnabled: false, human: 0 };
    /* ---- render ---- */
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
        halo.setAttribute("d", "");
        ring.setAttribute("d", "");
        drawnKey = null;
        drawnFrame = null;
        drawnVp = null;
        overlayCount = 0;
    };
    const drawOverlay = (s) => {
        if (s.status !== "ready" || !s.viewport) {
            clearOverlay();
            return;
        }
        // Native annotations belong to CVAT; they are not tracker proposals.
        const overlay = s.proposals ?? (s.frame.source === "mock" ? s.frame : null);
        if (!overlay || !sameKey(overlay.key, s.frame.key)) {
            clearOverlay();
            return;
        }
        if (overlay === drawnFrame && sameViewport(s.viewport, drawnVp))
            return;
        const { d, count } = overlayPath(overlay, s.viewport);
        halo.setAttribute("d", d);
        ring.setAttribute("d", d);
        drawnKey = s.frame.key;
        drawnFrame = overlay;
        drawnVp = s.viewport;
        overlayCount = count;
    };
    const renderView = (s) => {
        vm = derive(s, adapter.mode, controls ? sessionOf(controls) : null, controls?.simulated === true, overlayCount);
        if (cache.status !== vm.status) {
            cache.status = vm.status;
            st.textContent = vm.status;
        }
        if (cache.meta !== vm.meta) {
            cache.meta = vm.meta;
            meta.textContent = vm.meta;
            meta.hidden = !vm.meta;
        }
        if (cache.mock !== vm.mock) {
            cache.mock = vm.mock;
            tag.hidden = !vm.mock;
        }
        const p = vm.progress;
        const pv = p === null ? -1 : p;
        if (cache.progress !== pv) {
            cache.progress = pv;
            bar.hidden = p === null;
            if (p !== null)
                fill.style.transform = `scaleX(${p})`;
        }
        const a = vm.action;
        if (a === null) {
            if (cache.hasAction) {
                cache.hasAction = false;
                act.hidden = true;
            }
        }
        else {
            if (!cache.hasAction) {
                cache.hasAction = true;
                act.hidden = false;
            }
            if (cache.label !== a.label) {
                cache.label = a.label;
                act.textContent = a.label;
            }
            if (cache.enabled !== a.enabled || act.disabled === a.enabled) {
                cache.enabled = a.enabled;
                act.disabled = !a.enabled;
            }
        }
        const secondary = vm.secondaryAction;
        if (cache.secondary !== !!secondary) {
            cache.secondary = !!secondary;
            apply.hidden = !secondary;
        }
        if (cache.secondaryEnabled !== !!secondary?.enabled) {
            cache.secondaryEnabled = !!secondary?.enabled;
            apply.disabled = !secondary?.enabled;
        }
        const h = human?.getReviewState(), humanMode = h?.canReseed ? 2 : h?.canReview ? 1 : 0;
        const v = human?.getVisibilityState?.() ?? null, vkey = JSON.stringify(v);
        if (vkey !== visibilityKey) {
            visibilityKey = vkey;
            visibilityToken = v?.token ?? "";
            visibility.hidden = !v;
            if (v) {
                const selected = new Set(Array.from(selection.selectedOptions).map(o => o.value));
                selection.textContent = "";
                const add = (ids, label) => { const option = doc.createElement("option"); option.value = ids.join(","); option.textContent = label; option.selected = selected.has(option.value); selection.append(option); };
                add(v.points.map(p => p.id), "Tất cả 50 ID");
                for (const group of v.groups)
                    add(group.ids, `Nhóm ID ${group.ids.join(", ")}`);
                for (const point of v.points)
                    add([point.id], `ID ${point.id}: ${point.blocked ?? point.value ?? "chưa xác nhận"}`);
            }
        }
        if (cache.human !== humanMode) {
            cache.human = humanMode;
            review.hidden = humanMode === 0;
            review.disabled = review.hidden;
            review.textContent = humanMode === 2 ? "Dùng seed đã duyệt" : "Xác nhận review độc lập";
        }
        if (cache.why !== vm.why) {
            cache.why = vm.why;
            why.textContent = vm.why;
            why.hidden = !vm.why;
            if (vm.why)
                act.setAttribute("aria-describedby", "vf-why");
            else
                act.removeAttribute("aria-describedby");
        }
        if (cache.note !== vm.note) {
            cache.note = vm.note;
            note.textContent = vm.note;
            note.hidden = !vm.note;
        }
        if (open)
            dirty |= D_PLACE; // panel height may have changed
    };
    const flush = () => {
        if (raf)
            win.cancelAnimationFrame(raf);
        raf = 0;
        if (disposed)
            return;
        const s = adapter.getState(); // always latest; intermediate updates coalesced
        const d = dirty;
        dirty = 0;
        if (d & D_OVERLAY || lastAdapter !== s) {
            lastAdapter = s;
            drawOverlay(s);
        }
        if (d & D_VIEW || vm === null || d & D_OVERLAY)
            renderView(s);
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
            return; // duplicate notification
        // stale: drop the old overlay immediately when frame/revision changes or data goes away
        if (s.status !== "ready" || !s.viewport || !sameKey(s.frame.key, drawnKey))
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
    const onAct = () => {
        const a = vm?.action;
        if (!a || !a.enabled || !controls)
            return;
        const id = a.id;
        if (id === "start")
            controls.start();
        else if (id === "stop")
            controls.stop();
        else if (id === "resume")
            controls.resume();
        else
            controls.apply?.();
    };
    act.addEventListener("click", onAct);
    apply.addEventListener("click", () => { if (vm?.secondaryAction?.enabled && controls?.getState().canApply === true)
        controls.apply?.(); });
    review.addEventListener("click", () => { const h = human?.getReviewState(); if (h?.canReseed)
        human.reseed();
    else if (h?.canReview)
        human.reviewCurrent(); });
    const onDown = (e) => {
        if (e.button !== 0)
            return;
        place(); // sizes only measured at gesture start
        const r = box.getBoundingClientRect();
        drag.begin(e.clientX, e.clientY, r.left, r.top);
        hd.setPointerCapture(e.pointerId);
    };
    const onMove = (e) => {
        if (!drag.isActive || !drag.move(e.clientX, e.clientY))
            return;
        const c = clampPos(drag.x, drag.y, size.w, size.h, win.innerWidth, win.innerHeight);
        pos = { x: c.x, y: c.y };
        box.style.transform = `translate(${c.x}px,${c.y}px)`;
    };
    const onUp = (e) => {
        if (!drag.isActive)
            return;
        if (hd.hasPointerCapture(e.pointerId))
            hd.releasePointerCapture(e.pointerId);
        if (drag.end())
            setOpen(!open);
    };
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
    };
    box.addEventListener("keydown", onKey);
    const onResize = () => { dirty |= D_PLACE; schedule(); };
    win.addEventListener("resize", onResize);
    setOpen(false);
    dirty |= D_VIEW | D_OVERLAY;
    flush(); // first paint synchronously so the V is placed immediately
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
        win.removeEventListener("resize", onResize);
        host.remove(); // drops DOM and its element listeners
    };
}
