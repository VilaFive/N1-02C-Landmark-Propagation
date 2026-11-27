import type {AdapterState,ReadOnlyAdapter} from "./types.js";
import type {FrameSnapshot} from "../../../packages/qc-core/src/contracts/types.js";
/** Explicit synthetic harness, never used as fallback masquerading as live. */
export class MockAdapter implements ReadOnlyAdapter {
 readonly mode="mock" as const;
 private state:AdapterState;
 private readonly listeners=new Set<(state:AdapterState)=>void>();
 private disposed=false;
 constructor(snapshot?:FrameSnapshot){
  if(snapshot&&snapshot.source!=="mock")throw new Error("Mock requires synthetic source");
  this.state=snapshot?{status:"ready",snapshot,viewport:{a:1,b:0,c:0,d:1,e:0,f:0}}:{status:"unavailable",reason:"Chưa nạp fixture mô phỏng"};
 }
 getState():AdapterState{return this.state;}
 subscribe(listener:(state:AdapterState)=>void):()=>void{
  if(this.disposed)throw new Error("Adapter disposed");
  this.listeners.add(listener); return ()=>{this.listeners.delete(listener);};
 }
 setState(state:AdapterState):void{
  if(this.disposed)throw new Error("Adapter disposed");
  if(state.status==="ready"&&state.snapshot.source!=="mock")throw new Error("Mock requires synthetic source");
  this.state=state; for(const listener of [...this.listeners])listener(state);
 }
 dispose():void{this.disposed=true;this.listeners.clear();this.state={status:"unavailable",reason:"Adapter disposed"};}
}
