# Selective handoff VF50-STGR V2

**Research only; NO_GO cho tích hợp/production.** Không chuyển toàn bộ lịch sử PR #78. Chỉ tạo clean integration branch khi Lead duyệt; lượt này giữ nguyên nhánh `tracking/VF-046-optical-flow`, không merge/rebase/reset/force-push và không sửa worktree khác.

Checkpoint gốc: `ed0954d8c07faa4ac8532fe14f9100f53700a6bc`. Main đã fetch khi làm việc: `5de3dac811b9ca1f4599b624fa12d19147370ae1`. Source V2 tới `209efa6`; tài liệu/evidence theo commit sau. PR #78 đã Draft/conflicting trước V2, không gọi merge-ready từ scope PASS.

Accuracy/runtime đo **2.0.0 / `209efa6`**. Source hiện tại **2.0.1** có fix fallback sau freeze: chọn reference có tọa độ đúng semantic slot, luôn giữ human reference đủ điều kiện. Reproducer cũ mất proposal F17–F20 dù ảnh tĩnh, bản sửa có 22/22 Python + 1/1 JS reference test PASS. Chưa đo accuracy/runtime 2.0.1; không tái mở holdout. Source snapshot/hashes trước sửa đã được giữ riêng và khớp freeze khi evaluation hoàn tất.

## Commit cần review chọn lọc

| Commit | Nội dung |
|---|---|
| `152371e` | Version/protocol độc lập; G1–G5 geometry candidates |
| `7b5aad6` | Reference bank/immutable human root và bounded temporal state |
| `06abdae` | Per-frame re-detection, independent whole-face translation search, exact evidence và QC cascade |
| `460065a` | Markerless synthetic V2, 3D projections và real M1/M2 bridge |
| `487952c` | Candidate validation/localization/uncertainty/visibility model và hai trial |
| `7a07fdc` | Benchmark, calibration/freeze/evaluation, comparator, instrumentation; bổ sung fail-closed model và policy abstain |
| `2dca6dd` | Runtime subset và demo từ inference thực |
| `209efa6` | 21 test V2 và parity/primitives checks |
| `dd8bf08` | Fix 2.0.1: per-slot reference fallback; thêm regression Python/JS, không tái mở holdout |
| Commit docs/evidence theo sau | README, RESULTS, aggregate JSON/CSV/SVG và handoff này |

Không cherry-pick một commit riêng lẻ như package tự đủ: các commit có dependencies chéo và cần tập cuối. Không nhập nguyên `8a2cf0c`/toàn PR lịch sử vào main. Mọi file mới của lượt này nằm dưới `research/tracking/vf50_stgr_v2/`; không sửa file V1, M2 production, adapter V1, M3/M4, extension/UI, contract, dependency, settings/CI hoặc publisher. Danh sách file/checksum/source-dependency ở `reports/handoff-manifest.json`.

## Source dependencies khi tích hợp chọn lọc

Main hiện chưa có package V1. V2 tái sử dụng các primitive hoặc comparator ở checkpoint gốc; cần lấy chọn lọc những file sau vào research cùng V2, hoặc refactor primitive ở task riêng rồi chạy/freeze lại. Không giả rằng chỉ copy folder V2 sẽ chạy trên main sạch.

- `research/tracking/vf50_stgr/common.py`: hash/atomic writes/BP1 groups/topology/seed/bounds.
- `dataset.py`: canonical face và coordinates; import transitively `features.py`/`geometry.py`.
- `geometry.py`, `features.py`: patch sampling/NCC và frozen V1 feature extractor.
- `metrics.py`, `episodes.py`: metric denominators/episode primitives.
- `engine.py`, `models.py`, `losses.py`, `safety.py`: chỉ cho frozen V1 comparator. Giữ nguyên behavior cũ; không dùng comparator để áp dụng proposal.
- `research/tracking/vf50_stgr/track_fixture.mjs` và `research/tracking/geometry-recovery.mjs`: bridge thật tới compiled StepTracker và legacy comparator.
- `scripts/vf50_bp1_labels.json`, tracking core M0/M1/M2, TypeScript build và NumPy/PyTorch/Node hiện có. Không cần dependency mới.

