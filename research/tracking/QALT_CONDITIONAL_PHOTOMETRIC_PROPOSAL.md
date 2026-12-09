# Proposal: Conditional Photometric Normalization V2

Status: **for Lead decision only**. This document does not authorize implementation, a run, access to real data, or a default change.

## Decision requested

Authorize one new, offline synthetic study of conditional photometric normalization, after this proposal and its protocol are reviewed. Keep the current M1/M2 defaults, the affine-normalization test result, and all historical artifacts unchanged. Do not begin Adaptive Reference V3 until this study is complete and reviewed.

## Evidence and reason for a new study

- The existing LK affine gain/bias study improved the two illumination families substantially, but its locked test failed: clean-control mean error rose by 0.01041 px on seed 46619, above the frozen 0.01 px limit. The test result and gate remain immutable (`LK_REFINEMENT_REPORT.md`, protocol `LK_REFINEMENT_PROTOCOL.json`).
- The existing result is single-step synthetic evidence. It does not measure whether a tracker-visible signal can activate normalization only on affected frames in a sequence.
- Existing coarse-patch normalization was neutral or slightly harmful on its tested split; it is a different operation and is not evidence for conditional LK photometric refinement.
- No candidate is selected by the historical P3 matrix. This proposal does not reuse those results as a pass.

## Hypothesis

An activation rule computed only from the source and target image patches available to the tracker can preserve the baseline LK prediction when photometric mismatch evidence is absent, and invoke bounded local affine gain/bias refinement when that evidence is present. If so, it may recover illumination-shifted tracks while avoiding the clean-control regression of always-on normalization.

Ground truth, expected coordinates, semantic labels, and future frames must not influence activation, parameter estimation, or fallback. The activation rule must be deterministic and use only current tracker inputs. Low-variance patches must disable normalization or fall back safely; gain, bias, and their denominators must be bounded to prevent noise amplification. If normalization is rejected or numerically invalid, use the unchanged legacy path for that point and record the reason. It must never turn a legacy lost result into a claimed success without a separately measured, valid proposal.

## Study design to approve before implementation

1. **Source and identity.** Start only after Lead approval on the authorized tracking branch. Record exact source SHA, dirty-tree status, Node/runtime identity, code/config/protocol hashes, and output checksums. Do not alter frozen historical code or protocol artifacts.
2. **Fresh splits.** Create new, non-overlapping synthetic development and test manifests with independent seeds. Include 120-frame sequences covering clean controls, additive brightness, gain/contrast, mixed gain/bias, noise, low variance, and bounded exposure transitions. Freeze the manifests before execution. Do not reopen or tune against spent seeds 46601/46607/46613/46619, reference-strategy seeds, P3 held-out seeds, or any DMD/gold data.
3. **Methods.** A: unchanged legacy M2. B: always-on affine refinement, as a diagnostic comparator. C: conditional refinement with the new activation rule and bounded legacy fallback. Identical inputs, seeds, LK numerical settings, warmup, and execution order; no target ground truth in the tracker process.
4. **Parity check.** For every patch/frame where C decides not to activate, assert exact prediction/state parity with A, including lost/null/unknown outputs and semantic IDs. Record activation reason and frequency without exposing labels to the tracker.
5. **Metrics.** Report eligible/proposed coverage, common-support and all-eligible pixel error/NME (with explicit denominators), PCK@5, gross errors (>5 px), first versus carried loss, activation/fallback rates, and per-sequence/per-frame drift. Report runtime median and p95 by method and case, plus memory if available. Retain per-point synthetic outputs and hash all protocol, inputs, source/config identities, result files, and report.
6. **Provisional dev gate for Lead review.** Before any run, agree on all thresholds. A proposed gate is: C improves mean error by at least 10% on each illumination family; loses no more than 1 percentage point of coverage or PCK on clean/noise controls; adds no gross errors; stays within 1.25× A median and p95 runtime per family; and passes inactive-path parity. Gate denominators and aggregation must be fixed in the protocol. A dev failure means stop without opening test seeds.
7. **Test gate.** If and only if the frozen dev gate passes, freeze candidate/source/config and run the untouched synthetic test once under the same unchanged gate. Preserve negative results. No retuning, threshold changes, or candidate selection from test outcomes.

The provisional gate is a proposal, not a frozen criterion. Lead and independent evaluator should approve it or replace it before the protocol hash and before any execution. The failed historical gate must not be retroactively loosened or relabeled.

## Scope and stop conditions

- Offline synthetic research only. No DMD, S03/S04/S05, gold, or real reviewed-seed access; no extension/evaluator/shared-contract/CI/dependency edits.
- No M1/M2 default or product identity change. Any runtime option remains opt-in and research-only.
- Stop on invalid/low-variance patch behavior, inactive-path parity failure, semantic/ID mismatch, increased gross errors, budget breach, incomplete provenance, or a failed dev gate.
- Do not combine this work with reference selection, motion prior, or FB retry. Consider another direction only after this study's complete evidence and Lead review.

## Current authorized work and blockers

PR #69 is open at checkpoint `4f7c04f24ac1ce05de4d443c3f0a3a709b8dde6e`; its checks passed. The PR already records the completed affine and Adaptive Reference V2 studies and their negative/generalization results. No Lead approval for this new conditional study was found in the PR review/comment state. The frozen real-data handoff remains `BLOCKED_DATA_HANDOFF`; this proposal grants no authority to create or run the 15 real-data manifests.

Until the Lead records a decision, preserve the branch checkpoint and do not implement or execute this study. If an authorized R02 package arrives, handle only the approved frozen M0/M1/M2 workflow, with all 15 pairs preflighted before execution and gold kept with the independent evaluator.
