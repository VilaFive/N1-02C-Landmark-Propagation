# Evaluation protocol

Train/dev/calibration/locked identities are disjoint synthetic parameter seeds. Calibration uses only its own ten sequences; checkpoint, source, manifest and thresholds were then frozen. Locked opening is sealed with an exclusive receipt; reopening through the evaluator fails. This is same-agent internal research evaluation, **not independent evaluator acceptance**.

At 5px Euclidean tolerance: TP is a correct eligible M2-lost proposal; WL is accepted eligible wrong-location; FA is accepted negative. Precision=TP/(TP+WL+FA), recall=TP/all eligible M2-lost, FAR=FA/all negative M2-lost. Eligible lost remains a miss for PCK. NME requires independent target eye-corner midpoint scale with four visible anchors; invalid is N/A. Coverage is micro; the reported NME/PCK/pixel summary columns are explicitly sequence macro. Common NME compares the same M2-valid support.

Research targets: preservation100%, precision95%, recall50%, negative FAR5%. These are not Lead-approved production acceptance gates. Bootstrap unit is sequence, n=10. Zero observed false accepts and a degenerate bootstrap interval do not establish zero population risk; slots within a sequence are correlated.

No locked result was used to change model, thresholds or candidate selection. Post-hoc plots and recovery-only uncertainty diagnostics read frozen output and are labelled descriptive. No old Phase2/P3 holdout or R02 was reopened.
