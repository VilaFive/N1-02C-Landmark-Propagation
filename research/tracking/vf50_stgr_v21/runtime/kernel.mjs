// Canonical browser-local numerical engine, also called by the Python research runner.
// No DOM, network, labels, hidden hooks or annotation writes.
import {runModel,validateAsset} from '../../vf50_stgr/runtime/model.mjs';
export const VERSION='vf50-stgr-2.1.0-research';
export const GROUPS=[[0,5],[5,10],[10,14],[14,22],[22,30],[30,42],[42,50]];
export const finite=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const median=a=>{const x=a.slice().sort((a,b)=>a-b);return x.length%2?x[(x.length-1)/2]:(x[x.length/2-1]+x[x.length/2])/2;};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const inside=(p,w,h)=>finite(p)&&p[0]>=0&&p[0]<w&&p[1]>=0&&p[1]<h;
const huber=(r,d=2)=>Math.abs(r)<=d?r*r/2:d*(Math.abs(r)-d/2);
const softmax=x=>{const m=Math.max(...x),v=x.map(y=>Math.exp(y-m)),s=v.reduce((a,b)=>a+b,0);return v.map(y=>y/s);};
export function grayRGBA(rgba,w,h){
 if(rgba.length!==w*h*4)throw Error('RGBA length');const out=new Float64Array(w*h);
 for(let i=0;i<out.length;i++)out[i]=(.299*rgba[i*4]+.587*rgba[i*4+1]+.114*rgba[i*4+2])/255;
 return out;
}
export function solve(matrix,rhs){
 const a=matrix.map((r,i)=>[...r,rhs[i]]),n=rhs.length;
 for(let k=0;k<n;k++){
  let p=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;
  if(Math.abs(a[p][k])<1e-10)return null;
  [a[p],a[k]]=[a[k],a[p]];const v=a[k][k];for(let j=k;j<=n;j++)a[k][j]/=v;
  for(let i=0;i<n;i++)if(i!==k){const f=a[i][k];for(let j=k;j<=n;j++)a[i][j]-=f*a[k][j];}
 }
 return a.map(r=>r[n]);
}
function leastSquares(x,y,weights,regularization=0){
 const n=x[0].length,a=Array.from({length:n},()=>Array(n).fill(0)),b=Array(n).fill(0);
 x.forEach((row,i)=>{const w=weights?.[i]??1;for(let j=0;j<n;j++){b[j]+=w*row[j]*y[i];for(let k=0;k<n;k++)a[j][k]+=w*row[j]*row[k];}});
 for(let j=0;j<n-1;j++)a[j][j]+=regularization;
 return solve(a,b);
}
const apply=(pose,p)=>[pose.center[0]+pose.A[0]*(p[0]-pose.origin[0])+pose.A[1]*(p[1]-pose.origin[1]),
 pose.center[1]+pose.A[2]*(p[0]-pose.origin[0])+pose.A[3]*(p[1]-pose.origin[1])];
export {apply};
export function fitGeometry(anchor,observed,kind='similarity',query=null){
 let ids=anchor.flatMap((p,i)=>finite(p)&&finite(observed[i])?[i]:[]);const min=kind==='similarity'?3:4;
 if(ids.length<min)return null;
 const origin=[0,1].map(k=>ids.reduce((s,i)=>s+anchor[i][k],0)/ids.length),scale=Math.sqrt(ids.reduce((s,i)=>s+dist(anchor[i],origin)**2,0)/ids.length);
 if(scale<3)return null;
 const x=ids.map(i=>anchor[i].map((v,k)=>(v-origin[k])/scale));
 const xx=x.reduce((s,p)=>s+p[0]**2,0),yy=x.reduce((s,p)=>s+p[1]**2,0),xy=x.reduce((s,p)=>s+p[0]*p[1],0),d=Math.sqrt((xx-yy)**2+4*xy*xy);
 const small=(xx+yy-d)/2,big=(xx+yy+d)/2,condition=Math.sqrt(big/Math.max(small,1e-12));
 if(small<.0025||condition>35)return null;
 let weights=ids.map(i=>query?1/(1+dist(anchor[i],query)**2/400):1),pose,errors;
 for(let it=0;it<6;it++){
  if(kind==='similarity'){
   const rows=[],target=[],ws=[];ids.forEach((id,j)=>{const [u,v]=x[j];rows.push([u,-v,1,0],[v,u,0,1]);target.push(...observed[id]);ws.push(weights[j],weights[j]);});
   const b=leastSquares(rows,target,ws);if(!b)return null;
   pose={A:[b[0]/scale,-b[1]/scale,b[1]/scale,b[0]/scale],center:[b[2],b[3]],origin};
  }else{
   const rows=x.map(p=>[...p,1]),bx=leastSquares(rows,ids.map(i=>observed[i][0]),weights,.0001),by=leastSquares(rows,ids.map(i=>observed[i][1]),weights,.0001);
   if(!bx||!by)return null;pose={A:[bx[0]/scale,bx[1]/scale,by[0]/scale,by[1]/scale],center:[bx[2],by[2]],origin};
  }
  errors=ids.map(i=>dist(apply(pose,anchor[i]),observed[i]));weights=errors.map((e,j)=>Math.min(1,1.5/Math.max(e,1e-9))*(query?1/(1+dist(anchor[ids[j]],query)**2/400):1));
 }
 const a=pose.A,det=a[0]*a[3]-a[1]*a[2],norm=a.reduce((s,v)=>s+v*v,0),disc=Math.sqrt(Math.max(0,norm*norm-4*det*det));
 const lo=Math.sqrt(Math.max(0,(norm-disc)/2)),hi=Math.sqrt((norm+disc)/2),support=ids.filter((_,j)=>errors[j]<=3);
 if(det<=0||lo<.35||hi>2.2||support.length<min||median(errors)>2.5)return null;
 return {...pose,support,condition,residual:median(errors),sigma:Math.max(.4,median(errors)),scale,kind};
}

