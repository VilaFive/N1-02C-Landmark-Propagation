# Nghiên cứu chiến lược tham chiếu Q5

## Giao diện và ranh giới hợp đồng

`trackReferencePairForResearch` chỉ dùng ngoại tuyến, nhận ảnh/khung tham chiếu có định danh tường minh và một khung đích ở phía sau. Hàm kiểm tra định danh tham chiếu/ảnh có khớp không, định danh chuỗi, chỉ số khung hình tăng dần, kích thước, ID VF50 và trạng thái điểm. Hàm giữ nguyên chỉ số mốc tham chiếu và khung đích thực. API khung liền kề hiện có của `PairwiseTracker` và `StepTracker` không đổi; theo dõi cặp thông thường vẫn từ chối cặp không liền kề. Điểm bị mất được giữ là null và không thể được thu nhận lại khi tự động đổi tham chiếu. API này chưa được tích hợp vào sản phẩm.

## Thí nghiệm phát triển đã đăng ký trước

Quy trình thử nghiệm: `REFERENCE_STRATEGY_EXPERIMENT_PROTOCOL.json`. Mã nguồn: `b06fbd7d77f376cbefb1a0c70b712ba1c7ff1aba`. Chỉ dùng dữ liệu tổng hợp: hai chuỗi mới, mỗi chuỗi 60 khung hình kích thước 256×192, seed 46401 và 46407, tịnh tiến dần `(1.0, 0.35)` px/khung hình, cấu hình số M2 giống nhau, tắt cache. Chính sách thích ứng chỉ chuyển tham chiếu khi tuổi mốc ≥8 khung hình, độ bao phủ đề xuất hiện tại ≥80% và trung vị sai số FB hữu hạn ≤0.75 px. Chính sách chuyển đổi năm lần mỗi chuỗi; tuổi tham chiếu lớn nhất quan sát được là 19 khung hình.

| Seed | Chiến lược | Độ bao phủ | Sai số pixel trung bình ở điểm được đề xuất | PCK@5 | Lỗi lớn >5 px | Số lần mất lần đầu / lan truyền | Độ bao phủ khung cuối | Sai số khung cuối px | Trung vị / p95 thời gian chạy ms |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 46401 | Liền kề | 98.58% | 0.02888 | 98.58% | 0 | 6 / 36 | 88% | 0.03114 | 306.53 / 543.56 |
| 46401 | Seed cố định | 63.36% | 1.53613 | 61.73% | 48 | 49 / 1,032 | 2% | 51.2943 | 236.78 / 284.79 |
| 46401 | Khung tham chiếu thích ứng | 88.41% | 0.02122 | 88.41% | 0 | 21 / 321 | 58% | 0.02289 | 261.30 / 288.05 |
| 46407 | Liền kề | 96.41% | 0.03470 | 96.41% | 0 | 7 / 99 | 86% | 0.04721 | 295.96 / 548.55 |
| 46407 | Seed cố định | 64.17% | 1.15786 | 62.81% | 40 | 48 / 1,009 | 4% | 53.3125 | 229.06 / 274.96 |
| 46407 | Khung tham chiếu thích ứng | 88.27% | 0.02358 | 88.27% | 0 | 21 / 325 | 58% | 0.02951 | 278.82 / 311.66 |

Tập hỗ trợ chung ở khung cuối giữa phương pháp liền kề và thích ứng gồm 29 ID mỗi seed. Trên tập đó, sai số trung bình cuối đổi từ `0.02842 → 0.02289 px` (−19.5%) và `0.04681 → 0.02951 px` (−36.9%). Tính trên mọi vị trí đủ điều kiện có hỗ trợ chung trong toàn chuỗi, sai số trung bình lần lượt đổi từ `0.02716 → 0.02122 px` và `0.03455 → 0.02358 px`.

