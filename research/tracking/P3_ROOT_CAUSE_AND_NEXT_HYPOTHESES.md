# Kiểm toán nguyên nhân gốc và các giả thuyết tiếp theo của P3

Bản sửa đổi: 2026-12-08. Bằng chứng chỉ gồm hiện vật tổng hợp được theo dõi trong kho mã và báo cáo phát triển P0; không đọc gold DMD hoặc dự đoán riêng tư.

## Phát hiện

P3 không tạo ra ứng viên nào vượt qua các tiêu chí chọn đã đăng ký trước. 17 quyết định từng yếu tố trong lịch sử gồm 318 lượt chạy phương pháp; bộ chọn đã hiệu chỉnh xác định zero ứng viên đủ điều kiện. Các bảng lịch sử đã lưu thiếu tọa độ dự đoán theo từng điểm nên không thể hồi cứu dựng lại tiêu chí mới về tính đúng/nằm ngoài biên. Kiểm toán này không đổi nhãn kết quả cũ thành đạt.

Bằng chứng hiện có chủ yếu chỉ ra **sự đánh đổi giữa tìm kiếm/khởi tạo và loại bỏ**, cùng chi phí thời gian đáng kể của tìm kiếm thô. Bằng chứng chưa cô lập được một nguyên nhân gốc duy nhất. Các giải thích khác dưới đây vẫn là giả thuyết, trừ khi ghi rõ đã được đo.

## Bằng chứng lịch sử

| Quan sát | Bằng chứng | Diễn giải |
|---|---|---|
| Cửa sổ 15 | Mức tăng NME tương đối trên hỗ trợ chung `-18.67%`; độ bao phủ `-0.67 pp`; PCK giảm; trung vị thời gian chạy cải thiện | Nhanh hơn nhưng độ chính xác và độ bao phủ kém hơn. Không đủ điều kiện. |
| Cửa sổ 31 | Độ bao phủ `+4.00 pp`; mức tăng NME trên hỗ trợ chung `0.42%`; trung vị thời gian chạy `259.84 → 557.29 ms`; p95 `6.35 → 12.95 s` | Mức tăng độ bao phủ không đạt tiêu chí độ chính xác và vượt ngân sách thời gian chạy. |
| Mức pyramid 2 | Mức tăng NME trên hỗ trợ chung `0.013%`; độ bao phủ không đổi; trung vị thời gian chạy `267.35 → 218.68 ms` | Thời gian chạy cải thiện nhưng độ chính xác không đổi đáng kể; ứng viên trượt tiêu chí. |
| Bán kính tìm kiếm thô 2 | NME, độ bao phủ và PCK không đổi; trung vị thời gian chạy `254.31 → 214.47 ms` | Chỉ giảm bán kính tìm kiếm không cải thiện chất lượng. |
| Bán kính tìm kiếm thô 6 | Chất lượng không đổi; trung vị thời gian chạy `241.70 → 356.98 ms` | Tìm kiếm rộng hơn làm tăng chi phí mà không tăng chất lượng. |
| Chuẩn hóa vùng ảnh tìm kiếm thô | Thay đổi NME trên hỗ trợ chung không đáng kể (mức tăng `-0.000013%`); độ bao phủ `-0.22 pp`; thời gian chạy tăng | Chưa chứng minh được lợi ích trên tập đã kiểm tra. |
| Tắt phương án dự phòng | Độ bao phủ và PCK đều giảm `1 pp` | Phương án dự phòng góp phần tăng độ bao phủ trên tập phát triển đó. |
| Ngưỡng FB 1.5/2.5 | Không ghi nhận thay đổi chất lượng | Tập này không phân biệt được hai ngưỡng. Điều đó không chứng minh ngưỡng nói chung không quan trọng. |
| Trị riêng tối thiểu `5e-6` | Độ bao phủ tăng `0.33 pp`, NME không đổi | Độ bao phủ thay đổi nhẹ nhưng không có bằng chứng về độ chính xác. |

