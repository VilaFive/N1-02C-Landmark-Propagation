/** M28: model prediction, mapping and uncertainty remain distinct. */
export type Profile = "wflw98" | "vf50";
export type XY = Readonly<{x:number;y:number}>;
export type Visibility = "visible" | "occluded" | "outside" | "unknown";
export type FrameKey = Readonly<{jobId:string;frameId:string;revision:string}>;
export type PredictionPoint = Readonly<{
 semanticId:number; position:XY|null; rawScore:number|null; confidence:number|null;
 visibility:Visibility; sourceIds:readonly number[]; mapping:"native"|"exact"|"interpolated"|"unsupported";
}>;
export type PredictedFace = Readonly<{faceId:string; bbox:Readonly<{x:number;y:number;width:number;height:number}>|null;points:readonly PredictionPoint[]}>;
export type PredictionFrame = Readonly<{
 key:FrameKey;source:"mock"|"offline"|"live";profile:Profile;width:number;height:number;
 modelVersion:string;mappingVersion:string|null;scoreMethod:string|null;scoreDirection:"higher"|"lower"|null;
 calibrationVersion:string|null;calibrationEvent:string|null;faces:readonly PredictedFace[];
}>;
export type PredictionResult = Readonly<{status:"available";frame:PredictionFrame}> | Readonly<{status:"unavailable";reason:string}>;
export type ReviewPriority = "low-confidence"|"not-flagged"|"unknown"|"missing";
