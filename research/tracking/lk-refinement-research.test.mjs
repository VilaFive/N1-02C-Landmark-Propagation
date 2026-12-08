import assert from "node:assert/strict";
import test from "node:test";
import {buildPyramid,rgbaToGray,trackPointLK} from "../../dist/packages/qc-core/src/tracking/image.js";
import {makeValidationPair} from "./validation-fixtures.mjs";

async function pointFlow(effects,researchOptions={}){
  const fixture=makeValidationPair({name:"lk-refinement-test",width:256,height:192,texture:"random",
    transform:{dx:1,dy:0.35},effects},46601),signal=new AbortController().signal;
  const sourceGray=await rgbaToGray(fixture.input.previous.rgba,256,192,signal),targetGray=await rgbaToGray(fixture.input.next.rgba,256,192,signal);
  const source=await buildPyramid(sourceGray,3,21,signal),target=await buildPyramid(targetGray,3,21,signal);
  const seed=fixture.input.seed.faces[0].points[0],truth=fixture.expected[0].position;
  const flow=await trackPointLK(source,target,seed.position,21,30,0.01,1e-5,signal,{x:0,y:0},source.length-1,true,undefined,undefined,researchOptions);
  return {fixture,flow,truth};
}

test("LK research options preserve exact default predictions and reject unsafe damping",async()=>{
  const defaultRun=await pointFlow({}),explicitDefault=await pointFlow({}, {dampingFactor:1,photometricMode:"none"});
  assert.deepEqual(explicitDefault.flow,defaultRun.flow);
  await assert.rejects(()=>pointFlow({}, {dampingFactor:0}),/damping factor/);
  await assert.rejects(()=>pointFlow({}, {dampingFactor:1.1}),/damping factor/);
});

test("bounded affine patch compensation reduces a synthetic brightness-offset residual",async()=>{
  const effects={brightness:30};
  const baseline=await pointFlow(effects),normalized=await pointFlow(effects,{photometricMode:"affine-gain-bias"});
  assert.equal(baseline.flow.ok,true);
  assert.equal(normalized.flow.ok,true);
  const error=flow=>Math.hypot(flow.position.x-baseline.truth.x,flow.position.y-baseline.truth.y);
  assert.ok(error(normalized.flow)<=error(baseline.flow));
});
