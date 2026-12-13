/** Opt-in recovery adapter. No CVAT writer, seed factory or production registration. */
import type {LandmarkFrame, XY} from "../../contracts/types.js";

export type RecoveryContext = Readonly<{
  sequenceId: string;
  faceId: string;
  frameIndex: number;
  revision: string;
  generation: number;
  humanSeedHash: string;
  configHash: string;
}>;

export type RecoveryModelOutput = Readonly<{
  semanticId: number;
  residual: XY;
  sigmaPx: number;
  acceptScore: number;
}>;

export interface RecoveryModel {
  readonly version: string;
  readonly configHash: string;
  predict(features: Float32Array, shape: readonly [number, 50, number], signal: AbortSignal): Promise<readonly RecoveryModelOutput[]>;
}

export type RecoverySlot = Readonly<{
  semanticId: number;
  base: XY | null;
  anchorVisibility: "visible" | "occluded" | "outside" | "unknown";
  imageEvidence: Readonly<{available: boolean; ncc: number | null; margin: number | null; texture: number | null}>;
}>;

export type RecoveryInput = Readonly<{
  baseline: LandmarkFrame;
  context: RecoveryContext;
  scale: number | null;
  slots: readonly RecoverySlot[];
  features: Float32Array;
  shape: readonly [number, 50, number];
  nativeSemanticIds: ReadonlySet<number>;
}>;

export type RecoveryConfig = Readonly<{
  vf50StgrEnabled: boolean;
  minAcceptScore: number;
  maxSigmaPx: number;
  maxNormalizedResidual: number;
}>;

export const DEFAULT_RECOVERY_CONFIG: RecoveryConfig = Object.freeze({
  vf50StgrEnabled: false,
  minAcceptScore: 1,
  maxSigmaPx: 0,
  maxNormalizedResidual: .25,
});

export type RecoveryProposal = Readonly<{
  semanticId: number;
  position: XY;
  base: XY;
  residual: XY;
  sigmaPx: number;
  acceptScore: number;
  visibility: "unknown";
  state: "recovery-proposal";
  humanReviewRequired: true;
  autoApply: false;
  modelVersion: string;
  context: RecoveryContext;
}>;

export type RecoveryResult = Readonly<{
  baseline: LandmarkFrame;
  proposals: readonly RecoveryProposal[];
  status: "disabled" | "blocked" | "completed";
  reason?: string;
}>;

function sameContext(a: RecoveryContext, b: RecoveryContext): boolean {
  return a.sequenceId === b.sequenceId && a.faceId === b.faceId && a.frameIndex === b.frameIndex &&
    a.revision === b.revision && a.generation === b.generation && a.humanSeedHash === b.humanSeedHash &&
    a.configHash === b.configHash;
}

function validContext(c: RecoveryContext): boolean {
  return [c.sequenceId,c.faceId,c.revision,c.configHash].every(s => typeof s === "string" && s.length > 0) &&
    Number.isSafeInteger(c.frameIndex) && c.frameIndex >= 0 &&
    Number.isSafeInteger(c.generation) && c.generation > 0 && /^[a-f0-9]{64}$/i.test(c.humanSeedHash);
}

function finitePoint(p: XY | null): p is XY {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
}

