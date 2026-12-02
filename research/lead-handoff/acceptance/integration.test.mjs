// Cross-module ACCEPTANCE tests for main + PR38 + PR39 + tracking/VF-046 (synthetic pixels only).
// Each test states the behaviour the integrated product needs. On the merge of 03/12 the
// tests marked [EXPECTED FAIL NOW] fail and reproduce the bugs; they should pass after the fixes.
// Run: VF_REPO=<merged checkout with built dist> node --test integration.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {readFile} from "node:fs/promises";
import path from "node:path";

const repo = process.env.VF_REPO;
if (!repo) throw new Error("Set VF_REPO to the merged checkout");
const imp = p => import(pathToFileURL(path.join(repo, p)).href);
const {CvatReadOnlyAdapter} = await imp("dist/extension/src/adapter/live.js");
const {VF50} = await imp("dist/extension/src/adapter/vf50.js");
const {IntegrationControls} = await imp("dist/extension/src/integration/session.js");
const {copyBaseline} = await imp("dist/packages/qc-core/src/baseline.js");
const T = await imp("dist/packages/qc-core/src/tracking/index.js");
const {makeTexture, transformTexture, makePoints} = await imp("research/tracking/synthetic-fixtures.mjs");

const origin = "http://localhost:8080", W = 256, H = 192;
const tick = () => new Promise(r => setTimeout(r, 0));
const points = makePoints(W, H, 50); // [{semanticId, position}]
const labels = () => VF50.map(([name, start, count, closed], i) => ({
  id: 1000 + i, name, type: "skeleton",
  children: Array.from({length: count}, (_, j) => ({id: 100 + start + j, name: String(start + j), type: "points"})),
  nodes: Array.from({length: count}, (_, j) => ({nodeId: `n${j}`, labelId: 100 + start + j})),
  edges: Array.from({length: closed ? count : count - 1}, (_, j) => [`n${j}`, `n${(j + 1) % count}`]),
}));
function snapshot(frame, pts = points, override = {}) {
  const skeletons = frame !== 0 ? [] : labels().map((l, i) => ({
    labelId: l.id, clientId: i + 1, serverId: null, groupId: 0, frame, shapeType: "skeleton", objectType: "shape", outside: false,
    elements: l.children.map(c => {
      const p = pts.find(q => q.semanticId === Number(c.name)).position;
      return {labelId: c.id, clientId: 500 + c.id, serverId: null, points: [p.x, p.y], outside: false, occluded: false, hidden: false};
    }),
  }));
  return {version: "2.83.0", jobId: 7, taskId: 3, frame, startFrame: 0, stopFrame: 2, frameNumbers: [0, 1, 2],
    width: W, height: H, filename: `f${frame}.png`, loading: false, annotationsReady: true, filtersActive: false,
    deleted: false, deletedFrames: [], labels: labels(), skeletons, ...override};
}
const permission = {origin, version: "2.83.0", jobs: {7: {sequenceId: "S-synthetic", readPixels: true,
  ungroupedDriverId: "driver", originalFrames: {0: 3900, 1: 3901, 2: 3902}}}};
const texture = makeTexture(W, H, 42046);
const moved = transformTexture(texture, W, H, {dx: 3, dy: -2});
// PairReader that behaves like PR38's CvatPixelReader (keys derived from the adapter's current frame).
const pixelsFor = adapter => ({
  reason: () => null,
  readPair: async () => {
    const k = adapter.getState().frame.key;
    return {previous: {key: {...k}, width: W, height: H, rgba: new Uint8ClampedArray(texture)},
      next: {key: {...k, frameIndex: k.frameIndex + 1}, width: W, height: H, rgba: new Uint8ClampedArray(moved)}};
  },
});
const approve = frame => { const s = structuredClone(frame); s.faces.forEach(f => f.points.forEach(p => { p.state = "seed"; })); return s; };
async function runSession(tracker, pts = points) {
  const adapter = new CvatReadOnlyAdapter(permission);
  adapter.update(origin, snapshot(0, pts));
  assert.equal(adapter.getState().status, "ready", adapter.getState().reason);
  const controls = new IntegrationControls(adapter, {pixels: pixelsFor(adapter), tracker, reviewedSeed: approve(adapter.getState().frame)});
  assert.equal(controls.getState().canStart, true, controls.getState().reason);
  controls.start();
  for (let i = 0; i < 400 && controls.getState().phase === "running"; i++) await new Promise(r => setTimeout(r, 5));
  return {adapter, controls};
}
const copyAsTracker = {algorithm: "copy-baseline-v1", track: async i => copyBaseline(i.seed, i.next.key, i.next.width, i.next.height)};

