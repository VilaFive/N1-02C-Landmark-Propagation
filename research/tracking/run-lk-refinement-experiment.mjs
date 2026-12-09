#!/usr/bin/env node
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, isAbsolute, join, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {buildPyramid, rgbaToGray, trackPointLK} from "../../dist/packages/qc-core/src/tracking/image.js";
import {eyeCornerMidpointNormalizer} from "./p3-synthetic-metrics.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
const protocolPath=join(dirname(fileURLToPath(import.meta.url)),"LK_REFINEMENT_PROTOCOL.json");
const CONFIG=Object.freeze({windowSize:21,maxLevel:3,maxIterations:30,epsilon:0.01,minEigenvalue:1e-5});
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");

async function trackFixture(seed,caseName,effects,method,protocol){
  const fixture=makeValidationPair({name:`lk-refinement-${caseName}`,width:protocol.width,height:protocol.height,
    texture:"random",transform:protocol.motion,effects},seed);
  const signal=new AbortController().signal;
  const sourceGray=await rgbaToGray(fixture.input.previous.rgba,protocol.width,protocol.height,signal);
  const targetGray=await rgbaToGray(fixture.input.next.rgba,protocol.width,protocol.height,signal);
  const source=await buildPyramid(sourceGray,CONFIG.maxLevel,CONFIG.windowSize,signal);
  const target=await buildPyramid(targetGray,CONFIG.maxLevel,CONFIG.windowSize,signal);
  if(!source||!target)throw new Error("Unexpected cancellation while building a synthetic pyramid");
  const options={
    "baseline":{},
    "damped-0.75":{dampingFactor:0.75},
    "affine-gain-bias":{photometricMode:"affine-gain-bias"},
    "affine-gain-bias-damped-0.75":{photometricMode:"affine-gain-bias",dampingFactor:0.75},
  }[method];
  const truth=new Map(fixture.expected.map(point=>[point.semanticId,point.position]));
  const eligible=fixture.eligible;
  const started=performance.now(),errors=[],rows=[];
  for(const point of fixture.input.seed.faces[0].points){
    if(!eligible.includes(point.semanticId)||!point.position)continue;
    const flow=await trackPointLK(source,target,point.position,CONFIG.windowSize,CONFIG.maxIterations,CONFIG.epsilon,
      CONFIG.minEigenvalue,signal,{x:0,y:0},source.length-1,true,undefined,undefined,options);
    const expected=truth.get(point.semanticId);
    const error=flow.ok?Math.hypot(flow.position.x-expected.x,flow.position.y-expected.y):null;
    if(error!==null)errors.push(error);
    rows.push({semantic_id:point.semanticId,ok:flow.ok,reason:flow.ok?null:flow.reason,error_px:error});
  }
  const errorSum=errors.reduce((sum,value)=>sum+value,0);
  return {seed,case:caseName,method,eligible:eligible.length,proposed:errors.length,coverage:eligible.length?errors.length/eligible.length:null,
    mean_error_px:errors.length?errorSum/errors.length:null,pck_at_5:eligible.length?errors.filter(value=>value<=5).length/eligible.length:null,
    gross_errors_over_5px:errors.filter(value=>value>5).length,runtime_ms:performance.now()-started,points:rows};
}

function paired(results,protocol,seeds){
  return seeds.map(seed=>{
    const cases=Object.fromEntries(["clean","brightness","gain_bias","noise"].map(caseName=>{
    const get=method=>results.find(row=>row.seed===seed&&row.case===caseName&&row.method===method);
    const baseline=get("baseline"),normalized=get("affine-gain-bias"),damped=get("damped-0.75");
    return [caseName,{baseline_coverage:baseline.coverage,normalized_coverage:normalized.coverage,
      baseline_mean_error_px:baseline.mean_error_px,normalized_mean_error_px:normalized.mean_error_px,
      normalized_error_relative_change:baseline.mean_error_px?normalized.mean_error_px/baseline.mean_error_px-1:null,
      baseline_gross_errors:baseline.gross_errors_over_5px,normalized_gross_errors:normalized.gross_errors_over_5px,
      runtime_ratio:normalized.runtime_ms/baseline.runtime_ms,damped_mean_error_px:damped.mean_error_px,
      damped_runtime_ms:damped.runtime_ms,baseline_runtime_ms:baseline.runtime_ms,normalized_runtime_ms:normalized.runtime_ms}];
    }));
    return {seed,cases};
  });
}

