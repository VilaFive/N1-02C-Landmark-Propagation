/** Synthetic contract fixture, not a tracker or a DMD/approved human label. */
export function fixture(){
 let state={status:'ready',frame:{key:{sequenceId:'synthetic',frameIndex:0,revision:'a'},source:'live',profile:'vf50',width:64,height:12,algorithm:'native-unreviewed',faces:[{faceId:'driver',points:Array.from({length:50},(_,semanticId)=>({semanticId,position:{x:semanticId,y:3},visibility:'visible',state:'review'}))}]},viewport:null};
 let meta={jobId:7,taskId:3,cvatVersion:'2.83.0',currentCvatFrame:0,frameNumbers:[0,1,2]};const listeners=new Set();
 const adapter={getState:()=>state,getMetadata:()=>meta,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
 const seed=()=>{const s=structuredClone(state.frame);s.faces[0].points.forEach(p=>p.state='seed');return s;};
 const pair=()=>({previous:{key:{...state.frame.key},width:64,height:12,rgba:new Uint8ClampedArray(64*12*4)},next:{key:{...state.frame.key,frameIndex:state.frame.key.frameIndex+1},width:64,height:12,rgba:new Uint8ClampedArray(64*12*4)}});
 const response=()=>{const frame=structuredClone(state.frame);frame.key.frameIndex++;frame.algorithm='contract-fixture';frame.faces[0].points.forEach(p=>{p.state='proposed';p.visibility='unknown';});return {status:'available',frame};};
 const set=(s,m=meta)=>{state=s;meta=m;for(const fn of listeners)fn(state);};
 return {adapter,seed,pair,response,set,listeners};
}
export const tick=()=>new Promise(setImmediate);
export function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
