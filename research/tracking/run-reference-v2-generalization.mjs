#!/usr/bin/env node
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,isAbsolute,join,relative,resolve,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {createStepTracker,trackReferencePairForResearch} from "../../dist/packages/qc-core/src/tracking/index.js";
import {eyeCornerMidpointNormalizer,scoreSyntheticFrame} from "./p3-synthetic-metrics.mjs";
import {hashRgba} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {displacementAt,mergeSameStepFallback} from "./run-reference-strategy-v2.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
const protocolPath=join(dirname(fileURLToPath(import.meta.url)),"REFERENCE_V2_GENERALIZATION_PROTOCOL.json");
const CONFIG=Object.freeze({windowSize:21,maxLevel:3,maxIterations:30,epsilon:0.01,minEigenvalue:1e-5,fbThreshold:2,
  coarseSearchEnabled:true,coarseSearchRadius:4,coarseSearchMinMargin:1e-5,pyramidReuseEnabled:false});
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const median=values=>{if(!values.length)return null;const s=[...values].sort((a,b)=>a-b),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const percentile=(values,p)=>{if(!values.length)return null;const s=[...values].sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.ceil(s.length*p)-1)];};

function scenarioAt(protocol,challengeName,seed,frameIndex){
  const challenge=protocol.challenges[challengeName],d=displacementAt(frameIndex),transform={dx:d.x,dy:0};
  let deformation,effects={};
  if(challenge.kind==="cumulative_rotation")transform.angle=frameIndex*challenge.radians_per_frame;
  if(challenge.kind==="localized_gaussian_deformation")deformation={center:challenge.center_fraction,sigma:challenge.sigma_px,
    amplitude:challenge.amplitude_xy_at_frame_59_px.map(value=>value*frameIndex/(protocol.frame_count-1))};
  if(challenge.kind==="persistent_black_occlusion")effects.occlusion={center:challenge.center_fraction,size:challenge.size_fraction};
  return {name:`generalization-${challengeName}-${seed}-frame-${frameIndex}`,width:protocol.width,height:protocol.height,
    texture:"random",transform,deformation,effects};
}

