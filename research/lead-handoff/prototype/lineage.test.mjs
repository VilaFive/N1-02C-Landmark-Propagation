// Acceptance tests for the proposed lineage/draft-store contract (synthetic pixels, unchanged VF-046 trackers).
// Run: VF_REPO=<built merged checkout> node --test lineage.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {makeHumanSeed, propagate, contentHash, DraftStore, toNormalized} from "./lineage.mjs";

const repo = process.env.VF_REPO;
const T = await import(pathToFileURL(path.join(repo, "dist/packages/qc-core/src/tracking/index.js")).href);
const {makeTexture, transformTexture, makePoints} = await import(pathToFileURL(path.join(repo, "research/tracking/synthetic-fixtures.mjs")).href);
const W = 256, H = 192, tex = makeTexture(W, H, 99), pts = makePoints(W, H, 50);
const frames = n => Array.from({length: n}, (_, t) => ({originalFrame: 500 + t, cvatFrame: t, width: W, height: H,
  rgba: t ? transformTexture(tex, W, H, {dx: 1.5 * t, dy: -t}) : new Uint8ClampedArray(tex)}));
const seedFrame = (edit = p => p) => ({key: {sequenceId: "S", frameIndex: 0, revision: "r"}, source: "offline", profile: "vf50", width: W, height: H,
  algorithm: "human", faces: [{faceId: "driver", points: pts.map(p => edit({semanticId: p.semanticId, position: {...p.position}, visibility: "visible", state: "seed"}))}]});
async function collect(opts) { const out = []; for await (const d of propagate(opts)) out.push(d); return out; }
const base = (seed, tracker, fr, signal = new AbortController().signal) => ({seed, tracker, method: "M", configHash: "c", frames: fr.length,
  readFrame: async i => fr[i], signal});

test("L1 open-loop chains 5 frames with the unchanged VF-046 trackers; lineage points to the human seed", async () => {
  const fr = frames(6), seed = makeHumanSeed(seedFrame(), {originalFrame: 500, cvatFrame: 0});
  for (const tracker of [T.createCopyTracker(), T.createLucasKanadeTracker(), T.createForwardBackwardTracker()]) {
    const out = await collect(base(seed, tracker, fr));
    assert.equal(out.length, 5);
    assert.deepEqual(out.map(d => d.hops), [1, 2, 3, 4, 5]);
    assert.ok(out.every(d => d.humanSeed.contentHash === seed.contentHash && d.humanSeed.originalFrame === 500));
    assert.deepEqual(out.map(d => d.parentOriginalFrame), [500, 501, 502, 503, 504]);
  }
});

test("L2 drafts are never reviewed: states proposed|lost, visibility unknown, seed visibility preserved separately", async () => {
  const out = await collect(base(makeHumanSeed(seedFrame(), {originalFrame: 500, cvatFrame: 0}), T.createForwardBackwardTracker(), frames(4)));
  const p = out.flatMap(d => d.faces.flatMap(f => f.points));
  assert.ok(p.every(x => ["proposed", "lost"].includes(x.state) && x.visibility === "unknown" && x.seedVisibility === "visible"));
});

test("L3 M1 accuracy on known translation over 5 hops (synthetic) and lost is absorbing", async () => {
  const out = await collect(base(makeHumanSeed(seedFrame(), {originalFrame: 500, cvatFrame: 0}), T.createLucasKanadeTracker(), frames(6)));
  const last = out.at(-1).faces[0].points.filter(p => p.position);
  const err = last.map(p => { const s = pts.find(q => q.semanticId === p.semanticId).position; return Math.hypot(p.position.x - (s.x + 7.5), p.position.y - (s.y - 5)); });
  assert.ok(Math.max(...err) < 0.5, `max error ${Math.max(...err)}`);
  const lostOnce = new Set();
  for (const d of out) for (const q of d.faces[0].points) { if (lostOnce.has(q.semanticId)) assert.equal(q.state, "lost"); if (q.state === "lost") lostOnce.add(q.semanticId); }
});

test("L4 seed Outside stays null with reason seed-outside (not a tracker loss); pending seed is refused", async () => {
  const seed = makeHumanSeed(seedFrame(p => p.semanticId === 3 ? {...p, position: null, visibility: "outside"} : p), {originalFrame: 500, cvatFrame: 0});
  const out = await collect(base(seed, T.createCopyTracker(), frames(3)));
  const p3 = out.at(-1).faces[0].points.find(p => p.semanticId === 3);
  assert.equal(p3.position, null); assert.equal(p3.reason, "seed-outside"); assert.equal(p3.seedVisibility, "outside");
  assert.throws(() => makeHumanSeed(seedFrame(p => ({...p, state: "review"})), {originalFrame: 500, cvatFrame: 0}), /reviewed/);
});

