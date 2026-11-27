# Shared coding agent instructions — VilaFive M26

Read docs/PROJECT_SPEC.md, docs/DECISIONS.md, docs/ARCHITECTURE.md, docs/BENCHMARK.md and docs/ROADMAP.md before changes.
- Work on one feature branch / issue at a time; inspect git status and existing code; preserve teammates' work.
- No direct commits to main, destructive refactors, force-push or architecture changes without team approval.
- Do not invent inference, masks, results or metrics; explicit errors for missing models and unsupported data.
- Keep coordinates in original image pixels; validate input and mask shapes.
- Use actual tests, report commands/results and blockers; never claim tests passed if not run.
- Do not commit checkpoints, datasets, user annotations, credentials or generated large artifacts.
- Update relevant docs if contracts change; use small PRs and describe review steps. Do not silently add out-of-scope features.
- Follow approved dataset/model licenses and course reuse rules.
