# Kết quả thực nghiệm tổng hợp — Geometry Validator VF-044

Sinh bởi `python run_experiment.py`. Dữ liệu **tổng hợp** (400 seed kiểm thử 1000–1399), nhiễu Gauss σ=1.0px mỗi trục, khoảng cách hai tâm mắt ≈130px. Không có ảnh hay nhãn thật. Số liệu chỉ chứng minh thuộc tính của thuật toán trên mô hình tổng hợp, không phải độ chính xác trên DMD.

## 1. Cảnh báo sai trên chuyển động/biểu cảm hợp lệ

Tỷ lệ frame có ≥1 cảnh báo (thấp hơn là tốt) và tỷ lệ điểm bị cảnh báo sai.

| Kịch bản hợp lệ | ratio frame / điểm | ls_all frame / điểm | robust_res frame / điểm | full frame / điểm |
|---|---|---|---|---|
| rigid_motion | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| eyes_closed | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.8% / 0.0% |
| one_eye_closed | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.2% / 0.0% |
| mouth_open | 100.0% / 15.7% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| smile | 0.5% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| brow_raise | 4.0% / 0.1% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| mixed_expression | 30.2% / 3.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| yaw_15 | 1.2% / 0.0% | 0.0% / 0.0% | 0.2% / 0.0% | 2.2% / 0.4% |
| pitch_15 | 18.2% / 0.4% | 0.0% / 0.0% | 0.0% / 0.0% | 1.5% / 0.5% |
| yaw_30 (stress) | 100.0% / 44.8% | 22.8% / 0.5% (unknown 27) | 8.0% / 0.3% | 23.0% / 1.1% |

## 2. Phát hiện lỗi tracking (mức điểm)

Recall = TP/(TP+FN) trên các ID bị làm hỏng; Precision = TP/(TP+FP). FP ở đây gồm cả điểm sạch bị kéo theo (ví dụ điểm láng giềng của điểm lỗi).

| Lỗi | ratio recall / precision | ls_all recall / precision | robust_res recall / precision | full recall / precision |
|---|---|---|---|---|
| swap_far (same region) | 66.8% / 48.3% | 14.2% / 100.0% | 14.2% / 100.0% | 88.4% / 81.4% |
| swap_adjacent | 42.4% / 37.2% | 9.5% / 100.0% | 15.8% / 100.0% | 81.0% / 88.4% |
| swap_mirror (left/right) | 94.5% / 27.1% | 55.8% / 97.8% | 66.2% / 100.0% | 100.0% / 72.8% |
| outlier_8px | 5.8% / 3.8% | 0.8% / 100.0% | 0.2% / 100.0% | 9.2% / 57.8% |
| outlier_12px | 23.5% / 13.5% | 7.0% / 96.6% | 5.8% / 95.8% | 48.5% / 76.1% |
| outlier_20px | 61.8% / 27.6% | 19.5% / 96.3% | 24.5% / 100.0% | 79.8% / 78.4% |
| outlier_30px | 82.2% / 26.2% | 32.5% / 99.2% | 47.2% / 99.5% | 92.2% / 69.6% |
| outlier_45px | 95.2% / 21.6% | 49.5% / 100.0% | 60.2% / 100.0% | 99.8% / 73.8% |
| region_shift_10px | 15.4% / 60.3% | 0.0% / – | 0.0% / – | 22.8% / 100.0% |
| region_shift_20px | 64.4% / 86.4% | 0.0% / 0.0% | 0.0% / – | 82.1% / 100.0% |
| slide_along_contour | 6.5% / 4.3% | 0.0% / – | 0.0% / – | 32.5% / 100.0% |

## 3. Trường hợp không đủ căn cứ

Mất cả 5 neo (10, 14, 18, 22, 26 = outside): `full` trả `unknown` ở 100.0% frame (mong muốn 100%: không đủ neo thì không phán xét).

## 4. Drift theo chuỗi (8 frame, `full` + kiểm tra drift)

| Chuỗi | Số chuỗi | Chuỗi có cờ drift | Chuỗi bị cảnh báo đơn frame ở frame cuối | Điểm drift đúng | Điểm drift sai |
|---|---|---|---|---|---|
| valid_gradual_change | 200 | 4.0% | 0.0% | 0/0 | 16 |
| creeping_region_8px | 200 | 36.0% | 6.0% | 640/1888 | 16 |
