import test from "node:test";
import assert from "node:assert/strict";
import {MockAdapter} from "../../../dist/extension/src/adapter/mock.js";
import {mountUi} from "../../../dist/extension/src/ui/index.js";
import {makeEnv} from "./fake-dom.mjs";

const pt=(id,x,y,state="proposed")=>({semanticId:id,position:{x,y},visibility:"visible",state});
const frame=(idx,rev="1",pts=[pt(1,10,10),pt(2,20,20)])=>({key:{sequenceId:"s",frameIndex:idx,revision:rev},source:"mock",profile:"vf50",width:100,height:100,algorithm:"synthetic-only",faces:[{faceId:"f",points:pts}]});
const VP={a:1,b:0,c:0,d:1,e:0,f:0};
const ready=(f,vp=VP)=>({status:"ready",frame:f,viewport:vp});
// FAKE controls: explicit test double, not a tracker.
function fakeControls(initial){
 let s=initial;const ls=new Set();const calls=[];
 return {simulated:true,calls,getState:()=>s,subscribe:l=>{ls.add(l);return ()=>ls.delete(l);},
  set(n){s=n;for(const l of [...ls])l();},start:()=>calls.push("start"),stop:()=>calls.push("stop"),resume:()=>calls.push("resume"),apply:()=>calls.push("apply"),count:()=>ls.size};
}
const setup=(opts,adapter=new MockAdapter(frame(0)),env)=>{
 env??=makeEnv();const unmount=mountUi(env.root,adapter,opts);
 const sh=env.root.children[0].shadow;
 const tok=c=>sh.all().find(e=>String(e.className||e.attrs?.class||"").split(" ").includes(c));
 // path: the single overlay ring used for proposals without a known taxonomy (mock adapter); group rings come first.
 return {env,adapter,unmount,sh,box:sh.find("box"),hd:sh.find("hd"),act:tok("act"),st:sh.find("st"),path:sh.all().filter(e=>e.attrs?.class==="ring"&&e.attrs.stroke==="#ffffff")[0],ov:sh.find("ov")};
};
const ptr=(x,y,extra={})=>({button:0,pointerId:1,clientX:x,clientY:y,...extra});
test('running view offers Apply for completed target while Stop remains available; capability revocation blocks stale click',()=>{
 const c=fakeControls({phase:'running',canApply:true,reason:'fixture only'}),t=setup({controls:c});t.env.win.runFrame();
 const secondary=t.sh.all().find(e=>e.tag==='button'&&e.textContent==='Áp dụng frame này');
 assert.equal(t.act.textContent,'Dừng');assert.equal(secondary.hidden,false);assert.equal(secondary.disabled,false);
 secondary.dispatch('click',{});t.act.dispatch('click',{});assert.deepEqual(c.calls,['apply','stop']);
 c.set({phase:'running',canApply:false,reason:'Occluded cần xử lý: ID 6'});
 secondary.dispatch('click',{});assert.deepEqual(c.calls,['apply','stop']);t.env.win.runFrame();assert.equal(secondary.hidden,true);assert.equal(secondary.disabled,true);assert.match(t.sh.find('why').textContent,/Occluded.*6/);t.unmount();
});
test('minimal human action switches from independent review to reseed; stale capability cannot fire',()=>{
 let state={canReview:true,canReseed:false},listener;const calls=[],human={getReviewState:()=>state,subscribe:fn=>{listener=fn;return()=>listener=null;},reviewCurrent:()=>calls.push('review'),reseed:()=>calls.push('reseed')};
 const t=setup({human});const button=t.sh.all().find(e=>e.className?.split(' ').includes('review'));assert.equal(button.hidden,false);assert.equal(button.textContent,'Xác nhận review độc lập');button.dispatch('click',{});
 state={canReview:false,canReseed:true};listener();t.env.win.runFrame();assert.equal(button.textContent,'Dùng seed đã duyệt');button.dispatch('click',{});
 state={canReview:false,canReseed:false};button.dispatch('click',{});listener();t.env.win.runFrame();assert.equal(button.hidden,true);assert.deepEqual(calls,['review','reseed']);t.unmount();assert.equal(listener,null);
});

