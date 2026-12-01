# N1-02C reference index (optional)
Use only what your role needs; no mandatory installs. Check license and authorized access.
| Role | Source | Use |
|---|---|---|
| all | [DMD](https://dmd.vicomtech.org/) | Dataset version/access/license; verify landmark availability |
| tracking, lead | [OpenCV optical flow tutorial](https://docs.opencv.org/4.x/d4/dee/tutorial_optical_flow.html), [OpenCV](https://github.com/opencv/opencv) | Lucas–Kanade, forward/backward, frame motion; compare actual dev results |
| tracking | [OpenCV video tracking API](https://docs.opencv.org/4.x/dc/d6b/group__video__track.html) | Status/error semantics, parameters |
| geometry, hardcases | [CVAT docs](https://docs.cvat.ai/) | Skeleton, visibility; school guideline is authoritative, not public generic docs |
| lead | [Chrome extensions](https://developer.chrome.com/docs/extensions/) | MV3 packaging and authorized adapter |
| tracking | [OpenCV.js optical flow](https://docs.opencv.org/4.x/db/d7f/tutorial_js_lucas_kanade.html), [Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) | Candidate browser-local runtime; verify API, CSP and license |
| benchmark | [pytest](https://docs.pytest.org/), [Python time](https://docs.python.org/3/library/time.html) | Metric tests and timer |
| all | [Agent Skills](https://github.com/agentskills/agentskills), [Superpowers](https://github.com/obra/superpowers) | Lean principles; optional tools in AGENT_TOOLING |
References are not approved dependencies, permission, or verified performance.

Reference audit: Quang's public repository https://github.com/ThanhQuangPK03714/Tool_Cua_Quang_2A202603083 — see TRACKING_RESEARCH.md; no code/weight reuse until permission/license verified. School VF-50 V1 source supplied by Lead; technical summary VF50_GUIDELINE.md, original kept in authorized storage, not Git.

DMD current download portals verified from official site 01/12/2026: see DATA_PROTOCOL.md (Gaze & Hands, Drowsiness, Distraction). Portal JS required; public portal direct file list not verified here; local Gaze access/download confirmed per Lead report. 2026 RGB-only revision and terms in official README.