test("L5 a gap in original frames stops propagation instead of skipping", async () => {
  const fr = frames(4); fr[2] = {...fr[2], originalFrame: 503};
  await assert.rejects(collect(base(makeHumanSeed(seedFrame(), {originalFrame: 500, cvatFrame: 0}), T.createCopyTracker(), fr)), /Gap/);
});

test("L6 abort during an LK step settles quickly and yields nothing more", async () => {
  const ctrl = new AbortController(), fr = frames(30), seen = [];
  const t0 = performance.now(); setTimeout(() => ctrl.abort(), 120);
  await assert.rejects((async () => { for await (const d of propagate(base(makeHumanSeed(seedFrame(), {originalFrame: 500, cvatFrame: 0}), T.createForwardBackwardTracker(), fr, ctrl.signal))) seen.push(d); })(), {name: "AbortError"});
  assert.ok(seen.length < 29, `processed ${seen.length}`);
  assert.ok(performance.now() - t0 < 120 + 250, "abort latency");
});

test("L7 a seed point exactly on the image edge is lost alone; the frame still propagates", async () => {
  const seed = makeHumanSeed(seedFrame(p => p.semanticId === 0 ? {...p, position: {x: W, y: p.position.y}} : p), {originalFrame: 500, cvatFrame: 0});
  const out = await collect(base(seed, T.createLucasKanadeTracker(), frames(3)));
  const pts1 = out[0].faces[0].points;
  assert.equal(pts1.find(p => p.semanticId === 0).state, "lost"); assert.equal(pts1.find(p => p.semanticId === 0).reason, "edge");
  assert.ok(pts1.filter(p => p.state === "proposed").length >= 45);
});

test("L8 DraftStore: valid only for the current seed content; human labels win; edits hide downstream", async () => {
  const seed = makeHumanSeed(seedFrame(), {originalFrame: 500, cvatFrame: 0});
  const store = new DraftStore(), gen = store.begin(seed);
  for (const d of await collect({...base(seed, T.createCopyTracker(), frames(5)), generation: gen})) store.put(d);
  assert.equal(store.size, 4);
  assert.ok(store.show("S", 2, 0), "visible on its own target frame after navigation (fixes C2)");
  assert.equal(store.show("S", 2, 7), null, "native human skeletons on the frame win");
  store.onFrameEdited(2); assert.ok(store.show("S", 2, 0)); assert.equal(store.show("S", 3, 0), null, "downstream of an edit is hidden");
  store.onSeedFrameObserved(seed.contentHash); assert.ok(store.show("S", 1, 0), "same content after a round trip keeps drafts (fixes I3)");
  store.onSeedFrameObserved("changed"); assert.equal(store.show("S", 1, 0), null, "seed edited -> all drafts invalid");
  const old = {...(await collect(base(seed, T.createCopyTracker(), frames(2))))[0], generation: gen};
  store.begin(seed); store.put(old); assert.equal(store.size, 0, "late result from an old generation is ignored");
});

test("L9 contentHash ignores session counters and key revision; changes on any coordinate/visibility edit", () => {
  const a = seedFrame(), b = {...seedFrame(), key: {sequenceId: "S", frameIndex: 0, revision: "other-visit"}};
  assert.equal(contentHash(a), contentHash(b));
  const c = seedFrame(p => p.semanticId === 7 ? {...p, position: {x: p.position.x + 0.01, y: p.position.y}} : p);
  assert.notEqual(contentHash(a), contentHash(c));
});

test("L10 exported predictions are strict normalized vf50 objects (50 ordered points, no extra keys)", async () => {
  const out = await collect(base(makeHumanSeed(seedFrame(), {originalFrame: 500, cvatFrame: 0}), T.createCopyTracker(), frames(2)));
  const o = toNormalized(out[0], {imageId: "x.png", width: W, height: H});
  assert.deepEqual(Object.keys(o).sort(), ["frame_index", "height", "image_id", "object_id", "points", "schema", "sequence_id", "width"]);
  assert.equal(o.points.length, 50); assert.ok(o.points.every(p => Object.keys(p).length === 3));
});
