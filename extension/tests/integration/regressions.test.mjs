import test from 'node:test';
import assert from 'node:assert/strict';
import {copyBaseline} from '../../../dist/packages/qc-core/src/baseline.js';
import {IntegrationControls} from '../../../dist/extension/src/integration/session.js';
import {fixture,snapshot,origin,W,H} from './real-adapter-fixture.mjs';
import {tick} from './session-fixture.mjs';
function setup(){const f=fixture(),tracker={algorithm:'copy-baseline-v1',track:async i=>copyBaseline(i.seed,i.next.key,i.next.width,i.next.height)};
 const controls=new IntegrationControls(f.adapter,{pixels:{reason:()=>null,readPair:async()=>f.pair()},tracker,reviewedSeed:f.seed()});return {...f,tracker,controls};}

test('actual copyBaseline review/unknown output is accepted without promoting the result',async()=>{
 const f=setup();f.controls.start();await tick();assert.equal(f.controls.getState().phase,'done');
 assert(f.controls.getDraft().frame.faces[0].points.every(p=>p.state==='review'&&p.visibility==='unknown'));
 assert(f.adapter.getState().frame.faces[0].points.every(p=>p.state==='review'&&p.visibility==='visible'));
 assert.equal(f.controls.getState().canApply,false);f.controls.dispose();
});
test('completed draft survives loading and target navigation, while strict UI keys bind the display copy only',async()=>{
 const f=setup();f.controls.start();await tick();const original=f.controls.getDraft(),revision=f.adapter.getState().frame.key.revision;
 f.adapter.update(origin,{...snapshot(1),loading:true});assert.equal(f.controls.getDraft(),null);
 f.adapter.update(origin,snapshot(1));const target=f.adapter.getState();
 assert.equal(f.controls.getDraft(),original);assert.equal(f.controls.getState().phase,'done');assert.deepEqual(target.proposals.key,target.frame.key);
 assert.equal(original.frame.key.revision,revision);assert.notEqual(target.frame.key.revision,revision);
 f.adapter.update(origin,snapshot(2));assert.equal(f.adapter.getState().proposals,undefined);
 f.adapter.update(origin,snapshot(1));assert.deepEqual(f.adapter.getState().proposals.key,target.frame.key);
 f.adapter.update(origin,snapshot());assert.equal(f.adapter.getState().frame.key.revision,revision);assert.equal(f.adapter.getState().proposals,undefined);
 f.controls.dispose();assert.equal(f.adapter.getState().proposals,undefined);
});
test('a metadata-only session does not clear another session display or cause recursive publication',async()=>{
 const f=setup(),readOnly=new IntegrationControls(f.adapter);f.controls.start();await tick();
 f.adapter.update(origin,snapshot(1));assert(f.adapter.getState().proposals);readOnly.dispose();assert(f.adapter.getState().proposals);
 f.controls.dispose();assert.equal(f.adapter.getState().proposals,undefined);
});
test('round trip and new native runtime/server IDs do not change semantic annotation revision',()=>{
 const f=fixture(),revision=f.adapter.getState().frame.key.revision;
 f.adapter.update(origin,snapshot(1));const s=snapshot();
 for(const shape of s.skeletons){shape.clientId+=10000;shape.serverId=shape.clientId;for(const p of shape.elements){p.clientId+=20000;p.serverId=p.clientId;p.hidden=true;}shape.elements.reverse();}
 s.skeletons.reverse();s.labels.reverse();f.adapter.update(origin,s);
 assert.equal(f.adapter.getState().frame.key.revision,revision);
 s.skeletons[0].elements[0].points[0]+=.000001;f.adapter.update(origin,s);assert.notEqual(f.adapter.getState().frame.key.revision,revision);
});
test('native target annotation wins and invalidates its dependent proposal permanently',async()=>{
 const f=setup();f.controls.start();await tick();f.adapter.update(origin,snapshot(1));assert(f.adapter.getState().proposals);
 const edited=snapshot();edited.frame=1;edited.filename='synthetic1.png';for(const s of edited.skeletons)s.frame=1;
 f.adapter.update(origin,edited);assert.equal(f.controls.getDraft(),null);assert.equal(f.adapter.getState().proposals,undefined);
 f.adapter.update(origin,snapshot(1));assert.equal(f.adapter.getState().proposals,undefined);f.controls.dispose();
});
test('corrected human seed is accepted, but pending/proposed input never becomes a seed',async()=>{
 const f=setup(),corrected=f.seed();corrected.faces[0].points[0].state='corrected';f.controls.reseed(corrected);f.controls.start();await tick();assert.equal(f.controls.getState().phase,'done');
 const proposal=structuredClone(corrected);proposal.faces[0].points[0].state='proposed';assert.throws(()=>f.controls.reseed(proposal));f.controls.dispose();
});
for(const [axis,value] of [['x',W],['y',H],['x',-1],['y',-1]])test(`finite predicted ${axis}=${value} loses only that point; original proposal is retained`,async()=>{
 const f=setup();f.tracker.track=async i=>{const result=copyBaseline(i.seed,i.next.key,i.next.width,i.next.height);result.frame.faces[0].points[0].position[axis]=value;return result;};
 f.controls.start();await tick();assert.equal(f.controls.getState().phase,'done');const draft=f.controls.getDraft();
 assert.deepEqual(draft.frame.faces[0].points[0],{semanticId:0,position:null,visibility:'unknown',state:'lost'});
 assert.equal(draft.frame.faces[0].points.filter(p=>p.position).length,49);assert.equal(draft.originalPrediction.faces[0].points[0].position[axis],value);f.controls.dispose();
});
for(const [axis,value] of [['x',W],['y',H],['x',-1]])test(`human native ${axis}=${value} reports QC instead of clamping or dropping a seed point`,()=>{
 const f=fixture(),s=snapshot();s.skeletons[0].elements[0].points[axis==='x'?0:1]=value;const before=structuredClone(s);
 f.adapter.update(origin,s);assert.equal(f.adapter.getState().status,'unavailable');assert.match(f.adapter.getState().reason,/QC/);assert.deepEqual(s,before);
});
