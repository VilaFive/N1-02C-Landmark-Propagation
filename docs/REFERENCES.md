# Reference index — look up by assigned role

Read only the row(s) needed for your task. DESIGN.md and CONTRACTS.md remain authoritative for school profiles and local integration; original guidelines are not published here. Public references are research options, not requirements or proof of permission. Verify the exact version, license (including data/weights), schema and CPU cost before integrating anything. Do not clone references into this repo; use public docs or an isolated directory outside it only if necessary and approved.

| Role | Source | Use / caveat |
|---|---|---|
| Lead, UI | [CVAT source](https://github.com/cvat-ai/cvat), [CVAT docs](https://docs.cvat.ai/) | Adapter/version research only; no private hooks or unauthorized Online access |
| Lead, Face, Pose | [CVAT skeleton annotation](https://docs.cvat.ai/docs/manual/advanced/skeletons/) | Native skeleton/visibility; verify school guideline separately |
| Lead, UI | [Chrome MV3 extensions](https://developer.chrome.com/docs/extensions/), [content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) | Permissions, lifecycle, isolated worlds; no new host permission without approval |
| Lead, UI | [TypeScript handbook](https://www.typescriptlang.org/docs/handbook/intro.html), [Node test runner](https://nodejs.org/api/test.html) | Types, pure tests, current Node 22 baseline |
| UI | [Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events), [SVG pointer-events](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/pointer-events), [DOMMatrix](https://developer.mozilla.org/en-US/docs/Web/API/DOMMatrix) | Dragging V, passive overlay, viewport transforms |
| Face, Benchmark | [WFLW / LAB](https://github.com/wywu/LAB), [PIPNet](https://github.com/jhb86253817/PIPNet) | WFLW-98 research, separate from VF-50; not an approved runtime model |
| Face, Pose | [MMPose](https://github.com/open-mmlab/mmpose), [MMPose docs](https://mmpose.readthedocs.io/) | Optional landmark/pose research; check mapping, license, checkpoint and resources |
| Pose | [RTMPose config](https://github.com/open-mmlab/mmpose/tree/main/configs/body_2d_keypoint/rtmpose) | Optional CPU evaluation candidate, no mandatory model |
| Pose, Benchmark | [COCO](https://cocodataset.org/#keypoints-2017), [COCO API](https://github.com/cocodataset/cocoapi) | Native keypoints / visibility, independent evaluation; COCO anatomy differs from school profile |
| Benchmark | [FastAPI](https://fastapi.tiangolo.com/), [React](https://react.dev/), [pytest](https://docs.pytest.org/) | Offline harness only; follow existing BENCHMARK.md protocol |

## Agent references
- [Codex project instructions](https://developers.openai.com/codex/guides/agents-md), [Claude Code memory](https://code.claude.com/docs/en/memory), [Gemini CLI context](https://geminicli.com/docs/cli/gemini-md/).
- [RTK](https://github.com/rtk-ai/rtk), [Graphify](https://github.com/Graphify-Labs/graphify), [Context7](https://github.com/upstash/context7): optional usage and restrictions in AGENT_TOOLING.md. Do not download automatically.
