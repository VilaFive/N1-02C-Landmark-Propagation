#!/usr/bin/env node
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,isAbsolute,join,relative,resolve,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {createStepTracker,trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/pairwise.js";
import {eyeCornerMidpointNormalizer} from "./p3-synthetic-metrics.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../.."),protocolPath=join(dirname(fileURLToPath(import.meta.url)),"QALT_FB_REFINEMENT_PROTOCOL.json");
const REPEATS=3,hash=data=>createHash("sha256").update(data).digest("hex");
const percentile=(values,p)=>{const sorted=[...values].sort((a,b)=>a-b);return sorted.length?sorted[Math.min(sorted.length-1,Math.ceil(p*sorted.length)-1)]:null;};
function cases(protocol){return Object.entries(protocol.single_step_families).map(([name,spec])=>({name,...spec}));}
function makeCase(spec,seed,protocol){return makeValidationPair({name:`qalt-fb-${spec.name}`,width:protocol.width,height:protocol.height,
  transform:spec.transform,effects:spec.effects??{},texture:spec.texture},seed);}
function score(run,fixture,normalizer){
  const eligible=new Set(fixture.eligible),truth=new Map(fixture.expected.map(item=>[item.semanticId,item.position]));
  const points=run.result.status==="available"?run.result.frame.faces[0].points:[];
  const rows=points.filter(point=>eligible.has(point.semanticId)).map(point=>{
    const expected=truth.get(point.semanticId),error=point.position&&expected?Math.hypot(point.position.x-expected.x,point.position.y-expected.y):null;
    return {semantic_id:point.semanticId,position:point.position,state:point.state,visibility:point.visibility,error_px:error,
      nme:error===null?null:error/normalizer};
  });
  const errors=rows.flatMap(row=>row.error_px===null?[]:[row.error_px]);
  return {status:run.result.status,eligible:fixture.eligible.length,proposed:errors.length,
    coverage:fixture.eligible.length?errors.length/fixture.eligible.length:null,
    mean_error_px:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null,
    median_error_px:percentile(errors,0.5),p95_error_px:percentile(errors,0.95),
    pck_at_5:fixture.eligible.length?errors.filter(error=>error<=5).length/fixture.eligible.length:null,
    gross_errors_over_5px:errors.filter(error=>error>5).length,points:rows};
}
function pointFrameParity(left,right){return JSON.stringify(left.map(face=>({faceId:face.faceId,points:face.points.map(p=>({semanticId:p.semanticId,
  position:p.position,state:p.state,visibility:p.visibility}))})))===JSON.stringify(right.map(face=>({faceId:face.faceId,
  points:face.points.map(p=>({semanticId:p.semanticId,position:p.position,state:p.state,visibility:p.visibility}))})));}
