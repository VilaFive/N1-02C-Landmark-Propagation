import type {FrameSnapshot,Finding,Evaluation,Suggestion} from "../contracts/types.js";
// VF-003 / VF-009 owner: pose.
export function evaluatePose(snapshot:FrameSnapshot):Evaluation {
 return {status:"unavailable",key:snapshot.key,reason:"Pose QC chưa triển khai"};
}
export function proposePose(_snapshot:FrameSnapshot,_finding:Finding):Suggestion {
 return {status:"unavailable",reason:"Pose suggestion chưa triển khai"};
}