Sau khi chọn theo sai số pixel đã khóa, một bản tóm tắt NME phụ được tính bằng khoảng cách hai khóe mắt của seed tổng hợp (10.667 px) làm normalizer. Trên hỗ trợ chung ở khung cuối, NME đổi từ `0.2664% → 0.2146%` và `0.4389% → 0.2767%`; trên hỗ trợ chung theo thời gian, NME đổi từ `0.2546% → 0.1990%` và `0.3240% → 0.2211%`. Các phép tính NME mô tả này không ảnh hưởng việc chọn ứng viên. Phần bổ sung là `reference-strategy-nme-secondary.json`.

## Quyết định và giới hạn

Chính sách thích ứng **không được chọn**: độ bao phủ tổng thể giảm 10.17 và 8.14 điểm phần trăm so với M2 liền kề, vượt ngân sách 1 pp đã định trước. Chính sách giảm sai số trong số đề xuất chung và không có đề xuất sai lớn >5 px trong các bộ ca này, nhưng số lần mất lần đầu/lan truyền cao hơn. Chiến lược seed cố định cho kết quả kém khi tuổi mốc tăng và tạo lỗi lớn. Các kết quả này không ủng hộ việc thay M2 liền kề.

Không chạy seed chưa dùng 46413 vì không ứng viên nào vượt tiêu chí phát triển. Mỗi chính sách chỉ có một chuỗi trên mỗi seed, chỉ có tịnh tiến 2D dần và không có bằng chứng DMD hay khuôn mặt thật. Artifact `reference-strategy-dev-results.json` chứa điểm theo từng khung hình, số lần mất, lần đổi mốc, sai số từng điểm, hash cấu hình hiệu lực `d43ddc96f373216d4b799b3970ff85ced1751c6900c919aeb9f5b471c62327f6` và nguồn gốc mã nguồn (SHA-256 `6b6e4c88564405992c4301d03192e578d2a972c6dfa688ce58f94804207ca411`). Phần NME bổ sung hậu nghiệm có SHA-256 `a7c93d970895f48903eec4e01dee78122725aaa2024626f45c0b52c786b30fbb`. Cả hai đều là dữ liệu tổng hợp và không phải ứng viên sản xuất đã đóng băng.

## Nghiên cứu phát triển Adaptive Reference V2 đã hiệu chỉnh — 2026-12-08

Protocol đã đăng ký trước là `REFERENCE_STRATEGY_V2_PROTOCOL.json` (SHA-256 `450ecd416ef862f124bd5530f0b4be9c7b6ae87e28fbc9a82c44787b7d1f6afb`). Lượt chạy cuối đã khóa dùng mã nguồn `f4654e363dd175964f88b8cb6901f477b4ddfe66`, Node v22.17.1, hai chuỗi phát triển tổng hợp mới, mỗi chuỗi 120 khung hình (seed 46501 và 46507), ảnh 256×192 và cùng cấu hình M2 (`d43ddc96f373216d4b799b3970ff85ced1751c6900c919aeb9f5b471c62327f6`). Bộ ca ảnh áp dụng lịch tăng tốc/đảo chiều đã đăng ký trước; kiểm thử hồi quy xác minh pixel khung 1 khác seed. Các chiến lược là M2 liền kề, tham chiếu seed cố định và V2 thích ứng với tuổi mốc tối đa 8 cùng phương án M2 liền kề cùng bước cho các vị trí điểm đang hoạt động bị mốc loại.

