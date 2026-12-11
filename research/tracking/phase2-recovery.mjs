// Frozen deterministic recovery candidates for the VF-046 Phase 2 synthetic study.
// This module produces review proposals only. It is not wired to M2 or extension code.
const finitePoint = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const median = xs => { const a=[...xs].sort((x,y)=>x-y), n=a.length; return n ? (n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2) : Infinity; };
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));

function similarityFit(points) {
  if (points.length < 3) return null;
  const ax=points.reduce((s,p)=>s+p.a.x,0)/points.length, ay=points.reduce((s,p)=>s+p.a.y,0)/points.length;
  const bx=points.reduce((s,p)=>s+p.b.x,0)/points.length, by=points.reduce((s,p)=>s+p.b.y,0)/points.length;
  let d=0,c=0,z=0;
  for(const p of points){const x=p.a.x-ax,y=p.a.y-ay,u=p.b.x-bx,v=p.b.y-by;d+=x*u+y*v;c+=x*v-y*u;z+=x*x+y*y;}
  if(z<1e-7)return null;
  const a=d/z,b=c/z,scale=Math.hypot(a,b);
  if(!Number.isFinite(scale)||scale<.4||scale>2)return null;
  const tx=bx-a*ax+b*ay,ty=by-b*ax-a*ay;
  return {scale, predict:p=>({x:a*p.x-b*p.y+tx,y:b*p.x+a*p.y+ty})};
}

function robustGlobal(anchors, threshold=4) {
  let best=null, count=0;
  for(let i=0;i<anchors.length;i++) for(let j=i+1;j<anchors.length;j++) {
    if(++count>300) break;
    const fit=similarityFit([anchors[i],anchors[j],anchors[(j+1)%anchors.length]]);
    if(!fit)continue;
    const inliers=anchors.filter(p=>dist(fit.predict(p.a),p.b)<=threshold);
    if(!best||inliers.length>best.inliers.length)best={inliers,fit};
  }
  if(!best||best.inliers.length<5)return null;
  const fit=similarityFit(best.inliers); if(!fit)return null;
  const residuals=best.inliers.map(p=>dist(fit.predict(p.a),p.b));
  return {...fit,inliers:best.inliers,residual:median(residuals),ratio:best.inliers.length/anchors.length};
}

function localTranslation(anchors, target, group) {
  const candidates=anchors.filter(p=>p.group===group);
  if(candidates.length<3)return null;
  const dx=median(candidates.map(p=>p.b.x-p.a.x)),dy=median(candidates.map(p=>p.b.y-p.a.y));
  const residual=median(candidates.map(p=>Math.hypot((p.b.x-p.a.x)-dx,(p.b.y-p.a.y)-dy)));
  return {point:{x:target.x+dx,y:target.y+dy},residual,ratio:candidates.length/Math.max(1,anchors.length),count:candidates.length};
}