Không cần copy dataset/locked V1, báo cáo từng frame, extension-build hoặc thêm adapter production. Frozen comparator là tùy chọn cần exact local V1 weights; source V2 recovery không cần V1 neural weights. Nếu thiếu weights, comparator báo BLOCKED; demo hiện cần comparator outputs nên cũng chưa tự chuẩn bị đủ từ checkout trống.

## Interfaces và config

`RecoveryV2(gray, seed, identity, ...)` và `.step(gray, m2, identity, frame, native_ids=..., cancelled=...)`: input ảnh grayscale gốc và 50 semantic slots; identity là `(sequence, driver, generation, seed_hash, revision)`. Trả prediction research tách baseline, candidate/evidence/lineage, state, gate counters và timing. NaN đôi là missing nội bộ Python; demo xuất null. Không có HumanSeed factory, native write, Apply hoặc Save. Sửa native/reseed phải invalidate và tạo session mới với reference hợp lệ do bên gọi cung cấp.

Config mới ở `protocol.json`, hash riêng; freeze/source/model/schema/checksum lưu trong ignored run. Shape memory tối đa bốn reference; machine hypothesis tuổi/depth/uncertainty hữu hạn. Seed Outside vẫn bị chặn; visibility output unknown. Model residual mặc định off vì dev localization xấu hơn. Policy calibration cuối abstain do risk infeasible; không tự bật research proposals vào sản phẩm.

Browser runtime chỉ G1/G2/temporal/keyframes, chưa G3/G4/G5/global reacquisition và chưa full Python/JS parity. Asset JSON có schema/version/features/config hash/checkpoint hash; verifiedAsset yêu cầu SHA256 từ manifest được bên gọi tin cậy. Không tự fetch weights ngoài local demo. Demo/model/compiled assets không được package hoặc publish production trong lượt này.

## Artifact requirements và kiểm chứng

Run `.local/vf50-stgr-v2-r1/` chứa registration, manifests/hash pixels/arrays, real tracker configs, candidate tables, trial weights/history/selection, calibration/freeze, receipt một lần mở holdout, predictions, comparator và Node timing. Handoff dữ liệu/weights chỉ qua kênh private được phép, kiểm SHA256 trước sử dụng; không Git. Có thể tái sinh từ source/protocol trong folder mới thay vì chuyển artifacts.

Chạy build, core/extension tests, Python V1/V2, research tests và runtime parity riêng. Không commit/build trong khi test đang khóa provenance. Lượt đầu research có hai failure do HEAD đổi trong lúc chạy; giữ HEAD ổn định rồi chạy lại hai file, 32/32 PASS. Tập cuối có 569 regression tests khác nhau PASS (397 core/extension + 116 research + 33 Python V1 + 22 Python V2 + 1 JS V2), không cộng lặp rerun; parity assertion groups báo riêng. Xem [kết quả](RESULTS.vi.md) và `reports/verification.json`.

Browser chưa đo: CUA inventory rỗng và Chrome/Edge unavailable. HTTP/module smoke không là browser UI acceptance. Pilot và ba chỉ số tiết kiệm thao tác/thời gian NOT_MEASURED. Same-agent synthetic scoring chưa là independent QC.

## Conflict risks và quyết định Lead

1. PR #78 chứa lịch sử research cũ phân kỳ; scope PASS không giải quyết conflict hoặc risk gate.
2. Main có extension/runtime mới hơn; không copy compiled dist hoặc đè production tracker từ branch cũ.
3. V2 vẫn phụ thuộc source primitive V1 chưa ở main; selective file set cần review đầy đủ.
4. Comparator V1 giữ defects 256×192/evidence và không replay diagnostics: không gọi là baseline V1 đã sửa hoặc so sánh production công bằng.
5. Geometry còn wrong-location, learned validation không tìm được calibration hữu ích đạt gate; model/visibility/driver association chưa đủ evidence.
6. Chỉ Lead quyết định clean integration branch và squash merge sau review. Lượt này không tạo branch mới, không auto-merge và không nhận production approval từ tests.
