import test from 'node:test';
import assert from 'node:assert/strict';
import {CvatReadOnlyAdapter} from '../../../dist/extension/src/adapter/live.js';
import {VF50,validateTaxonomy} from '../../../dist/extension/src/adapter/vf50.js';

const origin='http://localhost:8080';
function labels(){return VF50.map(([name,start,count,closed],i)=>({
 id:1000+i,name,type:'skeleton',
 children:Array.from({length:count},(_,j)=>({id:100+start+j,name:String(start+j),type:'points'})).reverse(),
 nodes:Array.from({length:count},(_,j)=>({nodeId:`node-${j}`,labelId:100+start+j})),
 edges:Array.from({length:closed?count:count-1},(_,j)=>[`node-${j}`,`node-${(j+1)%count}`]),
}));}
function snapshot(){return {version:'2.83.0',jobId:7,taskId:3,frame:10,startFrame:10,stopFrame:14,
 frameNumbers:[10,12,14],width:1280,height:720,filename:'synthetic.png',loading:false,
 annotationsReady:true,filtersActive:false,deleted:false,labels:labels(),skeletons:[]};}
function skeletons(){return labels().map((l,i)=>({labelId:l.id,clientId:i+1,serverId:null,groupId:0,
 frame:10,shapeType:'skeleton',objectType:'shape',outside:false,
 elements:l.children.map(c=>({labelId:c.id,clientId:100+c.id,serverId:null,points:[200+Number(c.name),300],outside:false,occluded:false,hidden:false}))}));}