test('unverified authority notice stays visible in the ready phase while Start remains enabled for an explicit retry',()=>{
 const notice='Chưa xác minh được bằng chứng review (HTTP 500); chưa chạy tracking. Bấm Bắt đầu lại để kiểm mới';
 let h={canReview:false,canReseed:false,authority:notice},listener;const human={getReviewState:()=>h,subscribe:fn=>{listener=fn;return()=>{};}};
 const c=fakeControls({phase:'ready',canStart:true,reason:notice}),t=setup({controls:c,human});t.env.win.runFrame();
 assert.equal(t.act.disabled,false);assert.equal(t.sh.find('why').hidden,false);assert.equal(t.sh.find('why').textContent,notice);
 h={canReview:false,canReseed:false,authority:''};c.set({phase:'ready',canStart:true,reason:''});listener?.();t.env.win.runFrame();assert.equal(t.sh.find('why').hidden,true);t.unmount();
});

test("starts collapsed to the V, mock labelled, main action disabled with reason (no controls)", () => {
 const t=setup();
 assert.equal(t.box.attrs["data-open"],"false");
 assert.equal(t.sh.find("tag").hidden,false); // adapter.mode === mock
 assert.equal(t.act.disabled,true);
 assert.equal(t.sh.find("why").textContent,"Chưa có pipeline tracking");
 assert.equal(t.ov.attrs["aria-hidden"],"true");
});
test("click toggles open/collapsed; drag moves without toggling", () => {
 const t=setup();
 t.hd.dispatch("pointerdown",ptr(100,100));t.hd.dispatch("pointerup",ptr(101,100));
 assert.equal(t.box.attrs["data-open"],"true");assert.equal(t.hd.attrs["aria-expanded"],"true");
 const before=t.box.style.transform;
 t.hd.dispatch("pointerdown",ptr(100,100));t.hd.dispatch("pointermove",ptr(160,140));t.hd.dispatch("pointerup",ptr(160,140));
 assert.equal(t.box.attrs["data-open"],"true"); // drag did not toggle
 assert.notEqual(t.box.style.transform,before);
 assert.equal(t.hd.captured.size,0);
});
test("drag is clamped into viewport and survives window resize", () => {
 const t=setup();
 t.hd.dispatch("pointerdown",ptr(0,0));t.hd.dispatch("pointermove",ptr(5000,5000));t.hd.dispatch("pointerup",ptr(5000,5000));
 const m=/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(t.box.style.transform);
 assert.ok(+m[1]<=1200-40-8&&+m[2]<=800-40-8);
 t.env.win.innerWidth=300;t.env.win.innerHeight=200;t.env.win.listeners.get("resize").forEach(f=>f());t.env.win.runFrame();
 const r=/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(t.box.style.transform);
 assert.ok(+r[1]<=300-40-8&&+r[2]<=200-40-8);
});
test("keyboard: Enter/Space toggle, Escape collapses, arrows move; only handled keys stop propagation", () => {
 const t=setup();let stopped=0;
 const key=(k,target=t.hd)=>({key:k,target,preventDefault(){},stopPropagation(){stopped++;}});
 t.box.dispatch("keydown",key("Enter"));assert.equal(t.box.attrs["data-open"],"true");
 t.box.dispatch("keydown",key("Escape"));assert.equal(t.box.attrs["data-open"],"false");
 t.box.dispatch("keydown",key(" "));assert.equal(t.box.attrs["data-open"],"true");
 const b=t.box.style.transform;t.box.dispatch("keydown",key("ArrowLeft"));t.env.win.runFrame();assert.notEqual(t.box.style.transform,b);
 const n=stopped;t.box.dispatch("keydown",key("f",t.act));assert.equal(stopped,n); // CVAT shortcut untouched
});
test("overlay draws proposals once, clears immediately on frame change, never intercepts pointer", () => {
 const t=setup();
 assert.ok(t.path.attrs.d.length>0);
 t.adapter.setState(ready(frame(1,"1",[pt(3,50,50)])));
 assert.equal(t.path.attrs.d,""); // stale overlay gone synchronously, before rAF
 t.env.win.runFrame();assert.match(t.path.attrs.d,/^M46\.5 50a/);
 assert.equal(t.ov.listeners.size,0); // svg has no handlers; CSS pointer-events:none
 t.adapter.setState({status:"unavailable",reason:"x"});assert.equal(t.path.attrs.d,"");
});
test("revision change on same frame also drops old overlay; missing viewport draws nothing", () => {
 const t=setup();
 t.adapter.setState(ready(frame(0,"2",[pt(1,70,70)])));assert.equal(t.path.attrs.d,"");
 t.env.win.runFrame();assert.ok(t.path.attrs.d.length>0);
 t.adapter.setState(ready(frame(0,"2",[pt(1,70,70)]),null));t.env.win.runFrame();assert.equal(t.path.attrs.d,"");
});
test("rapid/duplicate updates coalesce into one frame and skip identical DOM writes", () => {
 const t=setup();t.env.win.runFrame();
 const s=ready(frame(5));
 const calls=t.env.win.rafCalls;
 for(let i=0;i<200;i++)t.adapter.setState(ready(frame(i)));
 assert.equal(t.env.win.rafCalls-calls,1); // one rAF for 200 notifications
 t.env.win.runFrame();
 t.adapter.setState(s);t.env.win.runFrame();
 const mut=t.st.mutations,pm=t.path.mutations;
 t.adapter.setState(s);t.env.win.runFrame(); // duplicate
 assert.equal(t.st.mutations,mut);assert.equal(t.path.mutations,pm);
 t.adapter.setState(ready(frame(6,"1",s.frame.faces[0].points)));t.env.win.runFrame();
 assert.equal(t.st.mutations,mut); // status text unchanged => untouched
});
test("idle: no rAF, no timers after settle", () => {
 const t=setup();t.env.win.runFrame();const c=t.env.win.rafCalls;
 t.env.win.runFrame();assert.equal(t.env.win.rafCalls,c);assert.equal(t.env.win.rafQueue.length,0);
});
test("controls drive the single main action; disabled never fires; fake labelled mock", () => {
 const c=fakeControls({phase:"detecting"});const t=setup({controls:c});
 t.act.dispatch("click",{});assert.deepEqual(c.calls,[]);assert.equal(t.st.textContent,"Đang nhận diện");
 c.set({phase:"ready"});t.env.win.runFrame();assert.equal(t.act.disabled,true); // canStart undefined => off
 c.set({phase:"ready",canStart:true});t.env.win.runFrame();assert.equal(t.act.disabled,false);
 t.act.dispatch("click",{});assert.deepEqual(c.calls,["start"]);
 c.set({phase:"running",progress:{done:2,total:4}});t.env.win.runFrame();
 assert.equal(t.act.textContent,"Dừng");assert.equal(t.sh.find("bar").hidden,false);
 t.act.dispatch("click",{});assert.deepEqual(c.calls,["start","stop"]);
 c.set({phase:"needs-seed"});t.env.win.runFrame();assert.equal(t.act.disabled,true);
 c.set({phase:"needs-seed",canResume:true});t.env.win.runFrame();t.act.dispatch("click",{});assert.equal(c.calls.at(-1),"resume");
 c.set({phase:"done"});t.env.win.runFrame();assert.equal(t.act.hidden,true);assert.match(t.sh.find("foot note").textContent,/chưa duyệt/);
 // VF-FINAL: Apply is never the main action; without annotator controls the legacy secondary button carries it.
 const legacy=t.sh.all().find(e=>e.tag==='button'&&e.textContent==='Áp dụng frame này');
 c.set({phase:"done",canApply:true});t.env.win.runFrame();assert.equal(t.act.hidden,true);assert.equal(legacy.hidden,false);
 legacy.dispatch("click",{});assert.equal(c.calls.at(-1),"apply");
});
test("adapter text is rendered via textContent only (no HTML injection)", () => {
 const a=new MockAdapter();a.setState({status:"unavailable",reason:"<img src=x onerror=alert(1)>"});
 const t=setup({},a);
 assert.equal(t.sh.find("why").textContent,"<img src=x onerror=alert(1)>");
 assert.ok(!t.sh.all().some(e=>e.tag==="img"));
});
test("cleanup removes DOM, unsubscribes everything, cancels rAF; idempotent", () => {
 const c=fakeControls({phase:"ready"});const env=makeEnv();const a=new MockAdapter(frame(0));
 const t=setup({controls:c},a,env);
 assert.equal(env.win.listenerCount(),1);assert.equal(c.count(),1);
 // Fixed set: header/keys/buttons + 6 per group row (7 rows). Bounded, and never grows with renders.
 const listeners=t.sh.listenerCount();assert.ok(listeners<=64,`element listeners: ${listeners}`);
 for(let i=0;i<5;i++){c.set({phase:"ready",canStart:i%2===0});env.win.runFrame();}assert.equal(t.sh.listenerCount(),listeners);
 a.setState(ready(frame(1)));assert.equal(env.win.rafQueue.length,1);
 t.unmount();
 assert.equal(env.win.rafQueue.length,0);assert.equal(env.win.listenerCount(),0);assert.equal(c.count(),0);
 assert.equal(env.root.children.length,0);
 a.setState(ready(frame(2)));assert.equal(env.win.rafQueue.length,0);
 t.unmount();
});
test("apply is not offered when controls lack an apply implementation", () => {
 const c=fakeControls({phase:"done",canApply:true});delete c.apply;
 const t=setup({controls:c});assert.equal(t.act.hidden,true);
 assert.equal(t.sh.all().find(e=>e.tag==='button'&&e.textContent==='Áp dụng frame này').hidden,true);
});


