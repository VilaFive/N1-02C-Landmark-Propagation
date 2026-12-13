// Browser-local research subset G1/G2 + temporal + reference patch re-detection.
// G3/G4/G5 Python research candidates are deliberately NOT advertised as JS parity.
import {runModel,features,validateAsset} from './model.mjs';
export const PIPELINE_VERSION='vf50-stgr-v2.0.1-research';
const finite=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const inside=(p,w,h)=>finite(p)&&p[0]>=0&&p[0]<w&&p[1]>=0&&p[1]<h;
const median=x=>{const y=x.slice().sort((a,b)=>a-b);return y.length%2?y[(y.length-1)/2]:(y[y.length/2-1]+y[y.length/2])/2;};
export function grayscale(rgba,width,height){
  if(rgba.length!==width*height*4)throw Error('Image dimensions differ');
  const g=new Float64Array(width*height);
  for(let i=0;i<g.length;i++)g[i]=(.299*rgba[i*4]+.587*rgba[i*4+1]+.114*rgba[i*4+2])/255;
  return g;
}
export function patch(gray,width,height,p,r=5){
  if(!finite(p)||p[0]-r<0||p[1]-r<0||p[0]+r+1>=width||p[1]+r+1>=height)return null;
  const out=[];
  for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
    const xx=p[0]+x,yy=p[1]+y,ix=Math.floor(xx),iy=Math.floor(yy),fx=xx-ix,fy=yy-iy;
    out.push((1-fy)*((1-fx)*gray[iy*width+ix]+fx*gray[iy*width+ix+1])+fy*((1-fx)*gray[(iy+1)*width+ix]+fx*gray[(iy+1)*width+ix+1]));
  }
  return out;
}
function stats(a){const mean=a.reduce((s,v)=>s+v,0)/a.length;return {mean,std:Math.sqrt(a.reduce((s,v)=>s+(v-mean)**2,0)/a.length)};}
export function ncc(a,b){
  if(!a||!b||a.length!==b.length)return null;
  const ma=stats(a).mean,mb=stats(b).mean;let dot=0,aa=0,bb=0;
  for(let i=0;i<a.length;i++){const x=a[i]-ma,y=b[i]-mb;dot+=x*y;aa+=x*x;bb+=y*y;}
  return aa*bb>1e-18?dot/Math.sqrt(aa*bb):null;
}
function peak(ref,gray,w,h,a,base,radius){
  const template=patch(ref,w,h,a);if(!template||stats(template).std<.012)return null;
  let best=null;
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
    const xy=[base[0]+dx,base[1]+dy],p=patch(gray,w,h,xy),v=ncc(template,p);
    if(v!==null && (!best||v>best.ncc))best={xy,ncc:v};
  }
  if(!best)return null;
  for(const step of [.5,.25]){const origin=best.xy;for(const [dx,dy] of [[-step,0],[step,0],[0,-step],[0,step]]){
    const q=[origin[0]+dx,origin[1]+dy],v=ncc(template,patch(gray,w,h,q));if(v!==null&&v>best.ncc)best={xy:q,ncc:v};
  }}
  return best;
}
export function exactEvidence(ref,gray,w,h,a,final,identity,frame,referenceFrame){
  const template=patch(ref,w,h,a),p=patch(gray,w,h,final),score=ncc(template,p);
  if(score===null||stats(template).std<.012||stats(p).std<.012)return null;
  let far=-Infinity;
  for(let dy=-6;dy<=6;dy++)for(let dx=-6;dx<=6;dx++)if(dx*dx+dy*dy>=9){
    const v=ncc(template,patch(gray,w,h,[final[0]+dx,final[1]+dy]));if(v!==null)far=Math.max(far,v);
  }
  // Reciprocal integer peak, matching Python's reverse search before refinement.
  let reverse=null;
  for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
    const v=ncc(p,patch(ref,w,h,[a[0]+dx,a[1]+dy]));if(v!==null&&(!reverse||v>reverse.score))reverse={score:v,dx,dy};
  }
  return {xy:final.slice(),identity:identity.slice(),frame,reference_frame:referenceFrame,ncc:score,
    margin:Number.isFinite(far)?score-far:0,texture:stats(p).std,reciprocal_error:reverse?Math.hypot(reverse.dx,reverse.dy):null};
}
export function evidencePasses(e,xy,identity,frame,referenceFrame,config){
  return !!e&&JSON.stringify(e.identity)===JSON.stringify(identity)&&e.frame===frame&&e.reference_frame===referenceFrame&&
    JSON.stringify(e.xy)===JSON.stringify(xy)&&e.ncc>=config.min_ncc&&e.margin>=config.min_margin&&e.texture>=config.min_texture&&
    e.reciprocal_error!==null&&e.reciprocal_error<=config.reciprocal_px;
}
function solve(a,b){
  a=a.map((r,i)=>[...r,b[i]]);const n=b.length;
  for(let k=0;k<n;k++){
    let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;
    if(Math.abs(a[pivot][k])<1e-9)return null;
    [a[k],a[pivot]]=[a[pivot],a[k]];const v=a[k][k];for(let j=k;j<=n;j++)a[k][j]/=v;
    for(let i=0;i<n;i++)if(i!==k){const f=a[i][k];for(let j=k;j<=n;j++)a[i][j]-=f*a[k][j];}
  }
  return a.map(r=>r[n]);
}
export function fitGlobal(anchor,observed,kind='G1'){
  const ids=anchor.flatMap((p,i)=>finite(p)&&finite(observed[i])?[i]:[]),minimum=kind==='G1'?3:4;
  if(ids.length<minimum)return null;
  const center=[0,1].map(k=>ids.reduce((s,i)=>s+anchor[i][k],0)/ids.length);
  const scale=Math.sqrt(ids.reduce((s,i)=>s+distance(anchor[i],center)**2,0)/ids.length);
  if(scale<3)return null;
  const x=ids.map(i=>[(anchor[i][0]-center[0])/scale,(anchor[i][1]-center[1])/scale]);
  const xx=x.reduce((s,p)=>s+p[0]**2,0),yy=x.reduce((s,p)=>s+p[1]**2,0),xy=x.reduce((s,p)=>s+p[0]*p[1],0);
  const delta=Math.sqrt((xx-yy)**2+4*xy*xy),small=(xx+yy-delta)/2,big=(xx+yy+delta)/2;
  if(small<.000625||Math.sqrt(big/small)>50)return null;
  const condition=Math.sqrt(big/small);let weights=ids.map(()=>1),beta,errors;
  const evaluate=(q,b)=>kind==='G1'?[b[0]*q[0]-b[1]*q[1]+b[2],b[1]*q[0]+b[0]*q[1]+b[3]]:
    [b[0]*q[0]+b[1]*q[1]+b[2],b[3]*q[0]+b[4]*q[1]+b[5]];
  for(let iteration=0;iteration<7;iteration++){
    const n=kind==='G1'?4:6,normal=Array.from({length:n},()=>Array(n).fill(0)),rhs=Array(n).fill(0);
    ids.forEach((id,i)=>{
      const [u,v]=x[i],rows=kind==='G1'?[[u,-v,1,0],[v,u,0,1]]:[[u,v,1,0,0,0],[0,0,0,u,v,1]];
      rows.forEach((row,k)=>{for(let a=0;a<n;a++){rhs[a]+=weights[i]*row[a]*observed[id][k];for(let b=0;b<n;b++)normal[a][b]+=weights[i]*row[a]*row[b];}});
    });
    beta=solve(normal,rhs);if(!beta)return null;
    errors=ids.map((id,i)=>distance(evaluate(x[i],beta),observed[id]));weights=errors.map(e=>Math.min(1,1.5/Math.max(e,1e-8)));
  }
  const support=ids.filter((_,i)=>errors[i]<=3);
  const det=kind==='G1'?(beta[0]**2+beta[1]**2)/scale**2:(beta[0]*beta[4]-beta[1]*beta[3])/scale**2;
  const norm2=kind==='G1'?2*(beta[0]**2+beta[1]**2)/scale**2:(beta[0]**2+beta[1]**2+beta[3]**2+beta[4]**2)/scale**2;
  const disc=Math.sqrt(Math.max(0,norm2**2-4*det**2)),svmin=Math.sqrt(Math.max(0,(norm2-disc)/2)),svmax=Math.sqrt((norm2+disc)/2);
  if(support.length<minimum||median(errors)>2.5||det<=0||svmin<.35||svmax>2.2)return null;
  return {project:p=>evaluate([(p[0]-center[0])/scale,(p[1]-center[1])/scale],beta),support,residual:median(errors),condition,
    uncertainty:Math.max(.4,median(errors)),method:kind};
}
export class BrowserRecoveryV2{
  constructor({seedGray,seed,width,height,identity,config,asset=null,threshold=0,configHash,seedVisibility=Array(50).fill('unknown')}){
    if(seed.length!==50||identity.length!==5||seedGray.length!==width*height)throw Error('Invalid seed/identity');
    if(asset)validateAsset(asset,configHash);
    this.w=width;this.h=height;this.identity=identity.slice();this.config=config;this.asset=asset;this.threshold=threshold;
    this.seed=seed.map(p=>p?.slice()??null);this.references=[{gray:seedGray.slice(),xy:this.seed,frame:0}];this.frame=-1;
    this.visibility=seedVisibility;this.closed=false;this.history=Array(50).fill(null);this.velocity=Array.from({length:50},()=>[0,0]);this.age=Array(50).fill(0);
  }
  invalidate(){this.closed=true;this.references=[];this.history=[];}
  step(gray,m2,identity,frame,{signal=null,nativeIds=new Set(),residual=false}={}){
    const start=performance.now();
    if(signal?.aborted||JSON.stringify(identity)!==JSON.stringify(this.identity)||frame!==this.frame+1){this.invalidate();throw Error('cancelled-or-stale');}
    if(this.closed||gray.length!==this.w*this.h||m2.length!==50)throw Error('Invalid session');
    if(m2.some(p=>p!==null&&!inside(p,this.w,this.h)))throw Error('Malformed M2');
    const prediction=m2.map(p=>p?.slice()??null),proposals=[],rejections={},bump=k=>rejections[k]=(rejections[k]??0)+1;
    const refs=this.references.filter(r=>r.frame===0||frame-r.frame<=this.config.memory.max_machine_age).slice().reverse();
    const fits=refs.map(ref=>({ref,fits:['G1','G2'].map(kind=>fitGlobal(ref.xy,m2,kind)).filter(Boolean)}));
    const scale=finite(this.seed[14])&&finite(this.seed[18])&&finite(this.seed[22])&&finite(this.seed[26])?
      distance([(this.seed[14][0]+this.seed[18][0])/2,(this.seed[14][1]+this.seed[18][1])/2],[(this.seed[22][0]+this.seed[26][0])/2,(this.seed[22][1]+this.seed[26][1])/2]):NaN;
    for(let i=0;i<50;i++)if(!m2[i]&&frame>0&&Number.isFinite(scale)&&scale>1){
      if(nativeIds.has(i)||this.visibility[i]==='outside'){bump('native-or-outside');continue;}
      const options=[];
      const chosen=fits.filter(({ref})=>finite(ref.xy[i])).slice(0,1),rootFit=fits.find(({ref})=>ref.frame===0);
      if(rootFit&&finite(rootFit.ref.xy[i])&&!chosen.some(({ref})=>ref.frame===0))chosen.push(rootFit);
      for(const {ref,fits:fs} of chosen)for(const fit of fs)if(finite(ref.xy[i]))options.push({ref,c:{xy:fit.project(ref.xy[i]),method:fit.method,support:fit.support,
        residual:fit.residual,condition:fit.condition,uncertainty:fit.uncertainty,referenceFrame:ref.frame}});
      if(finite(this.history[i])&&this.age[i]<12)options.push({ref:this.references[0],c:{xy:this.history[i].map((v,k)=>v+this.velocity[i][k]),method:'TEMPORAL',support:[],
        residual:0,condition:1,uncertainty:1+this.age[i],referenceFrame:0}});
      const distinct=[];for(const option of options)if(!distinct.some(o=>o.ref.frame===option.ref.frame&&distance(o.c.xy,option.c.xy)<.6))distinct.push(option);
      const accepted=[];
      for(const {ref,c} of distinct.slice(0,4)){
        if(signal?.aborted){this.invalidate();throw Error('cancelled');}
        const base=c.xy.slice(),radius=Math.max(4,Math.min(this.config.matching.max_radius,Math.floor(3+c.uncertainty+(frame-ref.frame)*.15+scale*.02)));
        const match=peak(ref.gray,gray,this.w,this.h,ref.xy[i],base,radius);if(!match){bump('poor-texture');continue;}
        c.xy=match.xy;c.local_consistency=distance(base,c.xy);
        c.evidence=exactEvidence(ref.gray,gray,this.w,this.h,ref.xy[i],c.xy,identity,frame,ref.frame);
        const f=features(c,frame),out=this.asset?runModel(this.asset,f):{score:1,residual:[0,0],sigma:0};
        if(residual){c.xy=c.xy.map((v,k)=>v+out.residual[k]);c.evidence=exactEvidence(ref.gray,gray,this.w,this.h,ref.xy[i],c.xy,identity,frame,ref.frame);}
        if((this.asset&&this.threshold>=1)||out.score<this.threshold||c.uncertainty+out.sigma>8||!inside(c.xy,this.w,this.h)||c.local_consistency>Math.max(3,Math.min(8,2*c.uncertainty))||
          !evidencePasses(c.evidence,c.xy,identity,frame,ref.frame,this.config.matching)){bump('rejected');continue;}
        accepted.push({...c,quality:c.evidence.ncc+c.evidence.margin-.015*c.uncertainty,features:f});
      }
      accepted.sort((a,b)=>b.quality-a.quality);const best=accepted[0];
      if(best&&!accepted.slice(1).some(c=>distance(c.xy,best.xy)>4&&Math.abs(c.quality-best.quality)<.08)){
        prediction[i]=best.xy;proposals.push({...best,semanticId:i,visibility:'unknown',autoApply:false,humanReviewRequired:true});
      }
    }
    for(let i=0;i<50;i++){
      if(prediction[i]){if(this.history[i])this.velocity[i]=prediction[i].map((v,k)=>.5*this.velocity[i][k]+.5*(v-this.history[i][k]));this.history[i]=prediction[i].slice();}
      this.age[i]=m2[i]?0:this.age[i]+1;
    }
    if(frame%8===0&&frame>0&&m2.filter(Boolean).length>=35){
      this.references.push({gray:gray.slice(),xy:m2.map(p=>p?.slice()??null),frame});
      if(this.references.length>4)this.references.splice(1,1);
    }
    this.frame=frame;
    return {prediction,proposals,rejections,milliseconds:performance.now()-start,version:PIPELINE_VERSION,capabilities:['G1','G2','TEMPORAL','KEYFRAMES'],
      referenceBytes:this.references.reduce((s,r)=>s+r.gray.byteLength+800,0)};
  }
}