export function recoverPhase2(input, candidate) {
  const anchors=(input.anchors??[]).filter(p=>p.trusted&&p.visible&&finitePoint(p.a)&&finitePoint(p.b));
  const global=robustGlobal(anchors), local=localTranslation(anchors,input.targetAnchor,input.targetGroup);
  const disagreement=global&&local?dist(global.predict(input.targetAnchor),local.point):null;
  let point=null,residual=Infinity,support=0,uncertainty=Infinity;
  if(candidate==="P2-GLOBAL-R1"&&global){point=global.predict(input.targetAnchor);residual=global.residual;support=global.inliers.length;uncertainty=residual*(1+Math.max(0,1-global.ratio));}
  if(candidate==="P2-LOCAL-R1"&&local){point=local.point;residual=local.residual;support=local.count;uncertainty=residual+8/Math.sqrt(local.count);}
  if(candidate==="P2-GLOBAL-LOCAL-R1"&&global&&local){
    const wg=1/Math.max(.25,global.residual),wl=1/Math.max(.25,local.residual+1);
    point={x:(global.predict(input.targetAnchor).x*wg+local.point.x*wl)/(wg+wl),y:(global.predict(input.targetAnchor).y*wg+local.point.y*wl)/(wg+wl)};
    residual=(global.residual*wg+local.residual*wl)/(wg+wl);support=Math.min(global.inliers.length,local.count);uncertainty=residual+8/Math.sqrt(support)+(disagreement??0)*.25;
  }
  if(candidate==="P2-GRAPH-R1"&&local){
    // Deterministic topology graph estimate: robust median of target-group relative edges.
    point=local.point; residual=local.residual; support=local.count;
    const edgeErrors=anchors.filter(p=>p.group===input.targetGroup).map(p=>dist({x:p.b.x-p.a.x,y:p.b.y-p.a.y}, {x:point.x-input.targetAnchor.x,y:point.y-input.targetAnchor.y}));
    uncertainty=median(edgeErrors)+8/Math.sqrt(support);
  }
  const feat={geometryResidualPx:residual,inlierRatio:global?.ratio??0,anchorReliability:anchors.length?anchors.reduce((s,p)=>s+p.reliability,0)/anchors.length:0,
    localTexture:input.localTexture,patchCorrelation:input.patchCorrelation,peakMargin:input.peakMargin,temporalConsistency:input.temporalConsistency,
    forwardBackwardConsistency:input.forwardBackwardConsistency,candidateDisagreement:disagreement,distanceFromTrustedAnchors:anchors.length?Math.min(...anchors.map(p=>dist(input.targetAnchor,p.a))):Infinity,
    support,uncertaintyPx:uncertainty};
  // Fixed abstention gate. Image/temporal scores are emitted for analysis, not treated as calibrated probabilities.
  const imageBad=input.localTexture<.08||input.patchCorrelation<.18||input.peakMargin<.06;
  const accept=point&&support>=5&&residual<=6&&uncertainty<=12&&Number.isFinite(point.x)&&Number.isFinite(point.y)&&
    point.x>=0&&point.y>=0&&point.x<input.width&&point.y<input.height&&input.temporalConsistency>=.2&&
    input.forwardBackwardConsistency<=5&&!imageBad&&(disagreement==null||disagreement<=22);
  return {candidate,status:accept?"RECOVERY_PROPOSAL":"ABSTAIN",proposal:accept?point:null,features:feat};
}

export const FAILURE_STAGES=Object.freeze(["seed-unavailable","seed-outside","first-loss","carried-loss","forward-lk-failure","backward-lk-failure","fb-rejection","ambiguity-rejection","low-texture","numerical-degeneracy","out-of-bounds","unknown"]);
export function analyzeFailureSequence(records) {
  const byId=new Map(), stageCounts=Object.fromEntries(FAILURE_STAGES.map(k=>[k,0])), firstLoss=[],carriedLoss=[],opportunities=[];
  stageCounts.ok=0;
  for(let r of records){
    if(r.stage!=="ok"&&!FAILURE_STAGES.includes(r.stage))r={...r,stage:"unknown"};
    stageCounts[r.stage]++; const arr=byId.get(r.semanticId)??[];arr.push(r);byId.set(r.semanticId,arr);
  }
  const survival=[];
  const ids=[...byId.keys()];
  for(const id of ids){let lost=false,count=0;for(const r of byId.get(id)){
    if(r.stage==="ok"){lost=false;count=0;continue;}
    if(!lost){lost=true;firstLoss.push({semanticId:id,frame:r.frame,stage:r.stage});}
    else {count++;}
    if(r.recoveryEligible)opportunities.push({semanticId:id,frame:r.frame});
  }if(count)carriedLoss.push({semanticId:id,count}); survival.push({semanticId:id,survived:!byId.get(id).some(r=>r.stage!=="ok")});}
  return {survival,firstLoss,carriedLoss,stageCounts,recoveryOpportunityCount:opportunities.length,lossBySemanticId:Object.fromEntries([...byId].map(([id,a])=>[id,a.filter(x=>x.stage!=="ok").length]))};
}