export class LandmarkMemory{
 constructor({max_depth=3,max_independent_age=24,max_sigma=5}={}){
  this.max_depth=max_depth;this.max_independent_age=max_independent_age;this.max_sigma=max_sigma;
  this.points=Array.from({length:50},()=>({xy:null,velocity:[0,0],acceleration:[0,0],velocity_ready:false,
   position_frame:null,last_m2:null,last_image:null,last_independent:null,updated:null,sigma:.5,depth:0,
   successes:0,failures:0,episode:0,state:'UNRESOLVED',reference:null}));
 }
 age(i,frame,kind){const previous=this.points[i][{m2:'last_m2',image:'last_image',independent:'last_independent'}[kind]];return previous===null?null:frame-previous;}
 observe(i,xy,frame,{source='machine',parent_depth=0,independent=false,reference=null,sigma=.5}={}){
  const p=this.points[i];if(p.updated!==null&&frame<=p.updated)throw Error('Duplicate/noncausal update');
  if(!finite(xy)||!Number.isFinite(sigma)||sigma<0)throw Error('Invalid measurement');
  if(!['m2','human-reference','machine','independent-revalidated'].includes(source))throw Error('Invalid source');
  if(independent&&source==='machine')throw Error('Machine lineage is not independent evidence');
  const depth=independent||source==='m2'?0:parent_depth+1;if(depth>this.max_depth)return false;
  if(p.xy){const dt=frame-p.position_frame,measured=xy.map((v,k)=>(v-p.xy[k])/dt),previous=p.velocity.slice();
   p.velocity=p.velocity_ready?previous.map((v,k)=>.6*v+.4*measured[k]):measured;
   p.acceleration=previous.map((v,k)=>p.velocity_ready?clamp(.5*p.acceleration[k]+.5*(p.velocity[k]-v)/dt,-1,1):0);p.velocity_ready=true;}
  Object.assign(p,{xy:xy.slice(),position_frame:frame,updated:frame,depth,sigma,reference,failures:0,successes:p.successes+1,state:source==='m2'?'TRACKED':'MACHINE_RECOVERED'});
  if(source==='m2')p.last_m2=frame;else p.last_image=frame;
  if(independent){p.last_independent=frame;p.last_image=frame;}return true;
 }
 fail(i,frame){const p=this.points[i];if(p.updated!==null&&frame<=p.updated)throw Error('Duplicate/noncausal update');
  if(!p.failures)p.episode++;Object.assign(p,{updated:frame,failures:p.failures+1,successes:0,state:'TEMPORARILY_LOST'});}
 forecast(i,frame){const p=this.points[i];if(!p.xy)return null;const dt=frame-p.position_frame;if(dt<0)throw Error('Future state');
  const age=this.age(i,frame,'independent'),sigma=Math.sqrt(p.sigma*p.sigma+.3*dt*dt+.02*(age??0));
  const m2Age=this.age(i,frame,'m2'),stale=age===null||age>this.max_independent_age;
  if(p.depth>=this.max_depth||sigma>this.max_sigma||(stale&&(m2Age===null||m2Age>this.max_independent_age)))return null;
  return {xy:p.xy.map((v,k)=>v+p.velocity[k]*dt+.5*p.acceleration[k]*dt*dt),sigma,depth:p.depth,dt,independent_age:age};}
}

function pixel(gray,w,h,x,y){
 if(x<0||y<0||x+1>=w||y+1>=h)return null;const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
 return (1-fy)*((1-fx)*gray[iy*w+ix]+fx*gray[iy*w+ix+1])+fy*((1-fx)*gray[(iy+1)*w+ix]+fx*gray[(iy+1)*w+ix+1]);
}
function template(gray,w,h,anchor,r=4){
 const samples=[],offsets=[];let sum=0;
 for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const v=pixel(gray,w,h,anchor[0]+dx,anchor[1]+dy);if(v===null)return null;samples.push(v);offsets.push([dx,dy]);sum+=v;}
 const mean=sum/samples.length,z=samples.map(v=>v-mean),norm=Math.sqrt(z.reduce((s,v)=>s+v*v,0));
 return {z,offsets,norm,texture:norm/Math.sqrt(z.length)};
}
function correlate(t,gray,w,h,xy,A=[1,0,0,1]){
 if(!t||!finite(xy)||t.texture<.012)return null;
 let sum=0,sq=0,dot=0;
 for(let j=0;j<t.z.length;j++){
  const [dx,dy]=t.offsets[j],v=pixel(gray,w,h,xy[0]+A[0]*dx+A[1]*dy,xy[1]+A[2]*dx+A[3]*dy);
  if(v===null)return null;sum+=v;sq+=v*v;dot+=v*t.z[j];
 }
 const variance=sq-sum*sum/t.z.length,norm=Math.sqrt(Math.max(0,variance));
 return norm>1e-8?{ncc:dot/(t.norm*norm),texture:norm/Math.sqrt(t.z.length)}:null;
}
export function matchPatch(t,gray,w,h,base,A,radius=6){
 let best=null;const scores=[];
 const probe=xy=>{const e=correlate(t,gray,w,h,xy,A);if(e){const q={...e,xy};scores.push(q);if(!best||q.ncc>best.ncc)best=q;}};
 // Coarse coverage is uniform, followed by bounded local refinements.
 for(let dy=-radius;dy<=radius;dy+=2)for(let dx=-radius;dx<=radius;dx+=2)probe([base[0]+dx,base[1]+dy]);
 if(!best)return null;
 for(const step of [1,.5,.25]){const p=best.xy.slice();for(let dy=-step;dy<=step;dy+=step)for(let dx=-step;dx<=step;dx+=step)probe([p[0]+dx,p[1]+dy]);}
 const far=scores.filter(q=>dist(q.xy,best.xy)>=3);return {...best,margin:far.length?best.ncc-Math.max(...far.map(q=>q.ncc)):0};
}
export function exactEvidence(ref,gray,w,h,id,final,A,identity,frame,radius=4){
 const t=ref.templates[id],at=correlate(t,gray,w,h,final,A);if(!at)return null;
 let far=-Infinity;
 for(let dy=-6;dy<=6;dy+=2)for(let dx=-6;dx<=6;dx+=2)if(dx*dx+dy*dy>=9){const e=correlate(t,gray,w,h,[final[0]+dx,final[1]+dy],A);if(e)far=Math.max(far,e.ncc);}
 // Reciprocal displacement is measured against warped current patch, not a
 // different forward peak. Identity/revision/frame/reference/xy bind together.
 const samples=[],offsets=[];let sum=0;
 for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
  const v=pixel(gray,w,h,final[0]+A[0]*dx+A[1]*dy,final[1]+A[2]*dx+A[3]*dy);if(v===null)return null;samples.push(v);offsets.push([dx,dy]);sum+=v;}
 const mean=sum/samples.length,z=samples.map(v=>v-mean),norm=Math.sqrt(z.reduce((a,b)=>a+b*b,0));
 const reverseTemplate={z,offsets,norm,texture:norm/Math.sqrt(z.length)};
 let reverse={score:-Infinity,dx:0,dy:0};
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
  const shifted=correlate(reverseTemplate,ref.gray,w,h,[ref.xy[id][0]+dx,ref.xy[id][1]+dy]);
  if(shifted&&shifted.ncc>reverse.score)reverse={score:shifted.ncc,dx,dy};
 }
 return {...at,margin:Number.isFinite(far)?at.ncc-far:0,reciprocal:Math.hypot(reverse.dx,reverse.dy),
  xy:final.slice(),identity:identity.slice(),frame,reference:ref.frame,root:ref.rootHash};
}
function evidencePasses(e,c,identity,frame,config){
 return !!e&&same(e.xy,c.xy)&&same(e.identity,identity)&&e.frame===frame&&e.reference===c.ref.frame&&
  e.ncc>=config.min_ncc&&e.margin>=config.min_margin&&e.texture>=config.min_texture&&e.reciprocal<=config.reciprocal_px;
}

