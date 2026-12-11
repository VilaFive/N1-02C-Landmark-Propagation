import test from "node:test";
import assert from "node:assert/strict";
import {assessImageEvidence, intersectionOverUnion, proposeConditionedAffineRecovery, proposeGeometryRecovery} from "./geometry-recovery.mjs";

function transform(p, scale = 1, angle = 0, tx = 0, ty = 0) {
  return {x: scale * (Math.cos(angle) * p.x - Math.sin(angle) * p.y) + tx,
    y: scale * (Math.sin(angle) * p.x + Math.cos(angle) * p.y) + ty};
}

function makeInput(method, options = {}) {
  const targetAnchor = {x: 40, y: 40};
  const anchors = [
    {x: 20, y: 25}, {x: 40, y: 15}, {x: 62, y: 24},
    {x: 18, y: 50}, {x: 43, y: 65}, {x: 64, y: 52},
  ];
  const semanticNeighbors = [0, 1, 2, 3, 4, 5];
  const neighbors = anchors.map((anchor, semanticId) => ({
    semanticId,
    faceId: "driver-1",
    anchor,
    current: transform(anchor, options.scale ?? 1.1, options.angle ?? 0.24, 5, -3),
    reliability: 1,
    state: "proposed",
    visibility: "unknown",
  }));
  if (options.outlier) neighbors[5].current = {x: 115, y: 5};
  return {
    method, targetSemanticId: 7, semanticNeighbors, targetAnchor,
    anchorKey: {sequenceId: "synthetic-s01", faceId: "driver-1", frameIndex: 0},
    targetKey: {sequenceId: "synthetic-s01", faceId: "driver-1", frameIndex: 1},
    generation: 1,
    humanSeedHash: "synthetic-human-seed-hash",
    lineage: {anchorKey: {sequenceId: "synthetic-s01", faceId: "driver-1", frameIndex: 0}, targetKey: {sequenceId: "synthetic-s01", faceId: "driver-1", frameIndex: 1}, generation: 1, humanSeedHash: "synthetic-human-seed-hash"},
    imageSize: {width: 160, height: 120},
    baseline: {state: "lost", position: null, visibility: "unknown"},
    neighbors,
  };
}

function affineFixture({targetAnchor = {x: 100,y: 100}, offsets = [[-30,-20],[0,-32],[30,-20],[-36,0],[36,0],[-25,26],[4,32],[30,25]], dx = 2, dy = -1, outlier = false} = {}) {
  const anchors = offsets.map(([x,y], i) => ({faceId:"face-a", semanticId:i+1, reliability:1,
    anchor:{x:targetAnchor.x+x,y:targetAnchor.y+y}, current:{x:targetAnchor.x+x+dx,y:targetAnchor.y+y+dy}}));
  if (outlier) anchors.at(-1).current = {x:anchors.at(-1).current.x+30,y:anchors.at(-1).current.y-24};
  return {faceId:"face-a",targetAnchor,width:256,height:256,baseline:{state:"lost",position:null},anchors};
}

function translatedImageEvidence(anchorPoint={x:100,y:100}, geometryPoint={x:102,y:99}) {
  const width=256,height=256,source=new Float64Array(width*height),target=new Float64Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const v=Math.sin(x*127.1+y*311.7)*43758.5453;source[y*width+x]=v-Math.floor(v);}
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const sx=x-2,sy=y+1;target[y*width+x]=sx>=0&&sy<height?source[sy*width+sx]:0;}
  return assessImageEvidence({anchorGray:source,targetGray:target,width,height,anchorPoint,geometryPoint,searchRadius:5});
}

test("G1 weighted robust motion recovers translation as isolated proposal", () => {
  const input = makeInput("G1", {scale: 1, angle: 0});
  const snapshot = structuredClone(input);
  const result = proposeGeometryRecovery(input);
  assert.equal(result.status, "RECOVERY_PROPOSAL");
  assert.ok(Math.hypot(result.proposal.x - 45, result.proposal.y - 37) < 1e-9);
  assert.deepEqual(result.baseline, snapshot.baseline);
  assert.deepEqual(input, snapshot);
});

