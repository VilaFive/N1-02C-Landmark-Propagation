# Bàn giao chọn lọc VF50-STGR V3

**Research candidate có cải thiện mạnh trên synthetic; NO_GO cho production và independent held-out evaluation.** Giữ production M2 và baseline/evidence V1/V2/V2.1. Không có nghiệm thu người gán/evaluator hoặc tuyên bố DMD/99% automation/100% recovery.

GitHub API đã xác minh `ThanhQuangPK03714`, đúng tracking trong PLAN; tiếp tục worktree/branch `tracking/VF-046-optical-flow`, checkpoint đầu `e3de21056797af0029ac94d2fb6df03c11bd61d6`. Worktree đầu sạch, không đổi writer hoặc tạo branch. PR #78 được kiểm read-only: OPEN/Draft/CONFLICTING. Không merge/rebase/reset/stash/force-push/main/extension-build, không tự giải conflict trong scope khác. Lượt này tạo checkpoint local; chưa push hoặc cập nhật PR.

## Kết quả để review

- [RESULTS.vi.md](RESULTS.vi.md): cùng dev mới, đủ baselines, staged oracle, groups/ID7/full M2 loss, episodes/shadow/runtime và calibration thật.
- [reports/summary.json](reports/summary.json): aggregate máy đọc, source/weights hashes, budget/correctness receipts, drift có tính cả sai/missing; không có ảnh/tọa độ từng frame.
- [reports/verification.json](reports/verification.json): fresh regression và source hashes; giữ rõ checkpoint HEAD + staged V3 additions tại lúc test.
- [reports/handoff-manifest.json](reports/handoff-manifest.json): import/source closure và hash để Lead chọn dependencies; folder V3 không tự đủ trên main hiện tại.
- [PRETRAINED.vi.md](PRETRAINED.vi.md): code/weights license, revision, API, dependencies, GPU/VRAM chưa đo và blocker của CoTracker/TAPIR.

CNN 22.376 tham số trực tiếp tìm toàn ảnh: dev raw oracle 99,86%, safe/final recall 85,53%, precision 99,67%; calibration mới precision 99,80%, recall 96,01%, WL=18, FA=0. Gate tọa độ synthetic PASS; thiếu complete driver identity/independent annotation acceptance nên tổng thể FAIL/MISSING. Không mở holdout để lấy thêm số đẹp. Calibration bốn chuỗi không có distractor family; không suy kết quả này thành DMD generalization.

## Phạm vi code và artifact

Đơn vị thay đổi mới chỉ là `research/tracking/vf50_stgr_v3/`, gồm pixel network, markerless new split runner, bounded geometry oracle, causal immutable-reference re-detection, fusion/shadow scoring, capped training/frozen calibration và tests. V1/V2/V2.1 source/evidence, production M0–M2, extension/contracts, dependency và settings/CI giữ nguyên. `geometry.mjs` kiểm fingerprint rồi instrument một bản kernel V2.1 trong memory cho diagnostic budget; không sửa kernel gốc trên đĩa.

Source/import closure gồm renderer/primitives V1/V2, frozen comparator engines/models/features/metrics, memory V2.1, canonical JS kernel/model, real StepTracker bridge và BP1 topology/config. Các module này không đều có trên main. Lead chọn đúng closure/checkpoint hoặc refactor riêng rồi rerun/freeze; không kéo lịch sử phân kỳ của PR #78 vào main. Build từ TypeScript hiện tại, không copy `dist` cũ. Không tự tạo clean branch khi chưa được Lead giao.

Local run `.local/vf50-stgr-v3-r1/` giữ original registration, train/dev/calibration manifests, pixels/targets/tracking SHA256, raw inference results, one-trial training/model/untrained checkpoint, stage masks, comparator outputs, calibration freeze/proposals, source-before-fix và verification logs. Chỉ trao đổi các artifact private qua kênh được phép với SHA256; không đưa media/weights/checkpoint/targets/per-frame proposals lên Git. Không đọc old locked/gold/R02/DMD hoặc folder người khác.

## Provenance và giới hạn đã công bố

Một development slot, một training trial (500 steps/11,61s trong 180s cap), một frozen calibration policy. Có một Phase A continuation sau execution session bị ngắt, giữ và hash-check completed outputs; timing của compute chưa publish là unknown. Có một benchmark serialization failure do `numpy.bool_`; sửa Python bool/IO continuation và source-validator receipt, không đổi encoder/train/generator/protocol/weights/thresholds. Giữ failed temporary bytes; correctness continuation so exact mọi saved arrays/proposals. Không gọi đây là một lượt chạy đầu sạch. Registration gốc không bị viết lại; source-correction receipt nối hashes trước/sau, AST generate/reserve/load/register đã kiểm không đổi.

`calibration-freeze.json` ghi model/policy/source trước khi sinh calibration. Mỗi chuỗi dùng ImageSession causal mới, neural inference thật, own memory cập nhật theo acceptance; không conditional trajectory replay. CNN chỉ dùng một root image bất biến; chưa adaptive reference bank. Fusion dev dùng hai session comparator causal riêng, chưa phải full adaptive fusion calibration. Chúng dùng chung seed/ảnh, không là hai bằng chứng thống kê độc lập. Oracle/refinement metrics không đi vào inference.

`episode_audit.py` được thêm như scorer sau inference để không giấu drift bằng cách chỉ lấy correct hits; không tham gia model/policy. Metadata identity, reciprocal image cycle và lineage không đủ chứng minh đúng driver. Proposal visibility luôn unknown; không có native writes/Save. Query seed trong fixture là mock synthetic t0, không tạo approval của người thật hoặc biến machine recovery thành human seed.

## Việc tiếp theo có căn cứ

Giữ candidate CNN này để reviewer/evaluator kiểm reproduction và false recoveries trên dữ liệu độc lập được cấp phép. Ưu tiên complete identity/distractor protocol và domain gap trước khi production/browser port; kiểm ID7, mắt nhắm/môi đóng và contour semantics. Không tự xin/truy cập gold để tune. Pretrained source/weights/dependency và offline protocol vẫn cần grant cụ thể; adapter hiện chỉ chuẩn bị query, chưa inference.

General 3D face geometry, 600-frame validation, adaptive CNN references, full annotation QC, per-stage LK profiling, browser runtime/native wiring và human pilot chưa làm. Không tự bật production, Apply hoặc Save. Lead/evaluator quyết định acceptance và kế hoạch selective integration sau khi review; test/scope PASS không thay approval.

Matcher hiện yêu cầu đủ 50 tọa độ seed hữu hạn; chặn seed Outside ở target là guard, chưa triển khai khởi tạo descriptor cho seed thiếu tọa độ. Chưa coi đây là khả năng hỗ trợ mọi seed BP1 thật.