Phương pháp nền từng cặp tổng hợp P3 cũng cho thấy giới hạn phạm vi tìm kiếm khi chuyển động lớn: chẩn đoán `(24,12)` được ghi nhận mà không khởi tạo thô chỉ đạt độ bao phủ M1 `42%` và M2 `24%`, trong khi đường chạy có khởi tạo thô đã hiệu chỉnh xử lý được bộ ca đó; một số cặp ghép sai vẫn vượt qua kiểm tra nhất quán xuôi–ngược. Đây là bằng chứng trên một bộ ca tổng hợp cụ thể, không phải kết quả tổng quát về độ chính xác của optical flow.

Báo cáo từng cặp trên tập tổng hợp giữ riêng ghi độ bao phủ M1/M2 là `71.05%/65.14%`, so với độ bao phủ đề xuất `100%` của M0; các điểm M2 đề xuất có sai số pixel thấp hơn nhưng độ bao phủ ca khó thấp hơn. Trong lịch tổng hợp 120 khung hình riêng, độ bao phủ M1/M2 khoảng `82%`, NME khung hình cuối của M1/M2 đạt `1.9796%`, còn sai số trung bình cuối của M0 đạt `23.831 px`. Các protocol khác nhau này cho thấy có sự đánh đổi giữa độ bao phủ và sai lệch, nhưng không thể gộp thành một chỉ số.

## Đánh giá từng nguyên nhân

### A. Khởi tạo tìm kiếm

**Bằng chứng:** Chẩn đoán chuyển động lớn tổng hợp cho thấy LK khởi tạo gần vị trí không dịch chuyển có thể mất dấu hoặc hội tụ tới một điểm ghép cục bộ sai. Ghép thô xử lý được phép tịnh tiến lớn đã kiểm tra, trong khi chỉ đổi bán kính lịch sử không cải thiện chỉ số ứng viên. Vẫn có thể chấp nhận điểm ghép thô sai nếu vết xuôi và ngược cùng khép lại ở một đặc trưng sai.

**Giả thuyết:** Tiên nghiệm chuyển động từ các độ dời điểm đặc trưng gần đây đã được chấp nhận có thể đặt tâm tìm kiếm thô gần vùng đúng và giảm khối lượng tìm kiếm. Tiên nghiệm này cũng có thể củng cố vết sai hoặc trở nên lỗi thời sau khi tăng tốc. So sánh chuỗi motion-prior V1 đã đăng ký trước trên seed 46201/46207 khớp chính xác chất lượng M1 và cho thời gian chạy không nhất quán nên không được chọn. Kết quả không xác lập lợi ích khi tăng tốc hoặc đảo chiều.

### B. Điều kiện số của LK

**Bằng chứng:** Các ca thử tổng hợp ít kết cấu và mẫu lặp có lỗi bị loại/độ bao phủ. Hạ eigenvalue tối thiểu chỉ tăng độ bao phủ `+0.33 pp` mà NME không đổi trong một so sánh lịch sử. Không tham số số học nào trong ma trận 17 lượt vượt qua mọi tiêu chí.

**Giả thuyết:** Bộ giải có điều kiện tốt hơn hoặc bước cập nhật giảm chấn theo từng điểm có thể cải thiện một số vùng ảnh. Kết quả hiện có không cho thấy điều kiện của bộ giải là nguyên nhân chính; mã lý do lỗi cũng không xác định được nhòe hay che khuất.

### C. Tham chiếu bị cũ

**Bằng chứng:** Chuỗi tổng hợp tham chiếu liền kề 120 khung hình mất khoảng 18% vị trí đủ điều kiện và NME khung hình cuối của M1/M2 đạt `1.98%`. Nghiên cứu V1 60 khung hình trước đó và nghiên cứu V2 120 khung hình có tăng tốc/đảo chiều sau này đều được ghi trong `REFERENCE_STRATEGY_REPORT.md`. V1 giảm sai số ở các điểm còn theo dõi nhưng trượt tiêu chí độ bao phủ; V2 vượt tiêu chí phát triển tổng hợp đã đăng ký trước trên hai seed phát triển mới, trong khi seed kiểm thử dành riêng vẫn chưa mở.