export class ReferenceBank{
 constructor(gray,seed,identity,w,h,config){this.w=w;this.h=h;this.identity=identity.slice();this.config=config;this.closed=false;this.frames=[];
  this.add(gray,seed,0,'human',seed.map(()=>({depth:0,sigma:0,quality:1,independent:0,source:'human'})));}
 add(gray,xy,frame,kind,metadata){
  if(this.closed||gray.length!==this.w*this.h||xy.length!==50)throw Error('Reference mismatch');
  if(kind==='human'&&this.frames.length)throw Error('Cannot promote machine to human');
  if(kind!=='human'&&metadata.some(m=>m?.source==='human'))throw Error('Cannot promote a machine slot to human');
  if(kind!=='human'&&this.frames.length&&frame<=this.frames.at(-1).frame)throw Error('Noncausal reference');
  const points=xy.map(p=>p?.slice()??null),templates=points.map(p=>p?template(gray,this.w,this.h,p):null);
  const ref={frame,kind,xy:Object.freeze(points.map(p=>p?Object.freeze(p):null)),gray:gray.slice(),templates,metadata:metadata.map(m=>({...m})),rootHash:this.identity[3]};
  this.frames.push(ref);
  while(this.frames.length>this.config.max_frames){let drop=1,score=Infinity;
   for(let j=1;j<this.frames.length;j++){const r=this.frames[j],q=r.metadata.reduce((s,m)=>s+(m?.quality??0),0)/50+.002*r.frame;if(q<score){score=q;drop=j;}}this.frames.splice(drop,1);}
  return ref;
 }
 get root(){if(this.closed)throw Error('Invalidated bank');return this.frames[0];}
 select(i,frame,mode='adaptive'){
  if(this.closed)throw Error('Invalidated bank');if(mode==='fixed')return [this.root];
  const available=this.frames.filter(r=>r.xy[i]&&r.templates[i]&&r.templates[i].texture>=.012&&(r.kind==='human'||frame-r.frame<=this.config.max_reference_age)&&
   (r.metadata[i]?.depth??99)<=this.config.max_depth);
  available.sort((a,b)=>{const score=r=>(r.metadata[i]?.quality??0)-.003*(frame-r.frame)-.03*(r.metadata[i]?.sigma??0);return score(b)-score(a);});
  const selected=available.filter(r=>r!==this.root).slice(0,mode==='fixed-recent'?1:this.config.max_point_references-1);
  if(this.root.xy[i]&&this.root.templates[i])selected.push(this.root);return selected;
 }
 invalidate(){this.frames=[];this.closed=true;}
 bytes(){return this.frames.reduce((s,r)=>s+r.gray.byteLength+r.templates.reduce((a,t)=>a+(t?t.z.length*24:0),0),0);}
}