function adapter(){return new CvatReadOnlyAdapter({origin,version:'2.83.0',jobs:{7:{sequenceId:'synthetic',ungroupedDriverId:'driver',originalFrames:{10:3900,12:3902,14:3904}}}});}
test('empty VF50 job recognized from metadata with exact temporal mapping',()=>{
 const a=adapter();a.update(origin,snapshot());assert.equal(a.getState().status,'ready');assert.deepEqual(a.getState().frame.faces,[]);
 assert.equal(a.getMetadata().originalFrame,3900);assert.deepEqual(a.getMetadata().frameNumbers,[10,12,14]);assert.equal(a.getMetadata().taxonomy.flatMap(s=>s.points).length,50);
});
test('all 7 instances / 50 semantic and runtime IDs survive shuffled child order',()=>{
 const a=adapter(),s=snapshot();s.skeletons=skeletons();a.update(origin,s);
 assert.equal(a.getState().status,'ready');const points=a.getState().frame.faces[0].points;
 assert.deepEqual(points.map(p=>p.semanticId),Array.from({length:50},(_,i)=>i));assert.equal(points[49].position.x,249);
 assert.equal(a.getMetadata().skeletons.length,7);assert.equal(a.getMetadata().skeletons[0].clientId,1);
 assert(points.every(p=>p.state==='review'));assert.equal(s.skeletons[0].elements[0].points[0],204);
 assert.throws(()=>a.getMetadata().taxonomy.push({}));
});
test('native hidden is not visibility; occluded and outside retained, no invented coordinates',()=>{
 const s=snapshot();s.skeletons=skeletons();const points=s.skeletons[0].elements;
 points.find(p=>p.labelId===100).hidden=true;points.find(p=>p.labelId===101).occluded=true;
 const outside=points.find(p=>p.labelId===102);outside.outside=true;outside.points=[];
 const a=adapter();a.update(origin,s);const actual=a.getState().frame.faces[0].points;
 assert.equal(actual[0].visibility,'visible');assert.equal(actual[1].visibility,'occluded');assert.equal(actual[2].visibility,'outside');assert.equal(actual[2].position,null);
});
test('unsaved edit/undo/navigation invalidate revision; identical notification is deduplicated',()=>{
 const a=adapter(),s=snapshot();s.skeletons=skeletons();let events=0;a.subscribe(()=>events++);a.update(origin,s);const before=a.getState().frame.key.revision;
 a.update(origin,s);assert.equal(events,1);s.skeletons[0].elements[0].points[0]+=2;a.update(origin,s);
 assert.notEqual(a.getState().frame.key.revision,before);s.skeletons[0].elements[0].points[0]-=2;a.update(origin,s);assert.equal(events,3);
 s.frame=12;s.skeletons=[];a.update(origin,s);assert.equal(a.getState().frame.key.frameIndex,1);assert.equal(a.getMetadata().originalFrame,3902);
});
test('subscriber failure cannot break native notifications; disposal and unsubscribe release readers',()=>{
 const a=adapter();let calls=0;a.subscribe(()=>{throw Error('consumer');});const off=a.subscribe(()=>calls++);
 a.update(origin,snapshot());assert.equal(calls,1);off();a.dispose();a.update(origin,snapshot());assert.equal(calls,1);assert.equal(a.getState().status,'unavailable');assert.throws(()=>a.subscribe(()=>{}));
});
for(const [name,change] of [
 ['wrong version',s=>s.version='2.84.0'],['gold/unapproved job',s=>s.jobId=8],
 ['loading frame',s=>s.loading=true],['uninitialized annotations',s=>s.annotationsReady=false],
 ['active filter',s=>s.filtersActive=true],['deleted frame',s=>s.deleted=true],
 ['missing original dimensions',s=>s.width=0],['unordered frames',s=>s.frameNumbers=[12,10,14]],
 ['unmapped frame',s=>s.frame=13],['wrong Point ID',s=>s.labels[0].children[0].name='99'],
 ['duplicate runtime label ID',s=>s.labels[1].id=s.labels[0].id],
 ['open contour for eye',s=>s.labels[3].edges.pop()],['extra label',s=>s.labels.push(s.labels[0])],
 ['wrong annotation frame',s=>{s.skeletons=skeletons();s.skeletons[0].frame=12;}],
 ['missing point',s=>{s.skeletons=skeletons();s.skeletons[0].elements.pop();}],
 ['duplicate skeleton without driver grouping',s=>{s.skeletons=skeletons();s.skeletons.push({...s.skeletons[0],clientId:99});}],
 ['invalid visible coordinates',s=>{s.skeletons=skeletons();s.skeletons[0].elements[0].points=[NaN,300];}],
 ['unconfirmed group',s=>{s.skeletons=skeletons();s.skeletons[0].groupId=2;}],
])test(`fail closed: ${name}`,()=>{const a=adapter(),s=snapshot();a.update(origin,s);change(s);a.update(origin,s);assert.equal(a.getState().status,'unavailable');assert.equal(a.getMetadata(),null);});
test('wrong origin fails closed even with otherwise valid snapshot',()=>{const a=adapter();a.update('https://example.com',snapshot());assert.equal(a.getState().status,'unavailable');});
test('taxonomy SVG topology validates both open and closed contours',()=>{assert.equal(validateTaxonomy(labels()).length,7);const l=labels();l[0].edges.push(['node-0','node-4']);assert.throws(()=>validateTaxonomy(l));});
test('multiple explicitly grouped drivers retained; partial annotation never padded with guessed points',()=>{
 const a=new CvatReadOnlyAdapter({origin,version:'2.83.0',jobs:{7:{sequenceId:'synthetic',groupFaces:{1:'driver-A',2:'driver-B'},originalFrames:{10:0,12:2,14:4}}}});
 const s=snapshot();const second=skeletons()[0];second.elements=second.elements.map(p=>({...p,clientId:p.clientId+1000}));
 s.skeletons=[{...skeletons()[0],groupId:1},{...second,clientId:99,groupId:2}];a.update(origin,s);
 assert.equal(a.getState().status,'ready');assert.equal(a.getState().frame.faces.length,2);assert.equal(a.getState().frame.faces[0].points.length,5);
});
