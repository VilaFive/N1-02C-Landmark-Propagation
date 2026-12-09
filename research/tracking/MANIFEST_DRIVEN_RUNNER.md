# Bộ chạy Q6 điều khiển bằng manifest

## Triển khai

`run-manifest-tracking.mjs` thực thi một chuỗi liên tiếp từ manifest có phiên bản. Công cụ dùng lại `manifest-preflight.mjs`, bộ giải mã PNG có giới hạn và bộ xác thực đường dẫn đầu ra từ `run-dmd-offline.mjs`, cùng `runOpenLoopSequence` cho M0/M1/M2. Bộ chạy S01/S02 lịch sử và CLI của nó không thay đổi.

Mỗi lần gọi cần có `--manifest`, `--batch-root`, `--approved-config`, `--method M0|M1|M2` và `--out`. `--preflight-only` kiểm tra hợp lệ mà không chạy theo dõi hoặc xuất bản. Ctrl+C hoặc `--abort-after-ms N` hủy lần chạy. Đầu ra được dàn dựng cạnh đích dưới khóa dành cho các tiến trình hợp tác; bộ chạy kiểm tra không ghi đè, kiểm tra lại hash đầu vào/manifest/cấu hình được duyệt/mã nguồn/runtime, ghi và kiểm tra checksum artifact, đổi tên thư mục dàn dựng, rồi xác minh checksum đã xuất bản và danh tính freeze. Lượt chạy lỗi hoặc bị hủy chỉ xóa phần dàn dựng, khóa hoặc đầu ra do chính nó sở hữu.

Tệp approved-config là đầu vào riêng, không phải giá trị được tin cậy lấy từ manifest. Tệp này ràng buộc method, candidate, algorithm ID, cấu hình hiệu lực và hash của cấu hình, source HEAD, hash tệp nguồn và hash runtime đã biên dịch. Cấu hình dữ liệu thật cũng cần metadata phê duyệt của Lead và phải do bàn giao được ủy quyền cung cấp. Phê duyệt chỉ dành cho dữ liệu tổng hợp yêu cầu manifest tổng hợp và seed tổng hợp không có reviewer. Sửa `evidence_class` không thể vượt qua ranh giới đó. Các công cụ này không tạo seed sản phẩm đã được review hoặc phê duyệt của Lead.

Với đánh giá năm chuỗi, `prepare-method-manifests.mjs` tạo `manifest-M0.json`, `manifest-M1.json` và `manifest-M2.json` trong thư mục từng chuỗi từ `manifest.json` đầu vào cùng ba cấu hình được duyệt riêng. Các tệp tạo ra giữ nguyên đầu vào khung hình và danh tính seed đã review cho chuỗi đó, đồng thời ràng buộc một method/cấu hình được duyệt và một revision đầu ra riêng biệt cho mỗi tệp. Công cụ từ chối đích đã tồn tại và yêu cầu metadata phê duyệt dữ liệu thật đối với manifest dữ liệu thật. Bộ chạy nghiệm thu tổng hợp Q6 cũng dùng cùng quy trình chuẩn bị, do đó gọi bộ chạy bằng 15 manifest riêng thay vì viết lại một tệp giữa các method.

Bản freeze đầu ra chứa hash manifest, chuỗi và khoảng khung hình gốc, danh tính seed/taxonomy, danh tính method/cấu hình, hash nguồn/runtime, hash khung hình đầu vào, dự đoán, lineage, tóm tắt và `checksums.sha256`. Điểm mất vẫn là `null` với visibility `unknown`. Số vị trí danh nghĩa đếm các cặp khung hình đích/ID ngữ nghĩa dự kiến; chúng không phải độ bao phủ hay mẫu số đủ điều kiện theo gold.

## Tái lập

Tạo năm fixture tổng hợp độc lập, chạy 15 lần gọi CLI (M0/M1/M2 trên S01–S05), rồi xác minh từng freeze đã xuất bản:

