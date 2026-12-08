# Tracking defense Q&A

**Why does M0 have 100% coverage but poor accuracy?** M0 always copies the seed point, so it proposes a coordinate for every slot. Coverage only asks whether a proposal exists; it does not score correspondence correctness.

**Does low FB error prove the semantic landmark is correct?** No. It measures round-trip consistency. A repeated pattern can send a point to the wrong location and back consistently.

**Does a lost point mean the feature was occluded?** No. It means the tracker did not emit a valid proposal under its checks. Low texture, conditioning, motion, blur, borders and other causes are possible; image review is needed to distinguish them.

**Why is M2 NME lower but PCK/coverage lower on the held-out synthetic set?** M2 rejects more proposals. Its error distribution on the surviving points is small, but the lost points remain in unconditional PCK and coverage denominators. Conditional quality cannot replace coverage.

**Why not simply increase the FB threshold?** A looser threshold can admit inconsistent tracks and does not establish correctness. The preregistered P3 thresholds did not yield a candidate passing the complete gate.

**Why did no candidate win?** No single factor met the required common-support NME improvement while preserving coverage, PCK, tail error and runtime. We retained the baseline and all negative results.

**Did the motion prior improve tracking?** Not on the preregistered two-seed gradual-translation development check. It matched M1's coverage, common-support mean error and PCK exactly; runtime varied, and no loss was recovered. It remains an opt-in prototype with no candidate promotion or DMD claim.

**Did adaptive references reduce drift?** On two synthetic 60-frame translations, adaptive keyframes reduced final common-support error by 19.5–36.9% versus consecutive M2, but lowered total coverage by 8.1–10.2 percentage points and increased loss events. It failed the preregistered coverage gate, so consecutive M2 remains the baseline. Fixed-seed reference performed worse as the anchor aged.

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

**What did Adaptive Reference V2 change?** On two preregistered 120-frame synthetic acceleration/reversal development sequences, an 8-frame anchor cap plus same-step consecutive fallback preserved 100% coverage and PCK while reducing common-support NME by 44.52% and 35.88% versus consecutive M2. The two locked test seeds remain unopened. This passes only the synthetic development gate; no product default or real-data claim changes.

**Did LK patch normalization help?** A new offline-only affine gain/bias option raised synthetic illumination-case coverage from 4–28% to 100%, with 96.8–99.6% lower mean pixel error. Clean and noise control error increases were under 0.01 px on two dev seeds. The candidate passed only its development gate; held-out seeds remain unopened and M1/M2 defaults are unchanged.
