#!/usr/bin/env node
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,isAbsolute,join,relative,resolve,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {createStepTracker,trackReferencePairForResearch,trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/index.js";
import {eyeCornerMidpointNormalizer,scoreSyntheticFrame} from "./p3-synthetic-metrics.mjs";
import {hashRgba} from "./multiframe-runner.mjs";
import {displacementAt,mergeSameStepFallback} from "./run-reference-strategy-v2.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";
import {selectReferencePolicy} from "./reference-v3-policy.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../.."),protocolPath=join(dirname(fileURLToPath(import.meta.url)),"QALT_REFERENCE_V3_PROTOCOL.json");
const CONFIG=Object.freeze({windowSize:21,maxLevel:3,maxIterations:30,epsilon:0.01,minEigenvalue:1e-5,fbThreshold:2,
  coarseSearchEnabled:true,coarseSearchRadius:4,coarseSearchMinMargin:1e-5,pyramidReuseEnabled:false});
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const median=values=>{if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;};
const percentile=(values,p)=>{if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.min(sorted.length-1,Math.ceil(p*sorted.length)-1)];};
const pointId=(faceId,semanticId)=>`${faceId}:${semanticId}`;

function challengeFrame(protocol,challengeName,seed,frameIndex){
  const challenge=protocol.challenges[challengeName],motion=displacementAt(frameIndex),transform={dx:motion.x,dy:motion.y};
  let deformation,effects={};
  if(challenge.kind==="cumulative_in_plane_rotation")transform.angle=frameIndex*challenge.radians_per_frame;
  if(challenge.kind==="localized_gaussian_deformation")deformation={center:challenge.center_fraction,sigma:challenge.sigma_px,
    amplitude:challenge.amplitude_xy_at_last_frame_px.map(value=>value*frameIndex/(protocol.frame_count-1))};
  if(challenge.kind==="persistent_black_occlusion")effects.occlusion={center:challenge.center_fraction,size:challenge.size_fraction};
  return makeValidationPair({name:`ref-v3-${challengeName}-${seed}-${frameIndex}`,width:protocol.width,height:protocol.height,
    texture:"random",transform,deformation,effects},seed);
}

function buildSequence(seed,challengeName,protocol){
  const {width,height,frame_count:count}=protocol;
  const base=makeValidationPair({name:`ref-v3-base-${challengeName}-${seed}`,width,height,texture:"random",transform:{dx:0,dy:0}},seed);
  const sequenceId=`reference-v3-${challengeName}-${seed}`;
  const seedFrame={...base.input.seed,key:{sequenceId,frameIndex:0,revision:"ref-v3-seed"}};
  let seedRgba=base.input.previous.rgba;
  if(protocol.challenges[challengeName].kind==="anchor_texture_mismatch"){
    seedRgba=makeValidationPair({name:`ref-v3-mismatched-anchor-${seed}`,width,height,texture:"random",transform:{dx:0,dy:0}},
      seed+protocol.challenges[challengeName].texture_seed_offset).input.previous.rgba;
  }
  const seedPixels={key:seedFrame.key,sourceFrameIndex:0,imageId:`${sequenceId}:0`,width,height,rgba:seedRgba,expectedRgbaSha256:hashRgba(seedRgba)};
  const frames=[];
  for(let frameIndex=1;frameIndex<count;frameIndex++){
    const fixture=challengeFrame(protocol,challengeName,seed,frameIndex);
    const key={sequenceId,frameIndex,revision:`ref-v3-frame-${frameIndex}`};
    const pixels={key,sourceFrameIndex:frameIndex,imageId:`${sequenceId}:${frameIndex}`,width,height,rgba:fixture.input.next.rgba,
      expectedRgbaSha256:hashRgba(fixture.input.next.rgba)};
    frames.push({frameIndex,pixels,fixture,expected:fixture.expected,eligible:fixture.eligible});
  }
  return {seed,challengeName,width,height,sequenceId,seedFrame,seedPixels,frames,normalizer:eyeCornerMidpointNormalizer(base.expected)};
}

function frameWithLost(frame,lostIds){
  return {...frame,faces:frame.faces.map(face=>({...face,points:face.points.map(point=>lostIds.has(pointId(face.faceId,point.semanticId))
    ? {...point,position:null,visibility:"unknown",state:"lost"}:point)}))};
}

