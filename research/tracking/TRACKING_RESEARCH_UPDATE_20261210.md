# Cập nhật nghiên cứu theo dõi — 10/12/2026

## Cập nhật R02 — 09/12/2026

Lượt R02 đã hoàn tất theo phê duyệt Lead; preflight, freeze và kiểm tra toàn vẹn được xác minh từ artifact private. Bảng số liệu theo sequence/method, runtime, hash và prediction giữ trong vùng bàn giao private do quyền công bố aggregate R02 chưa được xác nhận. S05 được báo cáo evaluation-only, no-tune và riêng theo split đã khóa; tập đánh giá khóa không dùng để tune. Chưa tính NME/PCK/gold coverage; evaluator độc lập và nghiệm thu Lead đang chờ. ZIP đã upload và tải lại xác minh từ folder Drive được chỉ định. Cấu hình mặc định M1/M2 không đổi.



## Checkpoint trước lần chạy R02 — 09/12/2026 (lịch sử)

PR #69 đã merge. Sau `git fetch origin`, `origin/main` ở `a5d4b3c`, branch `tracking/VF-046-optical-flow` ở `4a2d749` và `origin/extension-build` ở `7c5900d`; đây là các mốc tại thời điểm kiểm tra, không phải baseline được phê duyệt cho R02. Chưa có phiên trình duyệt đăng nhập khả dụng để xác minh file con trong Drive, vì vậy quyền Drive là `DRIVE_ACCESS_UNVERIFIED`. Chưa nhận ZIP/checksum chính thức hoặc ba approved-config; Q6.1/Q6.5 vẫn `BLOCKED_DATA_HANDOFF`. Không chạy preflight, prediction freeze hay đánh giá R02.

Các nghiên cứu Conditional Photometric V2, Forward–Backward Refinement, Adaptive Reference V3 và Coarse-search Scratch Reuse đều không vượt toàn bộ gate. Chi tiết và giới hạn được cập nhật trong các báo cáo theo từng nghiên cứu và tài liệu hướng dẫn; không thay đổi mặc định M1/M2, không mở held-out và không suy ra kết quả trên dữ liệu thật.

## 1. Bài toán tracking

Với một seed VF50-BP1 đã được duyệt và các khung hình nguồn liền kề, M0–M2 tạo ra các đề xuất tọa độ. Đề xuất không phải là nhãn đã được duyệt. Điểm bị mất vẫn là null; bộ theo dõi không suy đoán visibility hoặc tạo seed mới của con người.

## 2. Đường cơ sở M0/M1/M2

- **M0 — Đường cơ sở tĩnh:** sao chép tọa độ seed. Phương pháp giữ lại các đề xuất nhưng không theo chuyển động.
- **M1 — Luồng quang học:** Lucas–Kanade dạng kim tự tháp, có tìm kiếm patch thô và phương án dự phòng.
- **M2 — Luồng quang học đã xác thực:** M1 kết hợp loại đề xuất theo kiểm tra xuôi–ngược và độ mơ hồ.

Các giá trị mặc định, định danh M1/M2 và hash cũ không thay đổi. Tái sử dụng kim tự tháp vẫn là tùy chọn bật riêng.

## 3. P0/P1/P2 và giới hạn dữ liệu thực

Biên bản bàn giao tracking ghi nhận kết quả gold P0 r02 tám khung hình đã được Lead chấp thuận: 399 điểm đủ điều kiện, 389 điểm hỗ trợ chung, NME trên hỗ trợ chung của M0 là 21.3719%, của M1/M2 là 4.2261%, độ bao phủ M1/M2 là 97.4937%. Đây là kết quả phát triển trên hai chuỗi từ một phiên, không phải ước lượng tổng quát hóa hay kết quả về thời gian gán nhãn. Bằng chứng cache P1 và factorial P2 vẫn được đóng băng riêng; sprint này không chạy lại DMD P0/P1/P2 và không đọc gold. Việc chạy tracking R02 hiện vẫn ở trạng thái `BLOCKED_DATA_HANDOFF`.

