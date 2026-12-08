#!/usr/bin/env node
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,isAbsolute,relative,resolve,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {performance} from "node:perf_hooks";
import {execFileSync} from "node:child_process";
import {createCopyTracker,trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/index.js";
import {aggregateSyntheticFrames,commonSupportNme,eyeCornerMidpointNormalizer,scoreSyntheticFrame} from "./p3-synthetic-metrics.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
const hash=b=>createHash("sha256").update(b).digest("hex");
const median=a=>{const x=[...a].sort((p,q)=>p-q),i=Math.floor(x.length/2);return x.length%2?x[i]:(x[i-1]+x[i])/2;};
const rank95=a=>[...a].sort((p,q)=>p-q)[Math.ceil(.95*a.length)-1];
const csvCell=v=>{if(v==null)return"";const s=typeof v==="object"?JSON.stringify(v):String(v);return /[",\r\n]/.test(s)?`"${s.replaceAll('"','""')}"`:s;};
const csv=rows=>`${Object.keys(rows[0]??{}).join(",")}\n${rows.map(r=>Object.values(r).map(csvCell).join(",")).join("\n")}\n`;
const [outArg]=process.argv.slice(2); if(!outArg)throw Error("Usage: node run-p3-heldout-baseline.mjs <private-output-directory>");
const out=resolve(outArg);if(!isAbsolute(out)||relative(root,out)===""||!relative(root,out).startsWith(`..${sep}`))throw Error("Output must be outside repository");
const freezeBytes=await readFile(new URL("./p3-candidate-freeze.json",import.meta.url));
const freeze=JSON.parse(freezeBytes); const protoBytes=await readFile(new URL("./p3-synthetic-protocol.json",import.meta.url));
const manifestBytes=await readFile(new URL("./synthetic_test_manifest.json",import.meta.url));
const protocol=JSON.parse(protoBytes), manifest=JSON.parse(manifestBytes);
const head=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
if(!freeze.frozen_before_test)throw Error("Candidate record is not frozen");
execFileSync("git",["merge-base","--is-ancestor",freeze.source_head,head]);
try{execFileSync("git",["diff","--quiet",freeze.source_head,head,"--",".",":!research/tracking/p3-candidate-freeze.json"]);}catch{throw Error("Tracked source changed after candidate freeze");}
if(freeze.protocol_sha256!==hash(protoBytes)||freeze.test_manifest_sha256!==hash(manifestBytes)||manifest.status!=="locked_not_run")throw Error("Protocol/manifest changed or held-out already opened");
if(freeze.selected_candidates.length!==0)throw Error("This runner is baseline-only; candidate runner required for selected candidates");
try{await readFile(resolve(out,"heldout_summary.json"));throw Error("Output already exists; test split may be run only once");}catch(e){if(e.code!=="ENOENT")throw e;}
const base=JSON.parse(await readFile(new URL("./p3-one-factor-matrix.json",import.meta.url))).baseline_config;
const rows=[],pairs=[];
for(const c of protocol.held_out_test.cases)for(const seed of protocol.held_out_test.seeds){
 const f=makeValidationPair(c.scenario,seed), norm=eyeCornerMidpointNormalizer(f.expected); if(!norm)throw Error(`invalid normalizer ${c.id}/${seed}`);
 const methodPred={};
 for(const method of ["M0","M1","M2"]){const start=performance.now();let output;
  if(method==="M0")output=await createCopyTracker().track(f.input,new AbortController().signal);
  else {const opts={...base,forwardBackwardEnabled:method==="M2",ambiguityRejectionEnabled:method==="M2"};output=(await trackPairWithDiagnostics(f.input,new AbortController().signal,method.toLowerCase(),opts)).result;}
  const runtime=performance.now()-start, faces=output.status==="available"?output.frame.faces:[];
  const predictions=faces.flatMap(face=>face.points.map(p=>({semantic_id:p.semanticId,state:p.position?"proposed":"lost",x:p.position?.x??null,y:p.position?.y??null})));
  const score=scoreSyntheticFrame({sequenceId:`${c.id}-${seed}`,frameIndex:1,eligibleIds:f.eligible,groundTruth:f.expected,predictions,normalizer:norm,thresholdPx:5});
  methodPred[method]=predictions; rows.push({method,fixture_id:c.id,seed,difficulty:c.difficulty,family:c.group,eligible:score.eligible,proposed:score.proposed,lost:score.lost,coverage:score.coverage,pixel_mean:score.pixelMean,pixel_median:score.pixelMedian,pixel_p95:score.pixelP95,nme_micro:score.nmeMicro,nme_macro:score.nmeMacro,pck_at_5px:score.pck,conditional_pck_at_5px:score.conditionalPck,runtime_ms:runtime,score});
 }
 const common=commonSupportNme({eligibleIds:f.eligible,groundTruth:f.expected,predictionsByMethod:Object.fromEntries(Object.entries(methodPred).map(([m,p])=>[m,p])),normalizer:norm});
 pairs.push({fixture_id:c.id,seed,common_slots:common.commonIds.length,...Object.fromEntries(Object.entries(common.nmeByMethod).map(([m,v])=>[`common_nme_${m}`,v]))});
}
const summaries=["M0","M1","M2"].map(method=>{const xs=rows.filter(r=>r.method===method),agg=aggregateSyntheticFrames(xs.map(r=>r.score));return {method,eligible:agg.eligible,proposed:agg.proposed,lost:agg.lost,coverage:agg.coverage,pixel_mean:agg.pixelMean,pixel_median:agg.pixelMedian,pixel_p95:agg.pixelP95,nme_micro:agg.nmeMicro,nme_macro:agg.nmeMacro,pck_at_5px:agg.pck,conditional_pck_at_5px:agg.conditionalPck,runtime_median_ms:median(xs.map(r=>r.runtime_ms)),runtime_p95_ms:rank95(xs.map(r=>r.runtime_ms)),by_difficulty:Object.fromEntries([...new Set(xs.map(r=>r.difficulty))].map(d=>{const g=xs.filter(r=>r.difficulty===d),a=aggregateSyntheticFrames(g.map(r=>r.score));return[d,{eligible:a.eligible,proposed:a.proposed,lost:a.lost,coverage:a.coverage,nme_micro:a.nmeMicro,pck_at_5px:a.pck}]}))};});
await mkdir(out,{recursive:true});
const result={schema:"vf046-p3-heldout-baseline-results-v1",evidence_class:"synthetic-only",selection_prohibited:true,freeze_sha256:hash(freezeBytes),source_head:freeze.source_head,protocol_sha256:hash(protoBytes),test_manifest_sha256:hash(manifestBytes),seeds:protocol.held_out_test.seeds,case_count:protocol.held_out_test.cases.length,pair_count:rows.length,methods:summaries,common_support:pairs,long_sequence:{status:"not_run",reason:"This runner scores pairwise fixtures. The separate 120-frame held-out schedule was not executed."}};
await writeFile(resolve(out,"heldout_summary.json"),JSON.stringify(result,null,2)+"\n");
await writeFile(resolve(out,"heldout_methods.csv"),csv(summaries.flatMap(s=>Object.entries(s.by_difficulty).map(([difficulty,m])=>({split:"test",difficulty,method:s.method,eligible:m.eligible,proposed:m.proposed,lost:m.lost,coverage:m.coverage,nme_micro:m.nme_micro,pck_at_5px:m.pck_at_5px,pixel_mean:s.pixel_mean,pixel_median:s.pixel_median,pixel_p95:s.pixel_p95,runtime_median_ms:s.runtime_median_ms,runtime_p95_ms:s.runtime_p95_ms,sample_count:rows.filter(r=>r.method===s.method&&r.difficulty===difficulty).length})))));
await writeFile(resolve(out,"heldout_frame_results.csv"),csv(rows.map(({score,...r})=>r)));
console.log(JSON.stringify({pair_count:rows.length,methods:summaries.map(({method,coverage,nme_micro,pck_at_5px,runtime_median_ms,runtime_p95_ms})=>({method,coverage,nme_micro,pck_at_5px,runtime_median_ms,runtime_p95_ms})),long_sequence:"not_run"},null,2));
