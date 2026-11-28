import type {PredictionFrame,PredictionResult,Profile} from "../contracts/types.js";
/** VF-028: do not invent cross-ontology correspondence. */
export function mapPrediction(frame:PredictionFrame,target:Profile):PredictionResult {
 if(frame.profile===target)return {status:"available",frame};
 return {status:"unavailable",reason:"Cross-ontology mapping chưa được xác minh"};
}
