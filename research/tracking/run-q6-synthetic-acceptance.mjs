#!/usr/bin/env node
// 5 x 120-frame manifest CLI acceptance. Outputs and fixture data stay outside the repository.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync,execFileSync} from "node:child_process";
import {mkdtemp,mkdir,readFile,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";
import {captureProvenance} from "./run-dmd-offline.mjs";
import {createSyntheticManifestFixture} from "./make-synthetic-manifest-fixture.mjs";
import {prepareMethodManifests} from "./prepare-method-manifests.mjs";

const here=dirname(fileURLToPath(import.meta.url));
const repo=resolve(here,"../..");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const METHODS=["M0","M1","M2"], SEQUENCES=["S01","S02","S03","S04","S05"];
const command=(exe,args,options={})=>spawnSync(exe,args,{encoding:"utf8",timeout:30*60_000,...options});

async function main(){
  const requested=process.argv[2];
  const root=requested?resolve(requested):await mkdtemp(join(tmpdir(),"vf046-q6-acceptance-"));
  await mkdir(root,{recursive:true});
  const provenance=await captureProvenance(repo),sourceHead=execFileSync("git",["rev-parse","HEAD"],{cwd:repo,encoding:"utf8"}).trim();
  const methodApproval=new Map();
  const configRoot=join(root,"approved-config");
  await mkdir(configRoot,{recursive:true});
  for(const method of METHODS){
    const tracker=method==="M0"?{algorithm:"copy-open-loop-research-v3",effectiveConfig:{method:"M0",algorithm:"copy-open-loop-research-v3",options:{}}}:await createStepTracker(method.toLowerCase());
    const config={schema:"vf046-approved-config-v1",synthetic_only:true,method,candidate_id:`baseline-${method}`,algorithm_id:tracker.algorithm,effective_config:tracker.effectiveConfig,
      config_sha256:hash(Buffer.from(JSON.stringify(tracker.effectiveConfig))),source_head:sourceHead,runtime_sha256:provenance.runtimeHashes,source_sha256:provenance.sourceHashes};
    const path=join(configRoot,`approved-${method}.json`); await writeFile(path,`${JSON.stringify(config,null,2)}\n`); methodApproval.set(method,{config,path});
  }
  const methodResults=[], manifestRoot=join(root,"sequences");
  await mkdir(manifestRoot,{recursive:true});
  for(let sequenceIndex=0;sequenceIndex<SEQUENCES.length;sequenceIndex++){
    const sequenceId=SEQUENCES[sequenceIndex],firstOriginal=10000+sequenceIndex*1000,batch=join(manifestRoot,sequenceId);
    await createSyntheticManifestFixture(batch,{sequenceId,firstOriginal,frameCount:120,seed:46046+sequenceIndex,width:128,height:96});
  }
  // Bind the same frame/seed identity to a distinct, method-specific manifest before invoking any runner.
  await prepareMethodManifests({batchRoot:manifestRoot,configRoot});
  for(let sequenceIndex=0;sequenceIndex<SEQUENCES.length;sequenceIndex++){
    const sequenceId=SEQUENCES[sequenceIndex],firstOriginal=10000+sequenceIndex*1000;
    const batch=join(manifestRoot,sequenceId);
    await mkdir(join(batch,"output"),{recursive:true});
    for(const method of METHODS){
      const approval=methodApproval.get(method),output=join(batch,"output",`freeze-${sequenceId}-${method}`),manifestPath=join(batch,`manifest-${method}.json`);
      const result=command(process.execPath,[join(here,"run-manifest-tracking.mjs"),"--manifest",manifestPath,"--batch-root",batch,"--approved-config",approval.path,"--method",method,"--out",output]);
      if(result.status!==0) throw new Error(`${sequenceId}/${method} failed (${result.status}): ${result.stderr}`);
      const summary=JSON.parse(await readFile(join(output,`run_${sequenceId}.json`),"utf8"));
      const freeze=JSON.parse(await readFile(join(output,"freeze.json"),"utf8"));
      const predictions=JSON.parse(await readFile(join(output,`pred_${sequenceId}_${method}.json`),"utf8"));
      const lineage=JSON.parse(await readFile(join(output,`pred_${sequenceId}_${method}.lineage.json`),"utf8"));
      assert.equal(freeze.sequence_id,sequenceId);assert.deepEqual(freeze.original_frame_range,[firstOriginal,firstOriginal+119]);
      assert.equal(freeze.evidence_class,"synthetic-fixture");assert.equal(freeze.algorithm.method,method);
      assert.equal(predictions.length,119);assert.equal(lineage.length,119);assert.equal(summary.target_steps,119);assert.equal(summary.nominal_slots,5950);
      for(let index=0;index<predictions.length;index++){
        const frame=predictions[index];assert.equal(frame.sequence_id,sequenceId);assert.equal(frame.frame_index,index+1);assert.equal(frame.original_frame,firstOriginal+index+1);
        assert.equal(frame.points.length,50);assert.deepEqual(frame.points.map(point=>point.semantic_id),Array.from({length:50},(_,id)=>id));
        assert.equal(new Set(frame.points.map(point=>point.semantic_id)).size,50);assert.equal(lineage[index].target_original_frame,frame.original_frame);
        assert.equal(lineage[index].lineage.humanSeed.sequenceId,sequenceId);assert.equal(lineage[index].lineage.humanSeed.originalFrame,firstOriginal);
        for(const point of frame.points) if(point.state==="lost") assert.equal(point.x,null),assert.equal(point.y,null),assert.equal(point.visibility,"unknown");
        else assert.equal(point.state,"proposed");
      }
      const checks=(await readFile(join(output,"checksums.sha256"),"utf8")).trim().split(/\r?\n/);
      for(const line of checks){const [expected,name]=line.split(/\s+/,2);assert.equal(hash(await readFile(join(output,name))),expected,`${sequenceId}/${method}/${name}`);}
      methodResults.push({sequence:sequenceId,method,freeze:output,targetSteps:predictions.length,nominalSlots:summary.nominal_slots,proposed:summary.proposed,lost:summary.lost,
        checksum:hash(await readFile(join(output,"checksums.sha256")))});
      console.log(JSON.stringify({status:"freeze-verified",sequence:sequenceId,method,targetSteps:predictions.length,nominalSlots:summary.nominal_slots,output,checksum:methodResults.at(-1).checksum}));
    }
  }
  const totals=Object.fromEntries(METHODS.map(method=>[method,methodResults.filter(row=>row.method===method).reduce((sum,row)=>sum+row.nominalSlots,0)]));
  assert.deepEqual(totals,{M0:29750,M1:29750,M2:29750});
  const report={schema:"vf046-q6-synthetic-acceptance-v1",evidence_class:"synthetic-fixture",sequences:5,frames_per_sequence:120,target_steps_per_sequence:119,
    semantic_ids_per_target:50,nominal_slots_per_method:29750,nominal_slots_all_methods:89250,results:methodResults,totals_by_method:totals};
  const reportPath=join(root,"acceptance-report.json");await writeFile(reportPath,`${JSON.stringify(report,null,2)}\n`);
  console.log(JSON.stringify({status:"acceptance-complete",report:reportPath,fixtures_and_freezes_root:root,nominal_slots_all_methods:89250}));
}

main().catch(error=>{console.error(error.stack||String(error));process.exitCode=1;});
