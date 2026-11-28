# M28 reference index (optional, by role)
Official topic in DESIGN; public references not approved dependencies or licenses. Verify exact model/data/weight license, versions and CPU cost. Do not clone into VilaFive.
| Role | Source | Purpose |
|---|---|---|
| inference, benchmark, mapping | [WFLW / LAB](https://github.com/wywu/LAB) | Native dataset and 98-point definition |
| inference | [PIPNet](https://github.com/jhb86253817/PIPNet), [PIPNet ONNX](https://github.com/yakhyo/pipnet-onnx) | Candidate pretrained 98-point inference; verify raw score and weights |
| inference, lead | [MMPose](https://github.com/open-mmlab/mmpose), [inference docs](https://github.com/open-mmlab/mmpose/blob/main/docs/en/user_guides/inference.md) | Alternative models and outputs |
| lead, inference | [ONNX Runtime](https://onnxruntime.ai/docs/), [scikit-learn calibration](https://scikit-learn.org/stable/modules/calibration.html) | Optional CPU runtime and confidence evaluation methods |
| mapping, lead | [CVAT docs](https://docs.cvat.ai/), [CVAT source](https://github.com/cvat-ai/cvat) | Authorized integration and ontology research; school guideline separate |
| UI, lead | [Chrome extensions](https://developer.chrome.com/docs/extensions/), [samples](https://github.com/GoogleChrome/chrome-extensions-samples), [Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events), [Playwright](https://playwright.dev/docs/chrome-extensions) | Overlay, events and optional browser testing |
| benchmark | [pytest](https://docs.pytest.org/), [FastAPI](https://fastapi.tiangolo.com/) | Existing offline tests |
| all | [Agent Skills](https://github.com/agentskills/agentskills), [Superpowers](https://github.com/obra/superpowers) | Lean principles only; optional tools in AGENT_TOOLING |

Never present these references as installed tools, validated models or permission to access Online data. Raw score may not be confidence; check actual implementation.
