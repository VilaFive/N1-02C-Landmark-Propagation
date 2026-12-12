// VilaFive sandbox: runs the unmodified qc-core tracker (copied from extension-build at build
// time) on a procedurally generated synthetic face. No DMD, gold or private prediction is used.
const W = 480;
const H = 360;
const FRAMES = 12;
const SEQUENCE = "vf-hub-synthetic-v1";
const TRACKER_PATH = "./vendor/packages/qc-core/src/tracking/index.js";

const GROUPS = [
  { name: "Lông mày trái", from: 0, count: 5 },
  { name: "Lông mày phải", from: 5, count: 5 },
  { name: "Sống mũi", from: 10, count: 4 },
  { name: "Mắt trái", from: 14, count: 8 },
  { name: "Mắt phải", from: 22, count: 8 },
  { name: "Môi ngoài", from: 30, count: 12 },
  { name: "Môi trong", from: 42, count: 8 },
];

const REASONS = {
  "forward-backward-inconsistent": "Theo xuôi rồi theo ngược không quay về gần điểm cũ (lệch quá 2 px), nên M2 từ chối thay vì đoán.",
  "ambiguous-coarse-match": "Vùng ảnh có nhiều chỗ giống nhau; bước khớp thô không chọn được vị trí rõ ràng.",
  "low-texture-or-singular-gradient": "Vùng quanh điểm thiếu kết cấu, gradient suy biến; Lucas–Kanade không đủ căn cứ.",
  "not-converged": "Lucas–Kanade không hội tụ trong số vòng lặp cho phép.",
  "target-window-out-of-bounds": "Cửa sổ theo dõi vượt ra ngoài ảnh ở frame đích.",
  "source-window-out-of-bounds": "Cửa sổ quanh điểm vượt ra ngoài ảnh ở frame nguồn.",
  "coarse-window-out-of-bounds": "Cửa sổ khớp thô vượt ra ngoài ảnh.",
  "outside-frame-bounds": "Vị trí đề xuất nằm ngoài khung hình.",
  "non-finite-flow": "Phép tính chuyển động cho giá trị không hợp lệ.",
  "seed-point-missing": "Điểm đã mất ở frame trước. Lost được truyền tiếp; trên CVAT người gán gán lại hoặc reseed.",
};

function explain(reason) {
  if (!reason) return "Không rõ lý do.";
  if (REASONS[reason]) return REASONS[reason];
  const base = reason.replace(/^retry-(forward|backward)-/, "").replace(/^coarse-/, "");
  return REASONS[base] ? `Thử lại thất bại: ${REASONS[base]}` : reason;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w = W, h = H) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function ellipsePoints(cx, cy, rx, ry, n, start = Math.PI) {
  return Array.from({ length: n }, (_, i) => {
    const a = start + (2 * Math.PI * i) / n;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });
}

function arcPoints(x0, x1, yBase, lift, n) {
  return Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1);
    return { x: x0 + (x1 - x0) * u, y: yBase - lift * Math.sin(Math.PI * u) };
  });
}

// VF50-BP1 semantic order. Driver's left appears on the image right (frontal, not mirrored).
// Eye and lip rings run along the upper edge from image right to image left, then back along
// the lower edge.
function lidY(cx, cy, rx, ry, x, upper) {
  const u = Math.max(0, 1 - ((x - cx) / rx) ** 2);
  return cy + (upper ? -1 : 1) * ry * Math.sqrt(u);
}

function ring(cx, cy, rx, ry, upperFractions, lowerFractions) {
  const right = cx + rx;
  const left = cx - rx;
  const at = (f, upper) => {
    const x = right - (right - left) * f;
    return { x, y: lidY(cx, cy, rx, ry, x, upper) };
  };
  return [
    { x: right, y: cy },
    ...upperFractions.map(f => at(f, true)),
    { x: left, y: cy },
    ...lowerFractions.map(f => at(f, false)),
  ];
}

