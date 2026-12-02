# VF-046 — nghiên cứu tracking

Đây là PoC browser-local bằng TypeScript thuần, không cần Python/OpenCV, model, weights hay dependency mới. Chỉ thử nghiệm với synthetic pixels; chưa có quyền/seed tracking đã review được xác nhận trong workspace, nên không đọc gold hoặc video thật.

## Mô hình và phương pháp

Với điểm seed `p=(x,y)`, LK xấp xỉ thay đổi cường độ:

`Ix*u + Iy*v + It = 0`

Trên cửa sổ, giải bình phương tối thiểu `G d = -Σ(∇I · It)`, trong đó `G=Σ(∇I ∇Iᵀ)`. Nếu trị riêng nhỏ nhất dưới cấu hình hoặc định thức gần suy biến, điểm trở thành lost; không nghịch đảo ma trận thiếu texture. Ảnh được làm mờ Gaussian 5-tap separable rồi giảm 2×; chuyển động được tinh chỉnh coarse-to-fine và tọa độ đầu ra luôn ở pixel ảnh gốc. Bilinear interpolation hỗ trợ tọa độ subpixel.

M2 chạy cùng LK hai chiều: `e_FB = sqrt((x-x_back)^2 + (y-y_back)^2)`. Điểm chỉ được đề xuất nếu cả hai chiều hợp lệ và error không vượt `fbThreshold`. FB có thể vẫn xác nhận một feature bị ghép nhầm; không phải confidence hoặc bằng chứng ngữ nghĩa VF50.

## Tái lập synthetic ablation

Sau build chạy:

```powershell
npm run build
node research/tracking/run-synthetic.mjs
```

`experiment-config.json` khóa seed, kích thước 512×384, 50 ID synthetic, 1 warm-up, 5 lần đo và cấu hình chung M0/M1/M2. Runner báo mean/median/max error pixel trên các điểm hợp lệ, coverage/lost, tập ID chung, số lỗi thuận/nghịch/FB, số level thực tế và median/p95 latency. Không tính NME vì đây không phải gold VF50; không dùng prediction thiếu như sai số 0. Kết quả runtime là Node trên máy chạy lệnh, không phải browser, CVAT, DMD hay hiệu năng sản phẩm.

Synthetic geometry có các phép tịnh tiến đứng yên, nhỏ, lớn, subpixel và giới hạn chuyển động. Stress tests còn có scale/rotation, blur, brightness, noise, occlusion, texture phẳng/aperture, điểm biên và mất điểm. Sai số ở tình huống synthetic chỉ kiểm tra tính toán trên fixture đã biết; không chứng minh độ chính xác khuôn mặt thật.

## Kết quả chạy synthetic hiện tại

Lệnh runner hoàn tất trên Node v22.17.1, Windows x64, ảnh 512×384, 50 điểm, một warm-up và năm lần đo. Với M1/M2, coverage là 50/50 ở stationary, dịch chuyển (4, -3), (20, 10) và subpixel (1.5, -2.25). Sai số lớn nhất lần lượt xấp xỉ 0.00000024, 0.0034, 0.00029 và 0.0568 px.

Giới hạn dịch chuyển (24, 12) thất bại rõ rệt: M1 chỉ giữ 21/50 điểm (42%); M2 giữ 12/50 (24%), gồm 7 điểm không track được ngược và 2 điểm bị loại do FB error vượt 2 px. Dù vậy, trong 12 điểm M2 chấp nhận còn match sai với sai số lớn nhất 58.62 px (mean 15.34 px; median gần 0 px). Vì vậy FB có thể bỏ sót match sai, median thấp không phản ánh đuôi lỗi, và cặp tracker này chưa đủ bằng chứng để promotion.

Latency median từng case của M1 là 325–416 ms và M2 là 322–428 ms cho một cặp frame/50 điểm; p95 lớn nhất được báo là 562 ms. Chỉ có năm lần đo nên p95 ở đây là giá trị lớn nhất trong năm, không phải ước lượng percentile ổn định. Các số bao gồm xử lý tracker trên Node, không gồm decode/capture/render, không phải browser latency hay cam kết realtime; chúng phụ thuộc máy chạy.

Chưa có NME/coverage DMD, số điểm sửa/frame hoặc thời gian/chuỗi người dùng. Không tuning trên gold/held-out; không dùng guideline ±5/±20 px làm threshold tracker.
