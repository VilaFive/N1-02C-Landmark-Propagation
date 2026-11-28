import test from "node:test";
import assert from "node:assert/strict";
import {PROFILE_IDS,VF50_GROUPS,copyBaseline} from "../../../dist/packages/qc-core/src/index.js";
const seed={key:{sequenceId:"synthetic",frameIndex:0,revision:"a"},source:"mock",profile:"vf50",width:100,height:100,algorithm:"manual",faces:[{faceId:"f",points:[{semanticId:0,position:{x:10,y:20},visibility:"visible",state:"seed"},{semanticId:1,position:null,visibility:"outside",state:"seed"}]}]};
const next={sequenceId:"synthetic",frameIndex:1,revision:"b"};
test("provisional profile IDs",()=>assert.deepEqual(Object.values(VF50_GROUPS).flat(),PROFILE_IDS.vf50));
test("copy baseline preserves IDs, does not infer visibility or mutate seed",()=>{
 const r=copyBaseline(seed,next,100,100);assert.equal(r.status,"available");
 assert.deepEqual(r.frame.faces[0].points,[{semanticId:0,position:{x:10,y:20},visibility:"unknown",state:"review"},{semanticId:1,position:null,visibility:"unknown",state:"lost"}]);
 assert.equal(seed.faces[0].points[0].visibility,"visible");
 assert.equal(copyBaseline(r.frame,{...next,frameIndex:2},100,100).status,"unavailable");
});
test("reject wrong clip, skipped frame and changed dimensions",()=>{
 assert.equal(copyBaseline(seed,{...next,sequenceId:"other"},100,100).status,"unavailable");
 assert.equal(copyBaseline(seed,{...next,frameIndex:3},100,100).status,"unavailable");
 assert.equal(copyBaseline(seed,next,80,100).status,"unavailable");
});
