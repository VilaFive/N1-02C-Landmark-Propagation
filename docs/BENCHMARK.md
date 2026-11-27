# Benchmark proposal — N2-04B

Required by Excel: return rounds; NME before/after using tool.
Proposed pilot: 5 people × 20 images (10 face/10 pose each), 100 distinct images, reviewed gold matched by image/object and point schema. Adjust to actual available hours and mentor approval. Use source labels only after guideline check. Keep gold hidden during review.
Freeze rule thresholds using separate development images. Split held-out manual annotations into comparable manual-review and tool-assisted review conditions; balance annotator, difficulty and order. Cross-review, same acceptance guideline and reviewer criteria. Record return rounds until acceptance, unresolved jobs, NME before/after per object, review time and issue dispositions. Separate WFLW and COCO NME and coverage; do not count points as independent images. No fake results.
Additional test: seeded synthetic missing points, swapped pairs, displaced points, duplicates and invalid visibility plus clean controls. Split by original image; report precision/recall at issue level and evaluate separately from natural errors. Public dataset stress test optional; do not interpret original labels as perfect clean controls without review.
COCO v=0 excluded from gold evaluation; WFLW points have no per-point visibility. NME denominator is gold inter-ocular distance (WFLW indices 60/72) or sqrt gold bbox area (COCO custom protocol); missing predicted points reported as coverage and partial NME, not dropped silently.

## Offline workbench procedure (public/authorized data only)
1. On separately authorized public/local data, annotate independently. Never export Online work data. Native import currently supports WFLW, COCO Keypoints and normalized JSON; CVAT converter is pending. Keep original exports untouched.
2. In app import annotation, select object and open matching image. Check filename/dimensions manually (basename alone is not unique).
3. Export before; run QC. Findings are warnings or structural errors, not automatic correction.
4. Choose Sửa điểm, select landmark and click image or drag an active point. Set COCO visibility manually. Undo restores last edit. After any edit, previous report is invalidated; run QC again. Current editor cannot insert/delete missing points; fix malformed count in source annotation.
5. Export current. No server persistence: save files before closing. Gold stays separate.
6. Offline evaluator (from backend, paths are examples):
   python -m app.benchmark --before ../results/before.json --after ../results/after.json --gold ../results/gold.json --output ../results/nme-run-01.json
   All three files normalized, match identities. Refuses to overwrite output. Reports paired complete NME per schema and exclusions; not a controlled trial by itself.
7. Keep manual review control, rounds, and acceptance records separately. Do not use this UI to expose gold during reviewer experiment.

## Optional model experiments and reference independence
Freeze disjoint train/dev/test identities (group by original image and subject/sequence where available) before training or rule tuning. Use public native labels where licensed and verified; independent human-reviewed gold for ambiguous cases. Model predictions are candidates, not gold. Benchmark owner holds test gold from model developers; do not tune after seeing test errors without a fresh held-out split. Report optional image/model results separately from required manual-vs-assisted review rounds and paired NME. A busy member can prepare gold and harness asynchronously, with cross-review shared across team; adjust sample size transparently.