## 4. Vì sao P3 không vượt đường cơ sở

Ma trận lịch sử đã hiệu chỉnh có 17 thí nghiệm một yếu tố / 318 lượt chạy phương pháp và không chọn ứng viên nào. Cửa sổ 31 tăng độ bao phủ 4.00 điểm phần trăm nhưng mức tăng NME trên hỗ trợ chung chỉ là 0.42%, với thời gian xử lý trung vị bằng 2.14× đường cơ sở và p95 khoảng 2×. Cửa sổ 15 làm NME trên hỗ trợ chung xấu đi 18.67%. Bán kính 2 làm thay đổi thời gian xử lý nhưng không đổi chất lượng; bán kính 6 tốn thêm thời gian mà không tăng chất lượng. Chuẩn hóa patch không ảnh hưởng chất lượng nhưng tốn kém hơn. Tắt phương án dự phòng làm giảm độ bao phủ/PCK. Các thay đổi ngưỡng FB không phân biệt được kết quả trên tập đã kiểm thử. Hạ trị riêng tối thiểu chỉ tăng độ bao phủ 0.33 điểm phần trăm mà NME không đổi.

Không có sẵn tọa độ lịch sử theo từng điểm nên không thể áp dụng hồi cứu tiêu chí tính đúng của đề xuất trong bộ chọn đã hiệu chỉnh. Không kết quả nào trong 17 kết quả được phân loại lại là đạt. Xem `P3_ROOT_CAUSE_AND_NEXT_HYPOTHESES.md`.

## 5–8. Hướng nghiên cứu, giả thuyết và triển khai

| Hướng nghiên cứu | Triển khai/bằng chứng | Kết quả và trạng thái |
|---|---|---|
| Tìm kiếm thô / tiên nghiệm chuyển động | Tìm kiếm thô hiện có được bật tùy chọn trong mã tracking và cung cấp giá trị khởi tạo. Đã bổ sung tiên nghiệm chuyển động bền vững tùy chọn: lịch sử tối đa năm độ dịch chuyển từng điểm được chấp nhận, lọc theo trung vị/MAD, dùng để dịch tâm vùng tìm kiếm. | Hai seed phát triển tổng hợp mới, mỗi seed 20 khung hình: độ bao phủ, sai số và PCK giống M1; không khôi phục điểm mất. Thời gian xử lý dao động. Không chọn ứng viên; seed held-out chưa mở. |
| Tham chiếu thích ứng V1 (lịch sử) | Bổ sung API nghiên cứu riêng từ tham chiếu đến đích, với định danh khung hình không liền kề được ghi nhận chính xác; hợp đồng cặp/bước thông thường vẫn yêu cầu khung liền kề. So sánh M2 liền kề, seed cố định và khung tham chiếu thích ứng. | Trên hai chuỗi tổng hợp 60 khung hình, V1 thích ứng giảm sai số cuối trên hỗ trợ chung 19.5–36.9%, nhưng độ bao phủ giảm 8.1–10.2 điểm phần trăm và số điểm mất tăng. V1 không đạt tiêu chí; seed 46413 chưa mở. Đây không phải kết quả V2 đã hiệu chỉnh. |
| Tối ưu số học | Các kiểm thử một yếu tố hiện có thay đổi cửa sổ, kim tự tháp, số vòng lặp, epsilon và ngưỡng trị riêng. | Không yếu tố nào đã thử đạt toàn bộ tiêu chí. Không tuyên bố thay bộ giải. |
| Chuẩn hóa patch | Công tắc chuẩn hóa patch thô hiện có và phép so sánh lịch sử. | Không đo được mức tăng NME; độ bao phủ giảm nhẹ và thời gian xử lý tăng trên tập đã kiểm thử. |
| Tinh chỉnh xuôi–ngược | Triển khai M2 hiện có và khuôn khổ factorial P2 lịch sử. | Chưa chứng minh được mức tăng độc lập mới nhờ ngưỡng trên tập P3. Giữ cơ chế loại an toàn và giá trị mặc định M2. |