/* ---- VF-FINAL annotator panel (FAKE annotator controls: explicit test double) ---- */
const NAMES=[['songmui','Sống mũi',[10,11,12,13]],['longmaytrai','Lông mày trái',[0,1,2,3,4]],['longmayphai','Lông mày phải',[5,6,7,8,9]],['mattrai','Mắt trái',[14,15,16,17,18,19,20,21]],
 ['matphai','Mắt phải',[22,23,24,25,26,27,28,29]],['moingoai','Môi ngoài',[30,31,32,33,34,35,36,37,38,39,40,41]],['moitrong','Môi trong',[42,43,44,45,46,47,48,49]]];
const row=([name,label,ids],o={})=>({name,label,ids,count:ids.length,status:'ready',proposed:ids.length,lost:[],selected:false,selectable:true,reason:'',...o});
function fakeAnnot(view){
 let v=view;const ls=new Set(),calls=[];
 return {calls,getFrameView:()=>v,subscribe:l=>{ls.add(l);return ()=>ls.delete(l);},set(n){v=n;for(const l of [...ls])l();},
  toggleGroup:(n,on)=>calls.push(['toggle',n,on]),selectAll:on=>calls.push(['all',on]),applySelected:()=>calls.push(['sel']),applyFrame:()=>calls.push(['frame']),
  previewBatch:s=>{calls.push(['preview',s.kind]);return {frames:3,groups:21,points:150,lost:0,nativeKnown:0,stale:0,outside:0,first:2,last:4,reason:''};},
  applyBatch:s=>calls.push(['batch',s.kind]),stopBatch:()=>calls.push(['stop']),confirmAndContinue:()=>calls.push(['confirm']),dismissFeedback:()=>calls.push(['dismiss'])};
}
const fview=(o={})=>({frame:2,index:2,count:31,first:0,last:30,anchor:{frame:0,generation:2,done:30,total:30},
 proposal:{state:'current',anchorFrame:0,generation:2,reason:'',loss:''},groups:NAMES.map(n=>row(n)),
 counts:{proposed:50,lost:0,selectedGroups:0,selectedPoints:0,nativeGroups:0,readyGroups:7},frameComplete:false,missingGroups:NAMES.map(n=>n[1]),canConfirm:false,
 apply:{granted:true,grant:'Job 7 · frame 1–30 · cấp bởi Lead',notice:'Visibility kế thừa từ anchor, chưa được xác minh: kiểm tra theo VF50-BP1.',access:'ok',reason:null,canSelected:false,canFrame:true,canBatch:true},batch:null,feedback:null,running:false,...o});