function roiTemplate(ref){
 const points=ref.xy.filter(finite);if(points.length<20)return null;
 const xmin=Math.min(...points.map(p=>p[0])),xmax=Math.max(...points.map(p=>p[0])),ymin=Math.min(...points.map(p=>p[1])),ymax=Math.max(...points.map(p=>p[1]));
 const cx=(xmin+xmax)/2,cy=(ymin+ymax)/2,ww=Math.min(ref.w*.72,(xmax-xmin)*1.8),hh=Math.min(ref.h*.78,(ymax-ymin)*2.4);
 const x0=cx-ww/2,x1=cx+ww/2,y0=cy-hh/2,y1=cy+hh/2;
 const center=[(x0+x1)/2,(y0+y1)/2],offsets=[],values=[];
 for(let y=0;y<10;y++)for(let x=0;x<12;x++){const p=[x0+(x+.5)*(x1-x0)/12,y0+(y+.5)*(y1-y0)/10],v=pixel(ref.gray,ref.w,ref.h,...p);if(v===null)return null;offsets.push([p[0]-center[0],p[1]-center[1]]);values.push(v);}
 const mean=values.reduce((a,b)=>a+b,0)/values.length,z=values.map(v=>v-mean),norm=Math.sqrt(z.reduce((a,b)=>a+b*b,0));
 return {z,offsets,norm,texture:norm/Math.sqrt(z.length),center,width:x1-x0,height:y1-y0};
}
function pyramid(gray,w,h,factor=4){
 const width=Math.floor(w/factor),height=Math.floor(h/factor),out=new Float64Array(width*height),r=factor;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let sum=0,count=0;const cx=x*factor,cy=y*factor;
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const ix=clamp(cx+dx,0,w-1),iy=clamp(cy+dy,0,h-1);sum+=gray[iy*w+ix];count++;}
  out[y*width+x]=sum/count;
 }
 return {gray:out,w:width,h:height};
}
export function registration(ref,gray,w,h,config,prior=null){
 const t=ref.roi??(ref.roi=roiTemplate({...ref,w,h}));if(!t||t.texture<.02)return null;
 const small=pyramid(gray,w,h),smallRef=ref.small??(ref.small=pyramid(ref.gray,w,h));
 const low=ref.lowROI??(ref.lowROI=roiTemplate({...smallRef,xy:ref.xy.map(p=>p?p.map(v=>v/4):null)}));
 if(!low)return null;
 const scores=[],probe=(center,scale,theta)=>{const c=Math.cos(theta)*scale,s=Math.sin(theta)*scale,A=[c,-s,s,c],e=correlate(t,gray,w,h,center,A),lowEvidence=correlate(low,small.gray,small.w,small.h,center.map(v=>v/4),A);
  if(e)scores.push({...e,low_ncc:lowEvidence?.ncc??-1,center:center.slice(),origin:t.center,A,scale,theta});};
 // Cover all centers for EVERY pose. Budget is allocated uniformly, not burned
 // by the first region in a row-major search.
 const side=Math.max(2,Math.floor(Math.sqrt(config.coarse_centers)));
 const coarse=[];
 for(const scale of config.scales)for(const theta of config.rotations)for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const c=Math.cos(theta)*scale,s=Math.sin(theta)*scale,A=[c,-s,s,c];
  const extentX=Math.max(...t.offsets.map(p=>Math.abs(A[0]*p[0]+A[1]*p[1]))),extentY=Math.max(...t.offsets.map(p=>Math.abs(A[2]*p[0]+A[3]*p[1])));
  if(2*extentX+3>=w||2*extentY+3>=h)continue;
  // A full-frame lattice aligned to the known human reference, clamped to the
  // observable footprint. It includes the unchanged pose and all image regions.
  const center=[clamp((t.center[0]%(w/side))+x*w/side,extentX+1,w-extentX-2),clamp((t.center[1]%(h/side))+y*h/side,extentY+1,h-extentY-2)];
  const e=correlate(low,small.gray,small.w,small.h,center.map(v=>v/4),A);if(e)coarse.push({...e,center,scale,theta});
  const full=correlate(t,gray,w,h,center,A);if(full)scores.push({...full,low_ncc:e?.ncc??-1,center:center.slice(),origin:t.center,A,scale,theta});
 }
 probe(t.center,1,0);
 if(prior)probe(prior.center,prior.scale??1,prior.theta??0);
 if(!coarse.length&&!scores.length)return null;
 const initial=[];for(const p of [...coarse,...scores].sort((a,b)=>b.ncc-a.ncc))if(!initial.some(q=>dist(p.center,q.center)<t.width*.4)){initial.push(p);if(initial.length===3)break;}
 for(const start of initial){let best=start;
  // Coarse and fine scores are different resolutions; don't compare their
  // magnitudes when selecting the refined peak.
  best={...start,ncc:-Infinity};
  const spacing=Math.max(w,h)/side/2;
  for(const [level,[step,angle,scaleStep]] of [[spacing,.16,.15],[spacing/2,.08,.075],[spacing/4,.04,.035],[2,.04,.10],[1,.01,.025],[.25,.003,.006]].entries()){
   const center=best.center.slice(),theta=best.theta,scale=best.scale,before=scores.length;
   for(const dtheta of [-angle,0,angle])for(const ds of [-scaleStep,0,scaleStep])for(let dy=-step;dy<=step;dy+=step)for(let dx=-step;dx<=step;dx+=step)probe([center[0]+dx,center[1]+dy],scale+ds,theta+dtheta);
   const score=p=>level<3?(p.low_ncc??p.ncc):p.ncc;
   best=scores.slice(before).reduce((a,b)=>score(b)>score(a)?b:a,{...best,ncc:level===0?-Infinity:best.ncc,low_ncc:level===0?-Infinity:best.low_ncc});
  }
 }
 scores.sort((a,b)=>b.ncc-a.ncc);const best=scores[0],distinct=scores.filter(p=>dist(p.center,best.center)>t.width*.55);
 const margin=distinct.length?best.ncc-distinct[0].ncc:0;
 if(best.ncc<config.min_ncc||margin<config.min_margin)return null;
 return {...best,margin,support:[],condition:1,residual:1-best.ncc,sigma:1.5,kind:'registration',observability:'2D similarity, not 3D pose'};
}

