import type {TrackingControls,SessionState} from "../../../packages/qc-core/src/contracts/session.js";
import type {CvatReadOnlyAdapter} from "../adapter/live.js";
/** Checkpoint 1 has no algorithm, pixel capture, seed approval or writes. */
export class IntegrationControls implements TrackingControls {
  readonly simulated=false;
  constructor(private adapter:CvatReadOnlyAdapter){}
  getState():SessionState {
    const s=this.adapter.getState(),m=this.adapter.getMetadata();
    if(s.status!=="ready"||!m)return {phase:"unsupported",reason:s.status==="unavailable"?s.reason:"Chưa xác minh job",canStart:false,canResume:false,canApply:false};
    return {phase:"blocked",reason:"Chưa có thuật toán tracking",key:s.frame.key,jobId:m.jobId,currentFrame:m.currentCvatFrame,
      range:{first:m.frameNumbers[0],last:m.frameNumbers[m.frameNumbers.length-1]},canStart:false,canResume:false,canApply:false};
  }
  subscribe(listener:()=>void):()=>void{return this.adapter.subscribe(()=>listener());}
  start():void{} stop():void{} resume():void{}
}
