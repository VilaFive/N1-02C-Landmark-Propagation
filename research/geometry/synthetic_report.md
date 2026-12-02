# Kết quả thực nghiệm tổng hợp — Geometry Validator VF-044

Sinh bởi `python run_experiment.py`. Dữ liệu **tổng hợp** (400 seed kiểm thử 1000–1399), nhiễu Gauss σ=1.0px mỗi trục, khoảng cách hai tâm mắt ≈130px. Không có ảnh hay nhãn thật. Số liệu chỉ chứng minh thuộc tính của thuật toán trên mô hình tổng hợp, không phải độ chính xác trên DMD.

## 1. Cảnh báo sai trên chuyển động/biểu cảm hợp lệ

Tỷ lệ frame có ≥1 cảnh báo (thấp hơn là tốt) và tỷ lệ điểm bị cảnh báo sai.

| Kịch bản hợp lệ | ratio frame / điểm | ls_all frame / điểm | robust_res frame / điểm | full frame / điểm |
|---|---|---|---|---|
| rigid_motion | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 1.8% / 0.0% |
| eyes_closed | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 6.2% / 0.1% |
| one_eye_closed | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 4.5% / 0.1% |
| mouth_open | 100.0% / 15.7% | 0.0% / 0.0% | 0.0% / 0.0% | 1.8% / 0.0% |
| smile | 0.5% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 1.8% / 0.0% |
| brow_raise | 4.0% / 0.1% | 0.0% / 0.0% | 0.0% / 0.0% | 1.8% / 0.0% |
| mixed_expression | 30.2% / 3.0% | 0.0% / 0.0% | 0.0% / 0.0% | 2.8% / 0.1% |
| yaw_15 | 1.2% / 0.0% | 0.0% / 0.0% | 0.2% / 0.0% | 2.8% / 0.1% |
| pitch_15 | 18.2% / 0.4% | 0.0% / 0.0% | 0.0% / 0.0% | 0.8% / 0.0% |
| yaw_30 (stress) | 100.0% / 44.8% | 99.2% / 3.7% | 100.0% / 5.9% | 100.0% / 14.9% |

## 2. Phát hiện lỗi tracking (mức điểm)

Recall = TP/(TP+FN) trên các ID bị làm hỏng; Precision = TP/(TP+FP). FP ở đây gồm cả điểm sạch bị kéo theo (ví dụ điểm láng giềng của điểm lỗi).

| Lỗi | ratio recall / precision | ls_all recall / precision | robust_res recall / precision | full recall / precision |
|---|---|---|---|---|
| swap_far (same region) | 66.8% / 48.3% | 17.6% / 100.0% | 18.0% / 100.0% | 96.9% / 93.7% |
| swap_adjacent | 42.4% / 37.2% | 18.8% / 100.0% | 15.5% / 100.0% | 81.2% / 74.2% |
| swap_mirror (left/right) | 94.5% / 27.1% | 63.5% / 92.5% | 63.8% / 100.0% | 100.0% / 80.7% |
| outlier_8px | 5.8% / 3.8% | 1.0% / 100.0% | 0.0% / – | 29.5% / 83.1% |
| outlier_12px | 23.5% / 13.5% | 7.8% / 100.0% | 4.2% / 100.0% | 64.8% / 77.8% |
| outlier_20px | 61.8% / 27.6% | 21.8% / 100.0% | 26.0% / 100.0% | 86.8% / 71.7% |
| outlier_30px | 82.2% / 26.2% | 46.0% / 100.0% | 50.5% / 100.0% | 97.8% / 75.6% |
| outlier_45px | 95.2% / 21.6% | 56.5% / 100.0% | 56.8% / 100.0% | 100.0% / 82.8% |
| region_shift_10px | 15.4% / 60.3% | 0.0% / – | 0.0% / – | 24.1% / 98.8% |
| region_shift_20px | 64.4% / 86.4% | 0.0% / 0.0% | 0.0% / – | 82.6% / 99.7% |
| slide_along_contour | 6.5% / 4.3% | 0.0% / – | 0.0% / – | 67.5% / 95.7% |

## 3. Trường hợp không đủ căn cứ

Mất cả 5 neo (10, 14, 18, 22, 26 = outside): `full` trả `unknown` ở 100.0% frame (mong muốn 100%: không đủ neo thì không phán xét).

## 4. Drift theo chuỗi (8 frame, `full` + kiểm tra drift)

| Chuỗi | Số chuỗi | Chuỗi có cờ drift | Chuỗi bị cảnh báo đơn frame ở frame cuối | Điểm drift đúng | Điểm drift sai |
|---|---|---|---|---|---|
| valid_gradual_change | 200 | 5.0% | 2.5% | 0/0 | 10 |
| creeping_region_8px | 200 | 38.0% | 8.0% | 618/1888 | 10 |