async function runSequence(seed,challengeName,strategy,protocol){
  const base=makeValidationPair({name:`generalization-${challengeName}-${seed}-base`,width:protocol.width,height:protocol.height,
    texture:"random",transform:{dx:0,dy:0}},seed);
  const key={sequenceId:`reference-generalization-${challengeName}-${seed}`,frameIndex:0,revision:"generalization-seed"};
  const seedFrame={...base.input.seed,key};
  let seedImage=base.input.previous.rgba;
  if(protocol.challenges[challengeName].kind==="anchor_image_from_independent_texture_seed"){
    const offset=protocol.challenges[challengeName].texture_seed_offset;
    seedImage=makeValidationPair({name:`generalization-mismatched-anchor-${seed}`,width:protocol.width,height:protocol.height,
      texture:"random",transform:{dx:0,dy:0}},seed+offset).input.previous.rgba;
  }
  const seedPixels={key,width:protocol.width,height:protocol.height,rgba:seedImage,expectedRgbaSha256:hashRgba(seedImage)};
  let previousPixels=seedPixels,previousDraft=seedFrame,anchorPixels=seedPixels,anchorFrame=seedFrame,anchorIndex=0;
  const tracker=await createStepTracker("m2",CONFIG),normalizer=eyeCornerMidpointNormalizer(base.expected);
  const lostIds=new Set(),perFrame=[],runtime=[],slots=[];let firstLoss=0,carriedLoss=0,fallbackTotal=0,switches=0;
  const filtered=(frame)=>({...frame,faces:frame.faces.map(face=>({...face,points:face.points.map(point=>lostIds.has(`${face.faceId}:${point.semanticId}`)
    ? {...point,position:null,visibility:"unknown",state:"lost"}:point)}))});
  for(let frameIndex=1;frameIndex<protocol.frame_count;frameIndex++){
    const fixture=makeValidationPair(scenarioAt(protocol,challengeName,seed,frameIndex),seed);
    const nextPixels={key:{sequenceId:key.sequenceId,frameIndex,revision:`generalization-${frameIndex}`},sourceFrameIndex:frameIndex,
      imageId:`${key.sequenceId}:${frameIndex}`,width:protocol.width,height:protocol.height,rgba:fixture.input.next.rgba,
      expectedRgbaSha256:hashRgba(fixture.input.next.rgba)};
    const reference=strategy==="consecutive-M2"?filtered(previousDraft):filtered(anchorFrame);
    const referencePixels=strategy==="consecutive-M2"?previousPixels:anchorPixels;
    const started=performance.now();
    const run=await trackReferencePairForResearch({previous:referencePixels,next:nextPixels,seed:reference},new AbortController().signal,"m2",CONFIG);
    if(run.result.status!=="available")throw new Error(`${seed}/${challengeName}/${strategy}/${frameIndex}: ${run.result.reason}`);
    let tracked=run.result.frame,fallbackCandidateIds=new Set();
    if(strategy.startsWith("adaptive-v2")){
      const hasCurrentLoss=tracked.faces.some(face=>face.points.some(point=>!point.position&&!lostIds.has(`${face.faceId}:${point.semanticId}`)));
      if(hasCurrentLoss){
        const fallback=await trackReferencePairForResearch({previous:previousPixels,next:nextPixels,seed:filtered(previousDraft)},new AbortController().signal,"m2",CONFIG);
        if(fallback.result.status!=="available")throw new Error(`${seed}/${challengeName}/fallback/${frameIndex}: ${fallback.result.reason}`);
        const merged=mergeSameStepFallback(tracked,fallback.result.frame,lostIds);tracked=merged.frame;
        fallbackCandidateIds=new Set(tracked.faces.flatMap(face=>face.points.filter(point=>!run.result.frame.faces[0].points.find(old=>old.semanticId===point.semanticId)?.position&&point.position)
          .map(point=>`${face.faceId}:${point.semanticId}`)));
      }
    }
    const newlyLost=new Set();
    tracked={...tracked,faces:tracked.faces.map(face=>({...face,points:face.points.map(point=>{
      const id=`${face.faceId}:${point.semanticId}`;
      if(lostIds.has(id)||!point.position||point.position.x<0||point.position.x>=protocol.width||point.position.y<0||point.position.y>=protocol.height){
        if(!lostIds.has(id)){lostIds.add(id);newlyLost.add(id);}return {...point,position:null,visibility:"unknown",state:"lost"};
      }
      return point;
    })}))};
    const truth=fixture.expected,eligible=fixture.eligible;
    const predictions=tracked.faces[0].points.map(point=>({semantic_id:point.semanticId,state:point.position?"proposed":"lost",x:point.position?.x??null,y:point.position?.y??null}));
    const score=scoreSyntheticFrame({sequenceId:key.sequenceId,frameIndex,eligibleIds:eligible,groundTruth:truth,
      predictions,normalizer,thresholdPx:5});
    const errorsById={};for(const p of predictions){if(p.state!=="proposed")continue;const actual=truth.find(row=>row.semanticId===p.semantic_id)?.position;
      if(actual&&eligible.includes(p.semantic_id))errorsById[p.semantic_id]=Math.hypot(p.x-actual.x,p.y-actual.y);}
    const age=strategy==="consecutive-M2"?1:frameIndex-anchorIndex;
    const carried=predictions.filter(point=>point.state==="lost").length-newlyLost.size;
    const fallbackThisStep=predictions.filter(point=>fallbackCandidateIds.has(`synthetic-driver:${point.semantic_id}`)&&point.state==="proposed").length;
    const elapsed=performance.now()-started;runtime.push(elapsed);firstLoss+=newlyLost.size;carriedLoss+=carried;fallbackTotal+=fallbackThisStep;
    perFrame.push({frame_index:frameIndex,coverage:score.coverage,nme_micro:score.nmeMicro,pck_at_5:score.pck,gross_errors_over_5px:score.errors.filter(value=>value>5).length,
      eligible:eligible.length,proposed:predictions.filter(point=>point.state==="proposed").length,first_loss:newlyLost.size,carried_loss:carried,
      anchor_age:age,fallback_points:fallbackThisStep,errors_by_id:errorsById,runtime_ms:elapsed});
    slots.push({frame_index:frameIndex,errors_by_id:errorsById});
    if(strategy.startsWith("adaptive-v2")&&frameIndex-anchorIndex>=8){anchorFrame=tracked;anchorPixels=nextPixels;anchorIndex=frameIndex;switches++;}
    previousDraft=tracked;previousPixels=nextPixels;
    if(strategy==="consecutive-M2"){anchorFrame=tracked;anchorPixels=nextPixels;anchorIndex=frameIndex;}
  }
  const eligibleSlots=perFrame.reduce((sum,row)=>sum+row.eligible,0),proposedSlots=perFrame.reduce((sum,row)=>sum+row.proposed,0);
  const errors=slots.flatMap(frame=>Object.values(frame.errors_by_id));
  return {seed,challenge:challengeName,strategy,algorithm_id:strategy==="consecutive-M2"?tracker.algorithm:"lucas-kanade-reference-research-v1",
    config_hash:tracker.configHash,effective_config:CONFIG,frame_count:protocol.frame_count,eligible_slots:eligibleSlots,proposed_slots:proposedSlots,
    coverage:eligibleSlots?proposedSlots/eligibleSlots:null,common_slot_error_px:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null,
    nme_micro:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length/normalizer:null,
    pck_at_5:eligibleSlots?perFrame.reduce((sum,row)=>sum+row.pck_at_5*row.eligible,0)/eligibleSlots:null,
    gross_errors_over_5px:perFrame.reduce((sum,row)=>sum+row.gross_errors_over_5px,0),first_loss:firstLoss,carried_loss:carriedLoss,
    anchor_switches:switches,maximum_anchor_age:Math.max(...perFrame.map(row=>row.anchor_age)),fallback_points:fallbackTotal,
    runtime_median_ms:median(runtime),runtime_p95_ms:percentile(runtime,.95),per_frame:perFrame};
}

