# Kiểm tra trước P2 DMD

**Mốc kiểm tra:** `PRE_DMD_READY_FOR_LEAD_REVIEW`. Revision dàn dựng cục bộ được ủy quyền đã vượt qua xác thực đầu vào cho cả bốn biến thể trên S01/S02. Đây chỉ là kết quả preflight; không cho phép hoặc khẳng định đã chạy theo dõi P2 trên DMD.

## Danh tính và branch

- Danh tính GitHub đã xác minh bằng `gh api user --jq .login`: `ThanhQuangPK03714`.
- Nền P1: `df4d952a97ef33788d64e31b9a0c726a6c5d33d1`; commit kiểm toán P2: `ea0ef33127cf88415f1c27749e47cf044d6bae15`.
- Branch P2: `tracking/VF-046-p2-ablation`, được tạo từ đúng base đó trong worktree riêng.
- PR #57 được xác nhận OPEN khi bắt đầu kiểm toán. Lần cập nhật trạng thái sau đó không truy cập được GitHub API; nhiệm vụ này không sửa worktree hoặc ref P1.
- Trong lần preflight này không tạo dự đoán P2 DMD, output freeze, lượt tải lên, push, PR hay merge nào.

## Triển khai

Các thay đổi chỉ nằm trong mã theo dõi, bài kiểm thử của nó và tài liệu nghiên cứu theo dõi.

- `pairwise.ts`: thêm tùy chọn runtime độc lập `forwardBackwardEnabled`. Kiểm tra loại bỏ điểm mơ hồ giờ tuân theo tùy chọn, không dựa vào tên method. FB OFF dừng sau khi LK xuôi thành công; FB ON chạy LK ngược và bước kiểm tra nhất quán FB hiện có. Mặc định vẫn được phân giải thành M1 = off/off và M2 = on/on.
- Cấu hình hiệu lực chỉ chứa metadata biến thể P2 tường minh khi có chỉ định tùy chọn P2. Algorithm ID P2 là `lucas-kanade-pyramidal-p2-Axx`; Algorithm ID mặc định M1/M2, hình dạng object cấu hình hiệu lực và hash cấu hình vẫn giữ nguyên như lịch sử.
- Chẩn đoán điểm lấy `backwardAttempted` từ kết quả ngược đã ghi nhận, để biểu diễn các đường đi thực tế theo trạng thái từng điểm: bị bỏ qua, đã thử và thành công, hoặc đã thử nhưng thất bại.
- `run-dmd-offline.mjs`: nhận một biến thể `--ablation A00|A10|A01|A11`, chuyển cả hai cờ vào nền M1, từ chối biến thể không hợp lệ và method trộn lẫn, đồng thời ghi dự đoán/chẩn đoán/metadata cấu hình theo biến thể vào một freeze bất biến mới.
- Thêm `run-p2-effective-config.mjs`, bài kiểm tra tổng hợp về tính độc lập/hash cấu hình, phạm vi tích hợp bộ chạy ngoại tuyến và ghi chú cách dùng trong `README.md`.
- Thêm `analyze-p2-freezes.mjs` để xác thực ma trận freeze đầy đủ và tạo báo cáo về số lần lặp, độ trễ, từng giai đoạn, độ bao phủ/mất điểm, khả năng tồn tại landmark, chênh lệch điểm theo cặp, hiệu ứng nhân tố, nguồn gốc và checksum. Công cụ từ chối đường dẫn gold/đánh giá, đường dẫn đầu ra trong repository và ghi đè.

## Ma trận biến thể và cấu hình hiệu lực

| Biến thể | Bật kiểm tra xuôi–ngược | Loại bỏ điểm mơ hồ | Algorithm ID | SHA-256 cấu hình |
|---|---:|---:|---|---|
| A00 | tắt | tắt | `lucas-kanade-pyramidal-p2-A00` | `c144aeeb534fdfd24a0831c94bf7368aa175a52a50300c87884adb65ef50f723` |
| A10 | bật | tắt | `lucas-kanade-pyramidal-p2-A10` | `4e167cf56852d687e1ca2222a210053ffd73898a3de1cdb8b508c4cc1a1a5a32` |
| A01 | tắt | bật | `lucas-kanade-pyramidal-p2-A01` | `7ae84529b6e70f90dbd4b33676bed58ecd17b6ac99242335d884d3ca65fb93a8` |
| A11 | bật | bật | `lucas-kanade-pyramidal-p2-A11` | `c5560370ad11f43ff4965b517aac4959a46092404faca9a0999a84ad385a4c21` |

