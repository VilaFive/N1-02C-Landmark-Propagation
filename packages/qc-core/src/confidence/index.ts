import type {PredictionPoint,ReviewPriority} from "../contracts/types.js";
/** VF-029 placeholder: no validated calibration or threshold yet. */
export function reviewPriority(point:PredictionPoint):ReviewPriority {
 return point.position===null?"missing":"unknown";
}
