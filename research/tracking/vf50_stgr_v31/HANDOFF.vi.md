# Bàn giao chọn lọc V3.1 — NO_GO

Tiếp tục đúng branch `tracking/VF-046-optical-flow` từ `65085a90623337424e2020e8eb5654de9b4dc100`, worktree đầu sạch. GitHub CLI và connector đều xác minh `ThanhQuangPK03714`; quyền repository WRITE. Không đổi writer/branch, không sửa scope/contracts/dependency/CI/production. Draft PR #78 còn phân kỳ/conflict; không merge, rebase, reset, stash hoặc force-push.

## Kết luận để Lead review

**Không thay CNN V3 hoặc bật recovery production.** Một CNN continuation và ba fusion trial đã train thật trong cap, so sánh bảy phương pháp trên cùng 1.820 frame dev mới, gồm chuỗi 600 frame và tám identity families. Candidate hard-negative cải thiện precision/recall tổng nhưng wrong-driver tăng, nên không đủ điều kiện promotion. Geometry/GNN/GRU không đạt quy tắc không giảm chất lượng đã khóa.

| Trên dev mới | V3 giữ nguyên | Hard-negative candidate |
|---|---:|---:|
| Recovery đúng / 57.270 lost eligible | 21.909 | 22.621 |
| Wrong-location | 1.440 | 932 |
| Precision | 93,83% | 96,04% |
| Recall | 38,26% | 39,50% |
| Negative false accept / 4.000 negative lost | 0 | 0 |
| Wrong-driver / 37.388 distractor-present lost slots | 117 | 166 |
| Wrong-driver / unambiguous accepted during distractor | 117/2.039 | 166/2.169 |

Wrong-driver đều xuất hiện trong crossing: 117/468 và 166/719 unambiguous accepted trong family này; mẫu số distractor-present lost của crossing là 4.500. Ambiguous overlap báo riêng, không tính là đúng hoặc chứng minh zero risk. Các số này không được so trực tiếp với dev V3 cũ có độ khó/mẫu số khác.

Sai số trên giao 21.497 recovered eligible slots giảm từ khoảng 1,112 px xuống 1,083 px. Đây là lý do candidate được chọn theo quy tắc dev, **không phải chấp nhận identity risk**. Gate yêu cầu precision ≥99%, recall ≥50%, FA=0, wrong-driver=0 và đủ tám family: FAIL. Calibration mới bị chặn; không tạo/mở holdout. Synthetic domain/motion generator chung không chứng minh tổng quát hóa DMD.

## Các artifact review

- [RESULTS.vi.md](RESULTS.vi.md): audit 18 ca cũ, trial thực tế, bảy ablation, identity/QC/long-term/runtime, blocker.
- [reports/summary.json](reports/summary.json): toàn bộ 50 ID/bảy nhóm, oracle, retention 10/50/100/300, missing/drift, identity numerator/denominator, CPU/CUDA và SHA256.
- [reports/diagnosis.json](reports/diagnosis.json): replay exact 18 ca; tất cả raw peak sai, đúng ở peak thứ hai nhưng bị gate từ chối. Không dùng calibration để train/tune từng mẫu.
- [reports/verification.json](reports/verification.json): **619 regression PASS mới**, gồm đủ 601 cũ + 18 mới, build/layout/diff/preservation PASS. Source hashes trùng registration; code được commit nguyên bytes thành `eb962d2` và `d15360c` sau kiểm thử.
- [reports/handoff-manifest.json](reports/handoff-manifest.json): new-source hashes và dependency/foundation revision để tích hợp chọn lọc.
- [PILOT.vi.md](PILOT.vi.md): protocol đo thao tác, active/waiting/total time và QC độc lập; CSV chỉ có header, chưa có pilot.

Private run ignored `.local/vf50-stgr-v31-r1/` giữ registration, manifests/hashes, train/dev pixels/targets, StepTracker outputs, weights/training traces, full proposals/arrays, ledger, runtime, verification logs, blocked-calibration receipt và environment continuation. Audit per-case ở `.local/vf50-stgr-v31-diagnosis-replay/`. Chỉ bàn giao qua kênh local/private được phép với SHA256; không đưa những artifact này lên Git/dịch vụ ngoài.

Một CUDA preflight không có optimizer yêu cầu `CUBLAS_WORKSPACE_CONFIG=:4096:8`. Dừng controller đầu **trước training slot**, giữ child sinh dev chạy nguyên trạng, rồi continuation kiểm hash asset và chạy các stage còn lại. Không reset ledger, không sửa numerical source/protocol hay tăng trial. Giữ cả controller cũ/mới và receipt; không gọi đây là một execution session liền mạch. Registration gốc không bị viết lại.

## Phần có thể review chọn lọc

`diagnosis.py` là scorer sau inference, không là policy. `session.py` giữ immutable human-reference descriptors, kiểm final-coordinate scores và causal lineage; không machine-reference promotion hoặc tự xác nhận visibility. Recovery sau M2 loss vẫn được xét lại ở mỗi frame. Native ID/Outside/revision/cancel guards và tests có thể review độc lập. Shadow QC không thay nhãn M2-valid và không có native writer.

`training.py` dùng lại GraphEncoder/GRU hiện có và train hard negatives mới; GNN/GRU rank candidates, không sửa bằng learned residual. Không tích hợp các nhánh này vào mặc định vì chưa đạt quality/identity. Local anatomy chỉ là bounded affine/residual surrogate, chưa là 3D/contour optimizer; duplicate-displacement detector chưa giải quyết driver association khi hai mặt giao nhau.

Chỉ copy folder V3.1 sẽ thiếu dependency. Registration hash 108 file nghiên cứu/tracking/BP1; shared core/index/build inputs còn được pin bởi foundation `65085a9` và preservation check, không giả là hash mọi compiled import. Lead chọn đúng source closure hoặc refactor trong branch được giao rồi rerun/freeze mới. Không kéo toàn bộ lịch sử phân kỳ của PR #78 vào main.

## Blocker chưa giải quyết

1. Wrong-location vẫn 932 và wrong-driver 166 ở candidate; không có phương án đạt gate. Không mở calibration/holdout để tìm số đẹp.
2. Chưa có dữ liệu thật được cấp quyền cho task này, evaluator/annotation QC độc lập, domain adaptation hoặc nghiệm thu DMD. Không đọc gold/R02 và không tự duyệt nhãn.
3. Partial-seed initialization, explicit contour fitting, general 3D, multi-reference bank và residual có lợi chưa triển khai. Không claim mọi seed BP1 được hỗ trợ.
4. CPU/CUDA raw pixels→M2 bridge→Full sequence đã đo; bridge gồm thêm M0/M1/serialization. Research p50/p95 không gồm M2. Chưa có frame-interleaved full-pipeline p50/p95, decode-video/browser inference port hoặc benchmark Chrome/Edge thật.
5. Pilot cần workflow browser, quyền writer và QC độc lập trước thu. Chưa đo giảm thao tác/thời gian; không claim 99%, 100% recovery hoặc Top 1.

Build/test/scope PASS chỉ cho biết checkpoint review được; chưa có Lead/evaluator approval để tích hợp hoặc bật production.
