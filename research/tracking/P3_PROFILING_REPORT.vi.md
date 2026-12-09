# Q7 P3: kết quả đo hiệu năng và kiểm tra tải

## Protocol và đầu ra

Loại bằng chứng: **synthetic-dev-only**. Protocol đã khóa chạy 6 ca × 2 phương pháp, với 2 lượt làm nóng và 6 lần đo cho mỗi cặp, 50 landmark và tắt cache. Các ca gồm chuyển động có kết cấu 256×192, kích thước lẻ 257×193, khung hình 512×384, ít kết cấu, mẫu bàn cờ lặp và chuyển động gần biên. Mã nguồn là `96fd1a63ce87334c96dea450cb0c13056a0cb110`; Node v22.17.1 chạy trên Windows x64, Intel Core i5-12500H, 16 CPU logic. SHA-256 protocol: `4c4591a935ae411083b50e52d41d63ffc2b47df4ac0e5dd43a35a723ccfd22b1`.

Artifact được đo gồm `stage_latency.csv`, `stress_test_results.csv`, `resource_usage.csv` và `pareto_frontier.csv`. `P3_Q7_PROFILE_CHECKSUMS.sha256` đóng dấu các tệp này. Cả 72 lượt đo đều tạo dự đoán xác định và giữ nguyên cả hai bộ đệm đầu vào. Thời lượng các giai đoạn khớp với thời gian thực của bộ theo dõi ở mọi hàng. Với cấu hình một bước này, bộ lập lịch không được cấp chính sách chờ/nhường CPU giả lập; thời gian thực đo được bao gồm lời gọi thông thường tới bộ theo dõi. Hai lượt đo Node lịch sử trong thư mục tạm riêng không được dùng làm bằng chứng P3.

## Kết quả kiểm tra tải

| Ca | Kích thước | Độ bao phủ M1 | Độ bao phủ M2 | Trung vị / p95 M1 ms | Trung vị / p95 M2 ms | Nhận xét |
|---|---:|---:|---:|---:|---:|---|
| Kết cấu trung bình | 256×192 | 84% | 84% | 227.01 / 274.32 | 203.71 / 237.23 | Sai số/độ bao phủ bằng nhau ở mẫu này |
| Kích thước lẻ | 257×193 | 84% | 84% | 246.93 / 263.28 | 232.40 / 271.98 | Không lỗi bộ đệm hay tính xác định |
| Khung hình lớn | 512×384 | 56% | 56% | 196.05 / 263.87 | 181.16 / 225.42 | Độ bao phủ giảm với phép biến đổi này |
| Ít kết cấu | 160×120 | 0% | 0% | 1367.28 / 1451.33 | 1279.21 / 1563.05 | Mọi điểm đều bị loại; NME là N/A |
| Mẫu lặp | 256×192 | 48% | 0% | 4425.15 / 4587.16 | 4283.10 / 4394.99 | M2 loại mọi điểm; cả hai đường chạy đều tốn kém |
| Chuyển động gần biên | 256×192 | 84% | 84% | 193.35 / 243.97 | 208.53 / 240.86 | Sai số/độ bao phủ bằng nhau ở mẫu này |

P95 dùng nearest rank, tức giá trị lớn nhất trong sáu lần đo. Thời gian dao động giữa các lượt trên máy dùng chung này; các số liệu chỉ áp dụng cho những ca tổng hợp nêu trên, không được xem là độ trễ trên trình duyệt hoặc DMD. CSV Pareto có các cờ riêng cho NME/thời gian chạy và độ bao phủ/thời gian chạy. NME null không có hỗ trợ bị loại khỏi biên NME thay vì tính là zero.

## Giới hạn đo giai đoạn và tài nguyên

