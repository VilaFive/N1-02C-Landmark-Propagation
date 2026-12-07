# Kiểm tra hình học M3
Chỉ dùng mẫu tổng hợp đúng/sai và ca khó hợp lệ; không dữ liệu riêng tư.

## Fixture parity
`fixtures/vf50-geometry-parity-0.2.1.json` là đầu ra của bản Python đã khóa `vf50-geometry/0.2.1` (config `6432e4872f033e0e`), sinh bởi `research/geometry/make_parity_fixtures.py`. Không sửa tay; sinh lại bằng script và kiểm bằng `python make_parity_fixtures.py --check` (so theo dung sai, không so từng byte).

Mỗi ca có `kind` (`pair` | `sequence` | `structural`), `input` theo contract `{semanticId, position, visibility, state}` và `expected` độ chính xác đầy đủ. Bản TypeScript phải khớp tuyệt đối status, reason, not_checked, pose_skipped, ID/mã finding; số thực theo `tolerance` trong file (1e-9 tuyệt đối + 1e-9 tương đối). Chi tiết: `research/geometry/README.md` §8.

Hai ca `limit_*` ghi lại giới hạn đã biết: bù tư thế che lỗi mũi/miệng. Kỳ vọng là không có cảnh báo nhưng phải trả đúng `pose_skipped`/`pose_compensated`; các ID này không được coi là đã xác minh.
