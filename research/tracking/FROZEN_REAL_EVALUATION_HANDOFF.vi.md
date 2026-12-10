> Bản dịch tiếng Việt đầy đủ của tài liệu gốc FROZEN_REAL_EVALUATION_HANDOFF.md.

# Bàn giao đánh giá M0/M1/M2 đã đóng băng cho S01–S05

## Cập nhật trạng thái — 09/12/2026

Lượt R02 đã hoàn tất theo phê duyệt Lead. Quang trực tiếp xác minh bằng PowerShell SHA-256 của S05/M0, khớp `freeze_checksum_sha256` trong inventory; checksum đúng và giới hạn provenance được ghi tại [phụ lục đính chính](R02_S05_M0_HASH_CORRECTION_ADDENDUM.md). Codex không truy cập artifact để tự băm hoặc chạy lại. Báo cáo và prediction freeze chi tiết được giữ private; chưa được chỉ định nơi nhận/upload, chưa chuyển cho evaluator và chưa nghiệm thu. Không mở gold, không tune tập đánh giá khóa, không đổi cấu hình và không chạy lại. Xem `VF046_R02_REAL_DATA_REPORT.md` để biết giới hạn công bố; bản đầy đủ được lưu riêng trong vùng bàn giao private.

## Trạng thái và mục đích

Đây là kế hoạch thực thi gốc; trạng thái `BLOCKED_DATA_HANDOFF` trong phần này đã được cập nhật bởi trạng thái hoàn tất R02 ở trên. Tài liệu không chứa ảnh thực, seed, gold hoặc tệp phê duyệt. Nghiệm thu tổng hợp Q6 đã chạy M0/M1/M2 trên các chuỗi tổng hợp tên S01–S05 (15 bản đóng băng, 89,250 vị trí danh nghĩa); nghiệm thu đó là bằng chứng về runner, không phải đánh giá dữ liệu thực.

Không dùng kế hoạch này để truy cập gold, tinh chỉnh S03/S04/S05, chạy DMD hoặc đưa Adaptive Reference V2 vào bộ chạy dữ liệu thật. Tài liệu này không cấp phép cho bất kỳ lượt chạy nào.

## Định danh đường cơ sở đã đóng băng

- Phương pháp: M0 sao chép, M1 LK dạng kim tự tháp, M2 LK dạng kim tự tháp có xác thực xuôi–ngược và cơ chế loại độ mơ hồ hiện có.
- Mã nguồn: dùng đúng HEAD branch do Lead đóng băng tại thời điểm phê duyệt; ghi SHA 40 ký tự vào cả ba tệp approved-config và toàn bộ 15 manifest theo từng phương pháp. Không dùng tên branch có thể thay đổi làm định danh mã nguồn.
- Cấu hình hiệu lực: lấy trực tiếp từ tracker factory M0/M1/M2 hiện có tại checkout mã nguồn đó; ghi JSON chuẩn và SHA-256. Giữ nguyên cờ và giá trị mặc định M1/M2. Không dùng V2, chuẩn hóa affine, giảm chấn, tiên nghiệm chuyển động hoặc tùy chọn nghiên cứu khác.
- Phê duyệt độc lập: mỗi phương pháp có một tệp approved-config, schema `vf046-approved-config-v1`, `synthetic_only: false`, có ID phê duyệt, danh tính và thời điểm do Lead cung cấp. Mỗi tệp phải gắn phương pháp, ID ứng viên đường cơ sở, ID thuật toán, hash cấu hình hiệu lực, source HEAD, hash mã nguồn được theo dõi và hash runtime đã biên dịch. Metadata phê duyệt phải có thật và do Lead cung cấp; không tạo giả.
- Định danh đầu vào: mỗi manifest trong 15 manifest S01–S05 × M0/M1/M2 phải gắn gói nguồn được cấp phép, mapping khung hình gốc, kích thước, hash khung hình, taxonomy VF50-BP1, revision/hash seed đã duyệt và reviewer, chuỗi/khoảng khung hình, định danh phương pháp/cấu hình và một revision đầu ra mới duy nhất.
- Tách biệt evaluator: người vận hành tracking chỉ nhận gói `04_tracking` được cấp phép. Gold do evaluator độc lập giữ trong role đánh giá hạn chế. Đóng băng dự đoán trước mọi lần bàn giao tổng hợp đánh giá đã được phê duyệt.

