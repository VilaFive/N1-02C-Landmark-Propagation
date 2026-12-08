# Adaptive Reference V2 — proposal for Lead review

## Requested decision

Review whether to authorize a separate, offline research evaluation of Adaptive Reference V2 on a newly authorized, independently reviewed dataset. This proposal does not authorize a run, product integration, real-data runner change, or default change. V2 is excluded from the frozen M0/M1/M2 S01–S05 package.

## Evidence

- Protocol: `REFERENCE_STRATEGY_V2_PROTOCOL.json`, SHA-256 `450ecd416ef862f124bd5530f0b4be9c7b6ae87e28fbc9a82c44787b7d1f6afb`.
- Locked synthetic test: seeds 46513 and 46519; coverage/PCK 100%, zero gross errors and losses, common-support NME reductions 41.21% and 45.07%, median runtime ratios 1.019× and 0.848×. Status: `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`.
- Scope of evidence: acceleration/reversal synthetic fixtures only. A separately frozen generalization development gate failed all eight rotation/deformation/occlusion/reference-mismatch comparisons; one occlusion runtime ratio exceeded 1.25×. Reserved generalization test seeds 46713/46719 remain unopened.
- Product state: offline `RESEARCH_CANDIDATE` for the original synthetic motion family only. Product approval and real-data evaluation are pending. M1/M2 defaults and adjacent-frame contracts remain unchanged.

## V2 behavior under review

The offline research implementation caps anchor age at eight frames, uses the current anchor while eligible, and tries a same-step consecutive M2 fallback for active IDs rejected by the anchor before committing current loss. It does not revive an ID already lost on a prior frame. This behavior relies on non-adjacent references and is separate from the product PairwiseTracker/StepTracker adjacent-frame path.

## Proposed review conditions

If the Lead approves a new study, define a new protocol before data access. It should specify an authorized data source, separate development and untouched test sequences, the independent reviewer/evaluator, source and config hashes, allowed outputs, metrics and pass/fail gate. Keep gold inaccessible to the implementation author; evaluate coverage/PCK, NME, gross errors/loss, runtime, and failure cases together. Do not tune on S03/S04/S05 or on the reserved generalization test seeds. Any changed policy or gate requires a new protocol and fresh independent test data.

Until the Lead records a decision and the data custodian supplies the reviewed package, do not run V2 on real data, add it to the real-data runner, or change any default.
