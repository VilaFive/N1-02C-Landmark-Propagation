/** Shared, lead-owned contract. Original image pixels; semantic ID != CVAT runtime ID. */
export type Profile = "vf50" | "humanpose17" | "wflw98" | "coco17";
export type Visibility = "visible" | "occluded" | "outside" | "unknown";
export type XY = Readonly<{ x: number; y: number }>;
export type Point = Readonly<{
  semanticId: number; runtimeId: string; position: XY | null; visibility: Visibility;
}>;
export type Skeleton = Readonly<{
  objectId: string; label: string; points: readonly Point[];
  /** Only set when source establishes association; never guess from array order. */
  subjectId: string | null;
  /** WFLW image/face-level flag, not per-point visibility. */
  faceOccluded?: boolean;
}>;
export type FrameKey = Readonly<{ jobId: string; frameId: string; revision: string }>;
export type FrameSnapshot = Readonly<{
  key: FrameKey; profile: Profile; source: "mock" | "live" | "saved" | "offline";
  coverage: "full" | "partial"; phase: "stable" | "editing";
  width: number; height: number; objects: readonly Skeleton[];
}>;
export type PointRef = Readonly<{ objectId: string; semanticId: number }>;
export type Finding = Readonly<{
  id: string; ruleId: string; severity: "error" | "warning" | "review";
  message: string; points: readonly PointRef[]; objectIds: readonly string[];
  /** Canonical fingerprint of only relevant inputs, including rule version. */
  fingerprint: string;
}>;
export type Evaluation =
  | Readonly<{status:"checked"; key:FrameKey; ruleVersion:string; findings:readonly Finding[]}>
  | Readonly<{status:"unavailable"; key:FrameKey; reason:string}>;
export type Suggestion =
  | Readonly<{status:"available"; key:FrameKey; findingId:string; point:PointRef;
      position:XY; alternatives:readonly XY[]; explanation:string;
      /** Optional heuristic region, not calibrated confidence. */
      region?:Readonly<{radiusX:number;radiusY:number}>}>
  | Readonly<{status:"unavailable"; reason:string}>;
export type RuleModule = Readonly<{
  evaluate(snapshot:FrameSnapshot):Evaluation;
  propose(snapshot:FrameSnapshot, finding:Finding):Suggestion;
}>;
