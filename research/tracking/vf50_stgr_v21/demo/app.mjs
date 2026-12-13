import {createStepTracker} from './core/src/tracking/index.js';
import {PersistentRecovery,grayRGBA,VERSION} from './research/tracking/vf50_stgr_v21/runtime/kernel.mjs';
const $=s=>document.querySelector(s),manifest=await (await fetch('./manifest.json')).json();let controller=null;
const labels=['M2 · live','STGR V1 · replay','V2.0.1 · replay','V2.1 · live','Ground truth synthetic'];
const canvases=labels.map(name=>{const p=document.createElement('div');p.className='pane';const h=document.createElement('h2');h.textContent=name;const c=document.createElement('canvas');p.append(h,c);$('#panels').append(p);return c;});
manifest.sequences.forEach((s,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=`${s.id} · ${s.frames} frame`;if(i===1)o.selected=true;$('#sequence').append(o);});
$('#status').textContent=`Sẵn sàng · model ${manifest.selected_model}`;
const q=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*p))];
function draw(c,image,points,baseline,accepted,t){c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.putImageData(image,0,0);
 points.forEach((p,i)=>{if(!p)return;ctx.fillStyle=i===7?'#ffb85c':baseline?.[i]?'#71d7ba':'#eec46c';ctx.beginPath();ctx.arc(p[0],p[1],i===7?3.5:2,0,2*Math.PI);ctx.fill();if(i===7)ctx.fillText('7',p[0]+5,p[1]-5);});
 for(const a of accepted??[]){ctx.strokeStyle='#64baff';ctx.strokeRect(a.xy[0]-4,a.xy[1]-4,8,8);}ctx.fillStyle='white';ctx.fillText('F'+t,8,14);}
async function run(){controller?.abort();controller=new AbortController();const signal=controller.signal;
 try{const info=manifest.sequences[Number($('#sequence').value)],mode=$('#mode').value;$('#status').textContent='Đang nạp pixels và kiểm SHA256 weights…';
 const [raw,evaluation,assetText]=await Promise.all([fetch(info.id+'/frames.rgba').then(r=>r.arrayBuffer()),fetch(info.id+'/evaluation.json').then(r=>r.json()),fetch('./model.json').then(r=>r.text())]);
 const actualHash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(assetText)))].map(v=>v.toString(16).padStart(2,'0')).join('');
 if(actualHash!==manifest.model_sha256)throw Error('Weights checksum mismatch');const asset=JSON.parse(assetText),{width:w,height:h}=info,seed=evaluation.gt[0];
 const identity=[info.id,'synthetic-driver',1,info.seed_hash,'synthetic-r1'],key=t=>({sequenceId:info.id,frameIndex:t,revision:'synthetic-r1'});
 const pixels=t=>({key:key(t),width:w,height:h,rgba:new Uint8ClampedArray(raw,t*w*h*4,w*h*4)});
 let reference={key:key(0),width:w,height:h,profile:'vf50',source:'mock',faces:[{faceId:'synthetic-driver',points:seed.map(([x,y],semanticId)=>({semanticId,position:{x,y},visibility:'visible',state:'seed'}))}]},previous=pixels(0);
 const humanSeed={sequenceId:info.id,originalFrame:0,cvatFrame:0,contentHash:info.seed_hash},tracker=await createStepTracker('m2');
 const session=new PersistentRecovery({gray:grayRGBA(previous.rgba,w,h),seed,width:w,height:h,identity,config:manifest.config,
  asset:mode==='neural'?asset:null,policy:{threshold:mode==='neural'?.5:0,sigma:5,config_hash:manifest.config_hash}});
 let tp=0,wrong=0,fa=0,lost=0,maxRefs=0;const total=[],m2ms=[],core=[],stage={geometry:[],matching:[],neural:[],qc_state:[]};
 for(let t=0;t<info.frames;t++){
  if(signal.aborted)throw Error('cancelled');const stamp=performance.now(),next=pixels(t),gray=grayRGBA(next.rgba,w,h),ms=performance.now();
  if(t){const tracked=await tracker.track({previous,next,reference,humanSeed},signal);if(tracked.status!=='available')throw Error(tracked.reason);
   const points=tracked.frame.faces[0].points.map(p=>p.position&&(p.position.x<0||p.position.x>=w||p.position.y<0||p.position.y>=h)?{...p,position:null,state:'lost',visibility:'unknown'}:p);
   reference={...tracked.frame,faces:[{...tracked.frame.faces[0],points}]};}
  const m2=reference.faces[0].points.map(p=>p.position?[p.position.x,p.position.y]:null),m2elapsed=performance.now()-ms;
  const result=session.step(gray,m2,identity,t,{signal,collect:false});if(t){total.push(performance.now()-stamp);m2ms.push(m2elapsed);core.push(result.milliseconds);for(const k in stage)stage[k].push(result.stages[k]);}
  maxRefs=Math.max(maxRefs,result.reference_bytes??0);
  for(let i=0;i<50;i++)if(t&&!m2[i]){const eligible=evaluation.eligible[t][i];if(eligible)lost++;
   const p=result.prediction[i],target=evaluation.gt[t][i];if(p){if(!eligible)fa++;else if(Math.hypot(p[0]-target[0],p[1]-target[1])<=5)tp++;else wrong++;}}
  if(t%4===0||t===info.frames-1){const image=new ImageData(new Uint8ClampedArray(next.rgba),w,h),sets=[m2,evaluation.v1[t],evaluation.v201[t],result.prediction,evaluation.gt[t]];
   canvases.forEach((c,i)=>draw(c,image,sets[i],m2,i===3?result.accepted:[],t));$('#status').textContent=`${t+1}/${info.frames} · TP ${tp}/${lost} · sai ${wrong+fa} · bank ${session.bank.frames.length} · ${manifest.selected_model}`;
   await new Promise(resolve=>setTimeout(resolve,0));}previous=next;
 }
 $('#report').textContent=JSON.stringify({status:'MEASURED_BROWSER_RESEARCH',version:VERSION,user_agent:navigator.userAgent,frames:info.frames,mode,tp,wrong_location:wrong,false_accept:fa,lost_eligible:lost,
  recall:lost?tp/lost:null,precision:tp+wrong+fa?tp/(tp+wrong+fa):null,full_pipeline_p50_ms:q(total,.5),full_pipeline_p95_ms:q(total,.95),
  m2_p50_ms:q(m2ms,.5),recovery_p50_ms:q(core,.5),stages:Object.fromEntries(Object.entries(stage).map(([k,v])=>[k,{p50:q(v,.5),p95:q(v,.95)}])),reference_peak_bytes:maxRefs,
  source:'current RGBA → actual M2 → canonical geometry/features/model/QC/state',decode:'raw RGBA, no compressed decode',model_sha256:manifest.model_sha256,production_approved:false},null,2);
 $('#status').textContent='Đã đo · Research only';
 }catch(error){$('#status').textContent=String(error);$('#report').textContent=JSON.stringify({status:'FAILED_OR_CANCELLED',reason:String(error)});}}
$('#start').onclick=run;$('#stop').onclick=()=>controller?.abort();
