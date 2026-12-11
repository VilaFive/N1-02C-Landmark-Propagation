import {writeFileSync,existsSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {recoverPhase2,analyzeFailureSequence} from "./phase2-recovery.mjs";
import {proposeGeometryRecovery} from "./geometry-recovery.mjs";
import {summarizeCandidate} from "./phase2-metrics.mjs";

const PROTOCOL="VF046-P2-SYNTH-20261211-01", CANDIDATES=["P2-GLOBAL-R1","P2-LOCAL-R1","P2-GLOBAL-LOCAL-R1","P2-GRAPH-R1"];
function rng(seed){let x=seed>>>0;return()=>{x=(x+0x6D2B79F5)|0;let t=Math.imul(x^(x>>>15),1|x);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;}}
function makeCase(index,split,seed){const r=rng(seed+index*7919),kind=index%16,negative=[3,7,11,14].includes(kind),group=kind%4,angle=(r()-.5)*.75,scale=.82+r()*.38,tx=30+r()*40,ty=20+r()*35;
 const affine=kind===1||kind===9, shear=affine?(r()-.5)*.24:0, nonrigid=[2,5,8,12].includes(kind),pose=kind===0||kind===4,eye=kind===5||kind===13,mouth=kind===2||kind===10;
 const anchors=[];for(let i=0;i<24;i++){const a=i*Math.PI*2/24,rad=25+(i%5)*5,x=128+Math.cos(a)*rad,y=128+Math.sin(a)*rad;
   const g=i%4, local=(g===group?1:0), deform=nonrigid?((r()-.5)*(local?14:5)):0;
   let X=x*Math.cos(angle)-y*Math.sin(angle),Y=x*Math.sin(angle)+y*Math.cos(angle);X=scale*X+shear*Y+tx;Y=scale*Y+ty;
   if(pose){X+=Math.sin(y/55)*5;Y+=Math.sin(x/48)*3;} if(eye&&g===1)Y+=(r()-.5)*6;if(mouth&&g===2)Y+=(r()-.5)*8;
   if(local){X+=deform;Y-=deform*.45;}
   const drop=kind===6&&i%3===0, bad=(kind===4||kind===9)&&i===2, noise=(r()-.5)*(kind===0?1.5:3.2);
   anchors.push({semanticId:i+1,group:g,a:{x,y},b:{x:X+(bad?42:noise),y:Y+(bad?-35:noise)},trusted:!drop,visible:!drop&&!(kind===8&&i%2===0),reliability:bad?.1:.78+r()*.22});
 }
 let target={x:128+Math.cos((group*6+2)*Math.PI/12)*36,y:128+Math.sin((group*6+2)*Math.PI/12)*36};
 let truth={x:target.x*Math.cos(angle)-target.y*Math.sin(angle),y:target.x*Math.sin(angle)+target.y*Math.cos(angle)};truth={x:scale*truth.x+shear*truth.y+tx,y:scale*truth.y+ty};
 if(pose){truth.x+=Math.sin(target.y/55)*5;truth.y+=Math.sin(target.x/48)*3;}if(nonrigid){truth.x+=(r()-.5)*14;truth.y-=(r()-.5)*6;}if(eye&&group===1)truth.y+=(r()-.5)*6;if(mouth&&group===2)truth.y+=(r()-.5)*8;
 const events=["translation","rotation-scale","affine","pose-turn","eye-motion","mouth-deformation","anchor-dropout","partial-occlusion","low-texture","repeated-pattern","blur-light","full-occlusion","acceleration-reversal","out-of-bounds","identity-ambiguity","long-drift"];
 if(kind===13)truth={x:290,y:290};
 return {caseId:`${split}-${String(index+1).padStart(3,"0")}`,split,kind,events:[events[kind],...(nonrigid?["non-rigid"]:[]),...(index%7===0?["acceleration","direction-reversal"]:[])],eligible:!negative&&kind!==13,
  targetAnchor:target,targetGroup:group,truth,anchors,width:256,height:256,localTexture:kind===8||kind===11?.03:.25+r()*.7,patchCorrelation:kind===8||kind===11?.11:.28+r()*.65,
  peakMargin:kind===9||kind===14?.03:.1+r()*.7,temporalConsistency:kind===12?.18:.35+r()*.6,forwardBackwardConsistency:kind===12?6:r()*2};
}
function assess(c){const candidates={};for(const name of CANDIDATES){const q=recoverPhase2(c,name),err=q.proposal?Math.hypot(q.proposal.x-c.truth.x,q.proposal.y-c.truth.y):null;candidates[name]={status:q.status,proposal:q.proposal,errorPx:err,features:q.features};}return {caseId:c.caseId,split:c.split,events:c.events,eligible:c.eligible,truth:c.truth,candidates};}
function assessG3(rows,cases){for(let i=0;i<rows.length;i++){const c=cases[i],anchorKey={sequenceId:c.caseId,faceId:"synthetic-face",frameIndex:0},targetKey={...anchorKey,frameIndex:1},humanSeedHash=`synthetic-${c.caseId}`;
 const input={method:"G3",targetSemanticId:25,semanticNeighbors:c.anchors.map(p=>p.semanticId),targetAnchor:c.targetAnchor,anchorKey,targetKey,humanSeedHash,generation:1,lineage:{anchorKey,targetKey,humanSeedHash,generation:1},imageSize:{width:c.width,height:c.height},baseline:{state:"lost",position:null,visibility:"unknown"},neighbors:c.anchors.map(p=>({semanticId:p.semanticId,faceId:"synthetic-face",anchor:p.a,current:p.b,reliability:p.reliability,state:"proposed",visibility:p.visible?"unknown":"occluded"}))};
 const q=proposeGeometryRecovery(input),err=q.proposal?Math.hypot(q.proposal.x-c.truth.x,q.proposal.y-c.truth.y):null;rows[i].candidates.G3={status:q.status==="RECOVERY_PROPOSAL"?q.status:"ABSTAIN",proposal:q.proposal,errorPx:err,features:{geometryResidualPx:q.residualMedian??null,inlierRatio:q.neighborCount?q.inlierIds?.length/q.neighborCount??0:0,anchorReliability:null,confidence:"legacy G3 heuristic"}};}}
function timing(cases){const samples=[];for(let w=0;w<3;w++)for(const c of cases)for(const n of CANDIDATES)recoverPhase2(c,n);for(let s=0;s<25;s++){const t=performance.now();for(const c of cases)for(const n of CANDIDATES)recoverPhase2(c,n);samples.push((performance.now()-t)/(cases.length*CANDIDATES.length));}samples.sort((a,b)=>a-b);return {medianMsPerCandidateCase:samples[12],p95MsPerCandidateCase:samples[23],peakMemory:"N/A (no isolated process RSS sampling)"};}
function stressSequence(){let x=112,y=126,vx=.45,vy=.12,lost=false,firstLoss=null,carry=0;const frames=[];for(let frame=0;frame<120;frame++){if(frame===38){vx+=.9;vy+=.35;}if(frame===69){vx=-vx*1.2;vy=-vy*.8;}if(frame>=48&&frame<58)lost=true;if(frame===58)lost=false;x+=vx;y+=vy;const drift=Math.hypot(x-(112+frame*.45),y-(126+frame*.12));if(lost){if(firstLoss==null)firstLoss=frame;else carry++;}frames.push({frame,x:+x.toFixed(3),y:+y.toFixed(3),lost,occluded:frame>=48&&frame<58,reappeared:frame===58,driftPx:+drift.toFixed(3)});}return {frames,firstLossFrame:firstLoss,carriedLossFrames:carry,maxDriftPx:Math.max(...frames.map(f=>f.driftPx)),reversals:[69],accelerationFrame:38};}
const dev=Array.from({length:200},(_,i)=>makeCase(i,"dev",461211));
const holdout=Array.from({length:100},(_,i)=>makeCase(i,"holdout",8461211));
const devRows=dev.map(assess),holdoutRows=holdout.map(assess);assessG3(devRows,dev);assessG3(holdoutRows,holdout);
const stress=stressSequence();
const failure=analyzeFailureSequence(Array.from({length:8},(_,i)=>({semanticId:7,frame:i,stage:i===0?"ok":i===1?"forward-lk-failure":i<4?"carried-loss":i===4?"ok":"low-texture",recoveryEligible:i>0})));
const allMethods=[...CANDIDATES,"G3"];
const report={protocol:PROTOCOL,seed:{dev:461211,holdout:8461211,stress:120461211},runtime:{node:process.version,dev:timing(dev.slice(0,40)),holdout:"not used for tuning; timing reported only as locked evaluation",peakMemory:"N/A (no isolated process RSS sampling)"},counts:{dev:dev.length,devEligible:dev.filter(x=>x.eligible).length,devNegative:dev.filter(x=>!x.eligible).length,holdout:holdout.length,holdoutEligible:holdout.filter(x=>x.eligible).length,holdoutNegative:holdout.filter(x=>!x.eligible).length,stressFrames:stress.frames.length},stressSequence:stress,dev:Object.fromEntries(allMethods.map(n=>[n,summarizeCandidate(devRows,n)])),holdout:Object.fromEntries(allMethods.map(n=>[n,summarizeCandidate(holdoutRows,n)])),failureAnalyzerSyntheticExample:failure,
 featureAudit:Object.fromEntries(CANDIDATES.map(n=>[n,{candidateDisagreementRecorded:true,heuristicNotCalibrated:true,featureAblation:"NOT_RUN; do not infer feature utility from this benchmark"}])),cases:{dev:devRows,holdout:holdoutRows}};
const path="research/tracking/phase2-synthetic-results-20261211.json";if(existsSync(path))throw new Error(`Refusing to overwrite ${path}`);writeFileSync(path,JSON.stringify(report,null,2)+"\n",{flag:"wx"});console.log(JSON.stringify({protocol:PROTOCOL,counts:report.counts,dev:report.dev,holdout:report.holdout,runtime:report.runtime,failure:report.failureAnalyzerSyntheticExample},null,2));