function localPrior(ref,observed,id,pose){
 const [a,b]=GROUPS.find(([a,b])=>id>=a&&id<b);let ids=Array.from({length:b-a},(_,j)=>a+j),degree=2;
 if(a>=14){const half=(b-a)/2,corner=a+half;ids=id<=corner?Array.from({length:half+1},(_,j)=>a+j):[corner,...Array.from({length:half-1},(_,j)=>corner+j+1),a];}
 if(a===10)degree=1;
 const known=ids.filter(i=>i!==id&&finite(ref.xy[i])&&finite(observed[i]));
 if(known.length<degree+2||!finite(ref.xy[id]))return null;
 const index=ids.indexOf(id),u=ids.map((_,j)=>j/Math.max(1,ids.length-1)-.5),design=known.map(i=>degree===1?[u[ids.indexOf(i)],1]:[u[ids.indexOf(i)]**2,u[ids.indexOf(i)],1]);
 const q=degree===1?[u[index],1]:[u[index]**2,u[index],1];
 const residual=known.map(i=>observed[i].map((v,k)=>v-apply(pose,ref.xy[i])[k]));
 const bx=leastSquares(design,residual.map(p=>p[0])),by=leastSquares(design,residual.map(p=>p[1]));if(!bx||!by)return null;
 const delta=[bx,by].map(coef=>q.reduce((s,v,j)=>s+v*coef[j],0));
 const err=median(design.map((row,j)=>Math.hypot(row.reduce((s,v,k)=>s+v*bx[k],0)-residual[j][0],row.reduce((s,v,k)=>s+v*by[k],0)-residual[j][1])));
 if(err>2||Math.hypot(...delta)>12)return null;
 return {xy:apply(pose,ref.xy[id]).map((v,k)=>v+delta[k]),support:known,residual:err,sigma:Math.max(.5,err),condition:1};
}

export const FEATURE_NAMES=['x','y','vx','vy','ax','ay','pred_dx','pred_dy','sigma','since_image','sender_reliability','missing',
 ...Array.from({length:4},(_,j)=>[`c${j}_ncc`,`c${j}_margin`,`c${j}_dx`,`c${j}_dy`]).flat(),
 'since_m2','since_independent','dependency_depth','attempts','m2_source','machine_source','independent_source','neighbor_reliability','candidate_disagreement'];
function featureFrame(m2,candidates,memory,frame,w,h,scale){
 const result=[];
 for(let i=0;i<50;i++){
  const p=memory.points[i],valid=finite(m2[i]),state=memory.forecast(i,frame),x=Array(37).fill(0),mask=Array(37).fill(0);
  const put=(j,value)=>{if(Number.isFinite(value)){x[j]=clamp(value,-10,10);mask[j]=1;}};
  const base=valid?m2[i]:candidates[i][0]?.xy;
  if(base){put(0,base[0]/w);put(1,base[1]/h);}
  if(p.xy){put(2,p.velocity[0]/scale);put(3,p.velocity[1]/scale);put(4,p.acceleration[0]/scale);put(5,p.acceleration[1]/scale);}
  if(base&&state){put(6,(state.xy[0]-base[0])/scale);put(7,(state.xy[1]-base[1])/scale);put(8,state.sigma/scale);}
  const imageAge=memory.age(i,frame,'image'),m2Age=memory.age(i,frame,'m2'),independentAge=memory.age(i,frame,'independent');
  if(imageAge!==null)put(9,imageAge/120);
  put(10,valid?1:(p.last_image===frame-1?.5:0));put(11,+!valid);
  candidates[i].slice(0,4).forEach((c,j)=>{put(12+j*4,c.evidence?.ncc??NaN);put(13+j*4,c.evidence?.margin??NaN);
   if(base){put(14+j*4,(c.xy[0]-base[0])/scale);put(15+j*4,(c.xy[1]-base[1])/scale);}});
  if(m2Age!==null)put(28,m2Age/120);if(independentAge!==null)put(29,independentAge/120);
  put(30,p.depth/3);put(31,p.failures/120);put(32,+valid);put(33,+(!valid&&p.last_image!==null));put(34,+(p.last_independent===frame-1));
  const [a,b]=GROUPS.find(([a,b])=>i>=a&&i<b),neighbors=[];if(i>a)neighbors.push(i-1);if(i<b-1)neighbors.push(i+1);if(a>=14&&i===a)neighbors.push(b-1);if(a>=14&&i===b-1)neighbors.push(a);
  put(35,neighbors.length?neighbors.filter(j=>finite(m2[j])||memory.points[j].last_image===frame-1).length/neighbors.length:0);
  if(candidates[i].length>1)put(36,Math.max(...candidates[i].map(c=>dist(c.xy,candidates[i][0].xy)))/scale);
  result.push(x.concat(mask));
 }
 return result;
}
function anatomicalGate(c,id,observed,root,pose){
 if(!pose||id<14)return true;
 const [a,b]=GROUPS.find(([a,b])=>id>=a&&id<b),half=(b-a)/2,left=observed[a]??apply(pose,root.xy[a]),right=observed[a+half]??apply(pose,root.xy[a+half]);
 if(!finite(left)||!finite(right))return true;
 const dx=right[0]-left[0],dy=right[1]-left[1],len=dx*dx+dy*dy;if(len<1)return true;
 const u=((c.xy[0]-left[0])*dx+(c.xy[1]-left[1])*dy)/len;
 const sourceLeft=root.xy[a],sourceRight=root.xy[a+half],s=[sourceRight[0]-sourceLeft[0],sourceRight[1]-sourceLeft[1]],ss=s[0]*s[0]+s[1]*s[1];
 if(ss<1)return true;const expected=((root.xy[id][0]-sourceLeft[0])*s[0]+(root.xy[id][1]-sourceLeft[1])*s[1])/ss;
 // Along-contour semantic fraction, not a rigid ellipse or noncoincidence rule.
 const sourceNormal=[-s[1],s[0]],sourceSigned=((root.xy[id][0]-sourceLeft[0]-expected*s[0])*sourceNormal[0]+(root.xy[id][1]-sourceLeft[1]-expected*s[1])*sourceNormal[1])/Math.sqrt(ss);
 const signed=((c.xy[0]-left[0]-u*dx)*(-dy)+(c.xy[1]-left[1]-u*dy)*dx)/Math.sqrt(len);
 const sideConsistent=Math.abs(signed)<=1.5||Math.abs(sourceSigned)<.01||signed*sourceSigned>=0;
 return Math.abs(u-expected)<.20&&u>=-.15&&u<=1.15&&sideConsistent;
}
function certifyLocalImageMotion(options,m2,root,pose){
 const parts=[[0,1,2,3,4],[5,6,7,8,9],[10,11,12,13],[15,16,17],[19,20,21],[23,24,25],[27,28,29],
  [31,32,33,34,35],[37,38,39,40,41],[43,44,45],[47,48,49]];
 const observed=m2.map(p=>p?.slice()??null);
 for(const i of [14,18,22,26,30,36,42,46])if(!observed[i]){
  const best=options[i].filter(c=>c.ref===root&&c.evidence.ncc>=.90).sort((a,b)=>b.evidence.ncc-a.evidence.ncc)[0];if(best)observed[i]=best.xy;}
 for(const ids of parts){
  const support=ids.map(i=>({i,c:options[i].filter(c=>c.ref===root&&['SIMILARITY','REGISTRATION','AFFINE'].includes(c.method)).sort((a,b)=>b.evidence.ncc-a.evidence.ncc)[0]})).filter(r=>r.c);
  if(support.length<3)continue;
  const dx=median(support.map(r=>r.c.xy[0]-r.c.base[0])),dy=median(support.map(r=>r.c.xy[1]-r.c.base[1]));
  const inliers=support.filter(r=>Math.hypot(r.c.xy[0]-r.c.base[0]-dx,r.c.xy[1]-r.c.base[1]-dy)<=2);
  if(inliers.length<3||Math.hypot(dx,dy)>12)continue;
  const spread=Math.max(...inliers.map(a=>Math.max(...inliers.map(b=>dist(root.xy[a.i],root.xy[b.i])))));
  if(spread<6)continue;
  for(const i of ids)for(const c of options[i])if(c.ref===root&&Math.hypot(c.xy[0]-c.base[0]-dx,c.xy[1]-c.base[1]-dy)<=2.5){
   c.localPrior=[c.base[0]+dx,c.base[1]+dy];c.shift=dist(c.xy,c.localPrior);c.image_group_support=inliers.map(r=>r.i);
   c.trace.image_group_support=c.image_group_support;
  }
 }
 return observed;
}
function jointChoices(options,m2,memory,frame,enabled){
 const choice=options.map(o=>o.length?0:-1);if(!enabled)return choice;
 for(let iteration=0;iteration<3;iteration++)for(let i=0;i<50;i++)if(options[i].length){
  const neighbors=[];const [a,b]=GROUPS.find(([a,b])=>i>=a&&i<b);if(i>a)neighbors.push(i-1);if(i<b-1)neighbors.push(i+1);
  const energy=c=>{
   const forecast=memory.forecast(i,frame);let e=1-c.evidence.ncc-c.evidence.margin+.01*huber(c.shift)+.02*c.residual;
   if(forecast)e+=.008*huber(dist(c.xy,forecast.xy)/Math.max(1,forecast.sigma));
   if(c.neural!==undefined)e-=.08*Math.log(Math.max(c.neural,1e-8));
   for(const j of neighbors){const other=choice[j]>=0?options[j][choice[j]]:null,point=m2[j]??other?.xy;
    if(c.localPrior&&point&&other?.localPrior){const d=[c.xy[0]-c.localPrior[0]-(point[0]-other.localPrior[0]),c.xy[1]-c.localPrior[1]-(point[1]-other.localPrior[1])];e+=.02*huber(Math.hypot(...d));}}
   return e;
  };
  let best=0;for(let j=1;j<options[i].length;j++)if(energy(options[i][j])<energy(options[i][best]))best=j;choice[i]=best;
 }
 return choice;
}