Mã nguồn triển khai tiên nghiệm chuyển động: `96be1b2ee6d868967c09522f342be29acb46b1e2`. Định danh thuật toán/cấu hình riêng biệt; giá trị mặc định không đổi. Protocol và kết quả tổng hợp tổng hợp thô: `MOTION_PRIOR_EXPERIMENT_PROTOCOL.json` và `motion-prior-dev-results.json`.

## 9–12. Giao thức thí nghiệm, kết quả và đánh đổi

Protocol mới cho tiên nghiệm chuyển động đã được đăng ký trước. Protocol dùng các seed 46201 và 46207, mỗi seed 20 khung hình, ảnh 256×192, tịnh tiến tăng dần 1.4/0.6 px, cùng đường cơ sở/cấu hình và không bật cache. Mỗi phương pháp có 950 vị trí đủ điều kiện trên mỗi seed. Cả hai biến thể đều đạt độ bao phủ và PCK@5 100%, không có sai số lớn, không có mất điểm ban đầu hoặc kéo dài. Sai số trung bình trên hỗ trợ chung lần lượt là 0.02842 px và 0.03176 px, giống hệt giữa M1 và phương pháp tiên nghiệm trên từng seed. Thời gian xử lý trung vị lần lượt là 213.38 so với 244.66 ms trên seed 46201 và 231.61 so với 178.15 ms trên seed 46207. Do chất lượng và số điểm mất không cải thiện, còn thời gian xử lý thiếu nhất quán, ứng viên không đạt tiêu chí. Seed kiểm thử tổng hợp chưa đụng tới 46213 không được mở.

Đường cơ sở cặp tổng hợp held-out lịch sử có độ bao phủ M0/M1/M2 lần lượt là 100.0/71.05/65.14%, NME vi mô 18.42/1.46/0.43% và PCK@5 66.57/70.29/65.14%. Sai số thấp hơn của M2 trên các đề xuất còn lại đi kèm độ bao phủ thấp hơn ở ca khó; không thể xem độ bao phủ và sai số có điều kiện tách rời nhau.

## 13–15. Sai lệch, phân tích lỗi và bộ chạy

Trên chuỗi tổng hợp 120 khung hình riêng chỉ chạy đường cơ sở, độ bao phủ M1/M2 lần lượt là 82.02/82.00%, NME vi mô là 0.8219% cho mỗi phương pháp và NME ở khung cuối là 1.9796%. Sai số trung bình cuối chuỗi của M0 là 23.831 px. Đây là dấu hiệu sai lệch trên một mô phỏng chuyển động tăng dần tổng hợp, không phản ánh hành vi trên DMD.

Phép so sánh seed cố định/thích ứng V1 trong lịch sử dùng seed 46401/46407 và lịch tịnh tiến 60 khung hình. V1 giảm sai số trung bình cuối trên hỗ trợ chung 19.5% và 36.9%, nhưng độ bao phủ giảm từ 98.58/96.41% xuống 88.41/88.27%, vì vậy không đạt tiêu chí. Lượt phát triển V2 đã hiệu chỉnh và kiểm thử riêng đã khóa được ghi trong `REFERENCE_STRATEGY_REPORT.md` bên dưới; không gộp kết quả thất bại của V1 với kết quả kiểm thử V2.

Phép tính phụ theo normalizer (không dùng để chọn ứng viên) cho NME cuối trên hỗ trợ chung là `0.2664% → 0.2146%` và `0.4389% → 0.2767%` khi so phương pháp liền kề với thích ứng; NME theo thời gian trên hỗ trợ chung lần lượt là `0.2546% → 0.1990%` và `0.3240% → 0.2211%`. Phép tính hậu nghiệm dùng normalizer khóe mắt của seed tổng hợp và được lưu trong `reference-strategy-nme-secondary.json`.

