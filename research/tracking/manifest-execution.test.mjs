import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawn,spawnSync,execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import test from "node:test";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";
import {captureProvenance} from "./run-dmd-offline.mjs";
import {executeManifestRun} from "./run-manifest-tracking.mjs";
import {createSyntheticManifestFixture} from "./make-synthetic-manifest-fixture.mjs";
import {createSyntheticBatch} from "./make-dmd-synthetic-batch.mjs";

const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const runner=join(import.meta.dirname,"run-manifest-tracking.mjs");
const repoRoot=join(import.meta.dirname,"../..");
const run=args=>spawnSync(process.execPath,[runner,...args],{encoding:"utf8",timeout:60_000});
const runAsync=args=>new Promise((resolve,reject)=>{const child=spawn(process.execPath,[runner,...args],{windowsHide:true});let stdout="",stderr="";child.stdout.setEncoding("utf8").on("data",v=>stdout+=v);child.stderr.setEncoding("utf8").on("data",v=>stderr+=v);child.once("error",reject);child.once("close",status=>resolve({status,stdout,stderr}));});

async function makeApprovedRun(temp,batch,method="M0"){
  await createSyntheticManifestFixture(batch,{sequenceId:"S05",firstOriginal:900,frameCount:120});
  const provenance=await captureProvenance(repoRoot),sourceHead=execFileSync("git",["rev-parse","HEAD"],{cwd:repoRoot,encoding:"utf8"}).trim();
  const tracker=method==="M0"?{algorithm:"copy-open-loop-research-v3",effectiveConfig:{method:"M0",algorithm:"copy-open-loop-research-v3",options:{}}}:await createStepTracker(method.toLowerCase());
  const config={schema:"vf046-approved-config-v1",synthetic_only:true,method,candidate_id:`baseline-${method}`,algorithm_id:tracker.algorithm,effective_config:tracker.effectiveConfig,
    config_sha256:hash(Buffer.from(JSON.stringify(tracker.effectiveConfig))),source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
  const manifest=JSON.parse(await readFile(join(batch,"manifest.json"),"utf8"));manifest.algorithm={candidate_id:config.candidate_id,method,algorithm_id:tracker.algorithm,
    effective_config:tracker.effectiveConfig,config_sha256:config.config_sha256,source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
  const manifestPath=join(batch,"manifest.json"),approvalPath=join(temp,`approved-${method}.json`);
  await writeFile(manifestPath,`${JSON.stringify(manifest,null,2)}\n`);await writeFile(approvalPath,`${JSON.stringify(config,null,2)}\n`);
  return {manifestPath,approvalPath,args:["--manifest",manifestPath,"--batch-root",batch,"--approved-config",approvalPath,"--method",method]};
}

async function executePrepared(prepared,output,hooks={},signal=new AbortController().signal){
  return executeManifestRun({manifestPath:prepared.manifestPath,batchRoot:dirname(prepared.manifestPath),approvalPath:prepared.approvalPath,
    outputPath:output,method:"M0",signal,hooks});
}

async function assertNoOutputOrStaging(temp,output){
  await assert.rejects(readdir(output),{code:"ENOENT"});
  const prefix=`.${output.split(/[\\/]/).at(-1)}.vf046-`;
  assert.ok((await readdir(temp)).every(name=>!name.startsWith(prefix)),`owned output artifacts remain: ${await readdir(temp)}`);
}

test("manifest CLI executes M0/M1/M2 and publishes a checksummed synthetic freeze",{timeout:120_000},async t=>{
  const temp=await mkdtemp(join(tmpdir(),"vf046-manifest-execution-")); t.after(()=>rm(temp,{recursive:true,force:true}));
  const batch=join(temp,"batch"); await createSyntheticManifestFixture(batch,{sequenceId:"S03",firstOriginal:700,frameCount:4});
  const manifestPath=join(batch,"manifest.json"), provenance=await captureProvenance(repoRoot), sourceHead=execFileSync("git",["rev-parse","HEAD"],{cwd:repoRoot,encoding:"utf8"}).trim();
  for(const method of ["M0","M1","M2"]) {
    const tracker=method==="M0"?{algorithm:"copy-open-loop-research-v3",effectiveConfig:{method:"M0",algorithm:"copy-open-loop-research-v3",options:{}}}:await createStepTracker(method.toLowerCase());
    const configSha=hash(Buffer.from(JSON.stringify(tracker.effectiveConfig))), config={schema:"vf046-approved-config-v1",synthetic_only:true,method,candidate_id:`baseline-${method}`,
      algorithm_id:tracker.algorithm,effective_config:tracker.effectiveConfig,config_sha256:configSha,source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
    const manifest=JSON.parse(await readFile(manifestPath,"utf8")); manifest.algorithm={candidate_id:config.candidate_id,method,algorithm_id:tracker.algorithm,effective_config:tracker.effectiveConfig,
      config_sha256:configSha,source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
    await writeFile(manifestPath,`${JSON.stringify(manifest,null,2)}\n`);
    const approvalPath=join(temp,`approved-${method}.json`); await writeFile(approvalPath,`${JSON.stringify(config,null,2)}\n`);
    const output=join(temp,`freeze-${method}`);
    const result=run(["--manifest",manifestPath,"--batch-root",batch,"--approved-config",approvalPath,"--method",method,"--out",output]);
    assert.equal(result.status,0,result.stderr);
    const freeze=JSON.parse(await readFile(join(output,"freeze.json"),"utf8"));
    assert.equal(freeze.evidence_class,"synthetic-fixture"); assert.equal(freeze.sequence_id,"S03"); assert.equal(freeze.original_frame_range[0],700);
    assert.equal(freeze.algorithm.algorithm_id,tracker.algorithm);
    const predictions=JSON.parse(await readFile(join(output,`pred_S03_${method}.json`),"utf8"));
    assert.equal(predictions.length,3); assert.deepEqual(predictions.map(p=>p.original_frame),[701,702,703]);
    assert.ok(predictions.every(frame=>frame.points.length===50&&frame.points.every(p=>p.state==="proposed"||(p.state==="lost"&&p.x===null&&p.y===null&&p.visibility==="unknown"))));
    const checksumLines=(await readFile(join(output,"checksums.sha256"),"utf8")).trim().split(/\r?\n/);
    for(const line of checksumLines){const [expected,name]=line.split(/\s+/,2);assert.equal(hash(await readFile(join(output,name))),expected);}
    assert.equal(JSON.parse(await readFile(join(output,`run_S03.json`),"utf8")).nominal_slots,150);
  }
});

test("manifest executor rejects unapproved self-consistent config without publishing",{timeout:30_000},async t=>{
  const temp=await mkdtemp(join(tmpdir(),"vf046-manifest-negative-")); t.after(()=>rm(temp,{recursive:true,force:true}));
  const batch=join(temp,"batch"); await createSyntheticManifestFixture(batch,{sequenceId:"S04",firstOriginal:800,frameCount:2});
  const provenance=await captureProvenance(repoRoot),sourceHead=execFileSync("git",["rev-parse","HEAD"],{cwd:repoRoot,encoding:"utf8"}).trim();
  const tracker=await createStepTracker("m1"),configSha=hash(Buffer.from(JSON.stringify(tracker.effectiveConfig)));
  const approved={schema:"vf046-approved-config-v1",synthetic_only:true,method:"M1",candidate_id:"baseline-M1",algorithm_id:tracker.algorithm,effective_config:tracker.effectiveConfig,
    config_sha256:configSha,source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
  const manifest=JSON.parse(await readFile(join(batch,"manifest.json"),"utf8")); manifest.algorithm={candidate_id:approved.candidate_id,method:"M1",algorithm_id:tracker.algorithm,
    effective_config:{...tracker.effectiveConfig,config:{...tracker.effectiveConfig.config,windowSize:31}},config_sha256:"" ,source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
  manifest.algorithm.config_sha256=hash(Buffer.from(JSON.stringify(manifest.algorithm.effective_config)));
  await writeFile(join(batch,"manifest.json"),`${JSON.stringify(manifest,null,2)}\n`);
  const approvalPath=join(temp,"approved.json"); await writeFile(approvalPath,`${JSON.stringify(approved)}\n`);
  const output=join(temp,"should-not-publish");
  const result=run(["--manifest",join(batch,"manifest.json"),"--batch-root",batch,"--approved-config",approvalPath,"--method","M1","--out",output]);
  assert.notEqual(result.status,0); assert.match(result.stderr,/trusted approved config/); await assert.rejects(readFile(join(output,"freeze.json")),{code:"ENOENT"});

  const validManifest=JSON.parse(await readFile(join(batch,"manifest.json"),"utf8"));validManifest.algorithm={candidate_id:approved.candidate_id,method:"M1",algorithm_id:tracker.algorithm,
    effective_config:tracker.effectiveConfig,config_sha256:configSha,source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
  const seedPath=join(batch,"seed.json"),seed=JSON.parse(await readFile(seedPath,"utf8"));seed.points[1].semantic_id=seed.points[0].semantic_id;
  const seedBytes=Buffer.from(`${JSON.stringify(seed,null,2)}\n`);await writeFile(seedPath,seedBytes);validManifest.reviewed_seed.sha256=hash(seedBytes);
  await writeFile(join(batch,"manifest.json"),`${JSON.stringify(validManifest,null,2)}\n`);
  const invalidSeedOutput=join(temp,"invalid-seed-no-freeze"),invalidSeed=run(["--manifest",join(batch,"manifest.json"),"--batch-root",batch,"--approved-config",approvalPath,"--method","M1","--out",invalidSeedOutput]);
  assert.notEqual(invalidSeed.status,0);assert.match(invalidSeed.stderr,/duplicate semantic IDs/);await assert.rejects(readFile(join(invalidSeedOutput,"freeze.json")),{code:"ENOENT"});
});

test("concurrent invocation is exclusive and cancellation leaves no freeze or staging",{timeout:120_000},async t=>{
  const temp=await mkdtemp(join(tmpdir(),"vf046-manifest-atomic-"));t.after(()=>rm(temp,{recursive:true,force:true}));
  const batch=join(temp,"batch"),approved=await makeApprovedRun(temp,batch,"M0"),output=join(temp,"concurrent-freeze"),args=[...approved.args,"--out",output];
  const concurrent=await Promise.all([runAsync(args),runAsync(args)]);
  assert.equal(concurrent.filter(result=>result.status===0).length,1,concurrent.map(result=>result.stderr).join("\n"));
  assert.equal(concurrent.filter(result=>result.status!==0).length,1);
  const freeze=JSON.parse(await readFile(join(output,"freeze.json"),"utf8"));assert.equal(freeze.evidence_class,"synthetic-fixture");
  assert.ok(!(await readdir(temp)).includes(".concurrent-freeze.vf046-lock"));
  const cancelledOut=join(temp,"cancelled-freeze"),cancelled=run([...approved.args,"--out",cancelledOut,"--abort-after-ms","100"]);
  assert.equal(cancelled.status,130,cancelled.stderr);await assert.rejects(readFile(join(cancelledOut,"freeze.json")),{code:"ENOENT"});
  assert.ok((await readdir(temp)).every(name=>!name.includes("cancelled-freeze.vf046-")));
});

test("manifest executor rejects source, runtime, frame, seed, manifest and approval mutation after preflight",{timeout:120_000},async t=>{
  const modes=["source","runtime","frame","seed","manifest","approval"];
  for(const mode of modes) await t.test(mode,async st=>{
    const temp=await mkdtemp(join(tmpdir(),`vf046-mutation-${mode}-`));st.after(()=>rm(temp,{recursive:true,force:true}));
    const batch=join(temp,"batch"),prepared=await makeApprovedRun(temp,batch,"M0"),output=join(temp,"must-not-publish");let captureCalls=0;
    const hooks={};
    if(mode==="source"||mode==="runtime")hooks.captureProvenance=async repo=>{
      const actual=await captureProvenance(repo);captureCalls++;
      if(captureCalls!==2)return actual;
      const key=Object.keys(mode==="source"?actual.sourceHashes:actual.runtimeHashes)[0];
      return mode==="source"?{...actual,sourceHashes:{...actual.sourceHashes,[key]:"f".repeat(64)}}:{...actual,runtimeHashes:{...actual.runtimeHashes,[key]:"f".repeat(64)}};
    };
    else hooks.afterPreflight=async({manifest})=>{
      const target=mode==="frame"?join(batch,manifest.frames[1].path):mode==="seed"?join(batch,manifest.reviewed_seed.path):
        mode==="manifest"?prepared.manifestPath:prepared.approvalPath;
      await writeFile(target,Buffer.concat([await readFile(target),Buffer.from(" ")]));
    };
    await assert.rejects(executePrepared(prepared,output,hooks),new RegExp(mode==="source"?"Tracking source changed":mode==="runtime"?"Tracking runtime changed":
      mode==="frame"?"Input changed after preflight":"An input changed during execution"));
    await assertNoOutputOrStaging(temp,output);
  });
});

test("manifest executor cleans owned staging and lock on staging-write failure and publication cancellation",{timeout:60_000},async t=>{
  const temp=await mkdtemp(join(tmpdir(),"vf046-stage-fault-"));t.after(()=>rm(temp,{recursive:true,force:true}));
  const batch=join(temp,"batch"),prepared=await makeApprovedRun(temp,batch,"M0");
  const failedOutput=join(temp,"write-failed");
  await assert.rejects(executePrepared(prepared,failedOutput,{writeArtifact:async(path,...args)=>{
    if(path.includes(".vf046-stage-")){const error=new Error("injected staging write failure");error.code="EIO";throw error;}
    return writeFile(path,...args);
  }}),/injected staging write failure/);
  await assertNoOutputOrStaging(temp,failedOutput);

  const controller=new AbortController(),cancelledOutput=join(temp,"cancelled-before-publish");
  await assert.rejects(executePrepared(prepared,cancelledOutput,{beforePublish:async()=>controller.abort()},controller.signal),{name:"AbortError"});
  await assertNoOutputOrStaging(temp,cancelledOutput);
});

test("manifest executor preserves output created by another process after preflight",{timeout:30_000},async t=>{
  const temp=await mkdtemp(join(tmpdir(),"vf046-output-race-"));t.after(()=>rm(temp,{recursive:true,force:true}));
  const batch=join(temp,"batch"),prepared=await makeApprovedRun(temp,batch,"M0"),output=join(temp,"other-process-output"),marker=join(output,"owner.txt");
  await assert.rejects(executePrepared(prepared,output,{afterPreflight:async()=>{await import("node:fs/promises").then(({mkdir})=>mkdir(output));await writeFile(marker,"owned elsewhere");}}),/Refusing to overwrite existing output/);
  assert.equal(await readFile(marker,"utf8"),"owned elsewhere");
  assert.ok(!(await readdir(temp)).includes(".other-process-output.vf046-lock"));
});

test("manifest S01 predictions match the legacy runner for the same synthetic PNGs and seed",{timeout:240_000},async t=>{
  const temp=await mkdtemp(join(tmpdir(),"vf046-manifest-legacy-parity-"));t.after(()=>rm(temp,{recursive:true,force:true}));
  const batch=await createSyntheticBatch(join(temp,"batch"));
  const rows=(await readFile(join(batch,"mapping.csv"),"utf8")).trim().split(/\r?\n/).slice(1).map(line=>line.split(",")).filter(row=>row[0]==="S01");
  const headers=(await readFile(join(batch,"mapping.csv"),"utf8")).split(/\r?\n/)[0].split(",");
  const mapRow=values=>Object.fromEntries(headers.map((key,index)=>[key,values[index]]));
  const frames=rows.map(values=>{const row=mapRow(values);return {frame_id:row.filename,frame_index:Number(row.cvat_frame_index),original_frame:Number(row.original_frame),
    path:`input/S01/${row.filename}`,width:Number(row.width),height:Number(row.height),sha256:row.png_sha256};});
  const legacySeedPath="input/reviewed_seed/S01.json",legacySeedBytes=await readFile(join(batch,legacySeedPath)),legacySeed=JSON.parse(legacySeedBytes);
  const seedPath="manifest-seed.json",seed={...legacySeed,original_frame:legacySeed.frame_index},seedBytes=Buffer.from(`${JSON.stringify(seed,null,2)}\n`);
  await writeFile(join(batch,seedPath),seedBytes);
  const provenance=await captureProvenance(repoRoot),sourceHead=execFileSync("git",["rev-parse","HEAD"],{cwd:repoRoot,encoding:"utf8"}).trim();
  const manifestPath=join(batch,"manifest.json"),legacyOut=join(temp,"legacy-freeze");
  const manifest={schema:"vf046-tracking-manifest-v1",schema_version:1,round_id:"R01-parity-synthetic",sequence_id:"S01",evidence_class:"synthetic-fixture",frame_count:120,frames,
    reviewed_seed:{path:seedPath,revision:seed.revision,sha256:hash(seedBytes),status:"synthetic_fixture",reviewer:""},taxonomy:{guideline:"VF50-BP1",revision:"VF50-BP1-r1"},output_revision:"parity-r01",
    algorithm:{candidate_id:"placeholder",method:"M1",algorithm_id:"placeholder",effective_config:{},config_sha256:"0".repeat(64),source_head:sourceHead,
      runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes}};
  await writeFile(manifestPath,`${JSON.stringify(manifest,null,2)}\n`);
  const legacy=spawnSync(process.execPath,[join(import.meta.dirname,"run-dmd-offline.mjs"),"--batch-root",batch,"--sequence","S01","--out",legacyOut,"--methods","M1,M2"],{encoding:"utf8",timeout:180_000});
  assert.equal(legacy.status,0,legacy.stderr);
  for(const method of ["M1","M2"]){
    const tracker=await createStepTracker(method.toLowerCase()),configSha=hash(Buffer.from(JSON.stringify(tracker.effectiveConfig)));
    const approval={schema:"vf046-approved-config-v1",synthetic_only:true,method,candidate_id:`baseline-${method}`,algorithm_id:tracker.algorithm,effective_config:tracker.effectiveConfig,
      config_sha256:configSha,source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
    manifest.algorithm={candidate_id:approval.candidate_id,method,algorithm_id:tracker.algorithm,effective_config:tracker.effectiveConfig,config_sha256:configSha,
      source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
    await writeFile(manifestPath,`${JSON.stringify(manifest,null,2)}\n`);
    const approvalPath=join(temp,`approved-${method}.json`),output=join(temp,`manifest-${method}`);await writeFile(approvalPath,`${JSON.stringify(approval)}\n`);
    const result=run(["--manifest",manifestPath,"--batch-root",batch,"--approved-config",approvalPath,"--method",method,"--out",output]);assert.equal(result.status,0,result.stderr);
    const legacyRows=JSON.parse(await readFile(join(legacyOut,`pred_S01_${method}.json`),"utf8"));
    const manifestRows=JSON.parse(await readFile(join(output,`pred_S01_${method}.json`),"utf8"));
    const stable=rows=>rows.map(frame=>({sequence_id:frame.sequence_id,frame_index:frame.frame_index,original_frame:frame.original_frame,face_id:frame.face_id,width:frame.width,height:frame.height,
      points:frame.points.map(point=>({semantic_id:point.semantic_id,x:point.x,y:point.y,visibility:point.visibility,state:point.state}))}));
    assert.deepEqual(stable(manifestRows),stable(legacyRows),`${method} output differs for identical pixels and seed`);
  }
});