function compare(results,protocol,seeds){
  const pairs=[];
  for(const seed of seeds)for(const challenge of Object.keys(protocol.challenges)){
    const baseline=results.find(row=>row.seed===seed&&row.challenge===challenge&&row.strategy==="consecutive-M2");
    const candidate=results.find(row=>row.seed===seed&&row.challenge===challenge&&row.strategy.startsWith("adaptive-v2"));
    const perOffset=protocol.offsets.map(offset=>{
      const a=baseline.per_frame.find(row=>row.frame_index===offset),b=candidate.per_frame.find(row=>row.frame_index===offset);
      const common=Object.keys(a.errors_by_id).filter(id=>Object.hasOwn(b.errors_by_id,id));
      const mean=(frame)=>common.length?common.reduce((sum,id)=>sum+frame.errors_by_id[id],0)/common.length:null;
      return {offset,common_ids:common.length,consecutive_error_px:mean(a),adaptive_error_px:mean(b),consecutive_nme:mean(a)===null?null:mean(a)/candidate.per_frame[0].nme_normalizer,
        adaptive_coverage:b.coverage,adaptive_anchor_age:b.anchor_age,adaptive_fallback_points:b.fallback_points};
    });
    let sumA=0,sumB=0,n=0;
    for(let i=0;i<baseline.per_frame.length;i++){const a=baseline.per_frame[i].errors_by_id,b=candidate.per_frame[i].errors_by_id;
      for(const id of Object.keys(a))if(Object.hasOwn(b,id)){sumA+=a[id];sumB+=b[id];n++;}}
    const baseNme=n?sumA/n/candidate.normalizer_px:null,candNme=n?sumB/n/candidate.normalizer_px:null;
    pairs.push({seed,challenge,coverage_delta:candidate.coverage-baseline.coverage,consecutive_coverage:baseline.coverage,adaptive_coverage:candidate.coverage,
      common_support_slots:n,consecutive_common_support_nme:baseNme,adaptive_common_support_nme:candNme,nme_relative_change:baseNme?candNme/baseNme-1:null,
      consecutive_gross_errors:baseline.gross_errors_over_5px,adaptive_gross_errors:candidate.gross_errors_over_5px,
      runtime_ratio:candidate.runtime_median_ms/baseline.runtime_median_ms,adaptive_runtime_median_ms:candidate.runtime_median_ms,
      adaptive_runtime_p95_ms:candidate.runtime_p95_ms,adaptive_first_loss:candidate.first_loss,adaptive_carried_loss:candidate.carried_loss,
      adaptive_max_anchor_age:candidate.maximum_anchor_age,adaptive_fallback_points:candidate.fallback_points,offsets:perOffset});
  }
  return pairs;
}

