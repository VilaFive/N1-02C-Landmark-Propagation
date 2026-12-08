#!/usr/bin/env node
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, isAbsolute, join, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {createStepTracker, trackReferencePairForResearch} from "../../dist/packages/qc-core/src/tracking/index.js";
import {eyeCornerMidpointNormalizer, scoreSyntheticFrame} from "./p3-synthetic-metrics.mjs";
import {hashRgba} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {transformTexture} from "./synthetic-fixtures.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const protocolPath = join(dirname(fileURLToPath(import.meta.url)), "REFERENCE_STRATEGY_V2_PROTOCOL.json");
const CONFIG = Object.freeze({windowSize:21,maxLevel:3,maxIterations:30,epsilon:0.01,minEigenvalue:1e-5,fbThreshold:2,
  coarseSearchEnabled:true,coarseSearchRadius:4,coarseSearchMinMargin:1e-5,pyramidReuseEnabled:false});
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const median = values => { if (!values.length) return null; const sorted=[...values].sort((a,b)=>a-b),m=Math.floor(sorted.length/2);return sorted.length%2?sorted[m]:(sorted[m-1]+sorted[m])/2; };
const percentile = (values,p) => { if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*p)-1)]; };

export function displacementAt(frameIndex) {
  let x=0;
  for(let step=1;step<=frameIndex;step++) x += step<=60 ? 0.35+0.012*(step-1) : -1.05;
  return {x,y:0};
}

export function pixelsAt(base,sequenceId,frameIndex,width,height) {
  const displacement=displacementAt(frameIndex),rgba=transformTexture(base,width,height,{dx:displacement.x,dy:displacement.y});
  return {key:{sequenceId,frameIndex,revision:`reference-v2-frame-${frameIndex}`},sourceFrameIndex:frameIndex,
    imageId:`${sequenceId}:${frameIndex}`,width,height,rgba,expectedRgbaSha256:hashRgba(rgba)};
}

function filteredReference(frame,lostIds) {
  if(!lostIds.size)return frame;
  return {...frame,faces:frame.faces.map(face=>({...face,points:face.points.map(point=>lostIds.has(`${face.faceId}:${point.semanticId}`)
    ? {...point,position:null,visibility:"unknown",state:"lost"}:point)}))};
}

export function mergeSameStepFallback(primary,fallback,lostIds) {
  const fallbackPoints=new Map(fallback.faces.flatMap(face=>face.points.map(point=>[`${face.faceId}:${point.semanticId}`,point])));
  let count=0;
  const frame={...primary,faces:primary.faces.map(face=>({...face,points:face.points.map(point=>{
    const key=`${face.faceId}:${point.semanticId}`,alternative=fallbackPoints.get(key);
    if(lostIds.has(key)||point.position||!alternative?.position)return point;
    count++;
    return {...alternative,state:"proposed"};
  })}))};
  return {frame,count};
}

