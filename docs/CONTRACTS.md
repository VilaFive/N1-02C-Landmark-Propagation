# Shared interface — VF-001

Canonical TS: packages/qc-core/src/contracts/types.ts and profiles.ts; extension/src/adapter/types.ts. Lead-owned. No competing copies.
- Profile semantic ID is from guideline/dataset, not CVAT object ID, runtime sublabel ID or array order. Adapter validates mapping before emitting stable snapshot. WFLW/COCO are not school profiles. Position null means unavailable, Outside coords ignored, unknown flag distinct from visible. WFLW unknown per-point flags do not erase valid coordinates.
- FrameSnapshot: full/partial, editing/stable, mock/live/saved/offline. revision changes when annotation input changes; viewport-only changes need not alter revision. All references scoped by job/frame, object and semantic point. subjectId only when association established. If multiple candidates ambiguous, return review or unavailable, not invented grouping.
- Rule modules return checked only after rules actually executed on supported full stable data. A checked empty list means no findings from implemented rules, not ground truth. Stable finding ID per logical rule/object/points; fingerprint includes version and all relevant dependent inputs. Proposals advisory, not detector threshold. No auto mutation.
- Adapter publishes immutable snapshots and optional affine viewport transform in overlay-local CSS px; subscriber gets update, returns cleanup. UI calls getState once after subscribe. Only lead may implement authorized real adapter. No manifest host permissions until verified.
- UI owner implements mountUi(root,adapter) returning dispose callback. Adapter ownership stays caller. UI must not depend on fixture labels or write CVAT. Demo popup is synthetic harness, not final floating icon.
- Tests: root npm install, npm test (build + Node test discovery). Face/pose tests in their folders import compiled dist modules. UI DOM/browser tests require lead-approved dependency. Mock tests are not Online integration tests.
- Current gaps: face/pose functions explicitly unavailable; no real overlay, live adapter, image-aware visibility or persistent learning. No actual Online data used.

## Parallel development seam
UI may inject a RuleModule for local synthetic tests/harness; production defaults to shared core evaluate/propose. Mock adapter and rule results must be explicit in demo. No cross-role runtime imports beyond public contract and agreed entrypoints. Contract changes are lead-owned, additive where possible, reviewed with affected owners. See PLAN.md for merge workflow.
