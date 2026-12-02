/** Synthetic native snapshots, not exported human labels or a tracker implementation. */
import {CvatReadOnlyAdapter} from '../../../dist/extension/src/adapter/live.js';
import {VF50} from '../../../dist/extension/src/adapter/vf50.js';
export const W=64,H=40,origin='http://localhost:8080';
export function labels(){return VF50.map(([name,start,count,closed],i)=>({id:1000+i,name,type:'skeleton',
 children:Array.from({length:count},(_,j)=>({id:100+start+j,name:String(start+j),type:'points'})),
 nodes:Array.from({length:count},(_,j)=>({nodeId:'n'+j,labelId:100+start+j})),
 edges:Array.from({length:closed?count:count-1},(_,j)=>['n'+j,'n'+((j+1)%count)])}));}
export function snapshot(frame=0){return {version:'2.83.0',jobId:7,taskId:3,frame,startFrame:0,stopFrame:3,frameNumbers:[0,1,2,3],width:W,height:H,filename:'synthetic'+frame+'.png',loading:false,annotationsReady:true,filtersActive:false,deleted:false,labels:labels(),
 skeletons:frame?[]:labels().map((l,i)=>({labelId:l.id,clientId:1+i,serverId:null,groupId:0,frame:0,shapeType:'skeleton',objectType:'shape',outside:false,
 elements:l.children.map(c=>{const id=Number(c.name);return {labelId:c.id,clientId:500+c.id,serverId:null,points:[5+id%10*5,4+Math.floor(id/10)*4],outside:false,occluded:false,hidden:false};})}))};}
export function fixture(){
 const adapter=new CvatReadOnlyAdapter({origin,version:'2.83.0',jobs:{7:{sequenceId:'synthetic',ungroupedDriverId:'driver',readPixels:true,originalFrames:{0:100,1:101,2:102,3:103}}}});
 adapter.update(origin,snapshot());
 const seed=()=>{const f=structuredClone(adapter.getState().frame);for(const face of f.faces)for(const p of face.points)p.state='seed';return f;};
 const pair=()=>{const key=adapter.getState().frame.key;return {previous:{key,width:W,height:H,rgba:new Uint8ClampedArray(W*H*4)},next:{key:{...key,frameIndex:key.frameIndex+1},width:W,height:H,rgba:new Uint8ClampedArray(W*H*4)}};};
 return {adapter,seed,pair};
}