Phân tích lỗi P3 tách kết quả quan sát được từ bộ giải/tìm kiếm/loại đề xuất khỏi nguyên nhân thị giác. Không suy ra nhòe hoặc che khuất chỉ từ mã lý do số học. Đo đạc Q7 xác định tìm kiếm thô là một giai đoạn lớn đã được đo; với M1 có kết cấu trung bình, giai đoạn này mất khoảng 86–89 ms trong tổng 198–274 ms của bộ theo dõi. Một số giai đoạn nội bộ chưa được đo riêng. Đo mức tăng bộ nhớ qua nhiều chuỗi vẫn còn chờ thực hiện.

Bộ chạy ngoại tuyến cũ vẫn tương thích với cấu trúc S01/S02 đã xác thực. Bước tiền kiểm manifest riêng chấp nhận ánh xạ liền kề tổng hợp tùy ý (bao gồm ca kiểm thử S03 tổng hợp), nhưng chưa triển khai thực thi tổng quát và phát hành nguyên tử. R02 vẫn bị chặn do thiếu gói được cấp phép có mapping, hash, ACL/license, seed đã duyệt và cấu hình đã khóa. Không chạy bộ chạy trên DMD trong lượt này.

Nghiên cứu Q7 giới hạn ban đầu chạy một lượt làm nóng và bốn chuỗi tổng hợp 12 khung hình trong một tiến trình Node. Lượt tiếp nối đã đăng ký trước chạy một lượt làm nóng 120 khung hình, sau đó đo bốn chuỗi 120 khung hình (476 bước theo dõi) trong một tiến trình Node v22.17.1. Thời gian mỗi chuỗi là 21.67–21.96 s; sau khi giải phóng tài nguyên và chạy GC tường minh, RSS là 74.36–78.50 MiB, heap đã dùng 5.77–5.94 MiB, bộ nhớ ngoài 4.00–8.40 MiB và array buffer 1.26–5.50 MiB. RSS và heap không tăng đơn điệu trong cả bốn mẫu đo. Kết quả tổng hợp trên một máy/tiến trình này không chứng nhận có hay không có rò rỉ bộ nhớ. Lịch sử 12 khung hình vẫn ở `q7-memory-growth-results.json`; protocol lượt chạy dài và mẫu theo khung hình nằm trong `P3_Q7_MEMORY_LONG_PROTOCOL.json` và `q7-memory-long-growth-results.json`.

## 16–18. Giới hạn, mức độ sẵn sàng và việc tiếp theo

- Kết quả tổng hợp không phải đánh giá DMD, hiệu suất người gán nhãn hay độ trễ sản phẩm.
- Tại mốc 08/12, ma trận ghi nhận 30 yêu cầu `DONE`, 8 `DONE_WITH_LIMITS`, 1 `COMPLETE_NO_CANDIDATE` và 2 `BLOCKED_DATA_HANDOFF`. Việc thực thi manifest Q6 đã hoàn tất trên fixture tổng hợp; độ bao phủ tiêm lỗi Q6.3 sau đó được mở rộng như ghi bên dưới. PR #67 đã được merge và tip audit chính xác được lưu bằng thẻ lưu trữ cùng gói riêng đã xác minh. Lượt chạy bộ nhớ tổng hợp dài đã thu hẹp khoảng trống đo nhiều chuỗi với các giới hạn đã nêu. Đo chi tiết các giai đoạn nội bộ và thực thi R02 vẫn chưa hoàn tất.
- Chưa chọn ứng viên nào. M1/M2 vẫn là đường cơ sở so sánh. Không mở seed 46213 cho đến khi ứng viên được đóng băng theo một quyết định mới.
- Công việc độc lập tiếp theo: triển khai và kiểm thử thực thi tổng quát theo manifest mà không thay đổi S01/S02; lặp lại lấy mẫu bộ nhớ trên các lượt chạy/host khác; cân nhắc chính sách tham chiếu thích ứng mới chỉ khi có thể giữ độ bao phủ; bổ sung đo đạc chi tiết các giai đoạn nội bộ nếu còn thời gian.
- Các tiêu chí chất lượng bắt buộc cho phiên bản cuối gồm build, kiểm thử tracking, kiểm thử runner nghiên cứu, kiểm thử Python, scope/layout, kiểm tra diff và CI trên đầu PR mới.

