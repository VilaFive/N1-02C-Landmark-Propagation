# VF-046 R02 — Báo cáo tracking theo aggregate được phép

**Cập nhật:** 11/12/2026
**Trạng thái:** `EXECUTION_COMPLETE_REPORTED`; `SCORING_REPORTED`; `INDEPENDENT_ACCEPTANCE_PENDING`; `PUBLICATION_PERMISSION_LIMITED`

## Cơ sở báo cáo

Checkpoint 11/12 trên `origin/main` thay thế snapshot 09–10/12. Theo báo cáo Hạ/Claude, evaluator R02 đã chạy trên 60 gold, exit 0, final preflight PASS; dùng request/decision chính thức của Hạ, không dùng draft. Đây là kết quả được báo cáo trong checkpoint, chưa được Codex kiểm trực tiếp từ artifact private. Hạ vẫn cần nghiệm thu độc lập output, metric, split và checksum.

Tổng 60 gold gồm 8 P0 lịch sử + 52 frame mới được Hạ QC hai lượt; S01/S02/S03 mỗi sequence 20 frame, S04/S05 không có gold. Việc reviewed không tự cấp quyền scoring hoặc publication. Bảng dưới chỉ chép aggregate đã được checkpoint cho phép; không đọc gold, ảnh, tọa độ hay artifact riêng; không chạy lại R02 hoặc sửa freeze.

## Aggregate được báo cáo

NME là tỷ lệ, không phải phần trăm trình bày. Common NME chỉ so các điểm M0/M1/M2 cùng có trong support. Coverage là gold eligible được chấm; nó khác proposal coverage. PCK@5 dùng điểm visible; lost tính là fail.

| Method | Split | Coverage | NME | Common NME | PCK@5 | Pixel mean / median / P95 |
|---|---|---:|---:|---:|---:|---|
| M0 | Dev S01+S02 | 1.000 | 0.187 | 0.186 | 0.108 | 17.9 / 12.0 / 53.0 px |
| M1 | Dev S01+S02 | 0.978 | 0.051 | 0.051 | 0.681 | 4.9 / 3.2 / 15.7 px |
| M2 | Dev S01+S02 | 0.978 | 0.051 | 0.051 | 0.681 | 4.9 / 3.2 / 15.7 px |
| M0 | Locked eval S03 | 1.000 | N/A | N/A | 0.524 | 10.6 / 4.7 / 31.6 px |
| M1 | Locked eval S03 | 0.967 | N/A | N/A | 0.729 | 4.1 / 3.0 / 10.9 px |
| M2 | Locked eval S03 | 0.931 | N/A | N/A | 0.729 | 4.0 / 3.0 / 10.6 px |

NME trên S03 là N/A vì normalizer không hợp lệ: neo 14/18 occluded và 22/26 outside ở 20 frame. Trên 782 điểm common support S03, M1/M2 được báo cáo bằng nhau (mean 3.99, median 2.95, P95 10.56 px). M2 bỏ thêm 30 điểm gold-occluded so với M1. Không có bằng chứng rằng M2 chính xác hơn M1; trên dev M1/M2 giống nhau, còn S03 PCK bằng nhau.

Dev common NME giảm khoảng 73% so với M0, PCK@5 tăng từ 10.8% lên 68.1%. Trên S03 PCK@5 tăng từ 52.4% lên 72.9%. S02 PCK được báo cáo thấp hơn S01 (0.47 so với 0.89). Complete-frame NME S01 M1/M2 là N/A do ID7 lost. Không có CI thống kê; mỗi sequence có 20 gold của một khuôn mặt; protocol mentor-confirmed=false. Tám gold P0 là lịch sử, không được tính thành một tập độc lập mới.

## Đọc đúng trạng thái

- **Execution complete:** evaluator đã chạy exit 0 và final preflight PASS theo báo cáo.
- **Scoring reported:** checkpoint nêu aggregate ở trên; đây là số do Hạ/Claude báo cáo.
- **Independent acceptance pending:** Hạ chưa ghi nhận nghiệm thu độc lập trong checkpoint.
- **Publication permission:** chỉ aggregate được checkpoint cho phép đưa vào handoff này; quyền phát hành rộng hơn cần Lead xác nhận.

## Giới hạn và việc cần tiếp tục

S04/S05 không có gold và không được mô tả accuracy. Không có CI thống kê, thiết kế cross-subject/session, hay xác nhận của mentor. M1/M2 khác nhau ở coverage/lost trên S03 nhưng PCK/common error không chứng minh lợi ích accuracy của FB. Không suy số lost thành số correction, thời gian thao tác, hay tiết kiệm nhân lực.

Hạ kiểm lại đúng evaluator output, manifest, split, checksum và aggregate trong vùng riêng; nếu sai, báo sai lệch mà không tune hoặc sửa gold/prediction. Lead quyết định quyền chia sẻ và claim cuối. Không dùng kết quả này để thay đổi tracker, M2 default, hoặc R02 freeze.
