import assert from "node:assert/strict";
import test from "node:test";
import {createStepTracker,trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/index.js";
import {makeValidationPair} from "./validation-fixtures.mjs";

const CONFIG={windowSize:21,maxLevel:3,maxIterations:30,epsilon:0.01,minEigenvalue:1e-5,fbThreshold:2,
  coarseSearchEnabled:true,coarseSearchRadius:4,coarseSearchMinMargin:1e-5};

test("coarse-search scratch reuse preserves exact M1/M2 results and diagnostics",async()=>{
  const fixture=makeValidationPair({name:"coarse-scratch-parity",width:256,height:192,texture:"face-proxy",
    transform:{dx:2,dy:1,scale:1.02,rotation:0.01}},39107);
  for(const method of ["m1","m2"]){
    const baseline=await trackPairWithDiagnostics(fixture.input,new AbortController().signal,method,CONFIG);
    const candidate=await trackPairWithDiagnostics(fixture.input,new AbortController().signal,method,
      {...CONFIG,coarseSearchScratchReuseEnabled:true});
    assert.equal(candidate.result.status,baseline.result.status);
    assert.deepEqual({...candidate.result.frame,algorithm:baseline.result.frame.algorithm},baseline.result.frame);
    assert.deepEqual(candidate.diagnostics,baseline.diagnostics);
    assert.match(candidate.result.frame.algorithm,/coarse-scratch-v1$/);
  }
});

test("scratch option has a distinct StepTracker identity and leaves the default identity stable",async()=>{
  const baseline=await createStepTracker("m2",CONFIG),candidate=await createStepTracker("m2",{...CONFIG,coarseSearchScratchReuseEnabled:true});
  assert.notEqual(candidate.configHash,baseline.configHash);
  assert.match(candidate.algorithm,/coarse-scratch-v1$/);
  assert.doesNotMatch(baseline.algorithm,/coarse-scratch/);
});

test("pre-cancelled tracking returns the same cancellation result with scratch on or off",async()=>{
  const fixture=makeValidationPair({name:"coarse-scratch-cancel",width:160,height:120,texture:"low",transform:{dx:1,dy:1}},39113);
  const cancelled=()=>{const controller=new AbortController();controller.abort();return controller.signal;};
  const baseline=await trackPairWithDiagnostics(fixture.input,cancelled(),"m2",CONFIG);
  const candidate=await trackPairWithDiagnostics(fixture.input,cancelled(),"m2",{...CONFIG,coarseSearchScratchReuseEnabled:true});
  assert.deepEqual(candidate,baseline);
});