```powershell
node research/tracking/run-q6-synthetic-acceptance.mjs "$env:TEMP\vf046-q6-acceptance-rerun"
```

Tập lệnh nghiệm thu tạo ảnh fixture, manifest theo method và tệp approved-config chỉ dành cho tổng hợp bên ngoài repository. Tập lệnh để lại các thư mục freeze có checksum dưới `sequences/Sxx/output/` và `acceptance-report.json` tại đường dẫn được yêu cầu. Với một manifest đã chuẩn bị cho một method, lệnh chính xác là:

```powershell
node research/tracking/run-manifest-tracking.mjs `
  --manifest "$batchRoot\manifest-M1.json" `
  --batch-root "$batchRoot" `
  --approved-config "$approvedConfigPath" `
  --method M1 `
  --out "$outputPath"
```

Với dữ liệu thật, chạy preflight riêng cho cả 15 cặp trước khi thực thi. Mỗi đầu ra phải nằm trong thư mục con `output/` của root chuỗi đã chọn vì bộ chạy xác thực ranh giới đầu ra được ủy quyền đó. Mọi đường dẫn đều cục bộ. Chưa thể thực thi dữ liệu thật cho đến khi Lead cung cấp batch được ủy quyền, seed đã review, cấu hình được phê duyệt độc lập và revision đầu ra mới. Kết quả tổng hợp chỉ xác lập việc thực thi bộ chạy và tính toàn vẹn của freeze; không xác lập độ chính xác theo dõi hay mức sẵn sàng cho DMD.

## Xác minh và giới hạn

Các bài kiểm thử manifest bao phủ lỗi schema và mapping, xác thực PNG, danh tính seed/cấu hình, sai khác nguồn/runtime, path traversal và thoát symlink, đường dẫn role bị cấm, đầu ra đã tồn tại, gọi đồng thời độc quyền, dọn dẹp khi hủy, tính toàn vẹn checksum và danh tính sau khi xuất bản. Kiểm thử lỗi tổng hợp bổ sung sửa đổi source, runtime, khung hình đầu vào, seed, manifest và approved config sau preflight; buộc thao tác ghi dàn dựng thất bại; hủy ngay trước khi xuất bản; và tạo đầu ra sau preflight. Mỗi lượt không hợp lệ đều đóng an toàn khi lỗi, dọn khóa/dàn dựng do nó sở hữu và không xóa đầu ra do tiến trình khác tạo. Nghiệm thu năm chuỗi tạo 15 freeze, 119 khung hình đích cho mỗi chuỗi/method và 5,950 vị trí danh nghĩa cho mỗi chuỗi/method (tổng 89,250). Đầu ra bị mất được giữ nguyên; độ bao phủ không được dùng làm điều kiện đạt.

Khóa điều phối các lần gọi tuân theo cùng đường dẫn khóa. Tiến trình bỏ qua khóa vẫn có thể tranh chấp thay đổi hệ thống tệp giữa các lần kiểm tra; bộ chạy không tuyên bố bảo vệ trước các tiến trình tùy ý không hợp tác. Kiểm thử tranh chấp bao phủ trường hợp đầu ra được tạo sau preflight nhưng trước khi lấy khóa. Mốc mã nguồn nghiệm thu lưu trữ là `0b4cd2052a75207377585d3afe89d39d62c4b59d`; SHA-256 báo cáo là `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B`. Bản sao riêng đã xác minh nằm trong thư mục sao lưu cục bộ bị ignore; không tải artifact nghiệm thu thô lên.

Các kiểm thử S01/S02 cũ vẫn là căn cứ tương thích. Tính tương đương chính xác dự đoán M1/M2 cũng được kiểm tra trên cùng PNG và seed S01 tổng hợp qua cả hai luồng. Nghiệm thu năm chuỗi dùng các chuỗi tổng hợp độc lập S01–S05 với khoảng khung hình gốc khác nhau. Không có bàn giao dữ liệu thật, đánh giá độc lập hoặc kết luận độ chính xác nào được đưa ra.