const btn=(t,text)=>t.sh.all().find(e=>e.tag==='button'&&String(e.textContent).startsWith(text));
const annotSetup=(view,ctl={phase:'done',progress:{done:30,total:30}})=>{const c=fakeControls(ctl),a=fakeAnnot(view);const t=setup({controls:c,annotator:a});t.env.win.runFrame();return {...t,c,a};};

test('header shows the CVAT frame on screen and the anchor separately; 7 groups use VF50-BP1 names',()=>{
 const t=annotSetup(fview());const text=t.sh.all().map(e=>e.textContent).join('|');
 assert.match(t.sh.find('sub').textContent,/^Frame 2 · 3\/31 · anchor 0$/);
 for(const [,label] of NAMES)assert.ok(text.includes(label),label);
 assert.match(t.sh.find('banner').textContent,/Proposal từ anchor frame 0 · chưa duyệt/);t.unmount();
});
test('group checkboxes toggle through the annotator controls; non-selectable rows never fire; select all',()=>{
 const g=NAMES.map(n=>row(n));g[5]=row(NAMES[5],{status:'native',selectable:false,proposed:0});
 const t=annotSetup(fview({groups:g}));const boxes=t.sh.all().filter(e=>e.tag==='input'&&e.type==='checkbox');assert.equal(boxes.length,7);
 assert.equal(boxes[5].disabled,true);boxes[0].checked=true;boxes[0].dispatch('change',{});assert.deepEqual(t.a.calls.at(-1),['toggle','songmui',true]);
 const li=boxes[5].parent;li.dispatch('click',{target:li});assert.notDeepEqual(t.a.calls.at(-1),['toggle','moingoai',true],'native group cannot be selected');
 btn(t,'Chọn tất cả').dispatch('click',{});assert.deepEqual(t.a.calls.at(-1),['all',true]);t.unmount();
});
test('Apply buttons follow capabilities: disabled never fires; enabled calls selected/frame Apply',()=>{
 const t=annotSetup(fview());const sel=btn(t,'Apply nhóm đã chọn'),all=btn(t,'Apply cả frame');
 assert.equal(sel.disabled,true);sel.dispatch('click',{});assert.equal(t.a.calls.some(c=>c[0]==='sel'),false);
 assert.equal(all.disabled,false);assert.equal(all.textContent,'Apply cả frame (7)');all.dispatch('click',{});assert.deepEqual(t.a.calls.at(-1),['frame']);
 t.a.set(fview({counts:{...fview().counts,selectedGroups:2},apply:{...fview().apply,canSelected:true,canFrame:false}}));t.env.win.runFrame();
 assert.equal(sel.textContent,'Apply nhóm đã chọn (2)');sel.dispatch('click',{});assert.deepEqual(t.a.calls.at(-1),['sel']);
 all.dispatch('click',{});assert.notDeepEqual(t.a.calls.at(-1),['frame']);assert.equal(all.disabled,true);t.unmount();
});
test('visibility notice is visible while proposals can be applied and hidden when there is nothing to apply',()=>{
 const t=annotSetup(fview());assert.equal(t.sh.find('visnote').hidden,false);assert.match(t.sh.find('visnote').textContent,/chưa được xác minh.*VF50-BP1/);t.unmount();
 const n=annotSetup(fview({apply:{...fview().apply,notice:''}}));assert.equal(n.sh.find('visnote').hidden,true);n.unmount();
});
test('no Lead grant: Apply locked with reason, batch section hidden',()=>{
 const t=annotSetup(fview({apply:{granted:false,grant:'',notice:'',access:'unknown',reason:'Job này chưa được Lead cấp quyền Apply',canSelected:false,canFrame:false,canBatch:false}}));
 assert.match(t.sh.find('grant').textContent,/chưa được Lead cấp quyền Apply/);assert.equal(btn(t,'Apply cả frame').disabled,true);
 assert.equal(t.sh.all().find(e=>e.tag==='details').hidden,true);assert.equal(btn(t,'Apply hàng loạt').disabled,true);t.unmount();
});
test('batch: preview only when opened, one call with the chosen scope, Stop visible while running',()=>{
 const t=annotSetup(fview());const det=t.sh.all().find(e=>e.tag==='details');assert.equal(t.a.calls.some(c=>c[0]==='preview'),false);
 det.open=true;det.dispatch('toggle',{});t.env.win.runFrame();assert.deepEqual(t.a.calls.at(-1),['preview','all']);
 assert.match(t.sh.find('preview').textContent,/3 frame \(2–4\) · 21 nhóm · 150 landmark/);
 btn(t,'Apply hàng loạt').dispatch('click',{});assert.deepEqual(t.a.calls.at(-1),['batch','all']);
 t.a.set(fview({batch:{done:1,total:3,frame:3}}));t.env.win.runFrame();const stop=btn(t,'Dừng Apply');
 assert.equal(stop.hidden,false);assert.match(btn(t,'Đang ghi').textContent,/frame 3 · 2\/3/);stop.dispatch('click',{});assert.deepEqual(t.a.calls.at(-1),['stop']);
 t.a.set(fview({batch:{done:3,total:3,frame:4}}));t.env.win.runFrame();assert.match(btn(t,'Đang ghi').textContent,/3\/3/,'never shows more than total');t.unmount();
});
test('with an anchor the main action is "Xác nhận frame & tiếp tục" and calls confirmAndContinue, not a fresh Start',()=>{
 const g=NAMES.map(n=>row(n,{status:'native',selectable:false}));
 const t=annotSetup(fview({groups:g,frameComplete:true,missingGroups:[],canConfirm:true}),{phase:'ready',canStart:true});
 assert.equal(t.act.textContent,'Xác nhận frame & tiếp tục');assert.match(t.act.className,/primary/,'edited frame: emphasised');
 t.act.dispatch('click',{});assert.deepEqual(t.a.calls.at(-1),['confirm']);assert.deepEqual(t.c.calls,[]);
 t.a.set(fview({groups:NAMES.map(n=>row(n,{status:'applied',selectable:false})),frameComplete:true,missingGroups:[],canConfirm:true}));t.env.win.runFrame();
 assert.doesNotMatch(t.act.className,/primary/,'reviewing Applied frames: re-anchoring optional, not pushed');t.unmount();
});
test('stale proposal: warning banner with reason, overlay marked stale; partly labelled frame explains what is missing',()=>{
 const reason='Proposal cũ: frame 1 đã chỉnh sau khi tính (anchor 0). Xác nhận frame 1 & tiếp tục để tính lại';
 const t=annotSetup(fview({proposal:{state:'stale',anchorFrame:0,generation:2,reason,loss:''},groups:NAMES.map(n=>row(n,{status:'stale',selectable:false})),apply:{...fview().apply,canFrame:false,reason}}));
 assert.equal(t.sh.find('banner').textContent,reason);assert.equal(t.sh.find('banner').attrs['data-tone'],'warn');
 const g=NAMES.map(n=>row(n,{status:'applied',selectable:false}));g[2]=row(NAMES[2],{status:'lost',selectable:false,proposed:4});
 t.a.set(fview({frame:1,groups:g,missingGroups:['Lông mày phải']}));t.env.win.runFrame();
 assert.match(t.sh.find('why').textContent,/hoàn thiện Lông mày phải \(Apply hoặc công cụ CVAT\)/);assert.equal(t.sh.find('why').hidden,false);t.unmount();
});
test('feedback is shown as text only and dismissible',()=>{
 const t=annotSetup(fview({feedback:{tone:'warn',text:'<b>Đã dừng</b>; chưa ghi 3 frame'}}));const fb=t.sh.find('fb');
 assert.equal(fb.hidden,false);assert.equal(fb.attrs['data-tone'],'warn');assert.ok(!t.sh.all().some(e=>e.tag==='b'&&e.textContent==='Đã dừng'));
 t.sh.all().find(e=>e.attrs?.['aria-label']==='Đóng thông báo').dispatch('click',{});assert.deepEqual(t.a.calls.at(-1),['dismiss']);t.unmount();
});