function candidateEligible(pairs,protocol){
  const gate=protocol.selection_gates;
  return pairs.every(({cases})=>{
    const clean=cases.clean,brightness=cases.brightness,gainBias=cases.gain_bias,noise=cases.noise;
    const illuminationPass=[brightness,gainBias].every(row=>row.normalized_error_relative_change<=-gate.illumination_case_mean_error_relative_improvement_minimum&&
      row.normalized_coverage>=row.baseline_coverage);
    const controlsPass=clean.normalized_coverage>=clean.baseline_coverage-gate.coverage_drop_max_absolute&&
      clean.normalized_mean_error_px-clean.baseline_mean_error_px<=gate.clean_mean_error_increase_max_px&&
      noise.normalized_coverage>=noise.baseline_coverage-gate.coverage_drop_max_absolute&&
      noise.normalized_mean_error_px-noise.baseline_mean_error_px<=gate.noise_mean_error_increase_max_px;
    const allCases=[clean,brightness,gainBias,noise];
    const runtimePass=allCases.every(row=>row.runtime_ratio<=gate.runtime_ratio_maximum);
    const grossPass=allCases.every(row=>row.normalized_gross_errors<=row.baseline_gross_errors);
    return illuminationPass&&controlsPass&&runtimePass&&grossPass;
  });
}

export async function executeLkRefinement(outputPath,split="dev"){
  const output=resolve(outputPath),rel=relative(root,output);
  if(rel===""||(!isAbsolute(rel)&&rel!==".."&&!rel.startsWith(`..${sep}`)))throw new Error("Output must be outside the repository");
  const protocolBytes=await readFile(protocolPath),protocol=JSON.parse(protocolBytes.toString("utf8"));
  if(!["dev","test"].includes(split))throw new Error("Split must be dev or test");
  const seeds=split==="dev"?protocol.dev_seeds:protocol.untouched_test_seeds;
  if(!Array.isArray(seeds)||seeds.length!==2||seeds.some(seed=>!Number.isInteger(seed)))throw new Error(`Protocol ${split} seed list is invalid`);
  const results=[];
  for(const seed of seeds)for(const [caseName,effects] of Object.entries(protocol.cases))for(const method of protocol.methods)
    results.push(await trackFixture(seed,caseName,effects,method,protocol));
  const fixture=makeValidationPair({name:"lk-refinement-normalizer",width:protocol.width,height:protocol.height,texture:"random",transform:{dx:0,dy:0}},protocol.dev_seeds[0]);
  const pairs=paired(results,protocol,seeds);
  const result={schema:"vf046-lk-refinement-results-v1",experiment_id:protocol.experiment_id,evidence_class:protocol.evidence_class,
    source_sha:execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),protocol_sha256:hash(protocolBytes),node:process.version,
    config:CONFIG,normalizer_px:eyeCornerMidpointNormalizer(fixture.expected),split,seeds,
    dev_seeds:split==="dev"?seeds:undefined,test_seeds:split==="test"?seeds:undefined,
    results,paired:pairs,...(split==="dev"?{candidate_eligible_on_dev:candidateEligible(pairs,protocol)}:{}),
    candidate_gate_passed:candidateEligible(pairs,protocol),heldout_opened:split==="test"};
  const bytes=Buffer.from(`${JSON.stringify(result,null,2)}\n`);
  await mkdir(output,{recursive:true});await writeFile(join(output,"lk-refinement-results.json"),bytes,{flag:"wx"});
  await writeFile(join(output,"checksums.sha256"),`${hash(bytes)}  lk-refinement-results.json\n`,{flag:"wx"});
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [outputPath,split="dev"]=process.argv.slice(2);if(!outputPath)throw new Error("Usage: node research/tracking/run-lk-refinement-experiment.mjs <private-output-directory> [dev|test]");
  executeLkRefinement(outputPath,split).then(result=>console.log(JSON.stringify({source_sha:result.source_sha,split:result.split,seeds:result.seeds,
    candidate_gate_passed:result.candidate_gate_passed,paired:result.paired,output:resolve(outputPath)})))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