async function runSequence(seed,strategy,protocol) {
  const {width,height,frame_count:frameCount}=protocol;
  const fixture=makeValidationPair({name:`reference-v2-${seed}`,width,height,texture:"random",transform:{dx:0,dy:0}},seed);
  const sequenceId=`synthetic-reference-v2-${seed}`;
  const seedFrame={...fixture.input.seed,key:{sequenceId,frameIndex:0,revision:"reference-v2-seed"}};
  const tracker=await createStepTracker("m2",CONFIG);
  const basePixels=fixture.input.previous.rgba,seedPixels={...pixelsAt(basePixels,sequenceId,0,width,height),key:seedFrame.key};
  let previousPixels=seedPixels,previousDraft=seedFrame,anchorPixels=seedPixels,anchorFrame=seedFrame,anchorIndex=0;
  const lostIds=new Set(),startById=new Map(seedFrame.faces[0].points.map(point=>[point.semanticId,point.position]));
  const normalizer=eyeCornerMidpointNormalizer(fixture.expected);
  if(!normalizer)throw new Error("Synthetic eye-corner normalizer is invalid");
  const slots=[],perFrame=[],runtime=[],referenceSelectionMs=[];
  let firstLosses=0,carriedLosses=0,fallbackCount=0,switches=0;
  for(let frameIndex=1;frameIndex<frameCount;frameIndex++){
    const nextPixels=pixelsAt(basePixels,sequenceId,frameIndex,width,height),stepStarted=performance.now();
    const selectionStarted=performance.now();
    const reference=strategy==="consecutive-M2"?filteredReference(previousDraft,lostIds):
      strategy==="fixed-seed-reference"?filteredReference(seedFrame,lostIds):filteredReference(anchorFrame,lostIds);
    const referencePixels=strategy==="consecutive-M2"?previousPixels:
      strategy==="fixed-seed-reference"?seedPixels:anchorPixels;
    referenceSelectionMs.push(performance.now()-selectionStarted);
    const run=await trackReferencePairForResearch({previous:referencePixels,next:nextPixels,seed:reference},new AbortController().signal,"m2",CONFIG);
    if(run.result.status!=="available")throw new Error(`${seed}/${strategy}/${frameIndex}: ${run.result.reason}`);
    let trackedFrame=run.result.frame,diagnostics=run.diagnostics,fallbackCandidateIds=new Set();
    if(strategy==="adaptive-v2-bounded-age-8-with-consecutive-fallback"){
      const hasCurrentLoss=trackedFrame.faces.some(face=>face.points.some(point=>!point.position&&!lostIds.has(`${face.faceId}:${point.semanticId}`)));
      if(hasCurrentLoss){
        const fallback=await trackReferencePairForResearch({previous:previousPixels,next:nextPixels,seed:filteredReference(previousDraft,lostIds)},
          new AbortController().signal,"m2",CONFIG);
        if(fallback.result.status!=="available")throw new Error(`${seed}/${strategy}/${frameIndex}: fallback ${fallback.result.reason}`);
        const merged=mergeSameStepFallback(trackedFrame,fallback.result.frame,lostIds);
        trackedFrame=merged.frame;
        fallbackCandidateIds=new Set(run.result.frame.faces.flatMap(face=>face.points.filter(point=>!point.position&&!lostIds.has(`${face.faceId}:${point.semanticId}`)&&
          fallback.result.frame.faces[0].points.find(other=>other.semanticId===point.semanticId)?.position)
          .map(point=>`${face.faceId}:${point.semanticId}`)));
        if(merged.count){
          const diag=new Map(fallback.diagnostics.map(item=>[`${item.faceId}:${item.semanticId}`,item]));
          const rescued=new Set(merged.frame.faces.flatMap(face=>face.points.filter(point=>point.position&&!run.result.frame.faces[0].points.find(old=>old.semanticId===point.semanticId)?.position)
            .map(point=>`${face.faceId}:${point.semanticId}`)));
          diagnostics=[...run.diagnostics.filter(item=>!rescued.has(`${item.faceId}:${item.semanticId}`)),...
            [...rescued].flatMap(key=>diag.has(key)?[diag.get(key)]:[])];
        }
      }
    }
    const newLosses=new Set(),normalized={...trackedFrame,faces:trackedFrame.faces.map(face=>({...face,points:face.points.map(point=>{
      const key=`${face.faceId}:${point.semanticId}`;
      if(lostIds.has(key))return {...point,position:null,visibility:"unknown",state:"lost"};
      if(point.position&&(point.position.x<0||point.position.x>=width||point.position.y<0||point.position.y>=height)){
        lostIds.add(key);newLosses.add(key);return {...point,position:null,visibility:"unknown",state:"lost"};
      }
      if(!point.position){lostIds.add(key);newLosses.add(key);return {...point,position:null,visibility:"unknown",state:"lost"};}
      return point;
    })}))};
    const fallbackThisStep=normalized.faces.flatMap(face=>face.points.filter(point=>fallbackCandidateIds.has(`${face.faceId}:${point.semanticId}`)&&point.position).map(point=>point.semanticId)).length;
    fallbackCount+=fallbackThisStep;
    const displacement=displacementAt(frameIndex),groundTruth=seedFrame.faces[0].points.map(point=>({semanticId:point.semanticId,
      position:point.position?{x:point.position.x+displacement.x,y:point.position.y+displacement.y}:null}));
    const predictions=normalized.faces[0].points.map(point=>({semantic_id:point.semanticId,state:point.position?"proposed":"lost",x:point.position?.x??null,y:point.position?.y??null}));
    const score=scoreSyntheticFrame({sequenceId,frameIndex,eligibleIds:groundTruth.filter(point=>point.position&&point.position.x>=0&&point.position.x<width&&point.position.y>=0&&point.position.y<height).map(point=>point.semanticId),
      groundTruth,predictions,normalizer,thresholdPx:5});
    const errorsById={};
    for(const point of predictions){
      if(point.state!=="proposed")continue;
      const truth=groundTruth.find(item=>item.semanticId===point.semantic_id)?.position;
      if(truth)errorsById[point.semantic_id]=Math.hypot(point.x-truth.x,point.y-truth.y);
    }
    const eligibleIds=new Set(groundTruth.filter(point=>point.position&&point.position.x>=0&&point.position.x<width&&point.position.y>=0&&point.position.y<height).map(point=>point.semanticId));
    const proposed=predictions.filter(point=>point.state==="proposed").length;
    const age=strategy==="consecutive-M2"?1:frameIndex-anchorIndex;
    const diagErrors=diagnostics.map(item=>item.fbError).filter(Number.isFinite);
    perFrame.push({frame_index:frameIndex,coverage:score.coverage,nme_micro:score.nmeMicro,pck_at_5:score.pck,gross_errors_over_5px:score.errors.filter(error=>error>5).length,
      eligible:eligibleIds.size,proposed,first_loss:[...newLosses].length,carried_loss:predictions.filter(point=>point.state==="lost").length-newLosses.size,
      median_fb_error_px:median(diagErrors),anchor_age:age,fallback_points:fallbackThisStep,
      errors_by_id:errorsById,runtime_ms:performance.now()-stepStarted});
    for(const key of newLosses){if(strategy.startsWith("adaptive-v2"))firstLosses++;else firstLosses++;}
    carriedLosses+=predictions.filter(point=>point.state==="lost").length-newLosses.size;
    slots.push(...Object.entries(errorsById).map(([id,error])=>({frame_index:frameIndex,semantic_id:Number(id),error_px:error})));
    runtime.push(perFrame.at(-1).runtime_ms);
    if(strategy.startsWith("adaptive-v2")&&frameIndex-anchorIndex>=8){anchorFrame=normalized;anchorPixels=nextPixels;anchorIndex=frameIndex;switches++;}
    previousDraft=normalized;previousPixels=nextPixels;
    if(strategy==="consecutive-M2"){anchorFrame=normalized;anchorPixels=nextPixels;anchorIndex=frameIndex;}
  }
  const proposedSlots=slots.length,eligibleSlots=perFrame.reduce((sum,row)=>sum+row.eligible,0);
  const gross=slots.filter(slot=>slot.error_px>5).length;
  const summary={seed,strategy,algorithm_id:strategy==="consecutive-M2"?tracker.algorithm:"lucas-kanade-reference-research-v1",
    config_hash:tracker.configHash,effective_config:CONFIG,frame_count:frameCount,eligible_slots:eligibleSlots,proposed_slots:proposedSlots,
    coverage:eligibleSlots?proposedSlots/eligibleSlots:null,common_slot_error_px:slots.length?slots.reduce((sum,row)=>sum+row.error_px,0)/slots.length:null,
    nme_micro:slots.length&&normalizer?slots.reduce((sum,row)=>sum+row.error_px,0)/slots.length/normalizer:null,
    pck_at_5:eligibleSlots?slots.filter(row=>row.error_px<=5).length/eligibleSlots:null,gross_errors_over_5px:gross,
    first_loss:firstLosses,carried_loss:carriedLosses,anchor_switches:switches,maximum_anchor_age:Math.max(...perFrame.map(row=>row.anchor_age)),
    fallback_points:fallbackCount,runtime_median_ms:median(runtime),runtime_p95_ms:percentile(runtime,.95),reference_selection_median_ms:median(referenceSelectionMs),
    per_frame:perFrame.map(({errors_by_id,...row})=>row),errors_by_frame:perFrame.map(row=>({frame_index:row.frame_index,errors_by_id:row.errors_by_id}))};
  return summary;
}

