import type {FrameSnapshot,Finding,Evaluation,Suggestion} from "../contracts/types.js";
// VF-002 / VF-008 owner: face. Honest unavailable state until implemented.
export function evaluateFace(snapshot:FrameSnapshot):Evaluation {
 return {status:"unavailable",key:snapshot.key,reason:"Face QC chưa triển khai"};
}
export function proposeFace(_snapshot:FrameSnapshot,_finding:Finding):Suggestion {
 return {status:"unavailable",reason:"Face suggestion chưa triển khai"};
}