**Giả thuyết:** V2 thích ứng cho thấy giới hạn 8 khung hình và phương án dự phòng M2 liên tiếp cùng bước có thể giảm sai lệch tổng hợp mà không mất độ bao phủ trên hai bộ ca phát triển. Khả năng tổng quát hóa chưa được kiểm tra; thí nghiệm chỉ chạy ngoại tuyến và không thay đổi hợp đồng sản phẩm cho khung liền kề.

### D. Sai khác chiếu sáng

**Bằng chứng:** Đã đo ghép thô chuẩn hóa vùng ảnh; NME thay đổi không đáng kể, độ bao phủ giảm nhẹ và thời gian chạy tăng trên tập đã kiểm tra. Bảng 17 quyết định không có kết quả phân tầng riêng cho chiếu sáng.

**Giả thuyết:** Thay đổi quang trắc có thể làm hại phép ghép SSD thô ở một số chuỗi. Kết quả chuẩn hóa hiện có chưa đủ để kết luận chiếu sáng là nguyên nhân lớn hoặc việc chuẩn hóa không bao giờ hữu ích.

### E. Chính sách loại bỏ

**Bằng chứng:** Tắt phương án dự phòng pyramid làm giảm độ bao phủ/PCK. M2 thận trọng hơn M1 trên các ca khó tổng hợp và mất nhiều điểm hơn trong lịch 120 khung hình; loại bỏ theo độ mơ hồ/FB có thể ngăn một số đề xuất sai lớn nhưng không đảm bảo đúng về ngữ nghĩa.

**Giả thuyết:** Chính sách loại bỏ được hiệu chỉnh theo từng ca có thể giữ lại các điểm an toàn. Hạ ngưỡng có nguy cơ gây lỗi lớn; không hiện vật lịch sử nào có tọa độ từng điểm cần thiết để hiệu chỉnh hồi cứu.

### F. Chi phí thời gian chạy

**Bằng chứng:** Trong cấu hình đo Q7 sáu ca, tìm kiếm thô là một giai đoạn có chi phí lớn đã được đo. Với sáu mẫu M1 có kết cấu trung bình, mỗi lần gọi mất khoảng `86–89 ms`, trong khi tổng thời gian bộ theo dõi khoảng `198–274 ms`. Các ca mẫu lặp mất vài giây và vẫn tốn kém. Bộ đo chưa tính riêng thời gian gradient, nội suy, cấp phát, chuẩn hóa đầu ra hoặc toàn bộ phần bên trong FB.

**Giả thuyết:** Đặt tâm tìm kiếm tốt hơn, giảm cấp phát hoặc tái sử dụng có thể giảm thời gian chạy. Tái sử dụng pyramid vẫn là tùy chọn; độ dao động thời gian trước đây và việc chưa tính đủ các giai đoạn không đủ cơ sở để đổi mặc định.

## Quy trình theo dõi tiếp và giới hạn

`motion-prior-v1` có định danh StepTracker riêng và chỉ bật khi chọn. Nó ước lượng trung vị bền vững theo từng thành phần từ tối đa năm độ dời gần nhất đã chấp nhận của điểm ngữ nghĩa đó, loại ngoại lệ bán kính lớn bằng ngưỡng median/MAD và chỉ dịch chuyển tâm tìm kiếm thô. Nó không khôi phục điểm đã mất, đổi trạng thái hiển thị hay sửa hợp đồng PairwiseTracker. Cấu hình hiệu lực và hash mặc định của M1/M2 không đổi.

Trước khi chọn, so sánh motion-prior-v1 với phương pháp nền M1/M2 giống hệt trên các seed phát triển tổng hợp mới, dùng cùng khung hình, lịch chạy, lượt làm nóng và cách chấm. Báo cáo tính đúng của đề xuất, độ bao phủ đủ điều kiện, NME trên hỗ trợ chung, PCK không điều kiện, lỗi lớn, mất điểm lần đầu/lan truyền, sai lệch theo khung hình và p50/p95 thời gian chạy. Đóng băng phần triển khai và ứng viên trước khi mở bất kỳ tập kiểm thử tổng hợp chưa dùng nào. Không chọn dựa trên seed giữ riêng `91003`, `91009`, `91019` hoặc lịch `92003`.