| Seed | Chiến lược | Độ bao phủ | NME trên hỗ trợ chung | PCK@5 | Lỗi lớn >5 px | Mất lần đầu / lan truyền | Lần đổi mốc / tuổi tối đa | Vị trí dùng dự phòng | Trung vị thời gian chạy ms |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 46501 | M2 liền kề | 100.00% | 0.3225% | 100.00% | 0 | 0 / 0 | 0 / 1 | 0 | 221.11 |
| 46501 | Seed cố định | 72.12% | 0.1695% | 72.12% | 0 | 24 / 1,635 | 0 / 119 | 0 | 136.80 |
| 46501 | V2 thích ứng | 100.00% | 0.1789% | 100.00% | 0 | 0 / 0 | 14 / 8 | 6 | 214.64 |
| 46507 | M2 liền kề | 100.00% | 0.2903% | 100.00% | 0 | 0 / 0 | 0 / 1 | 0 | 218.20 |
| 46507 | Seed cố định | 63.71% | 3.9039% | 63.08% | 38 | 33 / 2,126 | 0 / 119 | 0 | 120.23 |
| 46507 | V2 thích ứng | 100.00% | 0.1861% | 100.00% | 0 | 0 / 0 | 14 / 8 | 7 | 218.95 |

5,950 vị trí đủ điều kiện thuộc hỗ trợ chung mỗi seed cho thấy V2 thích ứng giảm NME trên hỗ trợ chung 44.52% và 35.88% so với M2 liền kề. Độ bao phủ và PCK không giảm; lỗi lớn không tăng; tỷ lệ trung vị thời gian chạy là 0.971× và 1.003×. Chiến lược thích ứng đạt tiêu chí phát triển đã đăng ký trước trên cả hai seed. Tham chiếu seed cố định cho thấy rủi ro bị mắc kẹt/giảm độ bao phủ do tham chiếu lỗi thời, đặc biệt trên seed 46507.

Kết quả ngày 2026-12-08 ở trên chỉ là tiêu chí phát triển tổng hợp; tại checkpoint đó, seed kiểm thử 46513 và 46519 vẫn chưa mở. Kết quả không nâng cấp thuật toán để dùng trong sản phẩm, đổi mặc định M1/M2, xác thực khuôn mặt thật hay xác lập độ chính xác trên DMD. Kết quả có checksum là `reference-strategy-v2-dev-results-20261208.json`.

## Xác minh kiểm thử tổng hợp đã khóa — 2026-12-08

Sau khi cả hai seed phát triển V2 vượt tiêu chí đã khóa, seed kiểm thử 46513 và 46519 được chạy một lần bằng `REFERENCE_STRATEGY_V2_PROTOCOL.json` không đổi (SHA-256 `450ecd416ef862f124bd5530f0b4be9c7b6ae87e28fbc9a82c44787b7d1f6afb`), checkpoint chính sách V2 `f4654e363dd175964f88b8cb6901f477b4ddfe66` và hash cấu hình M2 `d43ddc96f373216d4b799b3970ff85ced1751c6900c919aeb9f5b471c62327f6`. Lượt chạy dùng Node v22.17.1 tại HEAD báo cáo `e17972ee4b5c0be169b5f2ac2f9f19a8eeac03ff`, trong đó có thay đổi API nghiên cứu LK bật tùy chọn sau này trong `image.ts`. Lượt chạy dùng đường mặc định M2 không đổi (`photometricMode=none`, `dampingFactor=1`); kết quả ghi HEAD thực thi này và hash cấu hình hiệu lực M2 không đổi. Không điều chỉnh ngưỡng hoặc thiết lập thuật toán.

| Seed kiểm thử | Độ bao phủ / PCK@5 | NME hỗ trợ chung, liền kề → V2 | Thay đổi NME tương đối | Sai số pixel trung bình / trung vị / p95 | Lỗi lớn >5 px | Mất lần đầu / lan truyền | Tuổi mốc tối đa / điểm dự phòng | Trung vị / p95 thời gian chạy ms |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 46513 | 100% / 100% | 0.2840% → 0.1670% | −41.21% | 0.01781 / 0.01515 / 0.04208 px | 0 | 0 / 0 | 8 / 6 | 339.55 / 493.68 |
| 46519 | 100% / 100% | 0.3310% → 0.1818% | −45.07% | 0.01940 / 0.01691 / 0.04405 px | 0 | 0 / 0 | 8 / 6 | 267.80 / 349.51 |

