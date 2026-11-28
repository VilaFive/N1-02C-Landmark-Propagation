/** N1-02C. Original image pixels, semantic IDs and temporal identity. */
export type XY=Readonly<{x:number;y:number}>;
export type Visibility="visible"|"occluded"|"outside"|"unknown";
export type TrackState="seed"|"proposed"|"review"|"lost"|"corrected";
export type FrameKey=Readonly<{sequenceId:string;frameIndex:number;revision:string}>;
export type Landmark=Readonly<{semanticId:number;position:XY|null;visibility:Visibility;state:TrackState}>;
export type Face=Readonly<{faceId:string;points:readonly Landmark[]}>;
export type LandmarkFrame=Readonly<{key:FrameKey;source:"mock"|"offline"|"live";profile:"vf50";width:number;height:number;algorithm:string;faces:readonly Face[]}>;
export type PropagationResult=Readonly<{status:"available";frame:LandmarkFrame}>|Readonly<{status:"unavailable";reason:string}>;
