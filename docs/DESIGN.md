# N1-02C — product design

## Official requirement
Source: de-tai-cohort-5a-20261128.csv, row N1-02C. Giảm thao tác tay, mức Trung bình, chủ đề 02 · Tracking vật thể qua frame. Đặt landmark ở frame đầu, tool dùng optical flow hoặc model landmark đề xuất cho các frame sau, người chỉ sửa điểm lệch. DMD video khoang xe. NME so với ground truth; số điểm phải sửa/frame; thời gian/chuỗi. Remaining design is team proposal, not official grading policy.

## Product and algorithms
Authorized local video/ordered frames → manual seed → copy baseline or tracker → geometry/quality checks → proposals with per-point status → human review/correction/reseed → next frame. Preserve immutable original proposal and reviewed result. Do not propagate through a lost point as if valid; explicit review/lost/unsupported, user reseed. Do not automatically infer Visible/Occluded/Outside from tracker status; follow verified guideline. No forced acceptance. Optional CVAT overlay/integration only after explicit authorization. Local tool is guaranteed delivery path.

Lead owns UI/pipeline/video identity, baseline, integration and logging. Tracking owner owns algorithm, drift/loss detection/recovery. Geometry owner owns semantic correctness, independent dev gold and geometry rules/tests (reviewed cases rather than mandatory code). Hard-case owner owns taxonomy, difficult clips, visibility review and failure analysis. Benchmark owner owns independent batch QC, metric audit and pilot evidence, asynchronously; development does not wait for this person. All five label/review; no one is expected to label all data. 
Compare copy-previous-frame baseline, pyramidal Lucas–Kanade with status/error and forward-backward consistency, improved drift/recovery strategy. Optional pretrained model only if licensed and useful, not mandatory training. Test on actual frame order, identical seed and sample stride; separate oracle/manual reseeding vs automatic tracking. Do not claim accuracy for an interpolated or missing point. Record algorithm/config/version and hardware. Limit CPU/RAM, maintain frame revision and cancellation, don't display stale results after edits/seek.

## Data and geometry
DMD access/version/license and actual available landmark gold must be verified before use. VF-50 is provisional school ontology (IDs 0–49, groups eyebrow L/R, nose bridge, eyes L/R, outer/inner lips); verify diagrams, image-side convention and visibility rules from authorized guideline; CSV does not specify point count. Do not assume generic model ontology matches. Native point IDs stable across frame and face; no subject association by array order. Original image coordinates, ordered decoded frame identity, explicit timestamp/stride and no silent skipped frames. Closed eyes/mouth, profile/crouch, glasses, occlusion, exit/re-entry, blur, lighting, speech and expression are important cases. Geometry warnings are evidence for review, not ground truth.
Visibility and track state separate; unknown stays unknown. Gold independently labeled/cross-reviewed, do not use tracker prediction as gold. Split by original sequence/subject when known, not random neighboring frames. Keep gold hidden from pilot annotator for their own clip and from algorithm tuning. No restricted data committed or sent to external services.

## Review tool
Planned: video/ordered-frame timeline, frame step, seed/keyframe, propagate one/segment, select/move point, status and uncertainty overlay, visibility editing, undo/reseed, correction log, timer, export local approved result only. Copy baseline is intentionally naive and all proposed points need review; unknown/missing not accepted. Current frontend is image-by-image scaffold, NOT the final workflow. No unauthorized Online access/export/write/save.

## Acceptance
Lead: real ordered-frame flow, seed and corrections, no stale/skip/identity errors, timing/point-review events, reproducible demo.
Geometry: verified semantics, reviewed independent gold and positive/negative geometry cases, flags supported by guideline.
Hard cases: labeled clips and repeatable failure taxonomy incl first loss/recovery frame; report failure not just success.
Tracking: reproducible real flow, identical seed, explicit lost/review status, recovery evidence, CPU performance, comparison on dev.
Benchmark: independent verified gold, NME with agreed normalizer, corrected points/frame and time/sequence with explicit denominators and coverage; frozen candidate and honest limitations.
