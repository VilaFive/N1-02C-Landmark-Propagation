import test from 'node:test';
import assert from 'node:assert/strict';
import {CvatReadOnlyAdapter} from '../../../dist/extension/src/adapter/live.js';
import {VF50} from '../../../dist/extension/src/adapter/vf50.js';
const labels=()=>VF50.map(([name,start,count,closed],i)=>({id:1000+i,name,type:'skeleton',children:Array.from({length:count},(_,j)=>({id:100+start+j,name:String(start+j),type:'points'})),nodes:Array.from({length:count},(_,j)=>({nodeId:String(j),labelId:100+start+j})),edges:Array.from({length:closed?count:count-1},(_,j)=>[String(j),String((j+1)%count)])}));
test('viewport changes preserve frame object, annotation revision and metadata; stale/unavailable cannot revive',()=>{
 const a=new CvatReadOnlyAdapter({origin:'http://localhost:8080',version:'2.83.0',jobs:{7:{sequenceId:'synthetic',ungroupedDriverId:'driver',originalFrames:{0:100}}}});
 a.update('http://localhost:8080',{version:'2.83.0',jobId:7,taskId:3,frame:0,startFrame:0,stopFrame:0,frameNumbers:[0],width:1280,height:720,filename:'synthetic.png',loading:false,annotationsReady:true,filtersActive:false,deleted:false,labels:labels(),skeletons:[]});
 const before=a.getState(),meta=a.getMetadata();let events=0;a.subscribe(()=>events++);
 a.setViewport({a:2,b:0,c:0,d:2,e:50,f:40});assert.equal(a.getState().frame,before.frame);assert.equal(a.getMetadata(),meta);assert.equal(a.getState().frame.key.revision,before.frame.key.revision);
 a.setViewport({a:2,b:0,c:0,d:2,e:50,f:40});assert.equal(events,1);
 a.setViewport({a:0,b:0,c:0,d:0,e:0,f:0});assert.equal(a.getState().viewport,null);
 a.unavailable('new job');a.setViewport({a:1,b:0,c:0,d:1,e:0,f:0});assert.equal(a.getState().status,'unavailable');
});
