import test from 'node:test';
import assert from 'node:assert/strict';
import {ReferenceBank,registration,apply,fitGeometry,LandmarkMemory,PersistentRecovery,FEATURE_NAMES} from './kernel.mjs';
const config={matching:{min_ncc:.86,min_margin:.04,min_texture:.012,reciprocal_px:2,max_search:12},
 registration:{scales:[.8,1,1.2],rotations:[-.24,0,.24],coarse_centers:64,min_ncc:.9,min_margin:.04,interval:8},
 memory:{max_frames:6,max_point_references:3,max_depth:3,max_reference_age:60,max_independent_age:24,max_sigma:5,keyframe_interval:8}};
const seed=Array.from({length:50},(_,i)=>[90+i%10*8,70+Math.floor(i/10)*12]);
function image(w=256,h=192){return Float64Array.from({length:w*h},(_,i)=>{const x=i%w-128,y=Math.floor(i/w)-96;
 return .15+Math.exp(-((x/63)**4)-((y/75)**4))*(.35+.04*Math.sin(x*.43+y*.19)+.035*Math.cos(x*.27-y*.38));});}
function warp(gray,w,h,theta,scale,shift){
 const c=Math.cos(theta),s=Math.sin(theta),out=new Float64Array(w*h).fill(.15);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x-128-shift[0],v=y-96-shift[1],xx=(c*u+s*v)/scale+128,yy=(-s*u+c*v)/scale+96,ix=Math.floor(xx),iy=Math.floor(yy),fx=xx-ix,fy=yy-iy;
  if(ix>=0&&iy>=0&&ix+1<w&&iy+1<h)out[y*w+x]=(1-fy)*((1-fx)*gray[iy*w+ix]+fx*gray[iy*w+ix+1])+fy*((1-fx)*gray[(iy+1)*w+ix]+fx*gray[(iy+1)*w+ix+1]);
 }return out;
}
test('rotation and scale registration is independent of M2 anchors',()=>{
 const gray=image(),bank=new ReferenceBank(gray,seed,['s','driver',1,'seed','r'],256,192,config.memory);
 const theta=.17,scale=1.12,shift=[9,-5],target=warp(gray,256,192,theta,scale,shift),fit=registration(bank.root,target,256,192,config.registration);
 assert.ok(fit,'similarity registration absent');
 const expected={A:[Math.cos(theta)*scale,-Math.sin(theta)*scale,Math.sin(theta)*scale,Math.cos(theta)*scale],origin:[128,96],center:[137,91]};
 assert.ok(Math.max(...seed.map(p=>Math.hypot(...apply(fit,p).map((v,k)=>v-apply(expected,p)[k]))))<3,JSON.stringify(fit));
});
test('duplicate appearance gives distinct equal peaks and abstains',()=>{
 const w=512,h=192,gray=image(w,h),bank=new ReferenceBank(gray,seed,['s','d',1,'seed','r'],w,h,config.memory),target=gray.slice();
 for(let y=0;y<h;y++)for(let x=256;x<w;x++)target[y*w+x]=gray[y*w+x-256];
 assert.equal(registration(bank.root,target,w,h,config.registration),null);
});
test('sparse robust similarity preserves rotation; reflection and singular support reject',()=>{
 const b=seed.map(p=>[p[0]+3,p[1]+2]);b[7]=null;const fit=fitGeometry(seed,b);
 assert.ok(fit);assert.ok(Math.hypot(...apply(fit,seed[7]).map((v,k)=>v-seed[7][k]-[3,2][k]))<1e-8);
 assert.equal(fitGeometry(seed,seed.map(p=>[256-p[0],p[1]]),'affine'),null);
 const collinear=seed.map((_,i)=>[40+i,50]);assert.equal(fitGeometry(collinear,collinear),null);
});
test('independent revalidation sustains recovery over 100 frames without fake seeds',()=>{
 let random=77;const gray=Float64Array.from({length:256*192},()=>{random=(1664525*random+1013904223)>>>0;return random/4294967296;});
 const identity=['s','driver',1,'seed','r'],session=new PersistentRecovery({gray,seed,width:256,height:192,identity,config});
 for(let t=0;t<121;t++){const m2=seed.map(p=>p.slice());if(t)m2[7]=null;const r=session.step(gray,m2,identity,t);
  if(t){assert.ok(r.prediction[7],`lost after successful recovery ${t}`);assert.equal(session.memory.points[7].depth,0);assert.equal(session.memory.points[7].last_m2,0);}
  assert.ok(session.bank.frames.length<=6);}
 assert.equal(FEATURE_NAMES.length,37);assert.equal(session.bank.root.kind,'human');
 assert.throws(()=>session.bank.add(gray,seed,123,'human',seed.map(()=>({}))));
});
test('stale/cancel/native precedence and missing model fail closed',()=>{
 const gray=image(),identity=['s','d',1,'seed','r'];
 const session=new PersistentRecovery({gray,seed,width:256,height:192,identity,config});session.step(gray,seed,identity,0);
 const m2=seed.map(p=>p.slice());m2[7]=null;
 const result=session.step(gray,m2,identity,1,{nativeIds:new Set([7])});assert.equal(result.prediction[7],null);
 const controller=new AbortController();controller.abort();assert.throws(()=>session.step(gray,m2,identity,2,{signal:controller.signal}));assert.equal(session.closed,true);
 assert.throws(()=>new PersistentRecovery({gray,seed,width:256,height:192,identity,config,asset:{}}));
});
test('gap clock/depth semantics match the explicit temporal contract',()=>{
 const m=new LandmarkMemory();m.observe(7,[10,40],0,{source:'m2',independent:true});m.observe(7,[12,40],1,{source:'m2'});
 for(let t=2;t<6;t++)m.fail(7,t);assert.deepEqual(m.forecast(7,5).xy,[20,40]);
 assert.equal(m.points[7].episode,1);assert.equal(m.age(7,5,'m2'),4);
 assert.throws(()=>m.observe(7,[15,40],6,{source:'machine',independent:true}));
});
function constantAsset(){
 const zeros=(r,c)=>Array.from({length:r},()=>Array(c).fill(0)),state={'semantic.weight':zeros(50,1)};
 for(const [name,r,c] of [['input',4,75],['fusion',4,8],['residual',2,4],['visibility',3,4],['log_variance',2,4],['rejection',5,4]]){
  state[name+'.weight']=zeros(r,c);state[name+'.bias']=Array(r).fill(0);}
 state['log_variance.bias']=[-9,-9];state['rejection.bias']=[10,0,0,0,-10];
 return {schema:'vf50-stgr-json-fp32-v1',input_channels:74,features:FEATURE_NAMES,config:{spatial:'none',temporal:'none',hidden:4,embedding:1,residual_limit:.25,depth:1},
  state,v21:{features:'geometry-candidates-74-v1',config_hash:'test'}};
}
function randomGray(w,h){let r=66;return Float64Array.from({length:w*h},()=>{r=(1664525*r+1013904223)>>>0;return r/4294967296;});}
test('each acceptance policy owns its actual memory and reference feedback',()=>{
 const gray=randomGray(256,192),identity=['s','d',1,'seed','r'],asset=constantAsset();
 const accept=new PersistentRecovery({gray,seed,width:256,height:192,identity,config,asset,policy:{threshold:.5,config_hash:'test'}});
 const reject=new PersistentRecovery({gray,seed,width:256,height:192,identity,config,asset,policy:{threshold:1,config_hash:'test'}});
 for(let t=0;t<10;t++){const m2=seed.map(p=>p.slice());if(t)m2[7]=null;accept.step(gray,m2,identity,t);reject.step(gray,m2,identity,t);}
 assert.equal(accept.memory.points[7].last_image,9);assert.equal(reject.memory.points[7].last_image,0);
 assert.ok(accept.bank.frames.at(-1).xy[7]);assert.equal(reject.bank.frames.at(-1).xy[7],null);
 assert.equal(accept.bank.frames.at(-1).metadata[7].source,'machine');assert.equal(accept.bank.frames.at(-1).metadata[6].source,'m2');
 assert.equal(accept.bank.root.metadata[7].source,'human');
 const bad=accept.bank.frames.at(-1).metadata.map(m=>({...m}));bad[7].source='human';assert.throws(()=>accept.bank.add(gray,seed,12,'mixed',bad));
 assert.notDeepEqual(accept.history,reject.history);
});
test('fast valid-frame neural skip preserves future features and proposals',()=>{
 const gray=randomGray(256,192),identity=['s','d',1,'seed','r'],asset=constantAsset(),args={gray,seed,width:256,height:192,identity,config,asset,policy:{threshold:.5,config_hash:'test'}};
 const fast=new PersistentRecovery(args),full=new PersistentRecovery({...args,ablation:{force_neural_valid:true}});
 for(let t=0;t<15;t++){
  const m2=seed.map(p=>p.slice());if(t>8)m2[7]=null;
  const a=fast.step(gray,m2,identity,t),b=full.step(gray,m2,identity,t);
  assert.deepEqual(a.prediction,b.prediction);assert.deepEqual(a.features,b.features);assert.deepEqual(fast.memory.points,full.memory.points);
 }
});
test('dynamic image aspect ratios preserve original coordinates and M2',()=>{
 for(const [w,h] of [[320,240],[512,128]]){
  const gray=randomGray(w,h),identity=['s','d',1,'seed','r'],session=new PersistentRecovery({gray,seed,width:w,height:h,identity,config});
  session.step(gray,seed,identity,0);const m2=seed.map(p=>p.slice());m2[7]=null;
  const out=session.step(gray,m2,identity,1);assert.ok(out.prediction[7]);
  for(let i=0;i<50;i++)if(i!==7)assert.deepEqual(out.prediction[i],m2[i]);
 }
});
test('after 100 frames without image evidence full-face search can recover again',()=>{
 const gray=image(),blank=new Float64Array(gray.length).fill(.25),identity=['s','d',1,'seed','r'];
 const session=new PersistentRecovery({gray,seed,width:256,height:192,identity,config});session.step(gray,seed,identity,0);
 for(let t=1;t<=101;t++){const out=session.step(blank,Array(50).fill(null),identity,t);assert.equal(out.accepted.length,0);}
 const reappeared=session.step(gray,Array(50).fill(null),identity,102);assert.ok(reappeared.accepted.length>0,JSON.stringify({pose:reappeared.pose,trace:reappeared.candidates[7]}));assert.ok(session.bank.frames.length<=6);
 for(const p of reappeared.accepted)assert.ok(Math.hypot(...p.xy.map((v,k)=>v-seed[p.id][k]))<1e-7);
 for(let t=103;t<113;t++){
  const continued=session.step(gray,Array(50).fill(null),identity,t);
  for(const p of reappeared.accepted)assert.ok(continued.prediction[p.id],`re-loss after independent evidence ${t}`);
 }
});