## Cập nhật mốc kiểm tra — 08/12/2026: thực thi manifest Q6

Thông tin trước đó rằng thực thi tổng quát chưa được triển khai đã hết hiệu lực. `run-manifest-tracking.mjs` đã chạy tracking M0/M1/M2 thực tế từ manifest tổng hợp và phát hành nguyên tử 15 bản đóng băng có checksum cho S01–S05 (mỗi chuỗi 120 khung hình). Mỗi phương pháp tạo 29,750 vị trí danh nghĩa trên năm chuỗi. Đầu ra mất điểm vẫn là null/unknown. Báo cáo nghiệm thu và artifact đóng băng trên máy cục bộ nằm tại `%TEMP%\vf046-q6-acceptance-20261208-head0b4cd20`; SHA-256 báo cáo là `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B`.

Điều này chỉ xác nhận bộ chạy thực thi trên dữ liệu tổng hợp và tính toàn vẹn đầu ra. Tính tương đương chính xác đầu ra M1/M2 cũng được xác minh bằng cùng PNG S01 tổng hợp và seed qua đường chạy cũ lẫn đường manifest. Không có gói R02 hoặc lượt chạy dữ liệu thực; Q6.1/Q6.5 vẫn bị chặn do thiếu bàn giao được cấp phép. Thời gian từng giai đoạn nội bộ Q7 vẫn chưa được đo; không bắt đầu nghiên cứu độ chính xác mới trước khi đóng tiêu chí nghiệm thu runner.

## Tóm tắt cho mentor

P3 không tìm được phương pháp thắng cuộc vì mức tăng độ bao phủ khiêm tốn không đạt tiêu chí độ chính xác/thời gian xử lý, còn các thay đổi đơn yếu tố khác trung tính hoặc gây hại. Chúng tôi giữ đường cơ sở M1/M2 và triển khai một thí nghiệm tiên nghiệm chuyển động độc lập; phương pháp khớp chất lượng đường cơ sở trên hai chuỗi tổng hợp dễ nên không được chọn. Đã có phân tích lỗi và thời gian xử lý cụ thể; sẽ không tuyên bố cải thiện trên dữ liệu thực cho đến khi có bàn giao seed đã duyệt/người đánh giá được cấp phép và quy trình xác thực có kiểm soát.

## Tiếp nối mốc kiểm tra — 08/12/2026

Bằng chứng đường lỗi Q6.3 của bộ chạy manifest hiện bao gồm sửa đổi mã nguồn, runtime, khung hình đầu vào, seed, manifest và cấu hình đã duyệt sau tiền kiểm; lỗi ghi vùng dàn dựng được tiêm; hủy ngay trước khi phát hành; đầu ra được tạo sau tiền kiểm; và các lượt gọi đồng thời. Kiểm thử mới từ chối lượt chạy không hợp lệ, xóa vùng dàn dựng/khóa do runner sở hữu và giữ nguyên đầu ra của tiến trình khác. Kiểm thử lỗi tập trung đạt 10/10; bộ kiểm thử nghiên cứu tracking đạt 73/73 và `npm test` đạt 377/377. Giới hạn còn lại được nêu rõ: khóa hệ thống tệp chỉ điều phối các lượt gọi cùng tuân thủ, không thể ngăn mọi tranh chấp từ tiến trình bỏ qua khóa.

SHA-256 báo cáo nghiệm thu `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B` và toàn bộ 60 mục checksum của bản đóng băng đã được xác minh; bản sao riêng cục bộ hiện nằm dưới `.local/backups/` bị Git bỏ qua. Mốc mã nguồn của bản sao là `0b4cd2052a75207377585d3afe89d39d62c4b59d`, khác với HEAD báo cáo tại thời điểm đó. Không mở DMD, gold hoặc seed held-out; checkpoint này không chọn ứng viên thuật toán mới hay đưa ra tuyên bố độ chính xác mới.