async function trackReference(referencePixels,referenceFrame,targetPixels){
  return trackReferencePairForResearch({previous:referencePixels,next:targetPixels,seed:referenceFrame},new AbortController().signal,"m2",CONFIG);
}

async function runStrategy(sequence,strategy,protocol){
  const {seed,challengeName,seedFrame,seedPixels,frames,normalizer,sequenceId,width,height}=sequence;
  const tracker=await createStepTracker("m2",CONFIG),lostIds=new Set(),runtime=[],perFrame=[],errorsByOffset={},
    lastSelectedById=new Map(),history=[{frameIndex:0,draft:seedFrame,pixels:seedPixels}],idList=seedFrame.faces[0].points.map(point=>point.semanticId);
  let previousFrame=seedFrame,previousPixels=seedPixels,anchorFrame=seedFrame,anchorPixels=seedPixels,anchorIndex=0;
  let firstLoss=0,carriedLoss=0,fallbackCount=0,switchCount=0,selectionMsTotal=0;
  for(const row of frames){
    const {frameIndex,pixels:targetPixels,fixture,expected,eligible}=row;
    const started=performance.now();let primary,trackedFrame,fallbackPoints=0,anchorAges=[],selectedRefs=[];
    if(strategy==="consecutive-M2"){
      primary=await trackReference(previousPixels,frameWithLost(previousFrame,lostIds),targetPixels);trackedFrame=primary.result.frame;
    }else if(strategy==="frozen-adaptive-V2-age-8"){
      primary=await trackReference(anchorPixels,frameWithLost(anchorFrame,lostIds),targetPixels);trackedFrame=primary.result.frame;
      const hasMissing=trackedFrame.faces.some(face=>face.points.some(point=>!point.position&&!lostIds.has(pointId(face.faceId,point.semanticId))));
      if(hasMissing){
        const fallback=await trackReference(previousPixels,frameWithLost(previousFrame,lostIds),targetPixels);
        const merged=mergeSameStepFallback(trackedFrame,fallback.result.frame,lostIds);trackedFrame=merged.frame;fallbackPoints=merged.count;
      }
      anchorAges.push(frameIndex-anchorIndex);
    }else{
      const selectionStarted=performance.now();
      const faceId=seedFrame.faces[0].faceId;
      const activeIds=seedFrame.faces[0].points.filter(point=>!lostIds.has(pointId(faceId,point.semanticId))&&point.position)
        .map(point=>pointId(faceId,point.semanticId));
      const selection=selectReferencePolicy(history,frameIndex,previousFrame,targetPixels,activeIds,{maxAge:protocol.maximum_reference_age,
        maxCandidates:protocol.maximum_reference_candidates_per_step,windowSize:CONFIG.windowSize});
      selectionMsTotal+=performance.now()-selectionStarted;
      const groupIds=new Map();
      for(const id of activeIds){const selected=selection.selectedById.get(id);if(!selected)continue;
        const group=groupIds.get(selected.record.frameIndex)??new Set();group.add(Number(id.split(":")[1]));groupIds.set(selected.record.frameIndex,group);
        selectedRefs.push({semantic_id:Number(id.split(":")[1]),reference_frame:selected.record.frameIndex,age:selected.age,
          correlation:selected.evidence.correlation,gradient_energy:selected.evidence.gradientEnergy,score:selected.evidence.score});
        const old=lastSelectedById.get(id);if(old!==undefined&&old!==selected.record.frameIndex)switchCount++;
        lastSelectedById.set(id,selected.record.frameIndex);anchorAges.push(selected.age);
      }
      const predictions=new Map();
      for(const [referenceIndex,selectedSemanticIds] of groupIds){
        const referenceRecord=history.find(record=>record.frameIndex===referenceIndex);
        if(!referenceRecord)throw new Error(`V3 selected missing reference frame ${referenceIndex}`);
        const sparse={...referenceRecord.draft,faces:referenceRecord.draft.faces.map(face=>({...face,points:face.points.map(point=>
          selectedSemanticIds.has(point.semanticId)||lostIds.has(pointId(face.faceId,point.semanticId))?point:
            {...point,position:null,visibility:"unknown",state:"lost"})}))};
        const run=await trackReference(referenceRecord.pixels,sparse,targetPixels);
        if(run.result.status!=="available")throw new Error(`V3 selected-reference track unavailable at frame ${frameIndex}: ${run.result.reason}`);
        for(const face of run.result.frame.faces)for(const point of face.points)if(selectedSemanticIds.has(point.semanticId))
          predictions.set(pointId(face.faceId,point.semanticId),point);
      }
      const missing=activeIds.filter(id=>!predictions.get(id)?.position);
      if(missing.length){
        const fallback=await trackReference(previousPixels,frameWithLost(previousFrame,lostIds),targetPixels);
        if(fallback.result.status!=="available")throw new Error(`V3 consecutive fallback unavailable at ${frameIndex}: ${fallback.result.reason}`);
        for(const face of fallback.result.frame.faces)for(const point of face.points){const id=pointId(face.faceId,point.semanticId);
          if(missing.includes(id)&&!lostIds.has(id)&&point.position){predictions.set(id,{...point,state:"proposed"});fallbackPoints++;}}
      }
      trackedFrame={...previousFrame,key:targetPixels.key,algorithm:"lucas-kanade-reference-v3-research",faces:previousFrame.faces.map(face=>({...face,
        points:face.points.map(point=>lostIds.has(pointId(face.faceId,point.semanticId))?{...point,position:null,visibility:"unknown",state:"lost"}:
          predictions.get(pointId(face.faceId,point.semanticId))??{...point,position:null,visibility:"unknown",state:"lost"})}))};
      selectedRefs=selectedRefs.sort((a,b)=>a.semantic_id-b.semantic_id);
    }
    if(!trackedFrame)throw new Error(`No output frame at ${frameIndex}`);
    const newlyLost=new Set();
    trackedFrame={...trackedFrame,key:targetPixels.key,faces:trackedFrame.faces.map(face=>({...face,points:face.points.map(point=>{
      const id=pointId(face.faceId,point.semanticId);
      if(lostIds.has(id)||!point.position||!Number.isFinite(point.position.x)||!Number.isFinite(point.position.y)||
         point.position.x<0||point.position.x>=width||point.position.y<0||point.position.y>=height){
        if(!lostIds.has(id)){lostIds.add(id);newlyLost.add(id);}return {...point,position:null,visibility:"unknown",state:"lost"};
      }
      return point;
    })}))};
    const predictions=trackedFrame.faces[0].points.map(point=>({semantic_id:point.semanticId,state:point.position?"proposed":"lost",
      x:point.position?.x??null,y:point.position?.y??null}));
    const score=scoreSyntheticFrame({sequenceId,frameIndex,eligibleIds:eligible,groundTruth:expected,predictions,normalizer,thresholdPx:5});
    const frameErrors={};for(const prediction of predictions){if(prediction.state!=="proposed"||!eligible.includes(prediction.semantic_id))continue;
      const truth=expected.find(point=>point.semanticId===prediction.semantic_id)?.position;if(truth)frameErrors[prediction.semantic_id]={
        error_px:Math.hypot(prediction.x-truth.x,prediction.y-truth.y),nme:Math.hypot(prediction.x-truth.x,prediction.y-truth.y)/normalizer};}
    errorsByOffset[frameIndex]=frameErrors;
    const currentLoss=predictions.filter(point=>point.state==="lost").length,newlyLostCount=newlyLost.size;
    const carried=Math.max(0,currentLoss-newlyLostCount),elapsed=performance.now()-started;
    firstLoss+=newlyLostCount;carriedLoss+=carried;fallbackCount+=fallbackPoints;runtime.push(elapsed);
    perFrame.push({frame_index:frameIndex,eligible:eligible.length,proposed:predictions.filter(point=>point.state==="proposed").length,
      coverage:score.coverage,nme_micro:score.nmeMicro,pck_at_5:score.pck,gross_errors_over_5px:score.errors.filter(error=>error>5).length,
      first_loss:newlyLostCount,carried_loss:carried,anchor_age_p50:median(anchorAges),anchor_age_p95:percentile(anchorAges,0.95),
      fallback_points:fallbackPoints,selection_ms:strategy==="per-landmark-quality-reference-V3"?selectionMsTotal:0,
      selected_references:selectedRefs,runtime_ms:elapsed,errors_by_id:frameErrors});
    previousFrame=trackedFrame;previousPixels=targetPixels;
    history.push({frameIndex,draft:trackedFrame,pixels:targetPixels});
    while(history.length&&frameIndex-history[0].frameIndex>protocol.maximum_reference_age)history.shift();
    if(strategy==="frozen-adaptive-V2-age-8"&&frameIndex-anchorIndex>=8){anchorFrame=trackedFrame;anchorPixels=targetPixels;anchorIndex=frameIndex;switchCount++;}
  }
  const eligibleSlots=perFrame.reduce((sum,row)=>sum+row.eligible,0),proposedSlots=perFrame.reduce((sum,row)=>sum+row.proposed,0);
  const allErrors=Object.values(errorsByOffset).flatMap(frame=>Object.values(frame).map(item=>item.error_px));
  const offsets=[1,10,30,60,90,119].filter(index=>errorsByOffset[index]);
  const drift=Object.fromEntries(offsets.map(index=>{const values=Object.values(errorsByOffset[index]).map(item=>item.error_px);return [index,values.length?values.reduce((a,b)=>a+b,0)/values.length:null];}));
  return {seed,challenge:challengeName,strategy,algorithm_id:strategy==="per-landmark-quality-reference-V3"?"lucas-kanade-reference-v3-research":tracker.algorithm,
    config_hash:tracker.configHash,effective_config:CONFIG,frame_count:protocol.frame_count,eligible_slots:eligibleSlots,proposed_slots:proposedSlots,
    coverage:eligibleSlots?proposedSlots/eligibleSlots:null,mean_pixel_error_px:allErrors.length?allErrors.reduce((a,b)=>a+b,0)/allErrors.length:null,
    median_pixel_error_px:percentile(allErrors,0.5),p95_pixel_error_px:percentile(allErrors,0.95),
    common_slot_nme:allErrors.length?allErrors.reduce((sum,error)=>sum+error/normalizer,0)/allErrors.length:null,
    pck_at_5:eligibleSlots?perFrame.reduce((sum,row)=>sum+row.pck_at_5*row.eligible,0)/eligibleSlots:null,
    gross_errors_over_5px:perFrame.reduce((sum,row)=>sum+row.gross_errors_over_5px,0),first_loss:firstLoss,carried_loss:carriedLoss,
    reference_switches:switchCount,fallback_points:fallbackCount,selection_ms_total:selectionMsTotal,
    runtime_median_ms:median(runtime),runtime_p95_ms:percentile(runtime,0.95),drift_by_offset_px:drift,per_frame:perFrame};
}

