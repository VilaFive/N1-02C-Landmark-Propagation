# VilaFive N2-04B agent instructions

Read docs/PROJECT_SPEC.md, DECISIONS.md, ARCHITECTURE.md, BENCHMARK.md and ROADMAP.md (all under docs).
- N2-04B supersedes M26. Do not implement SAM or unrelated models.
- CPU-only by default; preserve original coordinates and dataset visibility semantics.
- Distinguish structural errors, warnings and review notices. Never assert occlusion or anatomical side solely from x order. No silent fixes or invented labels.
- Do not fabricate results. Run tests and report exact commands, failures and limitations.
- No direct main commits, force pushes, dataset/secret/checkpoint commits. Small reviewed PRs. Respect course and dataset license rules.