## Kiểm tra điều kiện sẵn sàng trước khi thực thi

Lead và evaluator phải xác nhận cho cả năm chuỗi:

1. License/quyền của mã nguồn và ACL theo từng tài khoản cho đúng batch cục bộ; mapping và khoảng khung hình gốc; checksum của từng ảnh đầu vào và seed.
2. Provenance seed đã duyệt (reviewer, trạng thái, revision, ảnh, taxonomy), đủ 50 ID ngữ nghĩa chính xác, tọa độ pixel gốc và quy tắc lost/null/unknown.
3. Hash mã nguồn, runtime và cấu hình hiệu lực M0/M1/M2 khớp với các tệp approved-config độc lập và manifest.
4. Có 15 manifest riêng theo phương pháp, 15 cặp phương pháp/chuỗi được duyệt, 15 đường dẫn đầu ra mới và không có đường dẫn đóng băng nào tồn tại từ trước. Ba manifest của mỗi chuỗi phải giữ cùng đầu vào khung hình được cấp phép và cùng định danh seed đã duyệt. Không bao giờ ghi đè đầu ra cũ.
5. Evaluator xác nhận định nghĩa chỉ số, mẫu số đủ điều kiện, normalizer, cách tổng hợp và kế hoạch báo cáo đã khóa trước khi tạo dự đoán. Không sửa tiêu chí sau khi xem kết quả.

Nếu bất kỳ kiểm tra nào không đạt, dừng trước khi tracking và báo chính xác mục bàn giao còn thiếu. Không suy ra mapping hoặc phê duyệt từ các tệp S01/S02 lịch sử.

## Manifest theo phương pháp và lệnh thực thi (PowerShell, sau khi được phê duyệt)

Đặt đường dẫn đến gói cục bộ được cấp phép. `approved-M0.json`, `approved-M1.json` và `approved-M2.json` phải là các tệp thực tế được phê duyệt độc lập trong gói bàn giao. Lệnh chuẩn bị tạo manifest theo từng phương pháp từ manifest đầu vào của mỗi chuỗi và các cấu hình đã duyệt này; lệnh không tạo tệp phê duyệt hoặc thay đổi định danh khung hình/seed.

