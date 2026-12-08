import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp, mkdir, readFile, rm, symlink, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {deflateSync} from "node:zlib";
import test, {after, before} from "node:test";
import {validateTrackingManifest} from "./manifest-preflight.mjs";

let tempRoot, batchRoot, outputPath, manifestPath, pngBytes, manifest;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const json = value => `${JSON.stringify(value)}\n`;
function crc32(bytes) {
  let crc=0xffffffff;
  for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  return (crc^0xffffffff)>>>0;
}
function pngChunk(type,data) {
  const typeBytes=Buffer.from(type), result=Buffer.alloc(data.length+12);
  result.writeUInt32BE(data.length,0); typeBytes.copy(result,4); data.copy(result,8);
  result.writeUInt32BE(crc32(result.subarray(4,8+data.length)),8+data.length); return result;
}
function makePng(compressed=deflateSync(Buffer.from([0,12,34,56,255]))) {
  const ihdr=Buffer.alloc(13); ihdr.writeUInt32BE(1,0); ihdr.writeUInt32BE(1,4); ihdr[8]=8; ihdr[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk("IHDR",ihdr),pngChunk("IDAT",compressed),pngChunk("IEND",Buffer.alloc(0))]);
}

async function writeFixture(nextManifest = manifest, seedValue = null) {
  const seed = seedValue ?? {sequence_id:"S03", original_frame:700, revision:"synthetic-reviewed-seed",
    guideline:"VF50-BP1", review_status:"synthetic_fixture"};
  const seedBytes = Buffer.from(json(seed));
  await writeFile(join(batchRoot,"seed.json"), seedBytes);
  const value = structuredClone(nextManifest);
  value.reviewed_seed.sha256 = hash(seedBytes);
  for (const frame of value.frames) {
    const filename = `${frame.frame_id}.png`;
    await writeFile(join(batchRoot,filename),pngBytes);
    if (!frame.path) frame.path = filename;
    frame.sha256 = hash(pngBytes);
  }
  await writeFile(manifestPath,json(value));
  return value;
}

before(async () => {
  tempRoot = await mkdtemp(join(tmpdir(),"vf046-manifest-preflight-"));
  batchRoot = join(tempRoot,"authorized-synthetic-S03");
  await mkdir(batchRoot);
  outputPath = join(tempRoot,"freeze-r01");
  manifestPath = join(batchRoot,"manifest.json");
  pngBytes = makePng();
  const config = {method:"M1",windowSize:21,maxLevel:3};
  const configSha = hash(Buffer.from(JSON.stringify(config)));
  manifest = {schema:"vf046-tracking-manifest-v1",schema_version:1,round_id:"R02-synthetic",sequence_id:"S03",
    evidence_class:"synthetic-fixture",frame_count:3,frames:Array.from({length:3},(_,index)=>({frame_id:`S03-${index}`,
      frame_index:index,original_frame:700+index,path:"",width:1,height:1,sha256:"0".repeat(64)})),
    reviewed_seed:{path:"seed.json",revision:"synthetic-reviewed-seed",sha256:"0".repeat(64),status:"synthetic_fixture",reviewer:""},
    taxonomy:{guideline:"VF50-BP1",revision:"VF50-BP1-r1"},
    algorithm:{candidate_id:"baseline-M1",method:"M1",algorithm_id:"lucas-kanade-pyramidal-p2-A00",
      effective_config:config,config_sha256:configSha,source_head:"a".repeat(40),runtime_sha256:{tracker:"b".repeat(64)}},
    output_revision:"r01"};
  await writeFixture();
});

after(async () => { if (tempRoot) await rm(tempRoot,{recursive:true,force:true}); });

test("validates arbitrary synthetic S03 frame range and reports lineage identity", async () => {
  const result = await validateTrackingManifest({manifestPath,batchRoot,outputPath,
    expectedSourceHead:"a".repeat(40),expectedRuntimeSha256:{tracker:"b".repeat(64)}});
  assert.equal(result.status,"validated");
  assert.equal(result.sequenceId,"S03");
  assert.equal(result.frameCount,3);
  assert.deepEqual(result.originalFrameRange,[700,702]);
  assert.equal(result.evidenceClass,"synthetic-fixture");
});

test("rejects missing and duplicate frame identities", async () => {
  const duplicate = structuredClone(manifest); duplicate.frames[2].frame_id = duplicate.frames[1].frame_id;
  await writeFixture(duplicate);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/Missing or duplicate frame ID/);
  const missing = structuredClone(manifest); missing.frame_count = 4;
  await writeFixture(missing);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/Frame count does not match/);
  await writeFixture();
});

