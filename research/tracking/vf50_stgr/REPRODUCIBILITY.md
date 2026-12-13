# Reproduce offline

Run from repository root on the assigned tracking branch. Existing environment: Python3.11.9, torch2.9.1+cu128, numpy2.2.6, matplotlib3.11.2, Node22.17.1/TypeScript5.7.3. No package installation or external weights are performed. Local artifacts below are ignored; choose a new run directory on rerun. Never replace a sealed dataset/evaluation or historical R02 output.

```powershell
npm run build
python -m unittest discover -s research/tracking/vf50_stgr/tests -v
python -m research.tracking.vf50_stgr generate .local/vf50-stgr/dataset-r1 --counts 20,10,10,10 --frames 24
python -m research.tracking.vf50_stgr train .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1 --epochs 16 --seconds 90 --device cuda
python -m research.tracking.vf50_stgr ablate .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1 .local/vf50-stgr/experiments-r1/ablations --device cuda --seconds 60
python -c "from research.tracking.vf50_stgr.augmentation import make_auxiliary_dataset; make_auxiliary_dataset('.local/vf50-stgr/dataset-r1/manifest.json','.local/vf50-stgr/auxiliary-r1')"
python -m research.tracking.vf50_stgr trial .local/vf50-stgr/auxiliary-r1/manifest.json .local/vf50-stgr/experiments-r1/auxiliary --candidate D10 --epochs 12 --seconds 60 --device cuda
python -m research.tracking.vf50_stgr finalize .local/vf50-stgr/experiments-r1
python -m research.tracking.vf50_stgr calibrate .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1 .local/vf50-stgr/calibration-r1.json
python -m research.tracking.vf50_stgr freeze .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1 .local/vf50-stgr/calibration-r1.json .local/vf50-stgr/freeze-r1.json
python -m research.tracking.vf50_stgr evaluate .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/freeze-r1.json .local/vf50-stgr/locked-evaluation-r1
python -m research.tracking.vf50_stgr export .local/vf50-stgr/experiments-r1/ablations/window32/best.pt .local/vf50-stgr/export-r1
python -m research.tracking.vf50_stgr infer .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1/ablations/window32/best.pt .local/vf50-stgr/dev-inference.json
python -m research.tracking.vf50_stgr demo .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1/ablations/window32/best.pt .local/vf50-stgr/demo-r1 --calibration .local/vf50-stgr/calibration-r1.json
python -m research.tracking.vf50_stgr report .local/vf50-stgr/dataset-r1/manifest.json .local/vf50-stgr/experiments-r1 .local/vf50-stgr/calibration-r1.json .local/vf50-stgr/locked-evaluation-r1 .local/vf50-stgr/reproduced-report/reports
python -m http.server 8765 --bind 127.0.0.1 --directory .local/vf50-stgr/demo-r1
npm test
python scripts/check_scope.py --layout
git diff --check
```

Open `http://127.0.0.1:8765/` in the local browser; inference runs when STGR is enabled. `?benchmark=1` measures browser neural CPU with precomputed features. Assets stay local; no CDN, cloud inference or external upload. `--device cpu` is supported. The selected checkpoint path follows the actual selection; do not assume window32 is always the winner on another environment.

Auxiliary train-only masking is available via `augmentation.make_auxiliary_dataset`; the executed auxiliary run is reported separately. The checked-in R2 runner now includes control12 in its normal trial list; the recorded first execution added that control separately, before locked evaluation. Exact trainer/checkpoint/model/dataset hashes are retained in local artifact records; training-time source hashes may precede later report/export/provenance additions.

`report` consumes manifest, experiments, calibration, evaluation folder and a new report output folder. It also requires the recorded CPU/Node/browser/verification auxiliary JSON in the run root. No browser/ONNX result is fabricated if unavailable. JSON assets/checkpoints are intentionally absent from Git; obtain through an authorized private/local handoff, verify checksum, or regenerate/train within the declared budget.
