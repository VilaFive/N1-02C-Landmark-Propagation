# Tracking defense Q&A

**Why does M0 have 100% coverage but poor accuracy?** M0 always copies the seed point, so it proposes a coordinate for every slot. Coverage only asks whether a proposal exists; it does not score correspondence correctness.

**Does low FB error prove the semantic landmark is correct?** No. It measures round-trip consistency. A repeated pattern can send a point to the wrong location and back consistently.

**Does a lost point mean the feature was occluded?** No. It means the tracker did not emit a valid proposal under its checks. Low texture, conditioning, motion, blur, borders and other causes are possible; image review is needed to distinguish them.

**Why is M2 NME lower but PCK/coverage lower on the held-out synthetic set?** M2 rejects more proposals. Its error distribution on the surviving points is small, but the lost points remain in unconditional PCK and coverage denominators. Conditional quality cannot replace coverage.

**Why not simply increase the FB threshold?** A looser threshold can admit inconsistent tracks and does not establish correctness. The preregistered P3 thresholds did not yield a candidate passing the complete gate.

**Why did no candidate win?** No single factor met the required common-support NME improvement while preserving coverage, PCK, tail error and runtime. We retained the baseline and all negative results.

**Did the motion prior improve tracking?** Not on the preregistered two-seed gradual-translation development check. It matched M1's coverage, common-support mean error and PCK exactly; runtime varied, and no loss was recovered. It remains an opt-in prototype with no candidate promotion or DMD claim.

**Did adaptive references reduce drift?** On two synthetic 60-frame translations, adaptive keyframes reduced final common-support error by 19.5–36.9% versus consecutive M2, but lowered total coverage by 8.1–10.2 percentage points and increased loss events. It failed the preregistered coverage gate, so consecutive M2 remains the baseline. Fixed-seed reference performed worse as the anchor aged.

**Why did Adaptive Reference V1 fail, and what changed in V2?** V1's older anchor sometimes lowered error on surviving points but lost 8.1–10.2 percentage points of coverage, beyond its frozen allowance. V2 capped anchor age at eight frames and tried a same-step consecutive M2 fallback before marking current rejected slots lost; it never reacquired previously lost IDs. V2 passed its locked synthetic acceleration/reversal test with 100% coverage/PCK and 41.21%/45.07% common-support NME reductions. A separate development challenge failed the frozen NME gate in all eight rotation, deformation, occlusion, and texture-mismatch comparisons, so the candidate remains limited to its original synthetic family.

**Why is V2 not a general candidate after its locked test passed?** The locked test sampled only the preregistered acceleration/reversal family. The independent generalization development matrix showed negligible gains on different motion and appearance challenges, including one runtime-budget miss. That evidence limits the claim; reserved generalization test seeds remain unopened, and product approval and real-data evaluation are pending.

**Is the held-out result proof of real-face accuracy?** No. It is a generated 2D facial proxy with known transforms. It is useful for controlled checks but omits full 3D appearance, real camera effects and annotation ambiguity.

**What did the separate 120-frame run show?** M1/M2 reached 82% coverage and about 0.822% micro NME on one synthetic gradual-motion sequence; both lost points on the first transition. It is a baseline drift check, not candidate verification or DMD evidence.

**What do the new Q7 runtime values mean?** They come from six synthetic one-step cases with six measured repeats per method and one Windows Node machine. Repeated texture was slow, low texture yielded no proposals, and gradient calculation, bilinear sampling, patch allocation and reference selection lack separate timers. Backward LK, FB validation and output validation are already timed; do not interpret these measurements as browser or production latency.

**Did the tracker reduce annotator work?** Not measured. NME/PCK do not directly count edits or time. A permitted pilot and confirmed evaluator would be needed.

**Can an adaptive reference be used as a human seed?** No. A reference image is internal research state; a machine proposal remains a draft. Only an authorized human review can create or revise the seed.

**Why is R02 not run?** No authorized R02 handoff or locked config is available. We did not repeat historical P0/P1/P2 runs. The generalized manifest runner has synthetic S01–S05 and legacy parity evidence, but no real-data handoff. A new authorized handoff must include source permission, ACL/license, mapping/checksums, reviewed seed, taxonomy, locked config and a new output revision.

