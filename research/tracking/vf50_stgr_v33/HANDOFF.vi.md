# Bàn giao V3.3 — NO_GO

Đã xác minh GitHub `ThanhQuangPK03714`, quyền WRITE; giữ branch `tracking/VF-046-optical-flow`, nền `101a7d0`, implementation `bb99f67e55fd66b4c4731a721c27e08811b85802`. Không thay writer/worktree/scope, production M2, shared contract/dependency hay các phiên bản trước. Draft PR #78 **không merge-ready**.

GitHub vẫn báo mergeStateStatus DIRTY từ lịch sử PR phân kỳ. Không tự giải conflict bằng merge/rebase/reset hoặc đổi module khác; Lead cần chọn source closure để tích hợp riêng.

Một vòng sửa có giới hạn đã thực hiện, không chỉ viết kế hoạch: regression tái hiện long-gap bypass; independent trajectory posteriors + crossing alternatives; immutable human reference; raw-pixel region registration; conservative presence/re-entry; context gate cần independent verification. Không train hoặc thêm model ngoài.

Full trên cùng support mới: precision **99.60%**, recall **76.09%**, 0 wrong-face, 59 negative FA, 0 absent-driver FA. Kết quả/gate đầy đủ ở [RESULTS](RESULTS.vi.md), số liệu ở `reports/summary.json`. Không cộng wrong-face với FA. Single-face full-loss không chứng minh multi-face hoặc generalization.

Blocker cụ thể: 59 FA ở slot bị distractor che khuất; crossing recall chỉ ~1,53%; common-support error tăng khoảng 0,000023 px nên vẫn fail gate không tăng lỗi. Full và PresenceGate cho cùng output; không claim thêm hiệu quả của context guard trong lượt này. Long-term có continuous correct run tối đa 287/281 frame, không phải toàn bộ 600 frame luôn đúng.

## Lead review chọn lọc

- Có thể review riêng regression/long-gap transaction guard, posterior/reference isolation, exact frame-coordinate-reference gate và support audit M2 thật. Test pass không phải nghiệm thu identity/annotation.
- Trajectory, presence, pixel evidence và conditional gate là candidate nghiên cứu, phải đọc ablation/giới hạn; không bật production chỉ vì vài family có kết quả tốt.
- Giữ **NO_GO** cho Full và mọi bước phụ thuộc khi chưa đạt gate; không calibration/holdout, train mới, ranking mở rộng, browser port, Apply/Save hay pilot. Không gọi toàn bộ lịch sử PR #78 merge-ready.
- Bước nghiên cứu tiếp theo cần nhiệm vụ mới/được duyệt: định vị instance và appearance ít phụ thuộc landmark hơn, phân biệt overlap/absence, QC dữ liệu/identity độc lập và giao thức DMD được phép. Không tiếp tục tuning trong lượt này.

## Bằng chứng và tái lập

664/664 regression PASS gồm đủ 645 test cũ +19 mới. Build/layout/diff/scope/preservation PASS. Source numerical đã freeze trước benchmark và lưu exact bytes trong ignored `.local/v33-registered-sources/`; run `.local/vf50-stgr-v33-r1/` giữ registration/ledger, hashes, actual M2 configs/outputs, synthetic pixels/targets và proposals. Sau lượt đo chỉ sửa reset confirmation của arm LongGap + regression; không chạy trial thứ hai. Số LongGap thuộc bản trước fix, Full không đổi behavior. Hai source closures được ghi rõ trong provenance; không gọi toàn bộ final checkout đã re-benchmark. Chỉ aggregate/source hashes được commit. Không có weights/dataset/gold/ảnh/video/private link trong checkpoint.

Reviewer được phép dùng closure/hash ở `reports/provenance.json` và foundation. V3.3 phụ thuộc V1/V2/V2.1/V3/V3.1/V3.2/shared tracking; không cherry-pick một file rồi coi là hoàn chỉnh. Không có independent annotation QC hoặc human approval mới. Push tracking/giữ Draft; Lead review/select và squash merge theo quy trình, không tự merge/reset/rebase/force-push/main.