Cả bốn biến thể được tạo bởi bộ theo dõi đã build. Cấu hình LK số học chuẩn hóa và các tùy chọn không thuộc factorial đều giống nhau: cửa sổ 21, max level 3, tối đa 30 vòng lặp, epsilon 0.01, eigenvalue tối thiểu `1e-5`, ngưỡng FB 2 px, bật coarse search với bán kính 4 và biên tối thiểu `1e-5`, bật pyramid fallback, bật khởi tạo ngược, tắt chuẩn hóa coarse-patch và tắt tái sử dụng pyramid. Chỉ hai cờ được yêu cầu cùng danh tính biến thể/algorithm/config suy ra là khác nhau. `node research/tracking/run-p2-effective-config.mjs` tạo lại và kiểm tra ma trận, tính duy nhất và nền dùng chung.

So sánh P0 dùng freeze M1 P0 r2 được phép trong `04_tracking` cục bộ: cấu hình số học hiệu lực của nó khớp từng biến thể P2 và hash cấu hình M1 của nó khớp hash M1 mặc định hiện tại (`4f45bf54…`). Hash biến thể P2 khác do bao gồm danh tính thử nghiệm và các cờ. Hash M2 mặc định vẫn là `d43ddc96…`. Không tinh chỉnh tham số LK, ngưỡng, coarse-search, fallback, khởi tạo ngược, chuẩn hóa hoặc thiết lập tái sử dụng nào.

## Bằng chứng thực thi và hồi quy

- Lượt chạy bảng kiểm tổng hợp kích hoạt từng ô factorial trên method M1. A00 và A10 tiếp tục qua trường hợp mơ hồ; A01 và A11 loại bỏ kết quả ghép mơ hồ. A00 ghi nhận không thử hướng ngược; A10 ghi nhận kết quả hướng ngược thực tế. A11 trên phép tịnh tiến tổng hợp không mơ hồ cũng ghi nhận kết quả hướng ngược. Điều này xác nhận không cờ nào phụ thuộc tên M1/M2.
- Bốn hash biến thể là duy nhất và xác định khi dựng lại; cấu hình LK số học chuẩn hóa và các ablation không thuộc factorial giống nhau ở cả bốn biến thể.
- Algorithm ID mặc định M1/M2 và cách tuần tự hóa hash cấu hình cũ chính xác được kiểm tra so với cấu trúc cấu hình hiệu lực trước đó.
- Freeze A10 tổng hợp ngoại tuyến ghi nhận `P2_A10`, hai cờ, algorithm/config P2 và chẩn đoán theo từng điểm. Chẩn đoán cho thấy `backwardAttempted` chính xác khi trạng thái hướng ngược khác null. CLI từ chối biến thể không hợp lệ và tham số method xung đột.
- Freeze ngoại tuyến ghi nhận repeat ID, thứ tự chạy, chẩn đoán/trạng thái cache, bản phát hành OS, model/số lượng CPU, bộ nhớ, Node/platform/architecture, ngân sách/yield của scheduler và chính sách không warm-up không được ghi nhận. Lệnh P2 yêu cầu repeat ID, thứ tự chạy và diagnostics.
- Bài kiểm tra tổng hợp của analyzer kiểm tra đủ tám ô sequence/variant, giữ mọi cặp qua các repeat nếu fixture không xác định, tính sáu so sánh theo cặp cho mỗi chuỗi, đồng thời từ chối checksum bị sửa và đường dẫn gold/đánh giá.
- Tiêu chí độ bền giữ nguyên các kiểm tra hiện có về ít kết cấu, biên ảnh, ngăn NaN/Infinity, lan truyền mất/null, hủy, lineage và hành vi contract dùng chung; không thêm khôi phục, làm mượt hoặc nội suy.
- Xác thực tập trung được chạy lại trong lần kiểm toán này: `node --test packages/qc-core/tests/tracking/tracker.test.mjs` đạt 38/38; `node --test research/tracking/run-dmd-offline.test.mjs` đạt 31/31; `node --test research/tracking/analyze-p2-freezes.test.mjs` đạt 2/2; `node research/tracking/run-p2-effective-config.mjs` thành công và tái tạo ma trận cấu hình mặc định/cũ cùng bốn biến thể. Kiểm tra tính độc lập tổng hợp nằm trong suite tracking của `qc-core`, kiểm thử tích hợp offline-runner nằm trong `research/tracking/run-dmd-offline.test.mjs`, còn các kiểm tra analyzer nằm trong `research/tracking/analyze-p2-freezes.test.mjs`; cả ba suite đã được chạy riêng trên thực tế. Kết quả `npm test` tổng hợp cũ không được dùng thay cho các suite tập trung này.