Tiêu chí đóng băng đạt trên cả hai seed kiểm thử: độ bao phủ không giảm, NME trên hỗ trợ chung cải thiện ít nhất 10%, lỗi lớn không tăng và trung vị thời gian chạy không vượt 1.25×. Tại các độ lệch 1/10/30/60/90/119, sai lệch pixel trung bình trên hỗ trợ chung của V2 là 0.0230/0.0175/0.0173/0.0199/0.0201/0.0223 px với seed 46513 và 0.0248/0.0159/0.0197/0.0225/0.0221/0.0227 px với seed 46519. Đây là số liệu tổng hợp, chỉ áp dụng cho nhóm chuyển động tăng tốc/đảo chiều đã đăng ký trước. Trạng thái: `DEV_GATE_PASS`; `SYNTHETIC_TEST_PASS`; chỉ là bằng chứng nghiên cứu. Phê duyệt sản phẩm và đánh giá dữ liệu thật vẫn đang chờ.

Kết quả bất biến là `reference-strategy-v2-test-results-20261208.json`; `Q5_FROZEN_VERIFICATION_CHECKSUMS.sha256` ghi checksum của nó. Kết quả không đổi mặc định M1/M2 và không xác lập độ chính xác trên DMD hoặc khuôn mặt thật.

## Kiểm tra phát triển tổng quát hóa V2 độc lập — 2026-12-09

Vì kiểm thử tổng hợp đã khóa đạt, một protocol riêng được đóng băng trước khi chạy: `REFERENCE_V2_GENERALIZATION_PROTOCOL.json` (SHA-256 `ecc3f604bf70251323a0bc3316562989770256fbd8f670057b9914e56afbff21`). Protocol dùng seed phát triển mới 46701/46707 và seed kiểm thử dành riêng 46713/46719, bốn thử thách (xoay trong mặt phẳng, biến dạng cục bộ, che khuất một phần kéo dài và tham chiếu lệch kết cấu độc lập), 60 khung hình, cùng cấu hình M2 và chính sách ứng viên. Tiêu chí chỉ dành cho phát triển đã thất bại nên các seed kiểm thử dành riêng vẫn chưa mở.

| Thử thách | Seed 46701: chênh lệch độ bao phủ / thay đổi NME / tỷ lệ thời gian chạy | Seed 46707: chênh lệch độ bao phủ / thay đổi NME / tỷ lệ thời gian chạy | Kết quả |
|---|---:|---:|---|
| Xoay | 0.00 pp / −0.91% / 1.040× | 0.00 pp / −2.54% / 0.976× | Mức tăng NME dưới tiêu chí 10% |
| Biến dạng cục bộ | 0.00 pp / −0.13% / 0.977× | 0.00 pp / −0.09% / 1.061× | Mức tăng NME dưới tiêu chí 10% |
| Che khuất kéo dài | +0.60 pp / −0.74% / 1.311× | 0.00 pp / −0.12% / 1.226× | Trượt tiêu chí NME; seed 46701 cũng vượt ngân sách thời gian chạy |
| Tham chiếu lệch kết cấu | 0.00 pp / −0.02% / 1.072× | 0.00 pp / +0.01% / 0.989× | Không tăng NME đáng kể |

Trạng thái: `GENERALIZATION_DEV_GATE_FAIL`; không chạy kiểm thử tổng quát hóa, không tinh chỉnh theo kết quả này và seed 46713/46719 vẫn chưa đụng tới. Artifact phát triển thăm dò là `reference-v2-generalization-dev-results-20261209.json`. Kết quả âm tính này giới hạn bằng chứng V2 ở nhóm tăng tốc/đảo chiều đã đăng ký trước; nó không phủ định hay mở rộng kết quả kiểm thử gốc đã khóa. Chưa phê duyệt ứng viên sản phẩm nào; giá trị mặc định không đổi.