function pairResults(results,protocol){
  return protocol.dev_seeds.map(seed=>{
    const consecutive=results.find(row=>row.seed===seed&&row.strategy==="consecutive-M2");
    const fixed=results.find(row=>row.seed===seed&&row.strategy==="fixed-seed-reference");
    const adaptive=results.find(row=>row.seed===seed&&row.strategy.startsWith("adaptive-v2"));
    let commonBaseSum=0,commonCandidateSum=0,commonSlotCount=0;
    for(const frame of consecutive.errors_by_frame){
      const baseErrors=frame.errors_by_id,candidateErrors=adaptive.errors_by_frame.find(row=>row.frame_index===frame.frame_index)?.errors_by_id??{};
      for(const id of Object.keys(baseErrors))if(Object.hasOwn(candidateErrors,id)){commonBaseSum+=baseErrors[id];commonCandidateSum+=candidateErrors[id];commonSlotCount++;}
    }
    const commonSupportConsecutiveNme=commonSlotCount?commonBaseSum/commonSlotCount/protocol.normalizer_px:null;
    const commonSupportAdaptiveNme=commonSlotCount?commonCandidateSum/commonSlotCount/protocol.normalizer_px:null;
    const offsets=protocol.offsets.map(offset=>{
      const base=consecutive.errors_by_frame.find(row=>row.frame_index===offset)?.errors_by_id??{};
      const candidate=adaptive.errors_by_frame.find(row=>row.frame_index===offset)?.errors_by_id??{};
      const common=Object.keys(base).filter(id=>Object.hasOwn(candidate,id));
      const mean=map=>common.length?common.reduce((sum,id)=>sum+map[id],0)/common.length:null;
      const baseMean=mean(base),candidateMean=mean(candidate);
      return {offset,consecutive_coverage:consecutive.per_frame[offset-1]?.coverage,adaptive_coverage:adaptive.per_frame[offset-1]?.coverage,
        common_ids:common.length,consecutive_common_nme:baseMean===null?null:baseMean/protocol.normalizer_px,adaptive_common_nme:candidateMean===null?null:candidateMean/protocol.normalizer_px,
        consecutive_pck:consecutive.per_frame[offset-1]?.pck_at_5,adaptive_pck:adaptive.per_frame[offset-1]?.pck_at_5,
        adaptive_anchor_age:adaptive.per_frame[offset-1]?.anchor_age,adaptive_fallback_points:adaptive.per_frame[offset-1]?.fallback_points};
    });
    return {seed,consecutive_coverage:consecutive.coverage,adaptive_coverage:adaptive.coverage,coverage_delta:adaptive.coverage-consecutive.coverage,
      consecutive_nme:consecutive.nme_micro,adaptive_nme:adaptive.nme_micro,common_support_slots:commonSlotCount,
      consecutive_common_support_nme:commonSupportConsecutiveNme,adaptive_common_support_nme:commonSupportAdaptiveNme,
      nme_relative_change:commonSupportAdaptiveNme/commonSupportConsecutiveNme-1,
      consecutive_gross_errors:consecutive.gross_errors_over_5px,adaptive_gross_errors:adaptive.gross_errors_over_5px,
      adaptive_fallback_points:adaptive.fallback_points,adaptive_max_anchor_age:adaptive.maximum_anchor_age,
      runtime_ratio:adaptive.runtime_median_ms/consecutive.runtime_median_ms,fixed_coverage:fixed.coverage,offsets};
  });
}