```powershell
$batchRoot = 'D:\AUTHORIZED\04_tracking\R02'
$revision = 'R02-VF046-frozen-r01'
$configRoot = 'D:\AUTHORIZED\00_protocol\approved-config'

# manifest.json của mỗi chuỗi chỉ gắn các khung hình đầu vào được cấp phép và seed đã duyệt.
# Lệnh này tạo manifest-M0.json / manifest-M1.json / manifest-M2.json trong từng thư mục S01–S05.
# Lệnh giữ nguyên định danh khung hình và seed, rồi gắn từng mục với cấu hình phương pháp được phê duyệt độc lập.
node research/tracking/prepare-method-manifests.mjs `
  --batch-root $batchRoot `
  --config-root $configRoot
if ($LASTEXITCODE -ne 0) { throw 'Manifest preparation failed; do not run tracking.' }

# Trước tiên tiền kiểm cả 15 cặp phương pháp/chuỗi. Mỗi đầu ra nằm trong thư mục con output/ được phép của chuỗi đó.
foreach ($sequence in @('S01', 'S02', 'S03', 'S04', 'S05')) {
  foreach ($method in @('M0', 'M1', 'M2')) {
    $sequenceRoot = Join-Path $batchRoot $sequence
    $manifest = Join-Path $sequenceRoot "manifest-$method.json"
    $approved = Join-Path $configRoot "approved-$method.json"
    $out = Join-Path $sequenceRoot "output\$revision\$method"
    New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null

    node research/tracking/run-manifest-tracking.mjs `
      --manifest $manifest `
      --batch-root $sequenceRoot `
      --approved-config $approved `
      --method $method `
      --out $out `
      --preflight-only
    if ($LASTEXITCODE -ne 0) { throw "Preflight stopped at $sequence / $method; preserve inputs and resolve handoff." }
  }
}

# Chỉ thực thi sau khi toàn bộ bước tiền kiểm đạt.
foreach ($sequence in @('S01', 'S02', 'S03', 'S04', 'S05')) {
  foreach ($method in @('M0', 'M1', 'M2')) {
    $sequenceRoot = Join-Path $batchRoot $sequence
    $manifest = Join-Path $sequenceRoot "manifest-$method.json"
    $approved = Join-Path $configRoot "approved-$method.json"
    $out = Join-Path $sequenceRoot "output\$revision\$method"

    node research/tracking/run-manifest-tracking.mjs `
      --manifest $manifest `
      --batch-root $sequenceRoot `
      --approved-config $approved `
      --method $method `
      --out $out
    if ($LASTEXITCODE -ne 0) { throw "Stopped at $sequence / $method; preserve prior freezes and investigate." }
  }
}
```

Tiện ích chuẩn bị từ chối ghi đè bất kỳ manifest nào trong 15 manifest theo phương pháp. Với mỗi chuỗi, cả ba tệp giữ nguyên mapping/hash khung hình và đường dẫn/revision/hash seed đã duyệt; chỉ định danh thuật toán đã duyệt và revision đầu ra duy nhất là khác nhau. Runner đối chiếu phương pháp, thuật toán, ứng viên và định danh cấu hình được yêu cầu với tệp approved-config riêng. Đầu ra phải nằm trong thư mục `output/` của chuỗi đã chọn; runner từ chối thư mục đầu ra ngang cấp. Tiền kiểm xác thực từng đường dẫn gói/cấu hình/đầu ra mà không chạy tracking hay phát hành. Khi đã bắt đầu thực thi, không chạy lại cặp đã hoàn tất vào cùng đường dẫn đầu ra. Lượt gọi thất bại cần có quyết định xử lý được duyệt riêng và đường dẫn revision mới.

## Kiểm kê bản đóng băng và bàn giao đánh giá

Kết quả dự kiến: 15 thư mục đóng băng, mỗi thư mục ứng với một cặp S01–S05 × M0/M1/M2. Mỗi bản đóng băng phải giữ hash manifest/cấu hình/mã nguồn/runtime, hash khung hình đầu vào, định danh/revision seed, dự đoán, lineage, tóm tắt và `checksums.sha256`. Giữ các giá trị lost là null/unknown. Trước khi bàn giao cho evaluator, xác minh checksum của từng bản đóng băng với manifest và ghi lại đường dẫn đầu ra chính xác, source HEAD, định danh cấu hình, trạng thái hoàn tất và mọi lỗi. Chỉ chuyển bản đóng băng dự đoán được cấp phép và metadata tổng hợp cho phép; không sao chép gold vào thư mục tracking.

## Bằng chứng hiện có và giới hạn

Nghiệm thu Q6 lưu trữ hiện tại là dữ liệu tổng hợp và đã xác minh checksum. Tính tương đương chính xác dự đoán M1/M2 so với đường chạy cũ đã được kiểm tra trên cùng pixel và seed S01 tổng hợp. Kết quả không xác lập tính tương thích dữ liệu thực, độ chính xác, khả năng tổng quát hóa hay thời gian gán nhãn. Chỉ có thể sẵn sàng chạy dữ liệu thực sau khi Lead và evaluator độc lập hoàn tất các kiểm tra bàn giao ở trên.
