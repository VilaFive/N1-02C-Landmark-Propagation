import test from "node:test";
import assert from "node:assert/strict";
import {PROFILE_IDS,VF50_GROUPS,mapPrediction,reviewPriority} from "../../../dist/packages/qc-core/src/index.js";
const frame={key:{jobId:"mock",frameId:"1",revision:"1"},source:"mock",profile:"wflw98",width:100,height:100,modelVersion:"mock",mappingVersion:null,scoreMethod:null,scoreDirection:null,calibrationVersion:null,calibrationEvent:null,faces:[]};
test("face-only schema and VF50 group IDs",()=>{
 assert.equal(PROFILE_IDS.wflw98.length,98);
 assert.deepEqual(Object.values(VF50_GROUPS).flat(),PROFILE_IDS.vf50);
 assert.deepEqual(Object.keys(PROFILE_IDS).sort(),["vf50","wflw98"]);
});
test("unverified cross mapping is unavailable; native pass-through",()=>{
 assert.equal(mapPrediction(frame,"vf50").status,"unavailable");
 assert.equal(mapPrediction(frame,"wflw98").frame,frame);
});
test("placeholder never invents confidence or reports accepted points",()=>{
 assert.equal(reviewPriority({position:{x:1,y:2},rawScore:1,confidence:null}),"unknown");
 assert.equal(reviewPriority({position:null}),"missing");
});