## Kiểm tra nguồn gốc P0/P1 và seed

Các kiểm tra chỉ đọc khu vực `04_tracking` được cấp quyền và metadata freeze/đầu ra liệt kê trong checksum; không mở thư mục hoặc nhãn gold/đánh giá. Thư mục cấp cao `04_tracking` là gói ban đầu, trong khi provenance P0 r2 và P1 chỉ revision dàn dựng `VF046-M0-M2-20261205-r2` là batch đầu vào.

- Provenance của bộ chạy/freeze lịch sử truy ra root batch P0/P1 về revision dàn dựng, không phải gói cấp cao: freeze P0 r2 nằm trong thư mục revision S01/S02 tương ứng và hash đầu vào đã ghi khớp các tệp dàn dựng; provenance P1 ghi rõ `VF046-M0-M2-20261205-r2`, trỏ tới manifest checksum của revision đó và không báo lỗi manifest.
- Manifest checksum đầu vào dàn dựng: đã xác minh 246/246 mục theo bytes. Checksum freeze P0 r2: xác minh 16/16 mục trên S01/S02. Checksum repeat thô P1: xác minh 168/168 mục trên 12 freeze. Tất cả freeze P1 dùng cùng revision dàn dựng và provenance seed đã review. Revision seed nhất quán trong từng chuỗi; mapping và provenance bộ chạy nhất quán giữa các lần lặp. Hash/revision seed riêng tư được cố ý lược khỏi Git.
- Dự đoán P0 r2 được so sánh byte với P1 cache-off/cache-on r1 cho S01/S02 M0/M1/M2: khớp 12/12. Bytes dự đoán P1 cũng được so qua các repeat cache-off/cache-on cho S01/S02 M1/M2: mỗi nhóm chuỗi/method có một hash byte duy nhất. Đây chỉ là kiểm tra toàn vẹn/tương đương; P1 không được chạy lại.
- Preflight P2 trước đây nhắm vào root gói cấp cao `04_tracking`. README của gói mô tả gói ban đầu và ghi rằng chưa có seed đã review; bộ chạy dừng ngay với lỗi `Batch README does not identify VF50-BP1`. Lỗi này tái hiện trên root cấp cao. Đây là chọn nhầm root: P0 r2/P1 đã dùng revision dàn dựng đầy đủ. Không sửa README, mapping, seed hoặc ảnh của gói.
- Revision dàn dựng P0/P1 giữ `README.vi.md`, `mapping.csv`, `taxonomy_vf50.json`, `annotation_status.csv`, `checksums.sha256`, `seed_provenance.json`, cả hai seed đã review và 240 khung hình đầu vào đã mapping. README xác định VF50-BP1; metadata freeze và các hàng seed ghi nhận trạng thái đã review cùng revision khớp nhau. Hai tệp seed giữ nguyên độ dài bytes/hash đã xác nhận trước đây; revision/metadata review của chúng khớp provenance freeze P0 r2. Không thay đổi bytes seed hay trạng thái gán nhãn.
- Rà soát ACL của root tracking riêng tư, revision dàn dựng, thư mục đầu vào và thư mục seed đã review cho thấy chỉ chủ sở hữu cục bộ, SYSTEM và Administrators; không có quyền truy cập rộng của người dùng/nhóm. Mapping có 240 hàng theo thứ tự (120 mỗi chuỗi): S01 khung hình gốc 3900–4019 và S02 690–809, còn 119 khung hình đích mỗi chuỗi sau seed. Xác thực bộ chạy đã kiểm taxonomy BP1 với bảy skeleton và 50 ID ngữ nghĩa chuẩn, danh tính mapping-ảnh, hash 120 khung hình của từng chuỗi được chọn cùng metadata seed/checksum.
- Chạy lại lượt dry-run thất bại trước đó với root ban đầu và tái hiện lỗi danh tính README. Sau đó chạy dry-run theo mã nguồn trên revision dàn dựng cho S01/S02 × A00/A10/A01/A11: cả tám lệnh trả về `validated-dry-run`, 120 khung hình và khoảng khung hình gốc mong đợi. Nhánh dry-run của bộ chạy trả về ngay sau `validateBatch`; không vào thực thi tracker, không tạo diagnostics hoặc ghi prediction freeze. Preflight dùng revision dàn dựng thật và không thay đổi dữ liệu đầu vào.
- Cấu hình hiệu lực và tính công bằng: bốn hash biến thể ở ma trận trên là khác nhau. Cấu hình LK số học hiệu lực và mọi tùy chọn không thuộc factorial đều giống M1 P0 (cửa sổ 21, level 3, 30 vòng lặp, epsilon 0.01, eigenvalue tối thiểu `1e-5`, ngưỡng FB 2 px, bán kính coarse search 4/biên tối thiểu `1e-5`, bật pyramid fallback, bật khởi tạo ngược, tắt chuẩn hóa patch, tắt tái sử dụng pyramid). Chỉ hai cờ thử nghiệm cùng danh tính biến thể/algorithm/config suy ra là khác nhau. Hash cấu hình cũ của P0 M1 được giữ nguyên; mặc định M1/M2 không thay đổi.