test("rejects mapping gaps, changed dimensions, bad image hashes and unsupported seed taxonomy", async () => {
  const gap = structuredClone(manifest); gap.frames[2].original_frame += 1;
  await writeFixture(gap);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/Frame order or original-frame mapping mismatch/);
  const dimensions = structuredClone(manifest); dimensions.frames[2].width = 2;
  await writeFixture(dimensions);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/Frame dimensions mismatch/);
  const good = await writeFixture();
  const bytes = await readFile(join(batchRoot,good.frames[1].path)); bytes[bytes.length-1] ^= 1;
  await writeFile(join(batchRoot,good.frames[1].path),bytes);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/Frame checksum mismatch/);
  const seed = {sequence_id:"S03",original_frame:700,revision:"synthetic-reviewed-seed",guideline:"WRONG",review_status:"synthetic_fixture"};
  await writeFixture(manifest,seed);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/mapping\/taxonomy identity mismatch/);
  await writeFixture();
});

test("rejects truncated PNGs and valid-header PNGs with corrupt compressed pixels", async () => {
  await writeFixture();
  const badCrc=Buffer.from(pngBytes); badCrc[badCrc.length-1]^=1;
  for (const [badBytes, expected] of [[pngBytes.subarray(0,pngBytes.length-5),/incomplete PNG payload/],
    [makePng(Buffer.from("not a zlib stream")),/invalid PNG compressed image data/], [badCrc,/PNG chunk CRC mismatch/]]) {
    const badPath=join(batchRoot,"S03-0.png"); await writeFile(badPath,badBytes);
    const value=JSON.parse(await readFile(manifestPath,"utf8")); value.frames[0].sha256=hash(badBytes);
    await writeFile(manifestPath,json(value));
    await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),expected);
    await writeFixture();
  }
});

test("rejects prototype path escape, forbidden roles, and a symlink", async t => {
  const traversal = structuredClone(manifest); traversal.frames[0].path = "../outside.png";
  await writeFixture(traversal);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/unsafe or forbidden relative path/);
  const forbidden = structuredClone(manifest); forbidden.frames[0].path = "05_evaluation/frame.png";
  await mkdir(join(batchRoot,"05_evaluation"),{recursive:true});
  await writeFile(join(batchRoot,"05_evaluation","frame.png"),pngBytes);
  await writeFixture(forbidden);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/unsafe or forbidden relative path/);
  const externalDir = join(tempRoot,"outside-dir"); await mkdir(externalDir);
  await writeFile(join(externalDir,"frame.png"),pngBytes);
  try { await symlink(externalDir,join(batchRoot,"escape"),"junction"); }
  catch (error) { if (["EPERM","EACCES","UNKNOWN"].includes(error.code)) { t.skip("Symlink creation unavailable"); return; } throw error; }
  const linked = structuredClone(manifest); linked.frames[0].path = "escape/frame.png";
  await writeFixture(linked);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/canonical path escapes authorized root/);
  await writeFixture();
});

test("fails closed on config/source/runtime mutations, missing real review, output and cancellation", async () => {
  await writeFixture();
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath,expectedSourceHead:"c".repeat(40)}),/Source revision mismatch/);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath,expectedRuntimeSha256:{tracker:"c".repeat(64)}}),/Runtime checksum identity mismatch/);
  const approved = await validateTrackingManifest({manifestPath,batchRoot,outputPath,
    expectedConfigSha256:manifest.algorithm.config_sha256, expectedAlgorithmId:manifest.algorithm.algorithm_id,
    expectedMethod:manifest.algorithm.method, expectedCandidateId:manifest.algorithm.candidate_id});
  assert.equal(approved.status,"validated");
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath,
    expectedConfigSha256:"c".repeat(64)}),/trusted approved config/);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath,
    expectedAlgorithmId:"trusted-algorithm"}),/trusted approved algorithm/);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath,
    expectedMethod:"M2"}),/trusted approved method/);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath,
    expectedCandidateId:"trusted-candidate"}),/trusted approved candidate/);
  const invalid = structuredClone(manifest); invalid.algorithm.effective_config.windowSize = 31;
  await writeFixture(invalid);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/Effective config checksum mismatch/);
  const selfDeclared = structuredClone(manifest);
  selfDeclared.algorithm.effective_config.windowSize = 31;
  selfDeclared.algorithm.config_sha256 = hash(Buffer.from(JSON.stringify(selfDeclared.algorithm.effective_config)));
  await writeFixture(selfDeclared);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath,
    expectedConfigSha256:manifest.algorithm.config_sha256}),/trusted approved config/);
  const real = structuredClone(manifest); real.evidence_class = "authorized-local-dmd"; real.reviewed_seed.status = "pending_review";
  await writeFixture(real);
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/Real-data manifest requires reviewed seed/);
  await writeFixture();
  await writeFile(outputPath,"exists");
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath}),/Refusing existing output revision/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(validateTrackingManifest({manifestPath,batchRoot,outputPath,signal:controller.signal}),{name:"AbortError"});
});
