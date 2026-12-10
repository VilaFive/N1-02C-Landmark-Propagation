# Tái sử dụng vùng nhớ tạm của tìm kiếm thô — kết quả phát triển

**Trạng thái:** `DEV_GATE_FAIL`; không chọn ứng viên nào; tính năng tái sử dụng vùng nhớ tạm tiếp tục tắt theo mặc định.

## Thí nghiệm đã đóng băng

Quy trình thử nghiệm: `QALT_COARSE_SCRATCH_PROTOCOL.json`, SHA-256 `723cd09f75e742c3ee3fae523bf3c7413817fe161f78a069b218b7e85846688e`.

Mã nguồn: `b0dc7852ef4c63422d861395793a6c960e6c0ee1`; Node `v22.17.1`; M1 và M2; ba ca tổng hợp đã đăng ký; hai lượt làm nóng và chín phép đo ghép cặp cho mỗi chế độ. Ứng viên tái sử dụng các mảng kiểu cho vùng ảnh nguồn và điểm ứng viên trong một lượt chạy bộ theo dõi. Tái sử dụng pyramid vẫn tắt. Không dùng DMD, gold hay dữ liệu thật.

Phép đo ghép cặp thô: `qalt-coarse-scratch-dev-results-20261209.json`, SHA-256 `3a368f3b6e5ab62569d8db71aa94e20ea67195e9ebb89eb8a7315d3ac388c6d1`.

Lần khởi chạy đầu tiên của bộ chạy không tạo được cặp lời gọi nào vì bộ chạy chờ các trường số lần lặp vốn chỉ được mô tả bằng văn bản. Hiện vật rỗng đó đã bị loại. Trước lượt chạy hoàn chỉnh, quy trình thử nghiệm được làm rõ theo đúng hai lượt làm nóng và chín cặp đo đã đăng ký trước.

## Kết quả

Hash dự đoán và chẩn đoán khớp chính xác ở cả sáu cặp phương pháp/ca thử. Không ca nào đạt tiêu chí cải thiện 5% về trung vị thời gian chạy: M1 cải thiện 3.8% ở kết cấu trung bình, 3.6% ở kết cấu thấp và 4.2% ở mẫu lặp; M2 cải thiện lần lượt 2.0% và 1.0% ở hai ca đầu nhưng giảm 2.4% ở mẫu lặp. Độ trễ p95 trong ca có kết cấu trung bình tăng 10.5% với M1 và 22.8% với M2, vượt giới hạn suy giảm hiệu năng cho phép là 5%. Cả hai phương pháp đều trượt tiêu chí. Số đo bộ đệm mảng có trong hiện vật thô và là ảnh chụp ở cấp tiến trình, không phải số lần cấp phát riêng lẻ.

Không tinh chỉnh hoặc chạy lại trên các seed này. Tùy chọn nghiên cứu có định danh thuật toán/cấu hình riêng và vượt qua kiểm tra tương đương cùng hủy tác vụ, nhưng lợi ích đo được không đạt các tiêu chí chọn đã khóa. Không thay đổi giá trị mặc định.

## Tái lập

```powershell
npm run build
node --test research/tracking/coarse-scratch.test.mjs
node research/tracking/run-coarse-scratch-benchmark.mjs <private-output-directory>
```