export async function executeGeneralization(outputPath,split="dev"){
  const output=resolve(outputPath),rel=relative(root,output);
  if(rel===""||(!isAbsolute(rel)&&rel!==".."&&!rel.startsWith(`..${sep}`)))throw new Error("Output must be outside the repository");
  if(!["dev","test"].includes(split))throw new Error("Split must be dev or test");
  const protocolBytes=await readFile(protocolPath),protocol=JSON.parse(protocolBytes.toString("utf8"));
  const seeds=split==="dev"?protocol.dev_seeds:protocol.untouched_test_seeds;
  const normalizerFixture=makeValidationPair({name:"reference-generalization-normalizer",width:protocol.width,height:protocol.height,
    texture:"random",transform:{dx:0,dy:0}},seeds[0]);
  const results=[];
  for(const seed of seeds)for(const challenge of Object.keys(protocol.challenges))for(const strategy of protocol.strategies)
    results.push(await runSequence(seed,challenge,strategy,protocol));
  const normalizer=eyeCornerMidpointNormalizer(normalizerFixture.expected);
  for(const row of results){row.normalizer_px=normalizer;for(const frame of row.per_frame)frame.nme_normalizer=normalizer;}
  const paired=compare(results,protocol,seeds),g=protocol.selection_gates;
  const gate=paired.every(row=>row.coverage_delta>=-g.coverage_drop_max_absolute&&row.nme_relative_change<=-g.common_support_nme_relative_improvement_minimum&&
    row.adaptive_gross_errors<=row.consecutive_gross_errors&&row.runtime_ratio<=g.runtime_median_ratio_maximum&&row.adaptive_max_anchor_age<=8);
  const result={schema:"vf046-reference-v2-generalization-v1",experiment_id:protocol.experiment_id,evidence_class:protocol.evidence_class,
    source_sha:execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),candidate_algorithm_source_sha:"f4654e363dd175964f88b8cb6901f477b4ddfe66",
    protocol_sha256:hash(protocolBytes),node:process.version,split,seeds,dev_seeds:split==="dev"?seeds:undefined,test_seeds:split==="test"?seeds:undefined,
    frame_count:protocol.frame_count,offsets:protocol.offsets,effective_config:CONFIG,normalizer_px:normalizer,results,paired,candidate_gate_passed:gate,
    heldout_opened:split==="test",notes:["Research-only synthetic robustness assessment.","Ground truth used only after tracking for scoring.","No thresholds or defaults changed."]};
  const bytes=Buffer.from(`${JSON.stringify(result,null,2)}\n`);await mkdir(output,{recursive:true});
  await writeFile(join(output,"reference-v2-generalization-results.json"),bytes,{flag:"wx"});
  await writeFile(join(output,"checksums.sha256"),`${hash(bytes)}  reference-v2-generalization-results.json\n`,{flag:"wx"});
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [outputPath,split="dev"]=process.argv.slice(2);if(!outputPath)throw new Error("Usage: node research/tracking/run-reference-v2-generalization.mjs <private-output-directory> [dev|test]");
  executeGeneralization(outputPath,split).then(result=>console.log(JSON.stringify({source_sha:result.source_sha,split:result.split,seeds:result.seeds,
    candidate_gate_passed:result.candidate_gate_passed,pairs:result.paired.map(({seed,challenge,coverage_delta,nme_relative_change,runtime_ratio})=>({seed,challenge,coverage_delta,nme_relative_change,runtime_ratio})),output:resolve(outputPath)})))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
