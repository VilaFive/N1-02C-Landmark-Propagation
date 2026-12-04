# Đánh giá thực tế

Đề bài yêu cầu NME, số điểm phải sửa/frame và thời gian/chuỗi. Coverage bổ sung để không bỏ qua điểm mất dấu. Đây là protocol đề xuất, chưa có xác nhận công thức NME cụ thể của mentor.

## Mốc ban đầu
S01/S02: cùng session, chỉ dev; mỗi chuỗi 120 frame, một seed đã review và bốn gold đích độc lập cần QC. Không chấm seed. Chạy M0/M1/M2 cùng seed, stride và frame; freeze prediction/config/lineage trước khi evaluator nhận gold. Không đọc gold để chạy tracker hoặc tune held-out. [Dữ liệu](DATA_HANDOFF.md).

## Điều kiện
Tách hai phép thử:
- **Đối chứng thuật toán:** copy M0 vs LK M1 vs FB M2; thêm M3/M4 từng bước nếu có. Open-loop không reseed bằng gold; cùng tập đủ điều kiện, ghi cấu hình và phiên bản.
- **Pilot người dùng:** gán tay vs hỗ trợ CVAT trên đoạn tương đương 5–10 frame liên tiếp trước; cân bằng độ khó/thứ tự, tránh nhớ gold, giữ chất lượng review và đo mọi frame trong phạm vi. Không ngoại suy từ pilot nhỏ. Mở rộng sang clip/người/session độc lập sau khi khóa cấu hình.

## Chỉ số
| Chỉ số | Cách đo |
|---|---|
| NME | Trung bình khoảng cách Euclid prediction–gold, chia scale gold của mặt ở từng frame |
| Coverage | Số prediction hợp lệ / số điểm gold đủ điều kiện |
| Điểm sửa/frame | Số ID duy nhất thực sự cần sửa ở mỗi frame đã review, không tính seed |
| Thời gian/chuỗi | Seed + xử lý/chờ + review/sửa/reseed + save; nghỉ ghi riêng |

NME ví dụ: lỗi trung bình 3 px, khoảng cách hai mắt 100 px → 3%. Đây chỉ là ví dụ, không phải kết quả DMD. Chốt normalizer trước chấm (đề xuất khoảng cách tâm hai mắt nếu xác định được từ gold; ghi rõ cách tính). Scale thiếu/không hợp lệ thì loại và đếm, không thay ngầm bằng chuẩn khác. Visible và occluded biết vị trí đủ điều kiện theo BP1; Outside/unknown loại và đếm. NME chỉ trên cặp prediction hợp lệ, không tính lost là 0. Báo NME theo frame/macro hoặc micro đã chốt, coverage và NME trên giao các điểm hợp lệ chung. Frame không có prediction hợp lệ: NME không xác định.

## Guideline và mục tiêu
BP1 Visible ±5 px, Occluded ±20 px. Chốt quy ước dung sai Euclidean hoặc theo guideline trước chấm. Tỷ lệ đạt dung sai có thể bổ sung (điểm lost đủ điều kiện không đạt); không thay NME, coverage hoặc công sửa thật. Đếm thêm/bỏ/đổi visibility/revert riêng; net-diff không phải event sửa thực tế. Không gọi thời gian thuật toán là thời gian gán nhãn. Speedup = thời gian gán tay / thời gian hỗ trợ, cùng phạm vi và chất lượng.

## QC theo batch linh hoạt
Hạ hoặc reviewer độc lập Lead chỉ định kiểm 8 gold, mapping, ID, state, revision và hash. Không tự duyệt nhãn mình. Giữ gold và prediction freeze riêng trong 05_evaluation; tracker chỉ nhận tổng hợp được phép. Nếu Hạ bận, không chặn MVP; đánh giá exploratory nếu protocol chưa khóa.

## Khung code hiện có
Backend là công cụ offline, không phải server sản phẩm. CLI hiện hỗ trợ NME và net-change chẩn đoán trên JSON chuẩn hóa:
```
python -m app.benchmark --before ../results/before.json --after ../results/after.json --gold ../results/gold.json --output ../results/run.json --tolerance-px 1
```
1 px là ví dụ, chưa duyệt. Cần kiểm evaluator với sparse gold, partial loss, frame không đủ và normalizer trước chấm thật; prototype tại [research/lead-handoff](../research/lead-handoff/README.md). CLI chưa chứng minh event correction/time pilot.

## So sánh từng cải tiến
Bảng báo cáo: clip/frame, phương pháp/SHA/config, số eligible/valid, NME, coverage, common support, lỗi theo vùng/ca khó, latency cùng phần cứng. Pilot riêng: số frame, người gán, correction/frame, tổng thời gian và chất lượng review. Ghi chưa đo nếu thiếu, không điền số synthetic thay số thực. Công thức chi tiết ở [METHODOLOGY §6](METHODOLOGY.md#6-đánh-giá--tv5-độc-lập-tv23-hỗ-trợ).