## Kết quả phát triển motion-prior

`Q3-MOTION-PRIOR-DEV-01` đã đăng ký trước được chạy một lần cho mỗi seed tổng hợp mới trong hai seed (46201 và 46207), 20 khung hình mỗi seed, 950 vị trí khung hình/ID đủ điều kiện cho mỗi phương pháp và cấu hình M1 giống nhau, ngoại trừ việc bật tiên nghiệm. Commit mã nguồn: `96be1b2ee6d868967c09522f342be29acb46b1e2`.

| Seed | Phương pháp | Độ bao phủ | Trung bình trên hỗ trợ chung px | PCK@5 | Lỗi lớn >5 px | Mất lần đầu/lan truyền | Trung vị / p95 ms |
|---:|---|---:|---:|---:|---:|---:|---:|
| 46201 | M1 | 100% (950/950) | 0.02842 | 100% | 0 | 0 / 0 | 213.38 / 367.35 |
| 46201 | Tiên nghiệm chuyển động | 100% (950/950) | 0.02842 | 100% | 0 | 0 / 0 | 244.66 / 306.43 |
| 46207 | M1 | 100% (950/950) | 0.03176 | 100% | 0 | 0 / 0 | 231.61 / 301.46 |
| 46207 | Tiên nghiệm chuyển động | 100% (950/950) | 0.03176 | 100% | 0 | 0 / 0 | 178.15 / 201.58 |

Tập hỗ trợ ghép cặp có 950/950 vị trí trên mỗi seed và sai số trung bình ghép cặp giống hệt nhau. Trung vị thời gian chạy cao hơn 14.7% trên seed 46201 và thấp hơn 23.1% trên seed 46207; với một chuỗi mỗi seed và không có cải thiện độ chính xác/số điểm mất, kết quả này không xác lập lợi ích về thời gian chạy. Quy tắc ứng viên đã định trước không đạt nên không chọn ứng viên nào. Seed kiểm thử tổng hợp chưa dùng 46213 không được chạy. Hiện vật kết quả tổng hợp có SHA-256 `8b4194fa05191ab3a76e30d33ac234d736ea2b5eb3ab23494c28191e128e8e81`; hiện vật ghi hash cấu hình và sai số tổng hợp theo điểm. Quy trình thử nghiệm: `MOTION_PRIOR_EXPERIMENT_PROTOCOL.json`.

Kiểm thử đơn vị của nguyên mẫu và lượt chạy phát triển giới hạn này chỉ xác lập hành vi tâm tìm kiếm và tính tương đương với phương pháp nền. Chúng không xác lập mức tăng độ chính xác, giảm sai lệch, khả năng tổng quát hóa hay hiệu năng trên DMD. Việc chạy R02 trên dữ liệu thật vẫn `BLOCKED_DATA_HANDOFF`.

## Kết quả tham chiếu cố định/thích ứng Q5

Thí nghiệm tham chiếu ngoại tuyến chạy hai chuỗi tịnh tiến tổng hợp mới, mỗi chuỗi 60 khung hình, với seed 46401 và 46407. Phương pháp nền M2 liên tiếp có độ bao phủ 98.58%/96.41%; tham chiếu cố định theo seed có độ bao phủ 63.36%/64.17%, 40/48 lỗi lớn và sai số trung bình khung hình cuối 51.29/53.31 px. Chính sách khung tham chiếu thích ứng chuyển đổi năm lần mỗi chuỗi và giảm sai số cuối trên hỗ trợ chung 19.5%/36.9%, nhưng độ bao phủ giảm còn 88.41%/88.27%, còn số lần mất lần đầu/lan truyền tăng từ 6/36 và 7/99 lên 21/321 và 21/325. Chính sách trượt giới hạn độ bao phủ đã định trước nên không chọn ứng viên. Seed 46413 vẫn chưa mở. Báo cáo theo từng khung hình đầy đủ và nguồn gốc cấu hình/mã nguồn nằm trong `reference-strategy-dev-results.json`; quy trình thử nghiệm: `REFERENCE_STRATEGY_EXPERIMENT_PROTOCOL.json`; diễn giải chi tiết: `REFERENCE_STRATEGY_REPORT.md`.

