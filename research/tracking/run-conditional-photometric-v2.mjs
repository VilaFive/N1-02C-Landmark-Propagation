#!/usr/bin/env node
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, isAbsolute, join, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {createStepTracker, trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/pairwise.js";
import {eyeCornerMidpointNormalizer} from "./p3-synthetic-metrics.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
const protocolPath=join(dirname(fileURLToPath(import.meta.url)),"QALT_PHOTOMETRIC_V2_PROTOCOL.json");
const MODES=Object.freeze({"legacy-m2":"none","always-on-affine-control":"affine-gain-bias","conditional-affine-v2":"conditional-affine-gain-bias-v2"});
const REPEATS=3;
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const percentile=(values,p)=>{const sorted=[...values].sort((a,b)=>a-b);return sorted.length?sorted[Math.min(sorted.length-1,Math.ceil(p*sorted.length)-1)]:null;};

function caseList(){
  return [
    {name:"brightness_offset",label:"positive_photometric",effects:{brightness:24}},
    {name:"exposure_gain",label:"positive_photometric",effects:{exposure:1.2}},
    {name:"contrast_change",label:"positive_photometric",effects:{contrast:1.15}},
    {name:"mixed_gain_bias",label:"positive_photometric",effects:{exposure:1.2,contrast:1.1,brightness:16}},
    {name:"gradual_illumination",label:"positive_photometric",effects:{brightness:24,gradient:0.08}},
    {name:"sudden_illumination",label:"positive_photometric",effects:{brightness:32}},
    {name:"clean",label:"negative_control",effects:{}},
    {name:"gaussian_noise_sigma_5",label:"negative_control",effects:{noiseSigma:5}},
    {name:"mild_blur_radius_2",label:"negative_control",effects:{gaussianBlurRadius:2}},
    {name:"partial_occlusion_20_percent",label:"negative_control",effects:{occlusion:{center:[0.5,0.5],size:[0.2,0.2]}}},
    {name:"motion_only_translation",label:"negative_control",effects:{},transform:{dx:3,dy:1}},
    {name:"low_texture",label:"negative_control",effects:{},texture:"low"},
    {name:"saturated_patch",label:"negative_control",effects:{brightness:110}},
    {name:"repetitive_texture",label:"negative_control",effects:{},texture:"checker"},
    {name:"boundary_patch",label:"negative_control",effects:{},boundary:true},
  ];
}

function makeCase(spec,seed,protocol){
  const fixture=makeValidationPair({name:`qalt-photo-${spec.name}`,width:protocol.width,height:protocol.height,
    transform:spec.transform??protocol.motion_px,effects:spec.effects,texture:spec.texture},seed);
  if(spec.boundary){
    const point=fixture.input.seed.faces[0].points[0];
    point.position={x:10,y:10};
    fixture.expected.find(item=>item.semanticId===point.semanticId).position={x:11,y:10.35};
  }
  return fixture;
}

function outputMetrics(run,fixture,normalizer){
  const eligible=new Set(fixture.eligible),truth=new Map(fixture.expected.map(item=>[item.semanticId,item.position]));
  const predictions=run.result.status==="available"?run.result.frame.faces[0].points:[];
  const rows=[];
  for(const point of predictions){
    if(!eligible.has(point.semanticId))continue;
    const expected=truth.get(point.semanticId);
    const error=point.position&&expected?Math.hypot(point.position.x-expected.x,point.position.y-expected.y):null;
    rows.push({semantic_id:point.semanticId,position:point.position,state:point.state,visibility:point.visibility,
      error_px:error,nme:error===null?null:error/normalizer});
  }
  const errors=rows.flatMap(row=>row.error_px===null?[]:[row.error_px]);
  const nmes=rows.flatMap(row=>row.nme===null?[]:[row.nme]);
  const proposed=errors.length;
  return {status:run.result.status,reason:run.result.status==="unavailable"?run.result.reason:null,
    eligible:fixture.eligible.length,proposed,coverage:fixture.eligible.length?proposed/fixture.eligible.length:null,
    mean_error_px:proposed?errors.reduce((a,b)=>a+b,0)/proposed:null,median_error_px:percentile(errors,0.5),p95_error_px:percentile(errors,0.95),
    common_nme:nmes.length?nmes.reduce((a,b)=>a+b,0)/nmes.length:null,pck_at_5:fixture.eligible.length?errors.filter(value=>value<=5).length/fixture.eligible.length:null,
    gross_errors_over_5px:errors.filter(value=>value>5).length,first_loss:rows.filter(row=>row.state==="lost").length,
    carried_loss:0,points:rows};
}

async function timedRun(input,mode,protocol){
  const options={...protocol.lk_config,photometricMode:mode};
  const runtime=[];
  let finalRun;
  await trackPairWithDiagnostics(input,new AbortController().signal,"m2",options);
  for(let repeat=0;repeat<REPEATS;repeat++){
    const started=performance.now();
    finalRun=await trackPairWithDiagnostics(input,new AbortController().signal,"m2",options);
    runtime.push(performance.now()-started);
  }
  return {run:finalRun,runtime_ms:{p50:percentile(runtime,0.5),p95:percentile(runtime,0.95),samples:runtime}};
}

function addCommonSupportMetrics(methods){
  const baseline=methods["legacy-m2"].metrics.points;
  const baselineErrors=new Map(baseline.flatMap(point=>point.error_px===null?[]:[[point.semantic_id,point]]));
  for(const name of ["always-on-affine-control","conditional-affine-v2"]){
    const candidate=methods[name].metrics.points;
    const common=candidate.filter(point=>point.error_px!==null&&baselineErrors.has(point.semantic_id));
    const baselineCommon=common.map(point=>baselineErrors.get(point.semantic_id));
    const mean=rows=>rows.length?rows.reduce((sum,row)=>sum+row.error_px,0)/rows.length:null;
    const nmeMean=rows=>rows.length?rows.reduce((sum,row)=>sum+row.nme,0)/rows.length:null;
    methods[name].metrics.common_support={count:common.length,baseline_mean_error_px:mean(baselineCommon),candidate_mean_error_px:mean(common),
      baseline_nme:nmeMean(baselineCommon),candidate_nme:nmeMean(common),
      candidate_pixel_median_px:percentile(common.map(row=>row.error_px),0.5),candidate_pixel_p95_px:percentile(common.map(row=>row.error_px),0.95)};
  }
}

function deriveGates(seedCases,protocol){
  const gates=protocol.selection_gates;
  const failures=[];
  for(const row of seedCases){
    const baseline=row.methods["legacy-m2"],always=row.methods["always-on-affine-control"],candidate=row.methods["conditional-affine-v2"];
    const diagnostics=candidate.diagnostics;
    const activationCount=diagnostics.filter(item=>item.photometricDecision?.activated).length;
    const activeEligible=diagnostics.filter(item=>item.photometricDecision?.activated&&row.fixture_eligible_ids.includes(item.semanticId)).length;
    const positive=row.label==="positive_photometric";
    const falseActivationRate=positive?null:activationCount/Math.max(1,row.fixture_active_ids.length);
    const missedActivationRate=positive?1-activeEligible/Math.max(1,row.fixture_eligible_ids.length):null;
    const inactiveIds=new Set(diagnostics.filter(item=>item.photometricDecision?.activated===false).map(item=>item.semanticId));
    const baselineById=new Map(baseline.metrics.points.map(point=>[point.semantic_id,point]));
    const candidateById=new Map(candidate.metrics.points.map(point=>[point.semantic_id,point]));
    const inactiveParity=[...inactiveIds].every(id=>JSON.stringify(baselineById.get(id))===JSON.stringify(candidateById.get(id)));
    if(!inactiveParity)failures.push(`${row.seed}/${row.name}:inactive-parity`);
    row.gates={activation_count:activationCount,false_activation_rate:falseActivationRate,missed_activation_rate:missedActivationRate,
      inactive_exact_point_parity:inactiveParity,always_on_control_metrics:always.metrics};
    if(positive){
      const common=candidate.metrics.common_support;
      const improvement=common?.baseline_mean_error_px>0&&common.candidate_mean_error_px!==null
        ? 1-common.candidate_mean_error_px/common.baseline_mean_error_px:null;
      row.gates.mean_error_relative_improvement=improvement;
      if(improvement===null||improvement<gates.illumination_mean_error_relative_improvement_minimum_per_family)failures.push(`${row.seed}/${row.name}:illumination-improvement`);
      if(candidate.metrics.coverage+1e-12<baseline.metrics.coverage)failures.push(`${row.seed}/${row.name}:illumination-coverage`);
      if(missedActivationRate>gates.missed_activation_rate_max_positive_controls)failures.push(`${row.seed}/${row.name}:missed-activation`);
    }else{
      if(falseActivationRate>gates.false_activation_rate_max_negative_controls)failures.push(`${row.seed}/${row.name}:false-activation`);
      const sensitive=["partial_occlusion_20_percent","mild_blur_radius_2","low_texture","repetitive_texture","saturated_patch","boundary_patch"];
      if(sensitive.includes(row.name)&&activationCount>gates.false_activation_rate_max_each_occlusion_blur_low_texture_repetitive_saturated_boundary_family)failures.push(`${row.seed}/${row.name}:sensitive-false-activation`);
      if(candidate.metrics.coverage+gates.negative_control_coverage_drop_max_absolute<baseline.metrics.coverage)failures.push(`${row.seed}/${row.name}:negative-coverage`);
      if(candidate.metrics.gross_errors_over_5px>baseline.metrics.gross_errors_over_5px)failures.push(`${row.seed}/${row.name}:gross-errors`);
      if(["clean","gaussian_noise_sigma_5"].includes(row.name)&&candidate.metrics.mean_error_px-baseline.metrics.mean_error_px>gates.clean_and_noise_mean_error_increase_max_px)failures.push(`${row.seed}/${row.name}:control-error`);
    }
    for(const method of ["always-on-affine-control","conditional-affine-v2"]){
      const ratio=row.methods[method].runtime_ms.p50/baseline.runtime_ms.p50;
      const p95Ratio=row.methods[method].runtime_ms.p95/baseline.runtime_ms.p95;
      row.methods[method].runtime_ratio={p50:ratio,p95:p95Ratio};
      if(ratio>gates.runtime_median_and_p95_ratio_maximum_per_family||p95Ratio>gates.runtime_median_and_p95_ratio_maximum_per_family)failures.push(`${row.seed}/${row.name}:${method}-runtime`);
    }
  }
  return {passed:failures.length===0,failures};
}

export async function executeConditionalPhotometricV2(outputPath,split="dev"){
  const output=resolve(outputPath),rel=relative(root,output);
  if(rel===""||(!isAbsolute(rel)&&rel!==".."&&!rel.startsWith(`..${sep}`)))throw new Error("Output must be outside the repository");
  const protocolBytes=await readFile(protocolPath),protocol=JSON.parse(protocolBytes.toString("utf8"));
  if(!["dev","test"].includes(split))throw new Error("Split must be dev or test");
  const seeds=split==="dev"?protocol.dev_seeds:protocol.reserved_test_seeds;
  const sourceSha=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
  const configHashes={};
  for(const [name,mode] of Object.entries(MODES))configHashes[name]=(await createStepTracker("m2",{...protocol.lk_config,photometricMode:mode})).configHash;
  const cases=[];
  for(let seedIndex=0;seedIndex<seeds.length;seedIndex++){
    const seed=seeds[seedIndex];
    for(const spec of caseList()){
      const fixture=makeCase(spec,seed,protocol);
      const normalizer=eyeCornerMidpointNormalizer(fixture.expected);
      const order=Object.keys(MODES);
      if((seedIndex+caseList().findIndex(item=>item.name===spec.name))%2)order.reverse();
      const methods={};
      for(const name of order){
        const {run,runtime_ms}=await timedRun(fixture.input,MODES[name],protocol);
        methods[name]={metrics:outputMetrics(run,fixture,normalizer),runtime_ms,
          diagnostics:run.diagnostics.map(item=>({faceId:item.faceId,semanticId:item.semanticId,reason:item.reason,
            forwardStatus:item.forwardStatus,backwardStatus:item.backwardStatus,fbError:item.fbError,
            photometricDecision:item.photometricDecision??null,backwardPhotometricDecision:item.backwardPhotometricDecision??null}))};
      }
      addCommonSupportMetrics(methods);
      cases.push({seed,name:spec.name,label:spec.label,fixture_eligible_ids:fixture.eligible,fixture_active_ids:fixture.input.seed.faces[0].points.filter(p=>p.position).map(p=>p.semanticId),
        normalizer_px:normalizer,methods});
    }
  }
  const perSeed=seeds.map(seed=>{
    const selected=cases.filter(row=>row.seed===seed);
    const gateRows=selected.map(row=>({seed:row.seed,name:row.name,label:row.label,
      fixture_eligible_ids:row.fixture_eligible_ids,fixture_active_ids:row.fixture_active_ids,methods:row.methods}));
    return {seed,cases:gateRows};
  });
  const gateResults=perSeed.map(({seed,cases:rows})=>({seed,...deriveGates(rows,protocol)}));
  const result={schema:"vf046-qalt-photometric-v2-results-v1",experiment_id:protocol.experiment_id,evidence_class:protocol.evidence_class,
    source_sha:sourceSha,protocol_sha256:hash(protocolBytes),node:process.version,config:protocol.lk_config,config_hashes:configHashes,
    split,seeds,repeat_count:REPEATS,fixture_manifest_sha256:hash(Buffer.from(JSON.stringify(caseList()))),gate_results:gateResults,
    candidate_gate_passed:gateResults.every(item=>item.passed),heldout_opened:split==="test",cases};
  const bytes=Buffer.from(`${JSON.stringify(result,null,2)}\n`);await mkdir(output,{recursive:true});
  await writeFile(join(output,`qalt-photometric-v2-${split}-results.json`),bytes,{flag:"wx"});
  await writeFile(join(output,"checksums.sha256"),`${hash(bytes)}  qalt-photometric-v2-${split}-results.json\n`,{flag:"wx"});
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [outputPath,split="dev"]=process.argv.slice(2);
  if(!outputPath)throw new Error("Usage: node research/tracking/run-conditional-photometric-v2.mjs <private-output-directory> [dev|test]");
  executeConditionalPhotometricV2(outputPath,split).then(result=>console.log(JSON.stringify({source_sha:result.source_sha,split:result.split,seeds:result.seeds,
    candidate_gate_passed:result.candidate_gate_passed,gate_results:result.gate_results,output:resolve(outputPath)})))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
