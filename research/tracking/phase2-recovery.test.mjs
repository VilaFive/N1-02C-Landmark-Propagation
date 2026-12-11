import test from "node:test";
import assert from "node:assert/strict";
import {recoverPhase2,analyzeFailureSequence,FAILURE_STAGES} from "./phase2-recovery.mjs";
import {summarizeCandidate} from "./phase2-metrics.mjs";

function sample(){const anchors=[];for(let i=0;i<20;i++){const a=i*Math.PI/10,x=100+Math.cos(a)*35,y=100+Math.sin(a)*35;anchors.push({semanticId:i+1,group:i%4,a:{x,y},b:{x:x+12,y:y-7},trusted:true,visible:true,reliability:.9});}
 return {anchors,targetAnchor:{x:100,y:100},targetGroup:0,width:256,height:256,localTexture:.8,patchCorrelation:.9,peakMargin:.7,temporalConsistency:.9,forwardBackwardConsistency:.5};}

test("all frozen candidates return deterministic isolated proposals on coherent synthetic motion",()=>{for(const id of ["P2-GLOBAL-R1","P2-LOCAL-R1","P2-GLOBAL-LOCAL-R1","P2-GRAPH-R1"]){const a=recoverPhase2(sample(),id),b=recoverPhase2(sample(),id);assert.deepEqual(a,b);assert.equal(a.status,"RECOVERY_PROPOSAL");assert.equal(a.proposal.x,112);assert.equal(a.proposal.y,93);assert.equal(a.features.heuristicConfidence,undefined);}});
test("baseline input is never mutated and proposal has no native annotation fields",()=>{const x=sample(),before=structuredClone(x),r=recoverPhase2(x,"P2-GLOBAL-LOCAL-R1");assert.deepEqual(x,before);assert.equal("visibility" in r,false);assert.equal("save" in r,false);});
test("weak visual evidence and temporal inconsistency abstain",()=>{const x=sample();x.localTexture=.01;assert.equal(recoverPhase2(x,"P2-GLOBAL-LOCAL-R1").status,"ABSTAIN");const y=sample();y.forwardBackwardConsistency=10;assert.equal(recoverPhase2(y,"P2-GLOBAL-LOCAL-R1").status,"ABSTAIN");});
test("insufficient anchors abstain",()=>{const x=sample();x.anchors=x.anchors.slice(0,3);assert.equal(recoverPhase2(x,"P2-GLOBAL-LOCAL-R1").status,"ABSTAIN");});
test("analyzer classifies first loss, carried loss, recovery opportunity, and unknown",()=>{const out=analyzeFailureSequence([{semanticId:7,frame:0,stage:"ok"},{semanticId:7,frame:1,stage:"forward-lk-failure",recoveryEligible:true},{semanticId:7,frame:2,stage:"carried-loss",recoveryEligible:true},{semanticId:8,frame:0,stage:"mystery"}]);assert.equal(out.firstLoss[0].frame,1);assert.equal(out.carriedLoss[0].count,1);assert.equal(out.recoveryOpportunityCount,2);assert.equal(out.stageCounts["unknown"],1);assert.equal(out.survival.find(x=>x.semanticId===7).survived,false);});
test("failure schema enumerates the required diagnostic stages",()=>{for(const s of ["seed-unavailable","seed-outside","first-loss","carried-loss","forward-lk-failure","backward-lk-failure","fb-rejection","ambiguity-rejection","low-texture","numerical-degeneracy","out-of-bounds","unknown"])assert.ok(FAILURE_STAGES.includes(s));});
test("metrics separate wrong-location recovery from negative-case false accept",()=>{const rows=[
 {eligible:true,candidates:{X:{status:"RECOVERY_PROPOSAL",errorPx:2,features:{uncertaintyPx:1}}}},
 {eligible:true,candidates:{X:{status:"RECOVERY_PROPOSAL",errorPx:8,features:{uncertaintyPx:2}}}},
 {eligible:true,candidates:{X:{status:"ABSTAIN",errorPx:null,features:{uncertaintyPx:Infinity}}}},
 {eligible:false,candidates:{X:{status:"RECOVERY_PROPOSAL",errorPx:1,features:{uncertaintyPx:2}}}},
 {eligible:false,candidates:{X:{status:"ABSTAIN",errorPx:null,features:{uncertaintyPx:Infinity}}}},
];const m=summarizeCandidate(rows,"X");assert.equal(m.pck2,1/3);assert.equal(m.pck5,1/3);assert.equal(m.precision,1/3);assert.equal(m.recall,1/3);assert.equal(m.coverage,2/3);assert.equal(m.falseRecoveries,2);assert.equal(m.falseRecoveryWrongLocation,1);assert.equal(m.falseAcceptNegative,1);assert.deepEqual(m.confusionMatrix,{positive:{truePositive:1,falseNegative:2},negative:{falsePositive:1,trueNegative:1},wrongLocationWithinEligible:1,denominators:{eligible:3,negative:2,allCases:5,accepted:3}});assert.equal(m.falseRecoveryRateIneligible,0.5);assert.equal(m.riskCoverageCurve.length,4);});