for (const [name, make] of [["VF-046 M0 copy", () => T.createCopyTracker()], ["VF-046 M1 LK", () => T.createLucasKanadeTracker()],
  ["VF-046 M2 FB", () => T.createForwardBackwardTracker()], ["main copyBaseline", () => copyAsTracker]]) {
  test(`I1 [EXPECTED FAIL NOW] PR38 session accepts a valid result from ${name}`, async () => {
    const {controls} = await runSession(make());
    const s = controls.getState();
    assert.equal(s.phase, "done", `phase=${s.phase} reason=${s.reason}`);
    assert.ok(controls.getDraft(), "draft must exist");
    controls.dispose();
  });
}

test("I2 [EXPECTED FAIL NOW] draft survives navigation to its own target frame (needed to review it)", async () => {
  const contract = {algorithm: "fixture", track: async i => ({status: "available", frame: {...i.seed, key: i.next.key, algorithm: "fixture",
    faces: i.seed.faces.map(f => ({...f, points: f.points.map(p => ({...p, state: "proposed"}))}))}})};
  const {adapter, controls} = await runSession(contract);
  assert.equal(controls.getState().phase, "done", controls.getState().reason);
  const draftKey = controls.getDraft().frame.key;
  adapter.update(origin, snapshot(1)); // user opens the target frame to review the proposal
  assert.equal(adapter.getState().frame.key.frameIndex, draftKey.frameIndex);
  assert.ok(controls.getDraft(), "draft was discarded exactly when the user navigated to review it");
  controls.dispose();
});

test("I3 [EXPECTED FAIL NOW] revisiting a frame with identical annotations keeps the same revision", () => {
  const a = new CvatReadOnlyAdapter(permission);
  a.update(origin, snapshot(0)); const r0 = a.getState().frame.key.revision;
  a.update(origin, snapshot(1)); a.update(origin, snapshot(0));
  assert.equal(a.getState().frame.key.revision, r0, "revision is a session counter, so seeds/proposals go stale on any round trip");
});

test("I4 [EXPECTED FAIL NOW] one seed point exactly on the right image edge is lost alone, not the whole frame", async () => {
  const pts = points.map(p => p.semanticId === 0 ? {...p, position: {x: W, y: p.position.y}} : p);
  const {adapter, controls} = await runSession(T.createLucasKanadeTracker(), pts);
  assert.equal(adapter.getState().status, "ready"); // adapter accepts x === width
  assert.equal(controls.getState().phase, "done", `phase=${controls.getState().phase} reason=${controls.getState().reason}`);
  controls.dispose();
});

test("I5 [EXPECTED FAIL NOW] a VF-046 draft can be the reference of the next step (multi-frame chaining)", async () => {
  const a = new CvatReadOnlyAdapter(permission); a.update(origin, snapshot(0));
  const seed = approve(a.getState().frame), k = seed.key, tracker = T.createForwardBackwardTracker();
  const px = rgba => ({width: W, height: H, rgba: new Uint8ClampedArray(rgba)});
  const r1 = await tracker.track({previous: {key: k, ...px(texture)}, next: {key: {...k, frameIndex: 1}, ...px(moved)}, seed}, new AbortController().signal);
  assert.equal(r1.status, "available", r1.reason);
  // Convention both sides must share: proposals carry visibility "unknown" (no inferred human visibility).
  assert.ok(r1.frame.faces[0].points.every(p => p.visibility === "unknown"));
  const r2 = await tracker.track({previous: {key: r1.frame.key, ...px(moved)}, next: {key: {...k, frameIndex: 2}, ...px(moved)}, seed: r1.frame}, new AbortController().signal);
  assert.equal(r2.status, "available", `step 2 rejected: ${r2.reason}`);
});

test("I6 [EXPECTED FAIL NOW] packaged MAIN-world runtime can import the tracker modules", async () => {
  const manifest = JSON.parse(await readFile(path.join(repo, "extension/manifest.json"), "utf8"));
  const globs = manifest.web_accessible_resources.flatMap(w => w.resources);
  const covered = file => globs.some(g => new RegExp("^" + g.replace(/[.]/g, "\\.").replace(/\*/g, "[^/]*") + "$").test(file));
  const needed = ["packages/qc-core/src/tracking/index.js", "packages/qc-core/src/tracking/pairwise.js", "packages/qc-core/src/baseline.js",
    "packages/qc-core/src/tracking/image.js", "extension/src/adapter/pixels.js"];
  assert.deepEqual(needed.filter(f => !covered(f)), [], "files a tracker import would need but web_accessible_resources does not expose");
});