test("G2 fits rotation and uniform scale deterministically", () => {
  const result = proposeGeometryRecovery(makeInput("G2"));
  const expected = transform({x: 40, y: 40}, 1.1, 0.24, 5, -3);
  assert.equal(result.status, "RECOVERY_PROPOSAL");
  assert.ok(Math.hypot(result.proposal.x - expected.x, result.proposal.y - expected.y) < 1e-8);
  assert.ok(Math.abs(result.scale - 1.1) < 1e-8);
});

test("G3 deterministically rejects a semantic-neighbor outlier", () => {
  const input = makeInput("G3", {outlier: true});
  const first = proposeGeometryRecovery(input);
  const second = proposeGeometryRecovery(input);
  assert.equal(first.status, "RECOVERY_PROPOSAL");
  assert.ok(!first.inlierIds.includes(5));
  assert.deepEqual(first, second);
});

test("rejects stale lineage, insufficient neighbors and degenerate geometry", () => {
  const stale = makeInput("G2");
  stale.lineage.humanSeedHash = "different-seed";
  assert.equal(proposeGeometryRecovery(stale).reason, "invalid-or-stale-lineage");
  const wrongFace = makeInput("G2");
  wrongFace.targetKey.faceId = "other-face";
  assert.equal(proposeGeometryRecovery(wrongFace).reason, "invalid-or-stale-lineage");
  const oldAnchor = makeInput("G2");
  oldAnchor.targetKey.frameIndex = 31;
  oldAnchor.lineage.targetKey.frameIndex = 31;
  assert.equal(proposeGeometryRecovery(oldAnchor).reason, "invalid-or-stale-lineage");
  const few = makeInput("G1");
  few.semanticNeighbors = [0, 1];
  assert.equal(proposeGeometryRecovery(few).status, "INSUFFICIENT_EVIDENCE");
  const degenerate = makeInput("G2");
  degenerate.neighbors = degenerate.neighbors.slice(0, 3).map((n) => ({...n, anchor: {x: 20, y: 30}, current: {x: 40, y: 40}}));
  degenerate.semanticNeighbors = [0, 1, 2];
  assert.equal(proposeGeometryRecovery(degenerate).reason, "degenerate-or-invalid-similarity");
});

test("preserves valid M2 baseline and rejects outside proposal", () => {
  const valid = makeInput("G2");
  valid.baseline = {state: "proposed", position: {x: 22, y: 33}, visibility: "unknown"};
  assert.equal(proposeGeometryRecovery(valid).status, "BASELINE_VALID");
  const outside = makeInput("G1", {scale: 1, angle: 0});
  outside.targetAnchor = {x: 159, y: 40};
  assert.equal(proposeGeometryRecovery(outside).reason, "out-of-bounds");
  const wrongNeighborFace = makeInput("G2");
  wrongNeighborFace.neighbors[0].faceId = "other-face";
  assert.equal(proposeGeometryRecovery(wrongNeighborFace).reason, "wrong-face-neighbor");
  const duplicate = makeInput("G2");
  duplicate.neighbors[1].semanticId = duplicate.neighbors[0].semanticId;
  assert.equal(proposeGeometryRecovery(duplicate).reason, "duplicate-neighbor-id");
});

test("IoU handles identical, disjoint, partial, zero-area and malformed boxes", () => {
  assert.equal(intersectionOverUnion({x: 0, y: 0, width: 10, height: 10}, {x: 0, y: 0, width: 10, height: 10}), 1);
  assert.equal(intersectionOverUnion({x: 0, y: 0, width: 4, height: 4}, {x: 8, y: 8, width: 4, height: 4}), 0);
  assert.equal(intersectionOverUnion({x: 0, y: 0, width: 10, height: 10}, {x: 5, y: 0, width: 10, height: 10}), 1 / 3);
  assert.equal(intersectionOverUnion({x: 0, y: 0, width: 0, height: 10}, {x: 0, y: 0, width: 1, height: 1}), null);
  assert.equal(intersectionOverUnion(null, {}), null);
});

