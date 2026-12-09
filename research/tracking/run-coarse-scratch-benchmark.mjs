#!/usr/bin/env node
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,isAbsolute,join,relative,resolve,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {performance} from "node:perf_hooks";
import {trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/index.js";
import {hashRgba} from "./multiframe-runner.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../.."),protocolPath=join(dirname(fileURLToPath(import.meta.url)),"QALT_COARSE_SCRATCH_PROTOCOL.json");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const stats=values=>{const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);return {count:sorted.length,
  p50_ms:sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2,p95_ms:sorted[Math.ceil(sorted.length*0.95)-1]};};
const CONFIG=Object.freeze({windowSize:21,maxLevel:3,maxIterations:30,epsilon:0.01,minEigenvalue:1e-5,fbThreshold:2,
  coarseSearchEnabled:true,coarseSearchRadius:4,coarseSearchMinMargin:1e-5,pyramidReuseEnabled:false});

async function invoke(fixture,method,scratch){
  const beforeArrayBuffers=process.memoryUsage().arrayBuffers,started=performance.now();
  const run=await trackPairWithDiagnostics(fixture.input,new AbortController().signal,method.toLowerCase(),
    {...CONFIG,coarseSearchScratchReuseEnabled:scratch});
  const elapsed=performance.now()-started;
  if(run.result.status!=="available")throw new Error(`${method}/${scratch}: ${run.result.reason}`);
  const {algorithm,...predictionFrame}=run.result.frame;
  const outputHash=hash(Buffer.from(JSON.stringify({status:run.result.status,predictionFrame,diagnostics:run.diagnostics})));
  return {elapsedMs:elapsed,outputHash,algorithm,arrayBuffersBefore:beforeArrayBuffers,arrayBuffersAfter:process.memoryUsage().arrayBuffers};
}

export async function executeCoarseScratchBenchmark(outputPath){
  const output=resolve(outputPath),rel=relative(root,output);
  if(rel===""||(!isAbsolute(rel)&&rel!==".."&&!rel.startsWith(`..${sep}`)))throw new Error("Output must be outside the repository");
  const protocolBytes=await readFile(protocolPath),protocol=JSON.parse(protocolBytes.toString("utf8"));
  const sourceSha=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim(),rows=[];
  for(const scenario of protocol.sequences){
    const fixture=makeValidationPair({name:scenario.id,width:scenario.width,height:scenario.height,texture:scenario.texture,
      transform:scenario.transform},scenario.seed),sourceHash=hashRgba(fixture.input.previous.rgba),targetHash=hashRgba(fixture.input.next.rgba);
    for(const method of protocol.methods){
      const modes={off:[],on:[]},outputHashes={off:new Set(),on:new Set()},algorithmIds={off:new Set(),on:new Set()},allocationObservations={off:[],on:[]};
      for(let repeat=0;repeat<protocol.warmups_per_mode+protocol.measured_repeats_per_mode;repeat++){
        const order=repeat%2?[true,false]:[false,true],pair={};
        for(const scratch of order)pair[scratch?"on":"off"]=await invoke(fixture,method,scratch);
        if(pair.off.outputHash!==pair.on.outputHash)throw new Error(`${scenario.id}/${method}: exact output parity failure`);
        if(hashRgba(fixture.input.previous.rgba)!==sourceHash||hashRgba(fixture.input.next.rgba)!==targetHash)
          throw new Error(`${scenario.id}/${method}: tracker mutated pixel input`);
        if(repeat<protocol.warmups_per_mode)continue;
        for(const mode of ["off","on"]){const result=pair[mode];modes[mode].push(result.elapsedMs);outputHashes[mode].add(result.outputHash);algorithmIds[mode].add(result.algorithm);
          allocationObservations[mode].push({array_buffers_before_bytes:result.arrayBuffersBefore,array_buffers_after_bytes:result.arrayBuffersAfter});}
      }
      const off=stats(modes.off),on=stats(modes.on),medianImprovement=1-on.p50_ms/off.p50_ms,p95Regression=on.p95_ms/off.p95_ms-1;
      rows.push({sequence:scenario.id,seed:scenario.seed,method,source_rgba_sha256:sourceHash,target_rgba_sha256:targetHash,
        scratch_off:off,scratch_on:on,median_runtime_improvement:medianImprovement,p95_runtime_ratio:on.p95_ms/off.p95_ms,
        exact_prediction_and_diagnostic_parity:outputHashes.off.size===1&&outputHashes.on.size===1&&[...outputHashes.off][0]===[...outputHashes.on][0],
        output_sha256:[...outputHashes.off][0],algorithm_scratch_off:[...algorithmIds.off][0],algorithm_scratch_on:[...algorithmIds.on][0],
        allocation_observations:allocationObservations});
    }
  }
  const gate=protocol.selection_gates,byMethod=protocol.methods.map(method=>{const cases=rows.filter(row=>row.method===method),passing=cases.filter(row=>
    row.median_runtime_improvement>=gate.median_runtime_improvement_minimum_on_two_of_three_sequences_per_method&&
    row.p95_runtime_ratio<=1+gate.p95_runtime_regression_maximum&&row.exact_prediction_and_diagnostic_parity).length;
    const allP95=cases.every(row=>row.p95_runtime_ratio<=1+gate.p95_runtime_regression_maximum);
    return {method,improved_sequences:passing,p95_all_sequences_pass:allP95,passed:passing>=2&&allP95&&cases.every(row=>row.exact_prediction_and_diagnostic_parity)};});
  const result={schema:"vf046-qalt-coarse-scratch-results-v1",experiment_id:protocol.experiment_id,evidence_class:protocol.evidence_class,
    source_sha:sourceSha,protocol_sha256:hash(protocolBytes),node:process.version,protocol_file:"QALT_COARSE_SCRATCH_PROTOCOL.json",
    effective_config:CONFIG,warmups_per_mode:protocol.warmups_per_mode,measured_pairs_per_mode:protocol.measured_repeats_per_mode,
    comparisons:rows,method_gates:byMethod,candidate_gate_passed:byMethod.every(row=>row.passed),
    notes:["Offline synthetic single-step benchmark only.","No DMD, gold, or real data was used."]};
  await mkdir(output,{recursive:true});const bytes=Buffer.from(`${JSON.stringify(result,null,2)}\n`);
  await writeFile(join(output,"qalt-coarse-scratch-dev-results.json"),bytes,{flag:"wx"});
  await writeFile(join(output,"checksums.sha256"),`${hash(bytes)}  qalt-coarse-scratch-dev-results.json\n`,{flag:"wx"});
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [outputPath]=process.argv.slice(2);if(!outputPath)throw new Error("Usage: node research/tracking/run-coarse-scratch-benchmark.mjs <private-output-directory>");
  executeCoarseScratchBenchmark(outputPath).then(result=>console.log(JSON.stringify({source_sha:result.source_sha,candidate_gate_passed:result.candidate_gate_passed,
    method_gates:result.method_gates,output:resolve(outputPath)}))).catch(error=>{console.error(error);process.exitCode=1;});
}