Đo thời gian chi tiết Q7 chạy từ mã nguồn `c4b6d1ff9ae7035fe52ade86a28a45e094e7e6f8`: ba ca tổng hợp × M1/M2, mỗi chế độ được đo chín lần sau khởi động. Cả sáu cặp đều có dự đoán khớp chính xác. Chi phí đo quan sát được dao động −4.60% đến +6.69%, không có xu hướng nhất quán trên máy dùng chung. Tỷ lệ thời gian quy cho các giai đoạn dao động 63–90%; phần còn lại chưa xác định. Thời gian nội suy song tuyến tính là ước lượng từ mẫu có giới hạn; lần đo đầu không giới hạn đã bị loại bỏ. Chọn tham chiếu/chuẩn hóa đầu ra không có trong đường xử lý theo cặp này, nên thời gian của chúng vẫn chưa được đo cho chiến lược tham chiếu ngoại tuyến.

## Kiểm thử tổng hợp đã khóa và kiểm tra tổng quát hóa Adaptive Reference V2

Nghiên cứu tăng tốc/đảo chiều 120 khung hình đã đăng ký trước trên seed 46501/46507 đạt tiêu chí phát triển. Kiểm thử đã khóa, chỉ chạy một lần trên seed dành riêng 46513/46519 cũng đạt: độ bao phủ/PCK giữ ở 100%, sai số lớn và mất điểm ban đầu/kéo dài đều bằng không, NME trên hỗ trợ chung giảm 41.21%/45.07%, tỷ lệ thời gian xử lý trung vị là 1.019×/0.848×. Trạng thái là `DEV_GATE_PASS` và `SYNTHETIC_TEST_PASS`; kết quả chỉ hỗ trợ xem đây là ứng viên nghiên cứu ngoại tuyến cho nhóm chuyển động tổng hợp đã khóa. Đây không phải phê duyệt sản phẩm hay bằng chứng DMD; giá trị mặc định M1/M2 vẫn giữ nguyên.

Sau kết quả đạt trên, một protocol riêng kiểm tra xoay, biến dạng cục bộ, che khuất kéo dài và sai khác kết cấu tham chiếu bằng seed phát triển mới 46701/46707. Cả tám cặp phát triển đều không đạt mức cải thiện NME trên hỗ trợ chung tối thiểu ≥10%; ca che khuất cũng vượt ngân sách tỷ lệ thời gian xử lý trung vị một lần. Vì vậy, protocol giữ nguyên các seed dành riêng 46713/46719, không mở. Trạng thái: `GENERALIZATION_DEV_GATE_FAIL`; kết quả kiểm thử V2 ban đầu vẫn có giá trị trong nhóm chuyển động đã định trước, còn độ bền vững rộng hơn chưa được xác lập. Xem `REFERENCE_STRATEGY_REPORT.md` và `reference-v2-generalization-dev-results-20261209.json`.

## Cập nhật tinh chỉnh LK và chuẩn hóa quang trắc

Đã bổ sung bù gain/bias affine cục bộ tùy chọn và giảm chấn cập nhật LK có giới hạn 0.75 để nghiên cứu ngoại tuyến. Kiểm thử đã khóa trên seed 46613/46619 cải thiện cả hai ca chiếu sáng, nhưng không đạt tiêu chí không đổi vì sai số đối chứng ảnh sạch tăng 0.01041 px trên seed 46619 (ngân sách 0.01 px). Trạng thái: `DEV_GATE_PASS`; `SYNTHETIC_TEST_FAIL`; không đổi ứng viên hay giá trị mặc định. Đây vẫn là bằng chứng LK một bước, không phải bằng chứng M1/M2 cấp chuỗi. Xem `LK_REFINEMENT_REPORT.md` và `Q5_FROZEN_VERIFICATION_CHECKSUMS.sha256`.