Bộ ghi giai đoạn bật tùy chọn hiện có tách riêng việc xác thực đầu vào, chuyển RGBA sang grayscale, tạo pyramid Gaussian, tìm kiếm thô, LK xuôi, LK ngược, kiểm tra nhất quán xuôi–ngược và xác thực đầu ra. `stage_latency.csv` ghi các bộ đếm hiện có cùng phần thời gian chưa phân bổ sau khi đối chiếu. Công cụ hiện tại **không** đo riêng tính gradient, nội suy song tuyến tính, cấp phát vùng ảnh, chuẩn hóa đầu ra như một thao tác riêng hoặc chọn tham chiếu. Công cụ cũng không lấy mẫu CPU tiến trình hay mức đỉnh bộ nhớ; `resource_usage.csv` ghi mức sử dụng CPU trước/sau và số đo RSS/heap/bộ đệm mảng cho mỗi lượt lặp. Đây không phải kiểm tra tăng trưởng bộ nhớ qua nhiều chuỗi.

Phương pháp nền độc lập Q4 dài 120 khung hình nằm trong `P3_HELDOUT120_REPORT.md`; thời gian mỗi bước và mẫu tài nguyên một lượt không xác lập độ ổn định bộ nhớ dài hạn. Các kiểm tra hồi quy theo dõi hiện có bao gồm hủy tác vụ, giá trị/định danh không hợp lệ, đầu vào kích thước lẻ và sát biên, ít kết cấu, mẫu lặp, tính xác định và tính toàn vẹn bộ đệm. Lưới kiểm tra tải Q7 vẫn chỉ là cấu hình đo phát triển một bước nhỏ, không phải chứng nhận kiểm tra tải toàn diện.

## Theo dõi bộ nhớ trên chuỗi dài

Lượt chạy riêng đã đăng ký trước `Q7-MEMORY-SYNTH-LONG-02` dùng một chuỗi làm nóng 120 khung hình và bốn chuỗi đo 120 khung hình (476 bước theo dõi được đo) trong một tiến trình Node v22.17.1 trên Windows x64. Lượt chạy dùng M1, tắt tái sử dụng pyramid, khung hình tổng hợp 128×96, gọi GC tường minh một lần trước baseline, sau làm nóng và sau mỗi chuỗi đo, không ép GC mỗi khung hình. Thời gian chạy bốn chuỗi là 21.67–21.96 s. RSS sau giải phóng/GC là 74.36–78.50 MiB; heap đã dùng là 5.77–5.94 MiB; bộ nhớ ngoài là 4.00–8.40 MiB; bộ đệm mảng là 1.26–5.50 MiB. RSS và heap không tăng đơn điệu qua cả bốn mẫu; lượng bộ nhớ ngoài và bộ đệm mảng giữ lại thay đổi giữa các chuỗi. Quan sát tổng hợp trên một tiến trình này không chứng nhận không có rò rỉ, cũng không dự đoán hành vi trên DMD/trình duyệt.

Mẫu đầy đủ theo từng khung hình nằm trong `q7-memory-long-growth-results.json` (SHA-256 `26ac4fef1d02221eb96d29b1949e329796e7399ba1968aeab2a804dd5041a8ea`); protocol đăng ký trước là `P3_Q7_MEMORY_LONG_PROTOCOL.json` (SHA-256 `55ec06f18280543ee947e38adb0fb425f413b010290822e0fdde24552db59881`). `P3_Q7_MEMORY_LONG_CHECKSUMS.sha256` ghi cả hai hash. Lượt chạy dùng HEAD mã nguồn `ea5aa7c1a90cc72d993dee897d9bf43396b5ffb1` và SHA-256 bộ chạy `5db8377dfadad467d8bab9ace6cafd87c005989365022503de657a5b9f5f1aab`.

## Diễn giải Pareto và công việc tiếp theo

Không chọn ứng viên mới. Ở một số ca, M1 và M2 có điểm số/độ bao phủ giống nhau nên chênh lệch thời gian nhỏ không xác lập ưu thế thuật toán. Các ca ít kết cấu và mẫu lặp cho thấy sự đánh đổi giữa lỗi và chất lượng; chúng không biện minh cho việc tắt kiểm tra an toàn. Tái sử dụng pyramid tiếp tục là tùy chọn.