function compare(results,protocol,seeds){
  const rows=[];
  for(const seed of seeds)for(const challenge of Object.keys(protocol.challenges)){
    const get=strategy=>results.find(row=>row.seed===seed&&row.challenge===challenge&&row.strategy===strategy);
    const baseline=get("consecutive-M2"),v2=get("frozen-adaptive-V2-age-8"),candidate=get("per-landmark-quality-reference-V3");
    const baselineMap=new Map(baseline.per_frame.flatMap(frame=>Object.entries(frame.errors_by_id).map(([id,value])=>[`${frame.frame_index}:${id}`,value])));
    const candidateMap=new Map(candidate.per_frame.flatMap(frame=>Object.entries(frame.errors_by_id).map(([id,value])=>[`${frame.frame_index}:${id}`,value])));
    const common=[...baselineMap.keys()].filter(key=>candidateMap.has(key));
    const baseNme=common.length?common.reduce((sum,key)=>sum+baselineMap.get(key).nme,0)/common.length:null;
    const candidateNme=common.length?common.reduce((sum,key)=>sum+candidateMap.get(key).nme,0)/common.length:null;
    const improvement=baseNme>0?1-candidateNme/baseNme:null;
    const runtimeRatio=candidate.runtime_median_ms/baseline.runtime_median_ms;
    const p95Ratio=candidate.runtime_p95_ms/baseline.runtime_p95_ms;
    const failures=[],g=protocol.selection_gates;
    if(candidate.coverage-baseline.coverage < -g.coverage_drop_max_absolute)failures.push("coverage");
    if(improvement===null||improvement<g.common_support_nme_relative_improvement_minimum_per_challenge)failures.push("common-support-nme");
    if(candidate.gross_errors_over_5px>baseline.gross_errors_over_5px)failures.push("gross-errors");
    if(candidate.first_loss>baseline.first_loss)failures.push("first-loss");
    if(runtimeRatio>g.runtime_median_and_p95_ratio_maximum||p95Ratio>g.runtime_median_and_p95_ratio_maximum)failures.push("runtime");
    if(candidate.per_frame.some(frame=>frame.anchor_age_p95>protocol.maximum_reference_age))failures.push("reference-age");
    rows.push({seed,challenge,baseline_coverage:baseline.coverage,v2_coverage:v2.coverage,v3_coverage:candidate.coverage,
      common_slots:common.length,common_support_nme_baseline:baseNme,common_support_nme_v3:candidateNme,
      common_support_nme_relative_improvement:improvement,baseline_gross:baseline.gross_errors_over_5px,v3_gross:candidate.gross_errors_over_5px,
      first_loss_baseline:baseline.first_loss,first_loss_v3:candidate.first_loss,v3_reference_switches:candidate.reference_switches,
      v3_fallback_points:candidate.fallback_points,runtime_ratio_p50:runtimeRatio,runtime_ratio_p95:p95Ratio,failures});
  }
  return rows;
}

