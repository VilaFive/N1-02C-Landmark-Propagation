import test from "node:test";
import assert from "node:assert/strict";
import {evaluate,propose,PROFILE_IDS,VF50_GROUPS,COCO17_NAMES,HUMANPOSE17_NAMES} from "../../../dist/packages/qc-core/src/index.js";
const sample={key:{jobId:"mock",frameId:"1",revision:"a"},profile:"vf50",source:"mock",coverage:"full",phase:"stable",width:1280,height:720,objects:[]};
test("profile IDs and image vs anatomy conventions",()=>{
 assert.deepEqual(Object.values(VF50_GROUPS).flat(),PROFILE_IDS.vf50);
 assert.equal(PROFILE_IDS.humanpose17[0],1);assert.equal(PROFILE_IDS.coco17[0],0);
 assert.equal(HUMANPOSE17_NAMES[1],"right_eye");assert.equal(COCO17_NAMES[1],"left_eye");
});
test("partial/unstable/unsupported snapshots do not claim success",()=>{
 for(const s of [{...sample,coverage:"partial"},{...sample,phase:"editing"},{...sample,profile:"unsupported"},{...sample,width:0}]){
  assert.equal(evaluate(s).status,"unavailable");
 }
});
test("stale or unknown finding cannot generate proposal",()=>{
 assert.equal(propose(sample,{id:"unknown",fingerprint:"old"}).status,"unavailable");
});
