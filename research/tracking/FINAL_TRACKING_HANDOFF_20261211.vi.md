# Bàn giao Tracking — tổng hợp kỹ thuật 11/12, kiểm nhận 12/12/2026

Nguồn hiện trạng là [checkpoint PR #77](../../docs/CHECKPOINT_2026-12-11.md). Bản này tổng hợp phần tài liệu được Lead duyệt từ commit `bb93f3b19dbf1b1679596c6dc591f56c36d09699` của [PR #78](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/78); không phê duyệt hoặc tích hợp toàn bộ lịch sử nhánh Tracking. Evidence theo từng claim nằm trong [matrix](BUILD_PHASE_EVIDENCE_MATRIX.csv).

## Runtime sản phẩm và R02

Extension **0.10.2 đã có bằng chứng Apply, Save và reload trên DMD thật trong CVAT local được cấp quyền**, giữ seed và không tạo trùng skeleton. Đây là bằng chứng runtime, khác CI/synthetic và khác phép đo hiệu quả annotator. Apply chỉ theo grant đúng job/purpose/range, không ghi đè nhãn native, bỏ qua nhóm thiếu điểm; người gán kiểm visibility/chỉnh sửa và tự Save. Không thay build hoặc cấu hình trong pilot. Xem [hướng dẫn người gán](../../docs/ANNOTATOR_GUIDE.md).

R02 đã chấm **60 gold** theo báo cáo Hạ/Claude; có 15 freeze, 600 input frame và 89.250 nominal target slots. Đối chiếu tài liệu bàn giao với report chính thức và 67/67 checksum kết quả đã PASS trong review Codex. Đây là kiểm tra tính toàn vẹn/nhất quán, **không thay nghiệm thu độc lập của Hạ**; chưa có receipt nghiệm thu mới được xác minh trong lần kiểm nhận này. Trạng thái vẫn `SCORING_REPORTED; INDEPENDENT_ACCEPTANCE_PENDING`.

[Báo cáo R02](VF046_R02_REAL_DATA_REPORT.md) giữ số liệu theo split: S01/S02 dev, S03/S04 locked_eval, S05 eval_only. NME S03 N/A do normalizer không hợp lệ, nhưng PCK/pixel/coverage vẫn hợp lệ. S04/S05 không có gold: accuracy N/A. Không gộp split, không claim M2 chính xác hơn M1, không tune gold/locked_eval/eval_only hoặc thay freeze.

## ID7 và Geometry/IoU

Chẩn đoán ID7 bước 0→1 trong checkpoint là forward LK từ chối vì gradient/conditioning dưới gate mặc định; coarse matching qua gate và backward chưa chạy, nên FB N/A. Fixture synthetic của Quang kiểm được cơ chế này, không phải tái lập ảnh DMD. Bước 1→2 sau reseed thiếu snapshot đúng seed tại thời điểm thao tác, nên chưa kết luận; không dựng lại seed hoặc hạ threshold để giải thích kết quả.

Geometry Recovery, conditioned affine, NCC và IoU là **nghiên cứu synthetic độc lập, chưa tích hợp vào M2 hoặc extension**. IoU so ROI quanh geometry với ROI quanh match NCC tìm trong vùng lân cận; hai ROI phụ thuộc nhau, không phải bằng chứng độc lập về vị trí landmark. Chưa có ablation chứng minh lợi ích riêng của IoU hoặc benchmark recovery trên DMD. Quyết định tích hợp recovery: **NO_GO**; Phase 3: **NOT_RUN**.

Phase 2 dùng 200 dev (138 eligible, 62 negative) và 100 synthetic holdout (69 eligible, 31 negative). Hậu kiểm frozen rows cho các tổng sau, không chạy lại candidate:

| Candidate | Split | TP | FN | FP-negative | TN | Sai vị trí trong eligible | False recovery tổng |
|---|---|---:|---:|---:|---:|---:|---:|
| G3 post-hoc | Dev | 114 | 24 | 62 | 0 | 15 | 77 |
| G3 post-hoc | Holdout | 54 | 15 | 31 | 0 | 10 | 41 |
| P2-GLOBAL-R1 | Dev | 91 | 47 | 38 | 24 | 8 | 46 |
| P2-GLOBAL-R1 | Holdout | 43 | 26 | 18 | 13 | 6 | 24 |

TP là eligible proposal có sai số Euclidean ≤5 px; FN là eligible không TP. False recovery tổng = false accept trên negative + proposal sai vị trí >5 px trên eligible. Vì vậy 24 của Global holdout gồm **18 + 6**, không phải 24 sai vị trí. G3 nhận toàn bộ 31 negative holdout. Những tỷ lệ này mô tả fixture procedural với feature heuristic, không ước lượng accuracy/rủi ro DMD. G3 được thêm sau khi xem lượt đầu, là comparator post-hoc; holdout đã mở không được coi là kiểm định độc lập cho candidate sửa mới. Không chọn candidate từ kết quả này.

Failure analyzer research còn lỗi `carriedLoss`: đoạn `ok → first loss → carried loss → ok` mất count khi trở lại `ok`, dù stage count ghi một carried loss. Review đã tái lập lỗi; suite Phase 2 hiện có vẫn PASS nên chưa phủ case này. Không dùng analyzer đó cho claim diagnostic DMD. Ghi nhận là hạn chế nghiên cứu; **không mở nhiệm vụ sửa trước Demo Day**.

## Regression và CI là các bằng chứng khác nhau

- **Quang báo cáo 69/69 PASS** tại snapshot research: tracking 43, geometry 11, ID7 fixture 2, Phase 2 7, metric validation 6. Review chưa xác minh lại toàn bộ 69 bằng run/log độc lập gắn với HEAD hiện hành.
- Review Codex chỉ chạy focused Phase 2: **7 PASS, 0 fail, 0 skipped**, và fixture nhỏ tái lập lỗi carried-loss. Không chạy lại benchmark, candidate hoặc R02. Số 7 này thuộc lượt review, không thay thế hoặc cộng thêm vào 69.
- CI main `e9bcb5622b52894c7b9ec32198763e5dc0d67bc8` đã xác minh 5 job SUCCESS. Check-runs của snapshot bàn giao và HEAD PR #78 được kiểm chỉ có scope checks; không dùng CI main hoặc scope PASS để xác nhận 69/69 hay toàn nhánh Tracking.

Các module/runner/JSON nghiên cứu được giữ ở [snapshot nguồn bất biến bb93f3b](https://github.com/VilaFive/N1-02C-Landmark-Propagation/tree/bb93f3b19dbf1b1679596c6dc591f56c36d09699/research/tracking), **không được thêm vào main trong bàn giao chọn lọc này**. Lệnh nghiên cứu tại snapshot không phải hướng dẫn chạy trên main hoặc yêu cầu chạy lại thí nghiệm.

## Pilot và giới hạn công bố

Theo checkpoint hiện hành: cùng Dương, cùng 31 ảnh và thứ tự, cùng seed đã QC ở local frame 0; Practice trước, Manual rồi nghỉ và Assisted. Manual dùng đầy đủ chức năng native CVAT; Assisted dùng CVAT cùng extension 0.10.2 có grant, native Apply/Batch Apply. Không chuyển nhãn target của Manual sang Assisted.

**Thời gian tạo/chuẩn bị seed ghi riêng. Đo đủ 30 target frame 1–30, 1.500 slot danh nghĩa mỗi phương án; không loại frame vì reseed.** Tổng thời gian lượt Assisted gồm Start, chờ tracking, Apply, kiểm/sửa, reseed và Save cuối. Ghi riêng pause/sự cố; phân biệt số thao tác thực tế với số landmark chịu tác động, chỉ số không đo được ghi N/A. Khóa hai export trước QC độc lập của Hạ; Manual không phải ground truth. Chỉ so thời gian/thao tác khi chất lượng tương đương, ghi memory/order bias và giới hạn một annotator/một đoạn. Chưa có phép đo pilot được xác minh trong bản bàn giao này; không dùng hai template nghiên cứu để thay protocol/biểu mẫu pilot đã chốt.

Chỉ tài liệu kỹ thuật và aggregate được Lead duyệt nằm trong bản repo này. Ảnh/video DMD, raw landmark, seed/mapping, private provenance, thông tin cá nhân và link bàn giao riêng không được kèm theo; quyền trình chiếu/phân phối dữ liệu không suy ra từ quyền đọc repo. Mọi nội dung ngoài phạm vi công bố đã duyệt giữ **BLOCKED** đến khi Lead xác nhận riêng. Không mở thêm nghiên cứu hoặc thay M0–M2, evaluator, freeze, extension hay protocol pilot.
