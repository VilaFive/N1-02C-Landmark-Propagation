// MOCK harness: synthetic frame + fake tracking controls. Nothing here is a tracker or CVAT access.
import {MockAdapter} from "../../dist/extension/src/adapter/mock.js";
import {mountUi} from "../../dist/extension/src/ui/index.js";
const q=new URLSearchParams(location.search);
const W=960,H=540,S=0.8;                                  // synthetic image 960x540 shown in #stage at 0.8 scale
const mk=(n,state)=>Array.from({length:n},(_,i)=>{const t=i/n*Math.PI*2;
 return {semanticId:i+1,position:{x:480+250*Math.cos(t),y:270+190*Math.sin(t)},visibility:"visible",state};});
const frame=(i,state="proposed")=>({key:{sequenceId:"synthetic",frameIndex:i,revision:"1"},source:"mock",profile:"vf50",width:W,height:H,algorithm:"synthetic-only",faces:[{faceId:"face-1",points:mk(50,state)}]});
const vp={a:S,b:0,c:0,d:S,e:120+1,f:90+1};               // image px -> client px (stage origin + border)
const adapter=new MockAdapter(frame(0));
adapter.setState({status:"ready",frame:frame(0),viewport:vp});
const subs=new Set();let st={phase:q.get("phase")||"ready",canStart:true,canResume:true,range:{first:0,last:49},progress:{done:12,total:49}};let timer=0;
const set=n=>{st=n;subs.forEach(f=>f());};
const controls={simulated:true,getState:()=>st,subscribe:f=>(subs.add(f),()=>subs.delete(f)),
 start(){set({...st,phase:"running",progress:{done:0,total:49}});timer=setInterval(()=>{const d=st.progress.done+1;
  if(d>=49){clearInterval(timer);set({phase:"done",range:st.range});}else set({...st,progress:{done:d,total:49}});},120);},
 stop(){clearInterval(timer);set({phase:"needs-seed",canResume:true,range:st.range,reason:"Đã dừng — đặt/duyệt seed mới để tiếp tục"});},
 resume(){this.start();}};
mountUi(document.getElementById("qc-root"),adapter,{controls});
window.__vf={adapter,frame,vp,set};
if(q.get("open")==="1")document.getElementById("qc-root").firstElementChild.shadowRoot.querySelector(".hd").click?.();
