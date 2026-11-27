# Project decisions — VilaFive

D001–D002 (historical): M26 segmentation workbench, local React/TS/Konva and FastAPI; superseded by D003 for scope. Preserve M26 branches/history.
D003 (confirmed by coordinator, 28/11/2026): switch to N2-04B Landmark & Human Pose QC after successful registration change. CPU-first, no mandatory AI model. Keep frontend/backend stack.
D004 (implementation choice, review pending): normalize WFLW/COCO to ordered points with explicit visibility semantics. Structural errors versus heuristic warnings; no claim of actual occlusion from coordinates. NME normalization separately by dataset, coverage reported.
Open: mentor rubric, data access/license, named roles, rule calibration, actual benchmark sample size and deadline date. Do not merge without review.
