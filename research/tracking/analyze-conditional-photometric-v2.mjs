#!/usr/bin/env node
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const here=dirname(fileURLToPath(import.meta.url));
const protocolPath=join(here,"QALT_PHOTOMETRIC_V2_PROTOCOL.json");
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const mean=rows=>rows.length?rows.reduce((sum,row)=>sum+row.error_px,0)/rows.length:null;

function scoreCase(row,protocol){
  const baseline=row.methods["legacy-m2"],candidate=row.methods["conditional-affine-v2"];
  const diagnostics=candidate.diagnostics;
  const activationById=new Map(diagnostics.map(item=>[item.semanticId,
    Boolean(item.photometricDecision?.activated||item.backwardPhotometricDecision?.activated)]));
  const activeCount=[...activationById.values()].filter(Boolean).length;
  const positives=row.label==="positive_photometric";
  const falseActivationRate=positives?null:activeCount/Math.max(1,row.fixture_active_ids.length);
  const activeEligible=row.fixture_eligible_ids.filter(id=>activationById.get(id)).length;
  const missedActivationRate=positives?1-activeEligible/Math.max(1,row.fixture_eligible_ids.length):null;
  const bPoints=new Map(baseline.metrics.points.map(point=>[point.semantic_id,point]));
  const cPoints=new Map(candidate.metrics.points.map(point=>[point.semantic_id,point]));
  const inactiveIds=diagnostics.filter(item=>!item.photometricDecision?.activated&&!item.backwardPhotometricDecision?.activated)
    .map(item=>item.semanticId);
  const inactiveParity=inactiveIds.every(id=>JSON.stringify(bPoints.get(id))===JSON.stringify(cPoints.get(id)));
  const common=candidate.metrics.common_support;
  const improvement=positives&&common?.baseline_mean_error_px>0
    ? 1-common.candidate_mean_error_px/common.baseline_mean_error_px:null;
  const gates=protocol.selection_gates;
  const failures=[];
  if(!inactiveParity)failures.push("inactive-exact-parity");
  if(positives){
    if(improvement===null||improvement<gates.illumination_mean_error_relative_improvement_minimum_per_family)failures.push("illumination-common-support-improvement");
    if(candidate.metrics.coverage+1e-12<baseline.metrics.coverage)failures.push("illumination-coverage");
    if(missedActivationRate>gates.missed_activation_rate_max_positive_controls)failures.push("missed-activation");
  }else{
    if(falseActivationRate>gates.false_activation_rate_max_negative_controls)failures.push("false-activation");
    const sensitive=["partial_occlusion_20_percent","mild_blur_radius_2","low_texture","repetitive_texture","saturated_patch","boundary_patch"];
    if(sensitive.includes(row.name)&&activeCount>gates.false_activation_rate_max_each_occlusion_blur_low_texture_repetitive_saturated_boundary_family)failures.push("sensitive-family-false-activation");
    if(candidate.metrics.coverage+gates.negative_control_coverage_drop_max_absolute<baseline.metrics.coverage)failures.push("negative-control-coverage");
    if(candidate.metrics.gross_errors_over_5px>baseline.metrics.gross_errors_over_5px)failures.push("negative-control-gross-errors");
    if(["clean","gaussian_noise_sigma_5"].includes(row.name)&&
       candidate.metrics.mean_error_px-baseline.metrics.mean_error_px>gates.clean_and_noise_mean_error_increase_max_px)failures.push("clean-noise-error-budget");
  }
  const p50Ratio=candidate.runtime_ms.p50/baseline.runtime_ms.p50;
  const p95Ratio=candidate.runtime_ms.p95/baseline.runtime_ms.p95;
  if(p50Ratio>gates.runtime_median_and_p95_ratio_maximum_per_family||p95Ratio>gates.runtime_median_and_p95_ratio_maximum_per_family)failures.push("candidate-runtime-budget");
  return {seed:row.seed,family:row.name,label:row.label,coverage_baseline:baseline.metrics.coverage,coverage_candidate:candidate.metrics.coverage,
    common_support_count:common?.count??0,common_support_mean_error_baseline_px:common?.baseline_mean_error_px??null,
    common_support_mean_error_candidate_px:common?.candidate_mean_error_px??null,common_support_nme_baseline:common?.baseline_nme??null,
    common_support_nme_candidate:common?.candidate_nme??null,relative_improvement_common_support:improvement,
    activation_count:activeCount,false_activation_rate:falseActivationRate,missed_activation_rate:missedActivationRate,
    inactive_output_parity:inactiveParity,candidate_p50_runtime_ratio:p50Ratio,candidate_p95_runtime_ratio:p95Ratio,
    candidate_gross_errors:candidate.metrics.gross_errors_over_5px,baseline_gross_errors:baseline.metrics.gross_errors_over_5px,failures};
}

export async function analyzeResult(inputPath,outputPath){
  const input=resolve(inputPath),resultBytes=await readFile(input),result=JSON.parse(resultBytes.toString("utf8"));
  const protocolBytes=await readFile(protocolPath),protocol=JSON.parse(protocolBytes.toString("utf8"));
  if(result.protocol_sha256!==sha(protocolBytes))throw new Error("Frozen protocol hash does not match the executed result");
  if(result.heldout_opened||result.split!=="dev")throw new Error("This audit accepts only the already-opened development artifact");
  const rows=result.cases.map(row=>scoreCase(row,protocol));
  const perSeed=result.seeds.map(seed=>{
    const selected=rows.filter(row=>row.seed===seed);
    return {seed,passed:selected.every(row=>row.failures.length===0),failures:selected.flatMap(row=>row.failures.map(reason=>`${row.family}:${reason}`))};
  });
  const output={schema:"vf046-qalt-photometric-v2-score-audit-v1",experiment_id:result.experiment_id,
    executed_source_sha:result.source_sha,protocol_sha256:result.protocol_sha256,raw_artifact_sha256:sha(resultBytes),
    scoring_fixes:["Require both forward and backward photometric decisions to be inactive for inactive-path parity.",
      "Apply runtime selection gates to the conditional candidate only; always-on affine remains a comparator."],
    protocol_deviation:["Implementation included a 0.04 minimum absolute fitted bias activation threshold that was not numerically listed in the frozen protocol. This audit does not change or repair that deviation."],
    split:"dev",seeds:result.seeds,heldout_opened:false,per_seed:perSeed,cases:rows,
    candidate_gate_passed:perSeed.every(item=>item.passed),decision:"Do not open reserved test seeds; preserve this dev result and require a new preregistered split for any revised candidate."};
  const bytes=Buffer.from(`${JSON.stringify(output,null,2)}\n`);
  if(outputPath)await writeFile(resolve(outputPath),bytes,{flag:"wx"});
  return output;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [inputPath,outputPath]=process.argv.slice(2);
  if(!inputPath)throw new Error("Usage: node research/tracking/analyze-conditional-photometric-v2.mjs <dev-results.json> [output-audit.json]");
  analyzeResult(inputPath,outputPath).then(result=>console.log(JSON.stringify({source_sha:result.executed_source_sha,
    candidate_gate_passed:result.candidate_gate_passed,per_seed:result.per_seed,output:outputPath?resolve(outputPath):null})))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