async function timed(input,config,enabled){
  const options={...config,fbRefinementEnabled:enabled},times=[];let output;
  await trackPairWithDiagnostics(input,new AbortController().signal,"m2",options);
  for(let i=0;i<REPEATS;i++){const start=performance.now();output=await trackPairWithDiagnostics(input,new AbortController().signal,"m2",options);times.push(performance.now()-start);}
  return {run:output,runtime_ms:{p50:percentile(times,0.5),p95:percentile(times,0.95),samples:times}};
}
function evaluate(row,protocol){
  const baseline=row.methods["baseline-m2"],candidate=row.methods["single-bounded-fb-correction-retry"],eligible=new Set(row.eligible_ids);
  const b=new Map(baseline.metrics.points.map(point=>[point.semantic_id,point])),c=new Map(candidate.metrics.points.map(point=>[point.semantic_id,point]));
  const diagnostics=candidate.diagnostics,retryAttempts=diagnostics.filter(item=>item.retryAttempted).length;
  const accepted=diagnostics.filter(item=>item.retryAccepted),rescued=accepted.filter(item=>!b.get(item.semanticId)?.position);
  const correctlyRescued=rescued.filter(item=>c.get(item.semanticId)?.error_px!==null&&c.get(item.semanticId)?.error_px<=5);
  const incorrectlyRescued=rescued.filter(item=>c.get(item.semanticId)?.error_px===null||c.get(item.semanticId)?.error_px>5);
  const noRetryIds=diagnostics.filter(item=>!item.retryAttempted).map(item=>item.semanticId);
  const noRetryParity=noRetryIds.every(id=>JSON.stringify(b.get(id))===JSON.stringify(c.get(id)));
  const pckDelta=(candidate.metrics.pck_at_5??0)-(baseline.metrics.pck_at_5??0);
  const coverageDelta=(candidate.metrics.coverage??0)-(baseline.metrics.coverage??0);
  const runtimeRatio={p50:candidate.runtime_ms.p50/baseline.runtime_ms.p50,p95:candidate.runtime_ms.p95/baseline.runtime_ms.p95};
  const failures=[],g=protocol.selection_gates;
  if(!noRetryParity)failures.push("unattempted-parity");
  if(candidate.metrics.gross_errors_over_5px>baseline.metrics.gross_errors_over_5px)failures.push("gross-error-increase");
  if(incorrectlyRescued.length>g.incorrect_rescued_point_count_maximum)failures.push("incorrect-rescue");
  if(runtimeRatio.p50>g.runtime_median_and_p95_ratio_maximum_per_family||runtimeRatio.p95>g.runtime_median_and_p95_ratio_maximum_per_family)failures.push("runtime-budget");
  if(protocol.targeted_families.includes(row.name)&&pckDelta<g.every_targeted_family_pck_improvement_minimum_absolute)failures.push("target-pck-improvement");
  if(protocol.negative_control_families.includes(row.name)&&coverageDelta < -g.negative_control_coverage_drop_max_absolute)failures.push("negative-coverage");
  return {name:row.name,seed:row.seed,coverage_delta:coverageDelta,pck_delta:pckDelta,common_support_count:candidate.metrics.common_support.count,
    common_support_mean_error_baseline_px:candidate.metrics.common_support.baseline_mean_error_px,
    common_support_mean_error_candidate_px:candidate.metrics.common_support.candidate_mean_error_px,
    retry_attempts:retryAttempts,retry_accepted:accepted.length,correct_rescues:correctlyRescued.length,
    incorrect_rescues:incorrectlyRescued.length,no_retry_exact_parity:noRetryParity,runtime_ratio:runtimeRatio,
    gross_errors_baseline:baseline.metrics.gross_errors_over_5px,gross_errors_candidate:candidate.metrics.gross_errors_over_5px,failures};
}

