# Checkpoint — 04/12/2026

Lead báo nhóm đã trình bày thành công, mentor đánh giá hướng triển khai tích cực. Chưa có biên bản xác nhận công thức/ngưỡng NME mới. Kế hoạch tiếp theo: [PLAN §6](PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp). Snapshot này cần kiểm lại GitHub/Drive khi nhận việc.

| Phần | Trạng thái |
|---|---|
| GitHub | Main 259ea3ec tại lần kiểm; PR38–47 đã merge. PR46/47 QC xanh; scope startup_failure (không có job chạy). CI main sau PR47 chưa xác nhận xong. |
| Extension | Branch integration đã nối entry M2 thật và approval provider nhận gói reviewed; M1 qua cùng orchestration có regression thật. Start/Stop/reseed, native navigation và proposal overlay đã kiểm. Apply vẫn khóa. M0 hiện chỉ PairwiseTracker một bước, StepTracker nhiều bước chưa có. Chưa merge thay đổi tích hợp này. |
| M3/M4 | Prototype Python geometry/quality đã merge; chưa xác nhận module TypeScript production. |
| Dữ liệu | 2 seed đã review, 8 gold đã gán pending QC; 240 ảnh tracking S01/S02 cùng session, dev only. Codex báo 18/18 hash gói seed khớp. |
| Tracking thật | PR46/47 đã merge; agent báo 196/196 Node, 28/28 runner tests. Runner giữ effective config và hash runtime, chống ghi đè/hủy khi publish. Chưa có kết quả DMD xác nhận: còn thiếu batch local/Drive bridge. Báo cáo synthetic lớn đã bỏ khỏi cây hiện tại, lịch sử giữ nguyên. |
| Đánh giá | Chưa có NME DMD, số điểm sửa hoặc thời gian pilot xác nhận; Hạ tạm hoãn theo Lead. |

Nguồn số liệu tổng hợp: [tracking](../research/tracking/README.md), [geometry](../research/geometry/README.md), [hardcases](../research/hardcases/README.md), [audit](../research/lead-handoff/README.md). Không coi synthetic là accuracy thật. I5 cần nghiệm thu StepTracker thật; I4 cũ được thay bằng seed QC/prediction loss. Giữ seed gốc và quyết định reviewer, không sửa nhãn khi chưa cần. [Data handoff](DATA_HANDOFF.md).

Kiểm tra tích hợp local 04/12: 223/223 Node tests; 14/14 browser checks trên dist thật/CVAT 2.83.0, dùng hai seed được reviewer độc lập duyệt. Mỗi chuỗi chạy ít nhất 8 bước M2 liên tiếp, Stop/recompute, target overlay/50 ID/lineage, zoom/pan, navigation và thu hồi approval. Không fixture approval/tracker trong bài kiểm CVAT này; không có annotation write request, hash nhãn server giữ nguyên, hai gold trả 403. Chưa đo NME/correction/time pilot. Đã gặp HTTP 500 do Redis timeout tạo cache; extension dừng đúng, đọc lại trả 200 và bài kiểm đầy đủ sau đó pass; không reset database/annotation. Chi tiết và gói kiểm local ở ignored checkpoint, không đưa ảnh/nhãn/hash dữ liệu riêng vào Git. Xem [tích hợp](INTEGRATION.md#checkpoint-0412--tracker-và-approval-provider) để nạp bằng chứng reviewed và các giới hạn.

Bước ngay: Lead giúp Quang lấy batch được phép 04_tracking về máy, đối chiếu định dạng seed của runner (input/reviewed_seed/S01.json, S02.json) với gói Drive, dry-run trước; không tạo approval giả. Hạ hoặc reviewer độc lập QC gold. Codex nối tracker thật vào CVAT. Báo cáo Chủ nhật 06/12 dựa trên kết quả đã đo.

Chat học: đọc [ALGORITHM_THEORY](ALGORITHM_THEORY.md), [BENCHMARK](BENCHMARK.md), [CONTRACTS](CONTRACTS.md); tiếp tục từng câu hỏi, phân biệt thuật toán, thực nghiệm và sản phẩm. Không bắt đầu lại hoặc tự sửa repo trong chat học.