export class PersistentRecovery{
 constructor({gray,seed,width,height,identity,config,asset=null,policy={},ablation={}}){
  if(identity.length!==5||identity.some(v=>v===null||v==='')||seed.length!==50||gray.length!==width*height||seed.some(p=>p!==null&&!inside(p,width,height)))throw Error('Invalid seed/context');
  this.w=width;this.h=height;this.identity=identity.slice();this.config=config;this.policy=policy;this.ablation=ablation;this.frame=-1;this.closed=false;
  this.memory=new LandmarkMemory(config.memory);this.bank=new ReferenceBank(gray,seed,identity,width,height,config.memory);this.pose=null;this.history=[];
  this.scale=finite(seed[14])&&finite(seed[18])&&finite(seed[22])&&finite(seed[26])?dist(seed[14].map((v,k)=>(v+seed[18][k])/2),seed[22].map((v,k)=>(v+seed[26][k])/2)):NaN;
  this.asset=asset;if(!asset&&(policy.neural_required||policy.threshold>0))throw Error('Missing required weights');
  if(asset){validateAsset(asset);if(asset.v21?.features!=='geometry-candidates-74-v1'||asset.v21?.config_hash!==policy.config_hash||!same(asset.features,FEATURE_NAMES))throw Error('Incompatible V2.1 model/config');
   if(asset.config.spatial!=='none'){
    const adjacency=asset.state['graph.adjacency'];
    for(let i=0;i<50;i++)for(let j=0;j<50;j++){
     const [a,b]=GROUPS.find(([a,b])=>i>=a&&i<b),expected=+(i===j||(j>=a&&j<b&&(Math.abs(i-j)===1||(a>=14&&Math.abs(i-j)===b-a-1))));
     if(adjacency?.[i]?.[j]!==expected)throw Error('BP1 graph mismatch');}
   }
  }
 }
 invalidate(){this.closed=true;this.bank.invalidate();this.history=[];}
 step(gray,m2,identity,frame,{signal=null,nativeIds=new Set(),seedOutside=new Set(),collect=true}={}){
  const start=performance.now(),stages={geometry:0,matching:0,neural:0,qc_state:0};
  if(signal?.aborted||!same(identity,this.identity)||frame!==this.frame+1){this.invalidate();throw Error('cancelled-or-stale');}
  if(this.closed||gray.length!==this.w*this.h||m2.length!==50||m2.some(p=>p!==null&&!inside(p,this.w,this.h)))throw Error('Invalid frame');
  const prediction=m2.map(p=>p?.slice()??null),trace=Array.from({length:50},()=>[]),generated=Array.from({length:50},()=>[]),shadow=[];
  if(frame===0){for(let i=0;i<50;i++)if(m2[i])this.memory.observe(i,m2[i],0,{source:'m2',independent:true});this.frame=0;
   const features=featureFrame(m2,generated,this.memory,frame,this.w,this.h,this.scale);this.history.push(features);
   return {prediction,features,candidates:trace,ranked_candidates:generated,generated_candidates:generated,accepted:[],stages,version:VERSION,milliseconds:performance.now()-start};}
  if(!Number.isFinite(this.scale)||this.scale<=1)throw Error('Invalid seed normalization');
  const geometryStart=performance.now(),root=this.bank.root,valid=m2.filter(Boolean).length;
  const rootFit=fitGeometry(root.xy,m2),affine=fitGeometry(root.xy,m2,'affine');let pose=rootFit;
  if(!pose&&this.ablation.registration!==false){
   const prior=this.pose;const verify=prior&&root.roi?correlate(root.roi,gray,this.w,this.h,prior.center,prior.A):null;
   if(verify?.ncc>=this.config.registration.min_ncc&&frame%this.config.registration.interval!==0)pose={...prior,ncc:verify.ncc};
   else pose=registration(root,gray,this.w,this.h,this.config.registration,prior);
  }
  if(pose)this.pose=pose;
  const fits=new Map([[root.frame,{similarity:rootFit,affine}]]);
  for(let i=0;i<50;i++)if(!m2[i]&&!nativeIds.has(i)&&!seedOutside.has(i)){
   const forecast=this.ablation.temporal===false?null:this.memory.forecast(i,frame);
   const refs=this.bank.select(i,frame,this.ablation.bank??'adaptive');
   for(const ref of refs){
    if(!fits.has(ref.frame))fits.set(ref.frame,{similarity:fitGeometry(ref.xy,m2),affine:fitGeometry(ref.xy,m2,'affine')});
    const fit=fits.get(ref.frame),global=fit.similarity??(ref===root?pose:null);if(!global)continue;
    const add=(xy,method,geometry,local=null)=>generated[i].push({xy,base:xy.slice(),method,ref,A:geometry.A,support:geometry.support??[],
     condition:geometry.condition??1,residual:geometry.residual??0,sigma:geometry.sigma??1,depth:ref.metadata[i]?.depth??0,localPrior:local});
    add(apply(global,ref.xy[i]),ref===root&&!rootFit?'REGISTRATION':'SIMILARITY',global);
    if(fit.affine)add(apply(fit.affine,ref.xy[i]),'AFFINE',fit.affine);
    if(this.ablation.local!==false){const local=localPrior(ref,m2,i,global);if(local)add(local.xy,'ANATOMICAL',{...global,...local},local.xy);}
    if(this.ablation.mls===true){const mls=fitGeometry(ref.xy,m2,'affine',ref.xy[i]);if(mls)add(apply(mls,ref.xy[i]),'MLS',mls);}
   }
   if(forecast&&this.ablation.temporal!==false){
    const ref=refs[0]??root,A=pose?.A??[1,0,0,1];generated[i].push({xy:forecast.xy,base:forecast.xy.slice(),method:'TEMPORAL',ref,A,support:[],condition:1,residual:0,
     sigma:forecast.sigma,depth:this.memory.points[i].depth,localPrior:null});
   }
  }
  stages.geometry=performance.now()-geometryStart;
  const matchingStart=performance.now(),options=Array.from({length:50},()=>[]);
  for(let i=0;i<50;i++)if(!m2[i]){
   const distinct=[];for(const c of generated[i].sort((a,b)=>(a.method==='ANATOMICAL'?-1:0)-(b.method==='ANATOMICAL'?-1:0)||a.sigma-b.sigma))
    if(!distinct.some(d=>d.ref===c.ref&&dist(d.xy,c.xy)<.5))distinct.push(c);
   for(const c of distinct.slice(0,4)){
    if(signal?.aborted){this.invalidate();throw Error('cancelled');}
    const row={method:c.method,raw:c.xy.slice(),reference:c.ref.frame,source:c.ref.metadata[i]?.source??c.ref.kind,reason:'no_match',xy:null,eligible_candidate:false};trace[i].push(row);
    const radius=Math.floor(clamp(3+c.sigma+(this.memory.age(i,frame,'image')??0)*.1,4,this.config.matching.max_search));
    const peak=matchPatch(c.ref.templates[i],gray,this.w,this.h,c.xy,c.A,radius);if(!peak)continue;
    c.xy=peak.xy;c.shift=dist(c.xy,c.base);row.xy=c.xy.slice();c.evidence=exactEvidence(c.ref,gray,this.w,this.h,i,c.xy,c.A,identity,frame);
    row.evidence=c.evidence;row.sigma=c.sigma;row.depth=c.depth;
    if(!evidencePasses(c.evidence,c,identity,frame,this.config.matching)){row.reason='image_gate';continue;}
    // Every machine reference needs independent root revalidation before its
    // ancestry expires. New image match alone is not a human/independent reset.
    c.independent=c.ref===root;
    if(c.ref!==root){const rootEvidence=exactEvidence(root,gray,this.w,this.h,i,c.xy,pose?.A??c.A,identity,frame);
     if(evidencePasses(rootEvidence,{...c,ref:root},identity,frame,this.config.matching))c.independent=true;}
    const independentAge=this.memory.age(i,frame,'independent');
    if(!c.independent&&(c.depth+1>this.config.memory.max_depth||independentAge===null||independentAge>this.config.memory.max_independent_age)){
     row.reason='lineage_gate';continue;}
    if(c.sigma>(this.policy.sigma??this.config.memory.max_sigma)){row.reason='uncertainty_gate';continue;}
    c.quality=c.evidence.ncc+c.evidence.margin-.01*c.sigma;row.reason='safe';row.eligible_candidate=true;c.trace=row;options[i].push(c);
   }
   options[i].sort((a,b)=>b.quality-a.quality);
  }
  const imageObserved=this.ablation.local===false?m2:certifyLocalImageMotion(options,m2,root,pose);
  for(let i=0;i<50;i++)options[i]=options[i].filter(c=>{
   if(c.shift>Math.max(3,Math.min(6,2*c.sigma))||!anatomicalGate(c,i,imageObserved,root,pose)){
    c.trace.reason='semantic_geometry_gate';c.trace.eligible_candidate=false;return false;}
   return true;
  }).slice(0,4);
  stages.matching=performance.now()-matchingStart;
  const features=featureFrame(m2,options,this.memory,frame,this.w,this.h,this.scale);this.history.push(features);if(this.history.length>8)this.history.shift();
  const neuralStart=performance.now();let neural=null;
  if(this.asset&&(valid<50||this.ablation.force_neural_valid)){const output=runModel(this.asset,this.history,{signal}),last=output.rejection.length-1;
   neural={rank:output.rejection[last],residual:output.residual[last],sigma:output.log_variance[last].map(p=>Math.sqrt(p.map(Math.exp).reduce((a,b)=>a+b,0)/2)*this.scale)};
   options.forEach((cs,i)=>{const probabilities=softmax(neural.rank[i]);cs.forEach((c,j)=>c.neural=probabilities[j]);});
  }
  stages.neural=performance.now()-neuralStart;const qcStart=performance.now(),choice=jointChoices(options,m2,this.memory,frame,this.ablation.joint!==false),accepted=[];
  for(let i=0;i<50;i++){
   if(m2[i]){const forecast=this.memory.forecast(i,frame);if(forecast&&dist(m2[i],forecast.xy)>5)shadow.push({id:i,reason:'motion_disagreement'});
    this.memory.observe(i,m2[i],frame,{source:'m2'});continue;}
   const j=choice[i],c=j>=0?options[i][j]:null;
   if(!c){this.memory.fail(i,frame);continue;}
   if(neural&&((c.neural??0)<(this.policy.threshold??.5)||softmax(neural.rank[i])[4]>(c.neural??0)||neural.sigma[i]>(this.policy.sigma??5))){
    c.trace.reason='neural_gate';this.memory.fail(i,frame);continue;}
   if(neural&&this.policy.residual){c.xy=c.xy.map((v,k)=>v+neural.residual[i][k]*this.scale);c.evidence=exactEvidence(c.ref,gray,this.w,this.h,i,c.xy,c.A,identity,frame);}
   // Explicit final-location revalidation after rank/joint/residual decisions.
   c.evidence=exactEvidence(c.ref,gray,this.w,this.h,i,c.xy,c.A,identity,frame);
   if(!inside(c.xy,this.w,this.h)||!evidencePasses(c.evidence,c,identity,frame,this.config.matching)||!anatomicalGate(c,i,imageObserved,root,pose)){
    c.trace.reason='final_coordinate_gate';this.memory.fail(i,frame);continue;}
   const conflict=options[i].some(other=>other!==c&&dist(other.xy,c.xy)>4&&Math.abs(other.quality-c.quality)<.04);
   if(conflict){c.trace.reason='candidate_conflict';this.memory.fail(i,frame);continue;}
   if(c.ref!==root&&this.policy.residual){const rootEvidence=exactEvidence(root,gray,this.w,this.h,i,c.xy,pose?.A??c.A,identity,frame);
    c.independent=evidencePasses(rootEvidence,{...c,ref:root},identity,frame,this.config.matching);
    const independentAge=this.memory.age(i,frame,'independent');
    if(!c.independent&&(independentAge===null||independentAge>this.config.memory.max_independent_age)){c.trace.reason='final_lineage_gate';this.memory.fail(i,frame);continue;}}
   const source=c.independent?(c.ref===root?'human-reference':'independent-revalidated'):'machine';
   if(!this.memory.observe(i,c.xy,frame,{source,parent_depth:c.depth,independent:c.independent,reference:c.ref.frame,sigma:c.sigma})){
    c.trace.reason='depth_gate';this.memory.fail(i,frame);continue;}
   prediction[i]=c.xy.slice();c.trace.reason='accepted';accepted.push({id:i,xy:c.xy.slice(),method:c.method,reference:c.ref.frame,
    independent:c.independent,depth:this.memory.points[i].depth,visibility:'unknown',autoApply:false,quality:c.quality});
  }
  if(frame%this.config.memory.keyframe_interval===0&&this.ablation.bank!=='fixed'){
   const metadata=prediction.map((p,i)=>({depth:this.memory.points[i].depth,sigma:this.memory.points[i].sigma,
    quality:m2[i]?.8:accepted.find(c=>c.id===i)?.quality??0,independent:this.memory.points[i].last_independent,source:m2[i]?'m2':prediction[i]?'machine':null}));
   if(prediction.filter(Boolean).length>=12)this.bank.add(gray,prediction,frame,valid===50?'m2':valid>0?'mixed':'machine',metadata);
  }
  stages.qc_state=performance.now()-qcStart;this.frame=frame;
  return {prediction,features,candidates:collect?trace:[],generated_candidates:collect?generated.map(cs=>cs.map(c=>({xy:c.base,method:c.method,reference:c.ref.frame}))):[],ranked_candidates:options.map(cs=>cs.map(c=>({xy:c.xy,method:c.method,reference:c.ref.frame,
    independent:c.independent,sigma:c.sigma,score:c.neural??null}))),accepted,shadow,pose:pose?{A:pose.A,center:pose.center,origin:pose.origin,kind:pose.kind,ncc:pose.ncc??null}:null,
   state:this.memory.points.map(p=>({...p})),bank:this.bank.frames.map(r=>({frame:r.frame,kind:r.kind,available:r.xy.map(Boolean)})),
   neural,reference_bytes:this.bank.bytes(),stages,milliseconds:performance.now()-start,version:VERSION};
 }
}