export function baseLandmarks() {
  const quarter = [0.25, 0.5, 0.75];
  const back = [0.75, 0.5, 0.25];
  return [
    // 0-4 longmaytrai: 0 outer tail of the driver's left brow -> 4 inner head.
    ...arcPoints(318, 262, 128, 12, 5),
    // 5-9 longmayphai: 5 inner head of the driver's right brow -> 9 outer tail.
    ...arcPoints(218, 162, 128, 12, 5),
    // 10-13 songmui: 10 between the inner eye corners, 11/12 along the bridge, 13 nose tip.
    ...Array.from({ length: 4 }, (_, i) => ({ x: 240, y: 158 + i * 18 })),
    // 14-21 mattrai: 14 outer corner, 15-17 upper lid outer->inner, 18 inner corner, 19-21 lower lid inner->outer.
    ...ring(290, 158, 24, 10, quarter, back),
    // 22-29 matphai: 22 inner corner, 23-25 upper lid inner->outer, 26 outer corner, 27-29 lower lid outer->inner.
    ...ring(190, 158, 24, 10, quarter, back),
    // 30-41 moingoai: 30 driver's left corner, 31-35 upper edge at 0.18/0.36/0.50/0.66/0.84, 36 right corner, 37-41 lower edge back.
    ...ring(240, 252, 46, 19, [0.18, 0.36, 0.5, 0.66, 0.84], [5 / 6, 4 / 6, 3 / 6, 2 / 6, 1 / 6]),
    // 42-49 moitrong: 42 left corner, 43-45 inner upper at 1/4, 1/2, 3/4, 46 right corner, 47-49 inner lower back.
    ...ring(240, 252, 30, 6, quarter, back),
  ];
}

function drawBackground(rand) {
  const c = canvas();
  const g = c.getContext("2d");
  g.fillStyle = "#3b4356";
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 500; i++) {
    const v = Math.floor(50 + rand() * 150);
    g.fillStyle = `rgba(${v},${v + 6},${v + 14},0.55)`;
    g.fillRect(rand() * W, rand() * H, 4 + rand() * 36, 4 + rand() * 36);
  }
  for (let i = 0; i < 4000; i++) {
    const v = Math.floor(rand() * 255);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rand() * W, rand() * H, 1.5, 1.5);
  }
  return c;
}

function drawFace(rand, marks) {
  const c = canvas();
  const g = c.getContext("2d");
  g.save();
  g.beginPath();
  g.ellipse(240, 190, 108, 140, 0, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = "#c79f83";
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 5000; i++) {
    const v = Math.floor(120 + rand() * 110);
    g.fillStyle = `rgba(${v},${Math.floor(v * 0.82)},${Math.floor(v * 0.7)},0.8)`;
    g.fillRect(130 + rand() * 220, 50 + rand() * 280, 1.6, 1.6);
  }
  g.restore();
  g.lineCap = "round";
  const poly = (pts, close) => {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    if (close) g.closePath();
  };
  g.strokeStyle = "#2a1c14";
  g.lineWidth = 7;
  poly(marks.slice(0, 5));
  g.stroke();
  poly(marks.slice(5, 10));
  g.stroke();
  g.strokeStyle = "#7a5440";
  g.lineWidth = 4;
  poly(marks.slice(10, 14));
  g.stroke();
  for (const [cx, from] of [[290, 14], [190, 22]]) {
    g.fillStyle = "#f2ede6";
    poly(marks.slice(from, from + 8), true);
    g.fill();
    g.fillStyle = "#3a2a20";
    g.beginPath();
    g.arc(cx, 158, 7, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#1d130e";
    g.lineWidth = 2;
    poly(marks.slice(from, from + 8), true);
    g.stroke();
  }
  g.fillStyle = "#8e3d3a";
  poly(marks.slice(30, 42), true);
  g.fill();
  g.fillStyle = "#3d1616";
  poly(marks.slice(42, 50), true);
  g.fill();
  return c;
}

function transformAt(t) {
  const s = 1 + 0.006 * t;
  const a = 0.018 * t;
  const tx = 5 * t;
  const ty = -1.5 * t;
  const cx = 240;
  const cy = 190;
  const cos = s * Math.cos(a);
  const sin = s * Math.sin(a);
  return {
    m: [cos, sin, -sin, cos, cx + tx - (cos * cx - sin * cy), cy + ty - (sin * cx + cos * cy)],
    apply(p) {
      const [A, B, C, D, E, F] = this.m;
      return { x: A * p.x + C * p.y + E, y: B * p.x + D * p.y + F };
    },
  };
}

function occluderAt(t) {
  if (t < 6) return null;
  return { x: W - (t - 5) * 42, y: 96, w: 190, h: 120 };
}

function drawOccluder(g, rect, rand) {
  g.fillStyle = "#5d6b7d";
  g.fillRect(rect.x, rect.y, rect.w, rect.h);
  g.fillStyle = "#8696aa";
  for (let x = 0; x < rect.w; x += 12) g.fillRect(rect.x + x, rect.y, 5, rect.h);
  for (let i = 0; i < 500; i++) {
    const v = Math.floor(rand() * 255);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rect.x + rand() * rect.w, rect.y + rand() * rect.h, 1.5, 1.5);
  }
}

