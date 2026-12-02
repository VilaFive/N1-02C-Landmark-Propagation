// Where does one 1280x720 LK step spend time? (synthetic, Node). node cost_breakdown.mjs <repo> <batchDir>
import path from "node:path"; import {pathToFileURL} from "node:url"; import {readFile} from "node:fs/promises"; import {decodePng} from "../prototype/png.mjs";
const [repo, batch] = process.argv.slice(2), I = await import(pathToFileURL(path.join(repo, "dist/packages/qc-core/src/tracking/image.js")).href);
const T = await import(pathToFileURL(path.join(repo, "dist/packages/qc-core/src/tracking/index.js")).href);
const a = decodePng(await readFile(path.join(batch, "input/SYN01/frame_003900.png"))), b = decodePng(await readFile(path.join(batch, "input/SYN01/frame_003901.png")));
const seedObj = JSON.parse(await readFile(path.join(batch, "seed.json"), "utf8"))[0], sig = new AbortController().signal;
const seed = {key: {sequenceId: "S", frameIndex: 0, revision: "r"}, source: "offline", profile: "vf50", width: a.width, height: a.height, algorithm: "h",
  faces: [{faceId: "d", points: seedObj.points.map((p, i) => ({semanticId: i, position: {x: p.x, y: p.y}, visibility: "visible", state: "seed"}))}]};
const med = xs => xs.sort((x, y) => x - y)[xs.length >> 1];
const prep = [], m1 = [], m2 = [];
for (let r = 0; r < 7; r++) {
  let t = performance.now(); for (const im of [a, b]) { const g = await I.rgbaToGray(im.rgba, im.width, im.height, sig); await I.buildPyramid(g, 3, 21, sig); } prep.push(performance.now() - t);
  const input = {previous: {key: seed.key, ...a}, next: {key: {...seed.key, frameIndex: 1}, ...b}, seed};
  t = performance.now(); await T.createLucasKanadeTracker().track(input, sig); m1.push(performance.now() - t);
  t = performance.now(); await T.createForwardBackwardTracker().track(input, sig); m2.push(performance.now() - t);
}
const p = med(prep), x1 = med(m1), x2 = med(m2);
console.log(JSON.stringify({gray_plus_pyramid_two_frames_ms: +p.toFixed(1), m1_pair_ms: +x1.toFixed(1), m2_pair_ms: +x2.toFixed(1),
  share_of_m1_spent_rebuilding_both_frames: +(p / x1).toFixed(2), note: "each frame is converted/pyramided twice in a chain (as next, then as previous)"}));
