# VF50-STGR V2.1 research

Persistent landmark recovery with separate observation/evidence clocks, pose search, local anatomical deformation, a bounded reference bank and learned candidate ranking. The Python experiment controller and browser use the same JavaScript numerical kernel. Six small architectures were trained with CUDA; the selected development finalist is MLP. This is a research package with **NO_GO** results, no production registration and no Apply/Save.

On the same new development fixtures, Geometry 2.0.1 recovers 2,793 correct / 54 wrong-location points; V2.1 geometry recovers 2,880 / 99 and selected learned ranking 1,149 / 21. None of the fresh closed-loop calibration policies meets the registered usefulness/risk gates. V2.1 locked fixtures were never generated or opened. These are synthetic results, not DMD or independent annotation QC.

Read [RESULTS.vi.md](RESULTS.vi.md) for the 26-item report, comparisons, ablations, failure atlas, runtime and limitations. [HANDOFF.vi.md](HANDOFF.vi.md) explains exact revisions, dependencies and selective integration. Aggregate evidence is in [reports/summary.json](reports/summary.json); raw frames, targets, detailed predictions and trained weights remain ignored and local.

Run from the repository root with the existing NumPy/PyTorch/Node environment. Output folders are exclusive; use a fresh root for each experiment. Build the existing tracker first (`npm run build`), then use `python -m research.tracking.vf50_stgr_v21 --help`. Reproduction needs the exact local frozen V2.0.0 source/config for Phase 1 and frozen V1 weights/config for its optional comparator; a checkout alone does not contain those artifacts. No downloads or new dependencies are required by this package.

Browser demo assets are prepared locally by `artifacts.demo`. They include a live M2/V2.1 path and replay baselines on the same synthetic pixels. HTTP smoke was checked; browser layout, interaction and browser timing remain unverified because the browser provider is unavailable. Human pilot and operation/time reduction are NOT_MEASURED.