function buildFixture() {
  const marks = baseLandmarks();
  const background = drawBackground(mulberry32(7));
  const face = drawFace(mulberry32(11), marks);
  const frames = [];
  for (let t = 0; t < FRAMES; t++) {
    const c = canvas();
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(background, 0, 0);
    const tr = transformAt(t);
    g.setTransform(...tr.m);
    g.drawImage(face, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const occ = occluderAt(t);
    if (occ) drawOccluder(g, occ, mulberry32(100 + t));
    const truth = marks.map(p => {
      const q = tr.apply(p);
      const hidden = occ && q.x >= occ.x && q.x <= occ.x + occ.w && q.y >= occ.y && q.y <= occ.y + occ.h;
      return { ...q, hidden: Boolean(hidden) };
    });
    frames.push({ image: g.getImageData(0, 0, W, H), truth });
  }
  return frames;
}

const key = frameIndex => ({ sequenceId: SEQUENCE, frameIndex, revision: "r1" });

function seedFrame(index, points) {
  return { key: key(index), profile: "vf50", source: "mock", width: W, height: H, faces: [{ faceId: "driver", points }] };
}

async function track(tracker, fixture, method, onProgress, signal) {
  const first = fixture[0].truth.map((p, semanticId) => ({ semanticId, position: { x: p.x, y: p.y }, visibility: "visible", state: "seed" }));
  let seed = seedFrame(0, first);
  const steps = [{ points: first, reasons: {}, ms: 0 }];
  for (let t = 1; t < FRAMES; t++) {
    const input = {
      previous: { key: key(t - 1), width: W, height: H, rgba: fixture[t - 1].image.data },
      next: { key: key(t), width: W, height: H, rgba: fixture[t].image.data },
      seed,
    };
    const started = performance.now();
    let frame;
    let diagnostics = [];
    if (method === "m0") {
      const result = await tracker.createCopyTracker().track(input, signal);
      if (result.status !== "available") throw new Error(result.reason);
      frame = result.frame;
    } else {
      const result = await tracker.trackPairWithDiagnostics(input, signal, method);
      if (result.result.status !== "available") throw new Error(result.result.reason);
      frame = result.result.frame;
      diagnostics = result.diagnostics;
    }
    const ms = performance.now() - started;
    const points = frame.faces[0].points;
    const reasons = {};
    for (const d of diagnostics) if (d.reason) reasons[d.semanticId] = d.reason;
    for (const p of points) if (!p.position && !reasons[p.semanticId]) reasons[p.semanticId] = "seed-point-missing";
    steps.push({ points, reasons, ms });
    // Open-loop chaining: the proposal becomes the next pair's source; visibility stays unknown.
    seed = seedFrame(t, points.map(p => ({ semanticId: p.semanticId, position: p.position, visibility: "unknown", state: "seed" })));
    onProgress(t);
  }
  return steps;
}

function summarize(fixture, steps) {
  let proposed = 0;
  let errSum = 0;
  let errN = 0;
  let hiddenProposed = 0;
  let hiddenSlots = 0;
  for (let t = 1; t < steps.length; t++) {
    hiddenSlots += fixture[t].truth.filter(p => p.hidden).length;
    for (const p of steps[t].points) {
      if (!p.position) continue;
      proposed++;
      const truth = fixture[t].truth[p.semanticId];
      if (truth.hidden) { hiddenProposed++; continue; }
      errSum += Math.hypot(p.position.x - truth.x, p.position.y - truth.y);
      errN++;
    }
  }
  const times = steps.slice(1).map(s => s.ms).sort((a, b) => a - b);
  return {
    coverage: proposed / (50 * (steps.length - 1)),
    meanError: errN ? errSum / errN : null,
    hiddenProposed,
    hiddenSlots,
    totalMs: times.reduce((a, b) => a + b, 0),
    medianMs: times[Math.floor(times.length / 2)],
  };
}

export async function initSandbox(root) {
  const $ = sel => root.querySelector(sel) ?? document.querySelector(sel);
  const status = $("[data-sb=status]");
  const view = $("canvas");
  const g = view.getContext("2d");
  const slider = $("[data-sb=frame]");
  let tracker;
  try {
    tracker = await import(TRACKER_PATH);
  } catch {
    status.textContent = "Chưa có tracker: chạy scripts/build_hub.py để chép tracker từ extension-build rồi mở bản dist.";
    root.querySelectorAll("button, input").forEach(el => (el.disabled = true));
    return;
  }
  const fixture = buildFixture();
  const results = {};
  let current = 0;
  let steps = null;
  let controller = null;

  const method = () => root.querySelector("input[name=sb-method]:checked").value;

  function draw() {
    const t = current;
    g.putImageData(fixture[t].image, 0, 0);
    const showTruth = $("[data-sb=truth]").checked;
    const occ = occluderAt(t);
    if (showTruth) {
      g.strokeStyle = "rgba(255,255,255,0.7)";
      g.lineWidth = 1;
      for (const p of fixture[t].truth) {
        g.beginPath();
        g.moveTo(p.x - 3, p.y);
        g.lineTo(p.x + 3, p.y);
        g.moveTo(p.x, p.y - 3);
        g.lineTo(p.x, p.y + 3);
        g.stroke();
      }
    }
    if (occ) {
      g.strokeStyle = "#fbbf24";
      g.setLineDash([5, 4]);
      g.strokeRect(occ.x + 0.5, occ.y + 0.5, occ.w, occ.h);
      g.setLineDash([]);
    }
    const pts = steps ? steps[t].points : t === 0 ? fixture[0].truth : [];
    for (const p of pts) {
      const pos = p.position ?? (steps ? null : p);
      if (!pos) continue;
      if (showTruth && steps && t > 0) {
        const truth = fixture[t].truth[p.semanticId];
        g.strokeStyle = "rgba(248,113,113,0.9)";
        g.beginPath();
        g.moveTo(pos.x, pos.y);
        g.lineTo(truth.x, truth.y);
        g.stroke();
      }
      g.fillStyle = t === 0 ? "#f8fafc" : "#2dd4bf";
      g.strokeStyle = "#04121a";
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(pos.x, pos.y, 3.2, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    renderFrameStats();
  }

  function renderFrameStats() {
    const t = current;
    $("[data-sb=frame-label]").textContent = `Frame ${t} / ${FRAMES - 1}${t === 0 ? " · seed" : ""}`;
    const list = $("[data-sb=reasons]");
    list.replaceChildren();
    const frameOut = $("[data-sb=frame-stats]");
    if (!steps) {
      frameOut.textContent = t === 0 ? "Seed: 50/50 landmark do người gán xác nhận (ở đây là vị trí dựng sẵn của fixture)." : "Chưa chạy tracking.";
      return;
    }
    const step = steps[t];
    const proposed = step.points.filter(p => p.position).length;
    const hiddenIds = fixture[t].truth.map((p, id) => (p.hidden ? id : -1)).filter(id => id >= 0);
    const hiddenWithProposal = hiddenIds.filter(id => step.points[id].position).length;
    frameOut.textContent = t === 0
      ? "Seed: 50/50 landmark."
      : `Proposal ${proposed}/50 · lost ${50 - proposed} · điểm bị che theo ground truth: ${hiddenIds.length}, trong đó vẫn có proposal: ${hiddenWithProposal} · thời gian cặp frame ${step.ms.toFixed(1)} ms`;
    const counts = new Map();
    for (const [id, reason] of Object.entries(step.reasons)) {
      if (!counts.has(reason)) counts.set(reason, []);
      counts.get(reason).push(Number(id));
    }
    for (const [reason, ids] of counts) {
      const li = document.createElement("li");
      const groups = [...new Set(ids.map(id => GROUPS.find(gr => id >= gr.from && id < gr.from + gr.count).name))];
      li.innerHTML = `<strong>${ids.length} điểm</strong> <code></code><br><span></span>`;
      li.querySelector("code").textContent = reason;
      li.querySelector("span").textContent = `${explain(reason)} Nhóm: ${groups.join(", ")}.`;
      list.append(li);
    }
  }

  function renderSummary() {
    const body = $("[data-sb=summary]");
    body.replaceChildren();
    for (const m of ["m0", "m1", "m2"]) {
      const r = results[m];
      const tr = document.createElement("tr");
      const cells = r
        ? [m.toUpperCase(), `${(r.coverage * 100).toFixed(1)}%`, r.meanError === null ? "N/A" : `${r.meanError.toFixed(2)} px`, `${r.hiddenProposed} / ${r.hiddenSlots}`, `${r.totalMs.toFixed(0)} ms`, `${r.medianMs.toFixed(1)} ms`]
        : [m.toUpperCase(), "—", "—", "—", "—", "—"];
      for (const c of cells) {
        const td = document.createElement("td");
        td.textContent = c;
        tr.append(td);
      }
      body.append(tr);
    }
  }

  function setFrame(t) {
    current = Math.max(0, Math.min(FRAMES - 1, t));
    slider.value = String(current);
    draw();
  }

  $("[data-sb=start]").addEventListener("click", async () => {
    controller?.abort();
    controller = new AbortController();
    const m = method();
    const startButton = $("[data-sb=start]");
    startButton.disabled = true;
    status.textContent = `Đang chạy ${m.toUpperCase()}…`;
    try {
      steps = await track(tracker, fixture, m, t => {
        status.textContent = `Đang chạy ${m.toUpperCase()}: frame ${t}/${FRAMES - 1}`;
      }, controller.signal);
      results[m] = summarize(fixture, steps);
      status.textContent = `${m.toUpperCase()} xong. Kéo thanh frame để xem từng frame.`;
      renderSummary();
      setFrame(FRAMES - 1);
    } catch (error) {
      status.textContent = `Tracker trả lỗi: ${error.message}`;
    } finally {
      startButton.disabled = false;
    }
  });
  $("[data-sb=reset]").addEventListener("click", () => {
    controller?.abort();
    steps = null;
    status.textContent = "Đã reset. Chọn phương pháp rồi bấm Start Tracking.";
    setFrame(0);
  });
  $("[data-sb=prev]").addEventListener("click", () => setFrame(current - 1));
  $("[data-sb=next]").addEventListener("click", () => setFrame(current + 1));
  slider.addEventListener("input", () => setFrame(Number(slider.value)));
  $("[data-sb=truth]").addEventListener("change", draw);
  root.querySelectorAll("input[name=sb-method]").forEach(el => el.addEventListener("change", () => {
    steps = null;
    status.textContent = `Đã chọn ${method().toUpperCase()}. Bấm Start Tracking.`;
    setFrame(0);
  }));
  slider.max = String(FRAMES - 1);
  renderSummary();
  status.textContent = "Sẵn sàng. Chọn M0/M1/M2 rồi bấm Start Tracking.";
  setFrame(0);
}
