# Review workflow (development)

1. In CVAT annotate independently. Native import currently supports WFLW, COCO Keypoints and normalized JSON; CVAT converter is pending. Keep original exports untouched.
2. In app import annotation, select object and open matching image. Check filename/dimensions manually (basename alone is not unique).
3. Export before; run QC. Findings are warnings or structural errors, not automatic correction.
4. Choose Sửa điểm, select landmark and click image or drag an active point. Set COCO visibility manually. Undo restores last edit. After any edit, previous report is invalidated; run QC again. Current editor cannot insert/delete missing points; fix malformed count in source annotation.
5. Export current. No server persistence: save files before closing. Gold stays separate.
6. Offline evaluator (from backend, paths are examples):
   python -m app.benchmark --before ../results/before.json --after ../results/after.json --gold ../results/gold.json --output ../results/nme-run-01.json
   All three files normalized, match identities. Refuses to overwrite output. Reports paired complete NME per schema and exclusions; not a controlled trial by itself.
7. Keep manual review control, rounds, and acceptance records separately. Do not use this UI to expose gold during reviewer experiment.