**What changed in Q6?** A separate manifest-driven CLI now performs actual M0/M1/M2 tracking and atomically publishes checksummed synthetic freezes. Five 120-frame sequences produced 15 freezes and 89,250 nominal slots. This is synthetic execution evidence, not DMD accuracy. R02 still needs an authorized reviewed-seed batch and independently approved config.

**What does the new detailed Q7 profile establish?** It compares stage timing off/on on three synthetic cases for M1/M2, with exact prediction hash parity in all six pairs. Measured median overhead was noisy (−4.60% to +6.69%); stage attribution covered 63–90% and the balance remains unattributed. Bilinear duration is a sampled estimate with a cap; reference selection does not occur in the pairwise tracker and remains unmeasured separately.

**How was Q6.3 fault handling checked?** Synthetic injection changed source/runtime identities, frame bytes, seed, manifest and approved config after preflight; forced a staging-write error; cancelled immediately before publish; created an output after preflight; and launched concurrent invocations. Invalid runs failed closed, removed their own staging/lock, and preserved another process's output. The shared lock only coordinates cooperating processes.

**Was the five-sequence acceptance repeated?** No. Its original report hash and 60 freeze checksum entries were verified, then copied to ignored private local storage. The benchmark remains tied to source checkpoint `0b4cd2052a75207377585d3afe89d39d62c4b59d`; it is not evidence from the later report HEAD.

**What is the next useful action?** Lead supplies the reviewed R02 package and evaluator confirms the permitted aggregate handoff; then run only the authorized locked methods and keep gold access with the evaluator.

The subsequent locked synthetic test passed on seeds 46513/46519; see the final Q5 status below. This does not establish product or real-data performance.

The locked test failed the clean-control regression budget on seed 46619; no M1/M2 default changed.

**What did the locked Adaptive Reference V2 test show?** On the frozen acceleration/reversal protocol, seeds 46513/46519 both passed: 100% coverage and PCK@5, zero gross errors and loss, common-support NME reductions 41.21% and 45.07%, and median runtime ratios 1.019× and 0.848×. This is synthetic research evidence for that motion family only; it does not establish product accuracy or DMD performance.

**Did affine LK gain/bias pass its locked test?** No. Illumination cases improved on both seeds, but clean-control mean error rose 0.01041 px on seed 46619, exceeding the unchanged 0.01 px limit. Status: `SYNTHETIC_TEST_FAIL`; no candidate/default change. These are isolated single-step LK measurements.

**Why reject affine normalization when the lighting numbers were strong?** The frozen gate required both illumination improvement and no more than 0.01 px clean/noise regression. The test's +0.01041 px clean regression exceeded that limit by 0.00041 px. The gate cannot be loosened after seeing test results without spending the test split and losing an independent pass/fail check.

**Why not adjust the selection gate after the test?** Selection rules were preregistered to prevent observed test outcomes from determining what counts as success. Revising a threshold after seeing the result would turn the test into tuning data; any new threshold needs a new protocol and untouched independent test data.

**Did V2 generalize to rotation, deformation, occlusion, or reference mismatch?** Its independent development gate failed: none of eight comparisons reached the required 10% common-support NME improvement, and one occlusion runtime ratio exceeded 1.25×. Reserved generalization seeds 46713/46719 were not opened. Broader robustness is unestablished.

**What are the final candidate and product statuses?** Adaptive Reference V2: `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`, offline `RESEARCH_CANDIDATE` for one synthetic family, with broader generalization dev failed. Affine LK: `DEV_GATE_PASS`, `SYNTHETIC_TEST_FAIL`, no candidate. For both, `PRODUCT_APPROVAL_PENDING` and `REAL_DATA_EVALUATION_PENDING`. M1/M2 defaults are unchanged; R02 remains `BLOCKED_DATA_HANDOFF`.

**What independent evaluation is still needed?** An authorized reviewed-seed handoff with verified ACL/license, mappings and hashes; an independently approved locked baseline config; frozen outputs before evaluator access; a reviewer who did not create the seed/gold; and aggregate NME, coverage/PCK, loss and correction/time measures under the approved protocol. No gold or S03/S04/S05 tuning is permitted in the tracking role.
