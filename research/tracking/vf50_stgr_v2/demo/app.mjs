import {createStepTracker} from './core/src/tracking/index.js';
import {BrowserRecoveryV2,grayscale,PIPELINE_VERSION} from './runtime/pipeline.mjs';
import {verifiedAsset} from './runtime/model.mjs';
const $=s=>document.querySelector(s),labels=['M2 · live','Geometry V2 · Python replay','STGR V1 · Python replay','STGR V2 · browser subset live','Ground truth synthetic','STGR V2 · full Python replay'];
const canvases=labels.map(label=>{const div=document.createElement('div');div.className='panel';const h=document.createElement('h2');h.textContent=label;const c=document.createElement('canvas');div.append(h,c);$('#panels').append(div);return c;});
const manifest=await (await fetch('./manifest.json')).json();let controller=null;
const quantile=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*p))];
const xy=points=>points.map(p=>p.position?[p.position.x,p.position.y]:null);
function draw(canvas,image,points,baseline,t){
 canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.putImageData(image,0,0);
 points.forEach((p,i)=>{if(!p)return;ctx.fillStyle=baseline?.[i]?'#70dbb8':'#f0c66c';ctx.beginPath();ctx.arc(...p,i===7?3.8:2,0,Math.PI*2);ctx.fill();if(i===7){ctx.fillStyle='white';ctx.fillText('7',p[0]+5,p[1]-5);}});
 ctx.fillStyle='white';ctx.fillText(`F${t}`,8,15);
}
function graph(errors){const c=$('#trajectory'),ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);ctx.strokeStyle='#72dcbc';ctx.beginPath();errors.forEach((v,i)=>{if(v===null)return;const x=i/Math.max(1,errors.length-1)*c.width,y=c.height-Math.min(v,30)/30*(c.height-10);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.stroke();ctx.fillStyle='#b2c6d8';ctx.fillText('ID7 pixel error · unresolved gaps omitted; y range 0–30px',8,15);}
async function run(limit){
 controller?.abort();controller=new AbortController();const signal=controller.signal;
 try{
 const start=performance.now();$('#status').textContent='Đang nạp pixels, assets và kiểm SHA256…';
 const info=manifest.sequences[Number($('#sequence').value)],[raw,record,assetText]=await Promise.all([
  fetch(info.pixels).then(r=>r.arrayBuffer()),fetch(info.record).then(r=>r.json()),fetch('./model.json').then(r=>r.text())]);
 const asset=await verifiedAsset(assetText,manifest.model_sha256,manifest.config_hash),loadMs=performance.now()-start;
 const {width:w,height:h}=info,seed=record.gt[0],identity=[info.id,'synthetic-driver',1,info.seed_hash,'synthetic-r1'];
 const key=t=>({sequenceId:info.id,frameIndex:t,revision:'synthetic-r1'});
 const pixels=t=>({key:key(t),width:w,height:h,rgba:new Uint8ClampedArray(raw,t*w*h*4,w*h*4)});
 const seedFrame={key:key(0),width:w,height:h,profile:'vf50',source:'mock',faces:[{faceId:'synthetic-driver',points:seed.map(([x,y],semanticId)=>({semanticId,position:{x,y},visibility:'visible',state:'seed'}))}]};
 const humanSeed={sequenceId:info.id,originalFrame:0,cvatFrame:0,contentHash:info.seed_hash};
 const tracker=await createStepTracker('m2'),seedGray=grayscale(pixels(0).rgba,w,h);
 const session=new BrowserRecoveryV2({seedGray,seed,width:w,height:h,identity,config:manifest.config,asset,threshold:manifest.threshold,configHash:manifest.config_hash});
 let previous=pixels(0),reference=seedFrame;const times=[],m2times=[],graytimes=[],recoverytimes=[],errors=[];let tp=0,wl=0,fa=0,lost=0,neg=0,eligible=0,valid=0,m2Preserved=true,maxRefs=0;
 const count=Math.min(info.frames,limit),beforeHeap=performance.memory?.usedJSHeapSize??null;
 for(let t=0;t<count;t++){
  if(signal.aborted)throw Error('cancelled');const stamp=performance.now(),next=pixels(t);
  const gs=performance.now(),gray=grayscale(next.rgba,w,h);graytimes.push(performance.now()-gs);
  const ms=performance.now();
  if(t){const tracked=await tracker.track({previous,next,reference,humanSeed},signal);if(tracked.status!=='available')throw Error(tracked.reason);
   const points=tracked.frame.faces[0].points.map(p=>p.position&&(p.position.x<0||p.position.x>=w||p.position.y<0||p.position.y>=h)?{...p,position:null,state:'lost',visibility:'unknown'}:p);
   reference={...tracked.frame,faces:[{...tracked.frame.faces[0],points}]};}
  m2times.push(performance.now()-ms);const baseline=xy(reference.faces[0].points);
  const result=session.step(gray,baseline,identity,t,{signal});recoverytimes.push(result.milliseconds);maxRefs=Math.max(maxRefs,result.referenceBytes);
  for(let i=0;i<50;i++)if(t){
   const p=result.prediction[i],gt=record.gt[t][i],ok=record.eligible[t][i],err=p&&gt?Math.hypot(p[0]-gt[0],p[1]-gt[1]):Infinity;
   if(baseline[i]&&JSON.stringify(p)!==JSON.stringify(baseline[i]))m2Preserved=false;
   if(ok){eligible++;if(p)valid++;}
   if(!baseline[i]){if(ok)lost++;else neg++;if(p){if(!ok)fa++;else if(err<=5)tp++;else wl++;}}
  }
  const id7=result.prediction[7],gt7=record.gt[t][7];errors.push(id7&&gt7?Math.hypot(id7[0]-gt7[0],id7[1]-gt7[1]):null);
  times.push(performance.now()-stamp);previous=next;
  if(t%5===0||t===count-1){const image=new ImageData(new Uint8ClampedArray(next.rgba),w,h);const sets=[baseline,record.geometry_v2[t],record.stgr_v1[t],result.prediction,record.gt[t],record.full_v2[t]];
   canvases.forEach((c,i)=>draw(c,image,sets[i],baseline,t));graph(errors);$('#status').textContent=`${info.id} · frame ${t+1}/${count} · đúng ${tp}/${lost} lost eligible · sai ${wl+fa}`;
   await new Promise(resolve=>setTimeout(resolve,0));}
 }
 const kept=times.slice(1),report={status:'MEASURED_BROWSER_RESEARCH_SUBSET',pipeline_version:PIPELINE_VERSION,userAgent:navigator.userAgent,sequence:info.id,frames:count,
  tp,wrong_location:wl,false_accept:fa,lost_eligible:lost,negative_lost:neg,unresolved_eligible:lost-tp-wl,
  recall:lost?tp/lost:null,precision:tp+wl+fa?tp/(tp+wl+fa):null,coverage:eligible?valid/eligible:null,m2_preserved:m2Preserved,
  full_pipeline_p50_ms:quantile(kept,.5),full_pipeline_p95_ms:quantile(kept,.95),m2_p50_ms:quantile(m2times.slice(1),.5),
  recovery_p50_ms:quantile(recoverytimes.slice(1),.5),grayscale_p50_ms:quantile(graytimes.slice(1),.5),asset_load_ms:loadMs,
  algorithm_sequence_ms:kept.reduce((s,v)=>s+v,0),reference_peak_bytes:maxRefs,heap_before_bytes:beforeHeap,heap_after_bytes:performance.memory?.usedJSHeapSize??null,
  input_format:'raw RGBA, no compressed image decode measured',features_from_current_pixels:true,model_sha256:manifest.model_sha256,
  geometry_capabilities:['G1','G2','TEMPORAL','KEYFRAMES'],full_python_parity:false,production_approved:false};
 $('#report').textContent=JSON.stringify(report,null,2);$('#status').textContent='Đã đo xong · Research only';
 }catch(error){$('#status').textContent=String(error);$('#report').textContent=JSON.stringify({status:'FAILED_OR_CANCELLED',reason:String(error)});}
}
$('#run120').onclick=()=>run(120);$('#runall').onclick=()=>run(Infinity);$('#stop').onclick=()=>controller?.abort();
