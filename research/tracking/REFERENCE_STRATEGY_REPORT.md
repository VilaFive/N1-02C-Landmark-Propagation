# Q5 reference strategy research

## Strategies and safe boundary

| Strategy | Reference image and point coordinates | Expected benefit | Main risk | Current status |
|---|---|---|---|---|
| Consecutive LK | Previous frame image and valid adjacent-frame draft | Matches current TrackStepInput semantics and local appearance | Small errors can accumulate; lost points remain lost | Existing baseline; a separate 120-frame synthetic adjacent-frame run exists under debug/dev seed 46046 |
| Fixed seed | Original seed image and original reviewed seed coordinates | Avoids repeatedly chaining coordinate error | Appearance and motion mismatch grow with time; may exceed capture range | Not run: current pairwise API enforces adjacent frame identity |
| Adaptive keyframe | A selected earlier image plus its draft coordinates, selected using declared tracker-visible evidence | May balance recent appearance and reduced accumulated drift | Reference switches can change correspondence; draft is not reviewed authority | Not run: requires a separate offline interface and frozen test |

The current shared step contract requires adjacent previous and next frames. A fixed or adaptive reference would require non-adjacent reference semantics. The pairwise validation rejects non-adjacent keys, while weakening or relabeling those keys would misrepresent the experiment. No contract change or production integration is made here. A separate low-level offline implementation is not suitable without an explicitly specified interface and validation boundary, so no prototype result is claimed.

## Adaptive policy proposal for a future isolated experiment

Candidate reference decision inputs may include anchor age, proposal coverage, finite median FB error, forward/backward solver status, gradient quality, motion estimates, and measured runtime. A first policy to preregister could allow a switch only after age ≥15 frames, proposal coverage ≥80%, and median finite FB error ≤0.75 px. Those thresholds are unvalidated research proposals, not a selected method. A switch must retain lost points as null. It must never manufacture a HumanSeed, approval metadata, generation, or visibility label.

## Existing sequence evidence

The local seed-46046 synthetic debug run covers 120 frames and 119 adjacent steps on a 256×192 face proxy with gradual translation. It compares M0/M1/M2 and pyramid-reuse controls, not fixed/adaptive references. It is debug/dev evidence, excluded from both the P3 dev and test split and cannot answer the reference comparison. Its complete raw synthetic output remains local. Q2's separately generated temporal drift offsets are also synthetic-only and do not compare reference strategies.

## Required next experiment

Before comparing fixed/adaptive references, specify an offline frame-reference input that records source and target frame identities honestly, a policy that consumes only tracker-visible signals, and no-seed-revival semantics. Freeze source/config and a new sequence split before testing. Measure NME, pixel errors, common support, coverage, PCK, anchor age, switch/fallback counts, loss per frame, drift offsets, and runtime. Until then, consecutive LK remains the only supported baseline and no adaptive accuracy claim is made.