export async function executeFbRefinement(outputPath,split="dev"){
  const output=resolve(outputPath),rel=relative(root,output);
  if(rel===""||(!isAbsolute(rel)&&rel!==".."&&!rel.startsWith(`..${sep}`)))throw new Error("Output must be outside the repository");
  const protocolBytes=await readFile(protocolPath),protocol=JSON.parse(protocolBytes.toString("utf8"));
  if(!["dev","test"].includes(split))throw new Error("Split must be dev or test");
  const seeds=split==="dev"?protocol.dev_seeds:protocol.reserved_test_seeds,fixtureCases=cases(protocol);
  const configHashes={};
  configHashes["baseline-m2"]=(await createStepTracker("m2",protocol.lk_config)).configHash;
  configHashes["single-bounded-fb-correction-retry"]=(await createStepTracker("m2",{...protocol.lk_config,fbRefinementEnabled:true})).configHash;
  const resultRows=[];
  for(let seedIndex=0;seedIndex<seeds.length;seedIndex++)for(let caseIndex=0;caseIndex<fixtureCases.length;caseIndex++){
    const seed=seeds[seedIndex],spec=fixtureCases[caseIndex],fixture=makeCase(spec,seed,protocol);
    const normalizer=eyeCornerMidpointNormalizer(fixture.expected),methods={};
    const order=seedIndex%2===caseIndex%2?[false,true]:[true,false];
    for(const enabled of order){
      const name=enabled?"single-bounded-fb-correction-retry":"baseline-m2";
      const {run,runtime_ms}=await timed(fixture.input,protocol.lk_config,enabled);
      methods[name]={metrics:score(run,fixture,normalizer),runtime_ms,diagnostics:run.diagnostics.map(item=>({faceId:item.faceId,
        semanticId:item.semanticId,forwardStatus:item.forwardStatus,backwardStatus:item.backwardStatus,fbError:item.fbError,reason:item.reason,
        retryAttempted:item.retryAttempted??false,retryAccepted:item.retryAccepted??false,retryReason:item.retryReason??null,
        retryCorrectionPx:item.retryCorrectionPx??null}))};
    }
    const baselinePoints=methods["baseline-m2"].metrics.points;
    const candidateMetrics=methods["single-bounded-fb-correction-retry"].metrics;
    const baselineById=new Map(baselinePoints.map(point=>[point.semantic_id,point]));
    const common=candidateMetrics.points.filter(point=>point.error_px!==null&&baselineById.get(point.semantic_id)?.error_px!==null);
    const commonBase=common.map(point=>baselineById.get(point.semantic_id));
    const average=rows=>rows.length?rows.reduce((sum,row)=>sum+row.error_px,0)/rows.length:null;
    const averageNme=rows=>rows.length?rows.reduce((sum,row)=>sum+row.nme,0)/rows.length:null;
    candidateMetrics.common_support={count:common.length,baseline_mean_error_px:average(commonBase),candidate_mean_error_px:average(common),
      baseline_nme:averageNme(commonBase),candidate_nme:averageNme(common)};
    resultRows.push({seed,name:spec.name,eligible_ids:fixture.eligible,normalizer_px:normalizer,methods});
  }
  const scoreRows=resultRows.map(row=>evaluate(row,protocol));
  const perSeed=seeds.map(seed=>{const selected=scoreRows.filter(row=>row.seed===seed);return {seed,passed:selected.every(row=>row.failures.length===0),
    failures:selected.flatMap(row=>row.failures.map(reason=>`${row.name}:${reason}`))};});
  const result={schema:"vf046-qalt-fb-refinement-results-v1",experiment_id:protocol.experiment_id,evidence_class:protocol.evidence_class,
    source_sha:execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),protocol_sha256:hash(protocolBytes),node:process.version,
    config:protocol.lk_config,config_hashes:configHashes,split,seeds,repeat_count:REPEATS,
    fixture_manifest_sha256:hash(Buffer.from(JSON.stringify(fixtureCases))),gate_summary:{candidate_gate_passed:perSeed.every(item=>item.passed),per_seed:perSeed,rows:scoreRows},
    candidate_gate_passed:perSeed.every(item=>item.passed),heldout_opened:split==="test",cases:resultRows};
  const bytes=Buffer.from(`${JSON.stringify(result,null,2)}\n`);await mkdir(output,{recursive:true});
  await writeFile(join(output,`qalt-fb-refinement-${split}-results.json`),bytes,{flag:"wx"});
  await writeFile(join(output,"checksums.sha256"),`${hash(bytes)}  qalt-fb-refinement-${split}-results.json\n`,{flag:"wx"});
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [outputPath,split="dev"]=process.argv.slice(2);if(!outputPath)throw new Error("Usage: node research/tracking/run-fb-refinement-v1.mjs <private-output-directory> [dev|test]");
  executeFbRefinement(outputPath,split).then(result=>console.log(JSON.stringify({source_sha:result.source_sha,split:result.split,seeds:result.seeds,
    candidate_gate_passed:result.candidate_gate_passed,gate_summary:result.gate_summary,output:resolve(outputPath)})))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