export async function executeReferenceV3(outputPath,split="dev"){
  const output=resolve(outputPath),rel=relative(root,output);
  if(rel===""||(!isAbsolute(rel)&&rel!==".."&&!rel.startsWith(`..${sep}`)))throw new Error("Output must be outside the repository");
  const protocolBytes=await readFile(protocolPath),protocol=JSON.parse(protocolBytes.toString("utf8"));
  if(!["dev","test"].includes(split))throw new Error("Split must be dev or test");
  const seeds=split==="dev"?protocol.dev_seeds:protocol.reserved_test_seeds,results=[];
  for(const seed of seeds)for(const challenge of Object.keys(protocol.challenges)){
    const sequence=buildSequence(seed,challenge,protocol);
    for(const strategy of protocol.strategies)results.push(await runStrategy(sequence,strategy,protocol));
  }
  const normalizer=buildSequence(seeds[0],Object.keys(protocol.challenges)[0],protocol).normalizer;
  const comparisons=compare(results,protocol,seeds),candidateGatePassed=comparisons.every(row=>row.failures.length===0);
  const result={schema:"vf046-qalt-reference-v3-results-v1",experiment_id:protocol.experiment_id,evidence_class:protocol.evidence_class,
    source_sha:execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),protocol_sha256:hash(protocolBytes),node:process.version,
    split,seeds,frame_count:protocol.frame_count,effective_config:CONFIG,normalizer_px:normalizer,
    fixture_manifest_sha256:hash(Buffer.from(JSON.stringify(protocol.challenges))),strategies:protocol.strategies,comparisons,
    candidate_gate_passed:candidateGatePassed,heldout_opened:split==="test",results,
    notes:["Offline synthetic research only.","Reference selection used tracker-visible pixels and prior predictions only.","No held-out or real-data inputs were used in runtime selection."]};
  const bytes=Buffer.from(`${JSON.stringify(result,null,2)}\n`);await mkdir(output,{recursive:true});
  await writeFile(join(output,`qalt-reference-v3-${split}-results.json`),bytes,{flag:"wx"});
  await writeFile(join(output,"checksums.sha256"),`${hash(bytes)}  qalt-reference-v3-${split}-results.json\n`,{flag:"wx"});
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [outputPath,split="dev"]=process.argv.slice(2);if(!outputPath)throw new Error("Usage: node research/tracking/run-reference-v3.mjs <private-output-directory> [dev|test]");
  executeReferenceV3(outputPath,split).then(result=>console.log(JSON.stringify({source_sha:result.source_sha,split:result.split,seeds:result.seeds,
    candidate_gate_passed:result.candidate_gate_passed,comparisons:result.comparisons,output:resolve(outputPath)})))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
