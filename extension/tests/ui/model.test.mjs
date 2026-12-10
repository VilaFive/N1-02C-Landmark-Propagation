import test from "node:test";
import assert from "node:assert/strict";
import {derive,overlayPath,clampPos,DragTracker,sameKey} from "../../../dist/extension/src/ui/model.js";

const pt=(id,x,y,state="proposed")=>({semanticId:id,position:x===null?null:{x,y},visibility:"visible",state});
const frame=(points,idx=0,rev="1")=>({key:{sequenceId:"s",frameIndex:idx,revision:rev},source:"mock",profile:"vf50",width:100,height:100,algorithm:"synthetic",faces:[{faceId:"f",points}]});
const ready=(f,vp={a:1,b:0,c:0,d:1,e:0,f:0})=>({status:"ready",frame:f,viewport:vp});
const gone={status:"unavailable",reason:"Chưa nạp"};
test('Apply while running retains Stop; Apply failure stays visible for retry',()=>{
 const a=ready(frame([pt(1,10,10)]));
 const running=derive(a,'live',{phase:'running',canApply:true,reason:'Mất dấu 0 điểm'},false,1);
 assert.equal(running.action.id,'stop');assert.equal(running.secondaryAction.id,'apply');assert.equal(running.secondaryAction.enabled,true);
 const blocked=derive(a,'live',{phase:'running',canApply:false,reason:'Occluded cần xử lý: ID 6'},false,1);
 assert.equal(blocked.secondaryAction,undefined);assert.match(blocked.why,/Occluded.*6/);
 // VF-FINAL: Apply is never the main action; after tracking it is the secondary (legacy) action, retry stays possible.
 const failed=derive(a,'live',{phase:'done',canApply:true,reason:'Lỗi Apply: HTTP 503'},false,1);assert.match(failed.why,/Lỗi Apply/);assert.equal(failed.action,null);assert.equal(failed.secondaryAction.id,'apply');assert.equal(failed.secondaryAction.enabled,true);
});

