# Báo cáo nghiên cứu tinh chỉnh LK — 2026-12-08

## Nghiên cứu đăng ký trước

Giao thức: `LK_REFINEMENT_PROTOCOL.json` (SHA-256 `7cef71d0bb313eb26d18908c09c3c2da30f8b9f73059eb57ef5b4ec34c0b42f4`). Mã nguồn: `534cabfc4db418662145b193f053635238b01f22`; Node v22.17.1; hai seed phát triển tổng hợp (46601, 46607); 50 điểm VF50 mỗi seed; 256×192; mỗi trường hợp có một cặp tịnh tiến 1.0/0.35 px. Các seed kiểm thử 46613/46619 được giữ nguyên, chưa chạy. Bộ chạy LK trực tiếp không dùng ground truth để khởi tạo và không thay đổi cấu hình M1/M2.

Nghiên cứu so sánh LK mặc định, hệ số giảm chấn cập nhật giới hạn 0.75, chuẩn hóa gain/bias affine cục bộ và tổ hợp của chúng trên các trường hợp sạch, lệch độ sáng, thay đổi gain/độ tương phản/độ lệch và nhiễu (σ=5). Tiêu chí chọn yêu cầu sai số pixel trung bình thấp hơn ít nhất 10% ở cả hai trường hợp chiếu sáng, mức giảm độ bao phủ tuyệt đối trong các đối chứng không quá 0.01, mức tăng sai số trung bình ở trường hợp sạch/nhiễu không quá 0.01 px, không tăng lỗi lớn và tỷ lệ thời gian xử lý không quá 1.25 ở mọi trường hợp.

| Seed | Trường hợp | Độ bao phủ nền / sai số trung bình px | Độ bao phủ chuẩn hóa affine / sai số trung bình px | Thay đổi sai số pixel tương đối theo NME | Tỷ lệ thời gian xử lý | Lỗi lớn: nền → chuẩn hóa |
|---:|---|---:|---:|---:|---:|---:|
| 46601 | Sạch | 100% / 0.0240 | 100% / 0.0321 | +33.8% | 1.23× | 0 → 0 |
| 46601 | Độ sáng | 24% / 8.5249 | 100% / 0.0322 | −99.6% | 0.20× | 5 → 0 |
| 46601 | Khuếch đại/độ tương phản | 10% / 3.1723 | 100% / 0.1011 | −96.8% | 0.43× | 1 → 0 |
| 46601 | Nhiễu | 100% / 0.0743 | 100% / 0.0835 | +12.3% | 1.08× | 0 → 0 |
| 46607 | Sạch | 100% / 0.0246 | 100% / 0.0322 | +31.2% | 1.08× | 0 → 0 |
| 46607 | Độ sáng | 28% / 7.9422 | 100% / 0.0322 | −99.6% | 0.32× | 6 → 0 |
| 46607 | Khuếch đại/độ tương phản | 4% / 11.2617 | 100% / 0.0893 | −99.2% | 0.35× | 1 → 0 |
| 46607 | Nhiễu | 100% / 0.0787 | 100% / 0.0798 | +1.5% | 1.04× | 0 → 0 |

Chuẩn hóa gain/bias affine vượt qua tiêu chí phát triển đăng ký trước. Phương pháp nâng độ bao phủ lên 100% dưới hai phép biến đổi chiếu sáng và giảm sai số trung bình 96.8–99.6%. Mức tăng sai số trung bình tuyệt đối ở trường hợp sạch/nhiễu tối đa là 0.0092 px, thấp hơn giới hạn đã khóa 0.01 px; tỷ lệ thời gian xử lý quan sát được ở các trường hợp sạch/nhiễu là 1.04–1.23×. Đối chứng giảm chấn 0.75 cải thiện nhẹ sai số pixel ở trường hợp sạch/nhiễu nhưng không khôi phục độ bao phủ trong các trường hợp chiếu sáng và không phải ứng viên.

Đây là nghiên cứu riêng lẻ trên các mảng ảnh một bước với hai seed tổng hợp. Kết quả không xác lập hành vi ở cấp chuỗi hoặc trên khuôn mặt thật. Chuẩn hóa affine vẫn là tùy chọn nghiên cứu ngoại tuyến; không bật trong mặc định M1/M2. Tại mốc phát triển này, các seed kiểm thử dành riêng 46613/46619 vẫn chưa mở. Checksum kết quả và giao thức nằm trong `LK_REFINEMENT_CHECKSUMS.sha256`.

## Xác minh kiểm thử tổng hợp đã khóa — 2026-12-08

Sau khi cả hai seed phát triển vượt qua tiêu chí đã khóa, seed 46613 và 46619 được chạy một lần theo `LK_REFINEMENT_PROTOCOL.json` không thay đổi (SHA-256 `7cef71d0bb313eb26d18908c09c3c2da30f8b9f73059eb57ef5b4ec34c0b42f4`), mốc mã nguồn `534cabfc4db418662145b193f053635238b01f22` và cấu hình LK đã đóng băng. Kiểm thử giữ đủ bốn phương pháp cùng các đối chứng sạch, độ sáng, gain/độ tương phản và nhiễu. Không thay đổi tiêu chí hay ngưỡng nào.

| Seed | Trường hợp | Độ bao phủ nền → affine | Sai số trung bình nền → affine (px) | Thay đổi sai số | Tỷ lệ thời gian xử lý | Lỗi lớn: nền → affine |
|---:|---|---:|---:|---:|---:|---:|
| 46613 | Sạch | 100% → 100% | 0.02404 → 0.03373 | +0.00969 px | 1.182× | 0 → 0 |
| 46613 | Độ sáng | 40% → 100% | 5.54341 → 0.03486 | −99.37% | 0.211× | 9 → 0 |
| 46613 | Khuếch đại/độ tương phản | 10% → 100% | 34.02601 → 0.16251 | −99.52% | 0.289× | 3 → 0 |
| 46613 | Nhiễu | 100% → 100% | 0.08325 → 0.09252 | +0.00927 px | 1.091× | 0 → 0 |
| 46619 | Sạch | 100% → 100% | 0.02355 → 0.03396 | +0.01041 px | 0.973× | 0 → 0 |
| 46619 | Độ sáng | 22% → 100% | 5.45777 → 0.03401 | −99.38% | 0.340× | 5 → 0 |
| 46619 | Khuếch đại/độ tương phản | 12% → 100% | 26.29471 → 0.11745 | −99.55% | 0.374× | 4 → 0 |
| 46619 | Nhiễu | 100% → 100% | 0.08815 → 0.08860 | +0.00045 px | 1.132× | 0 → 0 |

Các trường hợp chiếu sáng cải thiện trên cả hai seed kiểm thử, độ bao phủ không giảm, lỗi lớn không tăng và thời gian xử lý nằm trong ngân sách. Ứng viên không đạt tiêu chí đã khóa vì sai số ở đối chứng sạch tăng 0.01041 px trên seed 46619, vượt giới hạn 0.01 px. Trạng thái: `DEV_GATE_PASS`; `SYNTHETIC_TEST_FAIL`; không chọn ứng viên nghiên cứu và không thay đổi mặc định. Đây là kết quả LK một bước, không phải bằng chứng M1/M2 trên toàn chuỗi. Kết quả kiểm thử bất biến là `lk-refinement-test-results-20261208.json`; checksum nằm trong `Q5_FROZEN_VERIFICATION_CHECKSUMS.sha256`.
