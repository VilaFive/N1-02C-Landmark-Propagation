# Tham chiếu chất lượng theo từng điểm đặc trưng V3 — kết quả phát triển

**Trạng thái:** `DEV_GATE_FAIL`; `SYNTHETIC_TEST_NOT_RUN`; không chọn ứng viên nào.

## Thí nghiệm đã đóng băng

Quy trình thử nghiệm: `QALT_REFERENCE_V3_PROTOCOL.json`, SHA-256 `5c59337a606c80ad533088709ccd12e5db999b65797376b8ffd204159513b747`.

Mã nguồn: `bf403f2275aaa1c81103495fc95efa38e43880b5`; Node `v22.17.1`; seed phát triển `47301` và `47307`; năm nhóm thử thách tổng hợp, mỗi nhóm 120 khung hình; 50 ID ngữ nghĩa VF50; cả ba chiến lược dùng cùng cấu hình số M2 và các khung hình được tạo. V3 chọn tối đa ba khung trước đó mỗi bước, giới hạn tuổi tham chiếu ở tám khung hình và cho phép một lần dự phòng M2 liền kề cùng bước. Không dùng DMD, gold hoặc seed kiểm thử dành riêng.

Đầu ra thô theo khung hình và điểm đặc trưng: `qalt-reference-v3-dev-results-20261209.json`, SHA-256 `4cb5554495d7b7c11f6d6d1d05bf9984ef763542dc7c8cec3dd43a24af4aa565`.

Lượt chạy hoàn tất đầu tiên bị loại sau khi kiểm toán phát hiện ID khuôn mặt được gán cứng khiến không thể chọn tham chiếu. Lượt chạy tiếp theo dừng do hợp đồng đầu vào từng bước với các điểm thưa. Kết quả cuối ở trên đến từ commit mã nguồn đã sửa, chạy hoàn tất cả hai seed và mọi nhóm thử thách; không lượt chạy trước đó nào được dùng để chấm.

## Kết quả

Ứng viên cải thiện NME trên hỗ trợ chung **28.9%** và **29.7%** ở ca tăng tốc/đảo chiều, với độ bao phủ đầy đủ và không tăng số điểm mất. Ứng viên trượt tiêu chí cải thiện 5% đã khóa ở ca xoay, biến dạng cục bộ, che khuất kéo dài và sai khác kết cấu trên cả hai seed. Thời gian chạy cũng vượt giới hạn tỷ lệ p50/p95 1.25 ở ca tăng tốc/đảo chiều trên seed `47307` (tỷ lệ `1.259` và `1.448`) và ở p50 sai khác kết cấu trên seed `47307` (`1.259`). Ở ca che khuất kéo dài trên seed `47307`, độ bao phủ giảm 0.87 điểm phần trăm và số lần mất lần đầu tăng một.

Không mở tập kiểm thử giữ riêng. Không tinh chỉnh hoặc chạy lại trên các seed đã dùng sau lượt chạy hoàn chỉnh này. Các lượt chạy trước chỉ sửa lỗi khung kiểm thử và bị loại như mô tả ở trên. Ứng viên vẫn là mã nghiên cứu chỉ bật khi chọn; mặc định M1/M2 không đổi. Kết quả tổng hợp không xác lập hành vi trên video khuôn mặt hoặc DMD.

## Tái lập

```powershell
npm run build
node --test research/tracking/reference-v3-policy.test.mjs
node research/tracking/run-reference-v3.mjs <private-output-directory> dev
```

Bộ chạy ghi chỉ số theo từng khung hình, lựa chọn, sai lệch và mã kiểm tra bên ngoài kho mã. Tiêu chí đã đóng băng không cho phép chạy tập kiểm thử dành riêng vì lượt phát triển thất bại.