## Giao thức DMD và kế hoạch freeze

Lead có thể xem xét preflight này và quyết định riêng việc cho phép chạy P2 đầy đủ cùng số repeat. Nếu được cho phép, dùng đích đầu ra mới cho từng chuỗi × biến thể × repeat với `--diagnostics`; tuyệt đối không dùng lại hoặc ghi đè đầu ra P0/P1/P2. Dùng chính xác A00/A10/A01/A11 trên cả S01 và S02. Giữ đầu ra trong cây riêng tư mới `04_tracking/output/P2_ABLATION_<revision>/`. Bảo toàn dàn dựng/xuất bản nguyên tử, provenance nguồn/runtime, cấu hình/hash hiệu lực, biến thể, provenance seed/mapping, dự đoán, lineage, chẩn đoán từng điểm, thời gian từng giai đoạn và checksum. Bộ chạy vẫn chỉ đọc chuỗi được chọn, không đọc gold.

Giữ tái sử dụng pyramid ở OFF cho mọi biến thể, trừ khi Lead yêu cầu bật cache cho tất cả. Chạy từng tiến trình một. Dùng thứ tự chu kỳ cân bằng và ghi `--run-order` cho mỗi chuỗi/repeat: S01 r1 `A00,A10,A11,A01`; S01 r2 `A10,A11,A01,A00`; S01 r3 `A11,A01,A00,A10`; S02 r1 `A11,A01,A00,A10`; S02 r2 `A01,A00,A10,A11`; S02 r3 `A00,A10,A11,A01`. Mỗi lần chạy bắt đầu trong tiến trình Node mới; không có warm-up không được ghi nhận. Giữ bằng chứng độ trễ bước đầu và scheduler wait/yield. Báo cáo percentile từng giai đoạn bằng nearest rank `ceil(p × n) − 1`; scheduler wait đã tính trong thời gian wall/stage, không được cộng lần nữa.

Khi bàn giao cho evaluator, chỉ định file của repeat `r1` làm file chuẩn nếu dự đoán byte giống nhau qua mọi repeat của chuỗi và biến thể đó. Nếu có bất kỳ repeat nào khác nhau, giữ toàn bộ repeat, báo sai khác và không chọn repeat có hiệu năng tốt nhất. Tổng hợp theo chuỗi và biến thể; ghi rõ đơn vị độ dịch chuyển, mất/độ bao phủ và thời gian xử lý; báo cáo giai đoạn mất đầu tiên, mất tích lũy open-loop, chênh lệch từng điểm theo cặp và tương phản factorial. Không suy luận ý nghĩa thống kê hoặc khả năng khái quát hóa từ hai chuỗi trong một phiên dev.

Ví dụ dạng lệnh sau khi được duyệt (dùng đường dẫn đầu ra mới, riêng cho từng ô):

```powershell
node research/tracking/run-dmd-offline.mjs --batch-root <04_tracking> --sequence S01 --ablation A00 --repeat-id r1 --run-order 1 --diagnostics --out <04_tracking/output/P2_ABLATION_<revision>/raw/S01/A00/r1>
```

Lặp lại cho mọi ô chuỗi/biến thể/repeat đã được duyệt. Không có batch P2 DMD đầy đủ nào chạy trong mốc kiểm tra này.

## Các điểm còn chờ xem xét

- Lead cần xem xét/chấp nhận kết quả pre-DMD này; nếu tiếp tục thì xác nhận riêng số repeat và revision đầu ra trước khi chạy batch P2 DMD.
- Bằng chứng tổng hợp xác lập tính độc lập của đường mã và diagnostics thực thi; không cho biết gì về độ chính xác DMD hoặc NME so sánh.
- Dừng cuối cùng: `PRE_DMD_READY_FOR_LEAD_REVIEW`. Chưa có dự đoán, chỉ số, thời gian xử lý hoặc khẳng định độ chính xác P2 DMD.
