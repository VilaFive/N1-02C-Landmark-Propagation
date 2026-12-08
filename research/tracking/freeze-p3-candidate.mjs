#!/usr/bin/env node
import {createHash} from "node:crypto";
import {readFile, writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const protocolBytes = await readFile(new URL("./p3-synthetic-protocol.json", import.meta.url));
const manifestBytes = await readFile(new URL("./synthetic_test_manifest.json", import.meta.url));
const protocol = JSON.parse(protocolBytes);
const manifest = JSON.parse(manifestBytes);
if (manifest.status !== "locked_not_run" || manifest.split !== "test" || !manifest.must_not_be_used_for_selection) {
  throw new Error("Held-out manifest must remain locked and unused at freeze time");
}
const base = JSON.parse(await readFile(new URL("./p3-one-factor-matrix.json", import.meta.url))).baseline_config;
const methods = [];
for (const method of [{id:"M0", type:"copy"}, {id:"M1", type:"lk", method:"m1"}, {id:"M2", type:"lk", method:"m2"}]) {
  if (method.type === "copy") methods.push({...method, effectiveConfig:{algorithm:"copy",method:"m0"},configHash:null});
  else {
    const tracker = await createStepTracker(method.method, {...base, forwardBackwardEnabled:method.method==="m2", ambiguityRejectionEnabled:method.method==="m2"});
    methods.push({...method, effectiveConfig:tracker.effectiveConfig,configHash:tracker.configHash});
  }
}
const freeze = {
  schema:"vf046-p3-candidate-freeze-v1", evidence_class:"synthetic-only", frozen_before_test:true,
  selection_split:"dev", selection_result:"no_candidate_met_all_preregistered_gates", selected_candidates:[],
  test_action:"evaluate locked M0/M1/M2 baselines once; no candidate tuning",
  source_head:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
  source_tree:execFileSync("git",["rev-parse","HEAD^{tree}"],{encoding:"utf8"}).trim(),
  protocol_sha256:hash(protocolBytes), test_manifest_sha256:hash(manifestBytes),
  dev_report_sha256:hash(await readFile(new URL("../../../../../.local/VF046-P3-DEV-20261208-R3/one_factor_report.json",import.meta.url))),
  methods:methods.map(({id,type,method,effectiveConfig,configHash})=>({id,type,method:method??null,effectiveConfig,configHash})),
  test_seeds:protocol.held_out_test.seeds,test_cases:protocol.held_out_test.cases.map(({id,difficulty,group})=>({id,difficulty,group})),
  limitation:"The long-sequence held-out schedule is not part of this pairwise freeze runner; report separately if not executed."
};
await writeFile(new URL("./p3-candidate-freeze.json",import.meta.url),JSON.stringify(freeze,null,2)+"\n");
console.log(JSON.stringify({source_head:freeze.source_head,methods:methods.map(({id,configHash})=>({id,configHash}))},null,2));