test("image evidence searches pixels independently; flat patches require review", () => {
  const width = 40, height = 40;
  const source = new Float64Array(width * height);
  const target = new Float64Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const hash = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    source[y * width + x] = hash - Math.floor(hash);
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sx = x - 2, sy = y + 1;
    target[y * width + x] = sx >= 0 && sy < height ? source[sy * width + sx] : 0;
  }
  const result = assessImageEvidence({anchorGray: source, targetGray: target, width, height,
    anchorPoint: {x: 20, y: 20}, geometryPoint: {x: 21, y: 20}, searchRadius: 5});
  assert.equal(result.status, "IMAGE_EVIDENCE_SUPPORTS_REVIEW");
  assert.deepEqual(result.match, {x: 22, y: 19});
  assert.ok(result.roiIoU >= 0 && result.roiIoU <= 1);
  const flat = new Float64Array(width * height).fill(1);
  assert.equal(assessImageEvidence({anchorGray: flat, targetGray: flat, width, height,
    anchorPoint: {x: 20, y: 20}, geometryPoint: {x: 20, y: 20}}).status, "INSUFFICIENT_EVIDENCE");
});

test("repeated image matches are ambiguous and cannot support recovery", () => {
  const width = 32, height = 32;
  const anchor = new Float64Array(width * height);
  const target = new Float64Array(width * height);
  const patch = [[0.1, 0.8, 0.3], [0.7, 0.2, 0.9], [0.4, 1, 0.5]];
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) anchor[(10 + y) * width + 10 + x] = patch[y][x];
  for (const x0 of [14, 18]) for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
    target[(14 + y) * width + x0 + x] = patch[y][x];
  }
  const result = assessImageEvidence({anchorGray: anchor, targetGray: target, width, height,
    anchorPoint: {x: 11, y: 11}, geometryPoint: {x: 16, y: 15}, patchRadius: 1, searchRadius: 5, roiRadius: 3});
  assert.equal(result.status, "HUMAN_REVIEW_REQUIRED");
  assert.equal(result.uniquenessMargin, 0);
});

test("conditioned affine requires spatial spread, stable leave-one-out fit, and image evidence", () => {
  const input=affineFixture();
  input.imageEvidence=translatedImageEvidence();
  const result=proposeConditionedAffineRecovery(input);
  assert.equal(result.status,"RECOVERY_PROPOSAL");
  assert.ok(Math.hypot(result.proposal.x-102,result.proposal.y-99)<0.1);
  assert.ok(result.conditionNumber<20);
  assert.ok(result.leaveOneOutSpreadPx<=5);
  assert.equal(result.humanReviewRequired,true);
  assert.equal(result.autoApply,false);
  assert.equal(proposeConditionedAffineRecovery(affineFixture()).reason,"image-evidence-insufficient");
});

test("conditioned affine abstains for concentrated or collinear anchors and outliers", () => {
  const concentrated=affineFixture({offsets:[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]});
  assert.equal(proposeConditionedAffineRecovery(concentrated).reason,"spatially-degenerate-anchor-layout");
  const collinear=affineFixture({offsets:[[-30,0],[-20,0],[-10,0],[0,0],[10,0],[20,0],[30,0]]});
  assert.equal(proposeConditionedAffineRecovery(collinear).reason,"spatially-degenerate-anchor-layout");
  const outlier=affineFixture({outlier:true});
  outlier.imageEvidence=translatedImageEvidence();
  const recovered=proposeConditionedAffineRecovery(outlier);
  assert.equal(recovered.status,"RECOVERY_PROPOSAL");
  assert.equal(recovered.anchorCount,7);
  const reflected=affineFixture();
  for(const n of reflected.anchors)n.current.x=200-(n.anchor.x-100);
  assert.match(proposeConditionedAffineRecovery(reflected).reason,/reflected|degenerate/);
});

test("conditioned affine rejects image ambiguity and out-of-frame extrapolation", () => {
  const ambiguous=affineFixture();
  ambiguous.imageEvidence={status:"HUMAN_REVIEW_REQUIRED",match:{x:102,y:99},ncc:.99,uniquenessMargin:0,roiIoU:1};
  assert.equal(proposeConditionedAffineRecovery(ambiguous).reason,"image-evidence-insufficient");
  const outside=affineFixture({targetAnchor:{x:240,y:110},offsets:[[-70,-25],[-55,-30],[-40,-25],[-70,0],[-40,0],[-65,25],[-52,30],[-40,25]],dx:25,dy:0});
  outside.imageEvidence=translatedImageEvidence({x:240,y:110},{x:265,y:110});
  assert.equal(proposeConditionedAffineRecovery(outside).reason,"candidate-out-of-bounds");
  const far=affineFixture();
  far.targetAnchor={x:205,y:205};
  assert.equal(proposeConditionedAffineRecovery(far).reason,"extrapolation-too-far");
});