/** Return proposals separately. In particular, lost points in baseline remain lost/null. */
export async function proposeVF50Recovery(
  input: RecoveryInput,
  model: RecoveryModel | null,
  currentContext: () => RecoveryContext | null,
  signal: AbortSignal,
  config: RecoveryConfig = DEFAULT_RECOVERY_CONFIG,
): Promise<RecoveryResult> {
  const result = (status: RecoveryResult["status"], reason?: string): RecoveryResult => ({baseline:input.baseline,proposals:[],status,reason});
  if (!config.vf50StgrEnabled) return result("disabled");
  const context = {...input.context};
  const current = currentContext();
  if (signal.aborted || !current || !validContext(context) || !sameContext(context,current)) return result("blocked","cancelled-or-stale");
  if (!model || !model.version || model.configHash !== context.configHash) return result("blocked","weights-or-config-unavailable");
  if (!Number.isFinite(config.minAcceptScore) || config.minAcceptScore < 0 || config.minAcceptScore > 1 ||
      !Number.isFinite(config.maxSigmaPx) || config.maxSigmaPx < 0 ||
      !Number.isFinite(config.maxNormalizedResidual) || config.maxNormalizedResidual <= 0 || config.maxNormalizedResidual > .5) return result("blocked","invalid-config");
  const {baseline,slots,features,shape} = input;
  const face = baseline.faces.find(f => f.faceId === context.faceId);
  if (baseline.key.sequenceId !== context.sequenceId || baseline.key.frameIndex !== context.frameIndex ||
      baseline.key.revision !== context.revision || !face || face.points.length !== 50 || slots.length !== 50 ||
      new Set(baseline.faces.map(f=>f.faceId)).size !== baseline.faces.length ||
      !Number.isSafeInteger(baseline.width) || baseline.width <= 0 || !Number.isSafeInteger(baseline.height) || baseline.height <= 0 ||
      new Set(face.points.map(p=>p.semanticId)).size !== 50 || new Set(slots.map(p=>p.semanticId)).size !== 50 ||
      [...face.points,...slots].some(p=>!Number.isInteger(p.semanticId)||p.semanticId<0||p.semanticId>49)) return result("blocked","identity-or-slot-mismatch");
  if (face.points.some(p => (p.state !== "proposed" && p.state !== "lost") || p.visibility !== "unknown" ||
      (p.state === "lost" && p.position !== null) ||
      (p.state === "proposed" && (!finitePoint(p.position) || p.position.x < 0 || p.position.x >= baseline.width ||
        p.position.y < 0 || p.position.y >= baseline.height)))) return result("blocked","invalid-baseline");
  if (input.scale === null || !Number.isFinite(input.scale) || input.scale <= 1 ||
      !Number.isInteger(shape[0]) || shape[0] < 1 || shape[0] > 32 || shape[1] !== 50 || shape[2] !== 74 ||
      features.length !== shape[0]*shape[1]*shape[2] || !features.every(Number.isFinite)) return result("blocked","invalid-features-or-scale");
  let outputs: readonly RecoveryModelOutput[];
  try { outputs = await model.predict(features.slice(),shape,signal); }
  catch { return result("blocked","model-failed"); }
  const after = currentContext();
  if (signal.aborted || !after || !sameContext(context,after)) return result("blocked","cancelled-or-stale");
  if (outputs.length !== 50 || new Set(outputs.map(p=>p.semanticId)).size !== 50 ||
      outputs.some(p=>!Number.isInteger(p.semanticId)||p.semanticId<0||p.semanticId>49)) return result("blocked","model-slot-mismatch");
  const byId = new Map(outputs.map(p=>[p.semanticId,p]));
  const baselineById = new Map(face.points.map(p=>[p.semanticId,p]));
  const proposals: RecoveryProposal[] = [];
  for (const slot of slots) {
    const original = baselineById.get(slot.semanticId)!;
    if (original.state !== "lost" || original.position !== null || input.nativeSemanticIds.has(slot.semanticId) ||
        slot.anchorVisibility === "outside" || !finitePoint(slot.base)) continue;
    const e = slot.imageEvidence;
    if (!e.available || e.ncc === null || !Number.isFinite(e.ncc) || e.ncc < .3 ||
        e.margin === null || !Number.isFinite(e.margin) || e.margin < .005 ||
        e.texture === null || !Number.isFinite(e.texture) || e.texture < .008) continue;
    const o = byId.get(slot.semanticId)!;
    if (!finitePoint(o.residual) || !Number.isFinite(o.sigmaPx) || o.sigmaPx < 0 || o.sigmaPx > config.maxSigmaPx ||
        !Number.isFinite(o.acceptScore) || o.acceptScore < config.minAcceptScore || o.acceptScore > 1 ||
        Math.abs(o.residual.x) > config.maxNormalizedResidual || Math.abs(o.residual.y) > config.maxNormalizedResidual) continue;
    const position = {x:slot.base.x+o.residual.x*input.scale,y:slot.base.y+o.residual.y*input.scale};
    if (!finitePoint(position) || position.x < 0 || position.x >= baseline.width || position.y < 0 || position.y >= baseline.height ||
        slot.base.x < 0 || slot.base.x >= baseline.width || slot.base.y < 0 || slot.base.y >= baseline.height) continue;
    proposals.push({semanticId:slot.semanticId,position,base:{...slot.base},residual:{...o.residual},
      sigmaPx:o.sigmaPx,acceptScore:o.acceptScore,visibility:"unknown",state:"recovery-proposal",humanReviewRequired:true,
      autoApply:false,modelVersion:model.version,context:{...context}});
  }
  return {baseline,proposals,status:"completed"};
}
