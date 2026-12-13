# VF50-STGR V3 — image correspondence research

Python/PyTorch local, synthetic-only. Tìm candidate trực tiếp từ pixel, không phụ thuộc M2 còn anchor. Chưa bật production. Kết quả và quyết định ở [RESULTS.vi.md](RESULTS.vi.md), phạm vi bàn giao ở [HANDOFF.vi.md](HANDOFF.vi.md), đối chứng ngoài ở [PRETRAINED.vi.md](PRETRAINED.vi.md).

`ImageCorrespondence` dùng shared CNN hai scale, reference descriptors lấy tại đúng 50 tọa độ seed, correlation toàn ảnh và top-16 peak có NMS. Mỗi peak được local soft-argmax, lấy lại descriptor tại tọa độ subpixel và kiểm reciprocal về ảnh reference. Similarity/cycle đo ở tọa độ cuối; margin mô tả các raw heatmap peak phân biệt bằng NMS. Entropy/margin/similarity là diagnostics, chưa là xác suất đúng calibrated. Không có detector thay VF50 seed, không encode semantic ID bằng marker trên ảnh.

`ImageSession` xét lại đủ ID mỗi frame, giữ machine hypothesis bằng memory V2.1, kiểm lại trực tiếp từ ảnh human reference bất biến. M2 valid giữ nguyên; cảnh báo QC riêng. Robust similarity 2D chỉ làm verifier khi có support, không thu hẹp full-image CNN search. Không gọi similarity/affine là head pose 3D. Fusion chọn nguồn và reject khi mâu thuẫn, không lấy trung bình. Đây là nghiên cứu với một human reference, chưa có adaptive multi-reference CNN bank, 3D face fitting hoặc browser runtime.

Inference API không nhận targets/oracle/future frames. Chỉ scorer sau inference đọc synthetic targets. Visibility proposal luôn unknown, autoApply=false; không native writer hoặc Save. Model bắt buộc SHA256 và protocol/schema match. Đổi identity/generation/seed hash/revision, cancel hoặc frame sai thứ tự làm session đóng. Native IDs/seed Outside chặn recovery. Hai query có thể đồng vị trí; không có blanket duplicate-coordinate rejection.

Protocol khóa seed, split, một development round, một training trial, ≤500 steps/180 giây training và hai ngân sách geometry trước chạy. `reserve` dùng exclusive-create slots, kể cả trial lỗi cũng tiêu ngân sách. Không có API sinh/mở holdout. Calibration chỉ được chuẩn bị sau candidate gate; gate identity và risk vẫn phải được kiểm riêng. Không tăng trial hoặc sửa thresholds sau khi xem dev. `resume_phase_a.py` chỉ tiếp tục round dang dở, kiểm request/output đã có và giữ nguyên bytes; không reset ledger. Compute bị ngắt trước khi publish không có timing đầy đủ và được báo riêng.

Renderer markerless V2 có proportions/texture theo seed, expression, convex surface projection surrogate, occlusion/full loss, distractor và disappearance/return. Đây không phải mesh 3D người thật, benchmark danh tính hoàn chỉnh hoặc DMD. Sáu dev sequences mới dài 120–180 frame ở 192×144; dung sai 5 px áp dụng tại kích thước fixture gốc, vì vậy chỉ so các method trên cùng fixture này, không suy tăng accuracy từ so với bảng V2.1 256×192 cũ.

Các split khác seed/proportions/texture nhưng dùng chung renderer và lịch motion/expression theo family. Đây không phải độc lập về domain, camera hoặc motion generator. Tọa độ seed t0 là mock synthetic trong harness, không phải nhãn được người thật review.

Môi trường NumPy/PyTorch/Node/TypeScript hiện có; không thêm dependency. Từ repo root, dùng output root **mới**:

```powershell
npm run build
python -m research.tracking.vf50_stgr_v3 register .local/v3-new
python -m research.tracking.vf50_stgr_v3 generate .local/v3-new --split dev
python -m research.tracking.vf50_stgr_v3 phase-a .local/v3-new
python -m research.tracking.vf50_stgr_v3 generate .local/v3-new --split train
python -m research.tracking.vf50_stgr_v3 train .local/v3-new
python -m research.tracking.vf50_stgr_v3 benchmark .local/v3-new
python -m research.tracking.vf50_stgr_v3.comparators .local/v3-new
# Chỉ khi benchmark đã ghi candidate-qualified.json:
python -m research.tracking.vf50_stgr_v3.calibrate .local/v3-new
python -m unittest discover -s research/tracking/vf50_stgr_v3/tests -v
```

Comparators cần exact local frozen V1 weights/metadata và V2.1 MLP asset đã hash-check, chỉ đọc model artifacts, không đọc lại old dev/locked arrays. Không có artifact thì báo blocker, không thay bằng kết quả lịch sử. Dữ liệu, images, weights, checkpoints, proposals từng frame và logs chỉ ở ignored `.local/`. Public reports chỉ giữ aggregate và provenance phù hợp.

Lượt `v3-r1` có một sửa lỗi xuất `numpy.bool_` sau benchmark dang dở. Registration gốc và source trước sửa được giữ; `source-correction.json` nối hash trước/sau cho validator, cast boolean và continuation IO. Encoder, train, generator, protocol, thresholds và weights không đổi. `benchmark(root, resume=True)` chỉ dùng slot chưa hoàn tất, đối chiếu exact mọi arrays/proposals đã lưu, giữ cả temporary file của lượt lỗi. Đây là một correctness rerun có công bố, không phải dev mới chưa xem hoặc trial mới. `episode_audit.py` chấm thêm drift sau recovery gồm cả prediction sai và missing; không chỉ lấy các correct hits như helper cũ.