test("overlay: projects proposals only; skips null, lost, seed, corrected", () => {
 const f=frame([pt(1,10,20),pt(2,null,null,"lost"),pt(3,5,5,"seed"),pt(4,6,6,"corrected"),pt(5,30,40,"review")]);
 const {d,count}=overlayPath(f,{a:2,b:0,c:0,d:2,e:100,f:0},1);
 assert.equal(count,2);
 assert.match(d,/^M119 40a/); // x=2*10+100=120, minus r=1
 assert.ok(d.includes("M159 80a"));
});
test("overlay: pan/zoom/rotation use the affine viewport; non-finite dropped", () => {
 assert.equal(overlayPath(frame([pt(1,10,20)]),{a:0,b:2,c:-2,d:0,e:100,f:50},0).d.slice(0,10),"M60 70a0 0");
 assert.equal(overlayPath(frame([pt(1,1,1)]),{a:NaN,b:0,c:0,d:1,e:0,f:0}).count,0);
});
test("derive: no session never claims job/seed and action is disabled with a reason", () => {
 const v=derive(ready(frame([])),"live",null,false,0);
 assert.equal(v.status,"Chưa xác nhận job/seed");assert.equal(v.action.enabled,false);assert.ok(v.why);assert.equal(v.mock,false);
 const u=derive(gone,"mock",null,false,0);
 assert.equal(u.mock,true);assert.equal(u.why,"Chưa nạp");
});
test("derive: every phase has a short Vietnamese status and disabled actions explain why", () => {
 const a=ready(frame([]));
 const exp={detecting:"Đang nhận diện",unsupported:"Job chưa hỗ trợ","no-seed":"Chưa có seed",ready:"Sẵn sàng",running:"Đang tracking","needs-seed":"Cần seed mới",done:"Đã tạo đề xuất"};
 for(const [phase,text] of Object.entries(exp)){
  const v=derive(a,"live",{phase},false,0);
  assert.equal(v.status,text);
  if(v.action&&!v.action.enabled)assert.ok(v.why.length>0,phase);
 }
 assert.equal(derive(a,"live",{phase:"ready",canStart:true},false,0).action.enabled,true);
 assert.equal(derive(a,"live",{phase:"ready",canStart:false},false,0).action.enabled,false);
 assert.equal(derive(gone,"live",{phase:"ready",canStart:true},false,0).action.enabled,false);
});
test("derive: Stop always available; resume needs capability; apply only when allowed", () => {
 assert.deepEqual(derive(gone,"live",{phase:"running",progress:{done:3,total:10}},false,0).action,{id:"stop",label:"Dừng",enabled:true});
 assert.equal(derive(ready(frame([])),"live",{phase:"running",progress:{done:5,total:10}},false,0).progress,0.5);
 assert.equal(derive(ready(frame([])),"live",{phase:"needs-seed"},false,0).action.enabled,false);
 assert.equal(derive(ready(frame([])),"live",{phase:"needs-seed",canResume:true},false,0).action.enabled,true);
 assert.equal(derive(ready(frame([])),"live",{phase:"done"},false,3).action,null);
 assert.equal(derive(ready(frame([])),"live",{phase:"done",canApply:true},false,3).action,null,"Apply is never the main action");
 assert.equal(derive(ready(frame([])),"live",{phase:"done",canApply:true},false,3).secondaryAction.id,"apply");
 assert.equal(derive(ready(frame([])),"live",{phase:"done",canApply:false},false,3).secondaryAction,undefined,"apply only when allowed");
 assert.match(derive(ready(frame([])),"live",{phase:"done"},false,3).note,/chưa duyệt/);
});
test("derive: meta shows adapter frame and range only when supplied; simulated flag marks mock", () => {
 const v=derive(ready(frame([],7)),"live",{phase:"ready",range:{first:0,last:40}},true,0);
 assert.equal(v.meta,"Frame 7 · 0–40");assert.equal(v.mock,true);
 assert.equal(derive(ready(frame([],7)),"live",{phase:"ready"},false,0).meta,"Frame 7");
});
test("clampPos keeps element inside viewport, tolerates oversize", () => {
 assert.deepEqual(clampPos(-50,-50,100,100,800,600),{x:8,y:8});
 assert.deepEqual(clampPos(900,700,100,100,800,600),{x:692,y:492});
 assert.deepEqual(clampPos(10,10,2000,2000,800,600),{x:8,y:8});
});
test("DragTracker: click vs drag threshold", () => {
 const d=new DragTracker();d.begin(10,10,100,100);
 assert.equal(d.move(12,11),false);assert.equal(d.end(),true);
 d.begin(10,10,100,100);assert.equal(d.move(30,10),true);assert.deepEqual([d.x,d.y],[120,100]);
 assert.equal(d.move(10,10),true);assert.equal(d.end(),false); // once dragging, never a click
 assert.equal(d.end(),false);
});
test("sameKey compares identity not reference", () => {
 const k={sequenceId:"s",frameIndex:1,revision:"1"};
 assert.ok(sameKey(k,{...k}));assert.ok(!sameKey(k,{...k,revision:"2"}));assert.ok(!sameKey(k,null));
});
test("regression: capabilities must be explicitly true; undefined/false/truthy-non-true never enable", () => {
 const a=ready(frame([]));
 for(const v of [undefined,false,null,0,1,"true"]){
  assert.equal(derive(a,"live",{phase:"ready",canStart:v},false,0).action.enabled,false,`start ${v}`);
  assert.equal(derive(a,"live",{phase:"needs-seed",canResume:v},false,0).action.enabled,false,`resume ${v}`);
  const d=derive(a,"live",{phase:"done",canApply:v},false,0);assert.equal(d.action,null,`apply ${v}`);
 }
 assert.ok(derive(a,"live",{phase:"ready"},false,0).why.length>0);
});