export async function executeReferenceV2(outputPath,split="dev"){
  const output=resolve(outputPath),rel=relative(root,output);
  if(rel===""||(!isAbsolute(rel)&&rel!==".."&&!rel.startsWith(`..${sep}`)))throw new Error("Output must be outside the repository");
  const protocolBytes=await readFile(protocolPath),protocol=JSON.parse(protocolBytes.toString("utf8"));
  if(!["dev","test"].includes(split))throw new Error("Split must be dev or test");
  const seeds=split==="dev"?protocol.dev_seeds:protocol.untouched_test_seeds;
  if(!Array.isArray(seeds)||seeds.length!==2||seeds.some(seed=>!Number.isInteger(seed)))throw new Error(`Protocol ${split} seed list is invalid`);
  const fixture=makeValidationPair({name:"reference-v2-normalizer",width:protocol.width??256,height:protocol.height??192,texture:"random",transform:{dx:0,dy:0}},protocol.dev_seeds[0]);
  protocol.normalizer_px=eyeCornerMidpointNormalizer(fixture.expected);
  const results=[];
  for(const seed of seeds)for(const strategy of protocol.strategies)results.push(await runSequence(seed,strategy,protocol));
  const paired=pairResults(results,{...protocol,dev_seeds:seeds}),gate=protocol.selection_gates;
  const candidateEligible=paired.every(row=>row.coverage_delta>=-gate.coverage_drop_max_absolute&&row.nme_relative_change<=-gate.common_support_nme_relative_improvement_minimum&&
    row.adaptive_gross_errors<=row.consecutive_gross_errors&&row.runtime_ratio<=gate.runtime_median_ratio_maximum&&row.adaptive_max_anchor_age<=8);
  const result={schema:"vf046-reference-strategy-v2-results-v1",experiment_id:protocol.experiment_id,evidence_class:protocol.evidence_class,
    source_sha:execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),protocol_sha256:hash(protocolBytes),node:process.version,
    split,seeds,dev_seeds:split==="dev"?seeds:undefined,test_seeds:split==="test"?seeds:undefined,
    frame_count:protocol.frame_count,motion:protocol.motion,
    normalizer_px:protocol.normalizer_px,effective_config:CONFIG,results,paired,...(split==="dev"?{candidate_eligible_on_dev:candidateEligible}:{}),
    candidate_gate_passed:candidateEligible,heldout_opened:split==="test",
    notes:[split==="test"?"Locked synthetic test seeds evaluated once; no tuning or threshold changes.":"Development split only.",
      "Fallback occurs in the current step before a point is committed lost; previously lost IDs are never revived."]};
  await mkdir(output,{recursive:true});const bytes=Buffer.from(`${JSON.stringify(result,null,2)}\n`);
  await writeFile(join(output,"reference-strategy-v2-results.json"),bytes,{flag:"wx"});
  await writeFile(join(output,"checksums.sha256"),`${hash(bytes)}  reference-strategy-v2-results.json\n`,{flag:"wx"});
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [outputPath,split="dev"]=process.argv.slice(2);if(!outputPath)throw new Error("Usage: node research/tracking/run-reference-strategy-v2.mjs <private-output-directory> [dev|test]");
  executeReferenceV2(outputPath,split).then(result=>console.log(JSON.stringify({source_sha:result.source_sha,split:result.split,
    candidate_gate_passed:result.candidate_gate_passed,seeds:result.seeds,output:resolve(outputPath)}))).catch(error=>{console.error(error);process.exitCode=1;});
}