## Mẫu bộ nhớ nhiều chuỗi Q7

`Q7-MEMORY-SYNTH-01` đã đăng ký trước được chạy với một lượt làm nóng, sau đó bốn chuỗi M1 tổng hợp 12 khung hình, kích thước 128×96, trong một tiến trình Node `v22.17.1`, tắt cache. Mỗi chuỗi đo có 11 bước theo dõi. Có thể gọi GC tường minh. Commit mã nguồn: `2c17da48ec169cc5922286aa29204d79d982690a`.

Sau khi giải phóng từng chuỗi và yêu cầu GC, RSS dao động từ 49.10 đến 50.17 MB, heap đã dùng từ 5.85 đến 5.92 MB, bộ nhớ ngoài từ 4.32 đến 4.40 MB và bộ đệm mảng từ 1.34 đến 1.75 MB. Thời gian chạy mỗi chuỗi từ 2.09 đến 2.27 giây. RSS đỉnh được lấy mẫu là 50.43 MB. Heap sau GC gần như ổn định qua bốn chuỗi đo; RSS và lượng bộ đệm mảng giữ lại dao động nhưng không tăng đơn điệu. Mẫu nhỏ này không xác lập rằng không có rò rỉ; việc giữ bộ nhớ của bộ cấp phát và môi trường chạy cùng các bộ đệm ngoài vẫn là giới hạn. Mẫu đầy đủ theo từng khung hình và nguồn gốc cấu hình/mã nguồn nằm trong `q7-memory-growth-results.json` (SHA-256 `0c3b4aaa6df7e4292b1f8e875c4a14da0b4c124685037c5ddde6788123a26339`); quy trình thử nghiệm: `P3_Q7_MEMORY_PROTOCOL.json`.

## Cập nhật tham chiếu thích ứng V2

Nghiên cứu `Q5-REFERENCE-DEV-02` đã đăng ký trước hiệu chỉnh bộ ca tạo khung hình để pixel ảnh tuân theo cùng lịch tăng tốc/đảo chiều với dữ liệu chuẩn được chấm. Một kiểm thử hồi quy xác minh pixel giữa các khung hình không giống nhau. Trên seed 46501/46507, V2 giới hạn tuổi tham chiếu và có phương án dự phòng cùng bước đạt độ bao phủ/PCK 100% như M2 liên tiếp, không tạo lỗi lớn trên 5 px và cải thiện NME trên hỗ trợ chung 44.52%/35.88%; tỷ lệ trung vị thời gian chạy là 0.971×/1.003×. Kết quả này chỉ đạt tiêu chí phát triển. Seed kiểm thử 46513/46519 vẫn chưa mở; kết quả tổng hợp này không dẫn đến lựa chọn sản phẩm hay thay đổi mặc định. Bằng chứng đầy đủ có mã kiểm tra nằm trong `reference-strategy-v2-dev-results-20261208.json`.

## Theo dõi tinh chỉnh LK

Nghiên cứu có kiểm soát `Q5-LK-REFINEMENT-DEV-01` bổ sung tùy chọn chuẩn hóa vùng ảnh theo gain/bias affine ngoại tuyến và giảm chấn cập nhật có giới hạn. Trên hai seed phát triển, bù affine đạt các tiêu chí đã khóa cho chiếu sáng và ca sạch/nhiễu: độ bao phủ dưới chiếu sáng tăng từ mức nền 4–28% lên 100%, sai số trung bình giảm 96.8–99.6%, mức tăng sai số ở ca sạch/nhiễu dưới 0.01 px và tỷ lệ thời gian chạy ở ca sạch/nhiễu là 1.04–1.23×. Giảm chấn chỉ làm thay đổi nhẹ sai số ở ca sạch/nhiễu và không khôi phục độ bao phủ khi chiếu sáng thay đổi. Đây là bằng chứng phát triển tổng hợp một bước; seed kiểm thử vẫn chưa mở và mặc định không đổi.