Các giới hạn Q7 còn lại gồm đo đạc từng giai đoạn cho phần bên trong chưa được đo, lặp lại phép đo bộ nhớ trên nhiều tiến trình/máy chủ và đo riêng chi phí chiến lược tham chiếu. Không truy cập dữ liệu DMD, dự đoán hoặc gold để thực hiện các phép đo này.

## Cập nhật checkpoint — 08/12/2026

Q6 hiện có CLI chạy manifest và nghiệm thu đóng băng tổng hợp trên năm chuỗi, cùng độ bao phủ kiểm tra lỗi chèn sau preflight; điều này không bổ sung phép đo giai đoạn Q7. LK ngược, xác thực xuôi–ngược và xác thực đầu ra vốn đã được bộ ghi giai đoạn đo riêng; tính gradient, nội suy song tuyến tính, cấp phát vùng ảnh, chuẩn hóa đầu ra như một giai đoạn riêng và chọn tham chiếu vẫn chưa có số đo riêng. Artifact bộ nhớ chuỗi dài nêu trên không đổi và không chạy lại. Không suy đoán chi phí giai đoạn còn thiếu từ phần thời gian chưa phân bổ.

### Nghiên cứu đo thời gian chi tiết theo giai đoạn

Protocol `Q7_DETAILED_STAGE_PROTOCOL.json` đã đăng ký trước chạy từ mã nguồn `c4b6d1ff9ae7035fe52ade86a28a45e094e7e6f8` trên Node v22.17.1. Protocol so sánh bật/tắt đo thời gian theo giai đoạn ở ba ca tổng hợp và M1/M2, với hai lượt làm nóng và chín lần đo cho mỗi chế độ. Cả sáu cặp ca/phương pháp đều có hash dự đoán khớp chính xác.

| Ca tổng hợp | Phương pháp | Trung vị khi tắt (ms) | Trung vị khi bật (ms) | Chi phí trung vị quan sát được | Phần thời gian gán cho giai đoạn / bộ theo dõi |
|---|---|---:|---:|---:|---:|
| Kết cấu trung bình | M1 | 208.69 | 199.10 | −4.60% | 63.4% |
| Kết cấu trung bình | M2 | 264.87 | 282.60 | +6.69% | 65.3% |
| Ít kết cấu | M1 | 1487.53 | 1488.38 | +0.06% | 64.0% |
| Ít kết cấu | M2 | 1490.91 | 1532.95 | +2.82% | 63.9% |
| Mẫu lặp | M1 | 4550.85 | 4612.16 | +1.35% | 89.8% |
| Mẫu lặp | M2 | 4639.43 | 4546.36 | −2.01% | 88.8% |

Giá trị chi phí âm phản ánh dao động thời gian trên máy dùng chung. Các phép đo không cho thấy một chiều chi phí nhất quán; trung vị quan sát được nằm trong khoảng −4.60% đến +6.69%. Phần còn lại 10–37% được cố ý để chưa phân bổ. Ở ca kết cấu trung bình, ước lượng song tuyến tính lấy mẫu trung vị của M1/M2 là 21.83/49.15 ms; các giai đoạn gradient riêng tương ứng là 0.38/0.43 ms và phép tính phần dư là 6.70/13.42 ms. Ước lượng song tuyến tính lấy mẫu mỗi lời gọi thứ 32 và bị giới hạn bởi vùng bao quanh để tránh tính trùng do lượng tử hóa bộ đếm thời gian. Đây là giá trị xấp xỉ, không phải chi phí chính xác độc lập của thao tác cơ bản.

JSON kết quả: `q7-detailed-stage-results-20261208.json`; SHA-256 `84D378FC806691AA21C2E84F2904BAE7A26DA796EDB8100B4ECF321FBA79F041`. Cấu hình đo thăm dò đầu tiên phát hiện tính đếm trùng và đã bị loại; chỉ lượt chạy đã hiệu chỉnh, có giới hạn mới được đưa vào. Pairwise StepTracker không có thao tác chọn tham chiếu hoặc chuẩn hóa đầu ra nên các giai đoạn đó không áp dụng ở đây. Chi phí chiến lược tham chiếu chưa được đo. Không thay đổi mặc định và không đánh giá hay chọn ứng viên độ chính xác nào.
