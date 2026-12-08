# Báo cáo preflight R02

**Trạng thái:** `BLOCKED_DATA_HANDOFF`. Chưa chạy tracking R02.

Runner manifest tổng quát hiện có trong `run-manifest-tracking.mjs`; runner dùng trust file riêng, không lấy approval từ manifest. Bộ fixture/acceptance synthetic nằm trong `make-synthetic-manifest-fixture.mjs` và `run-q6-synthetic-acceptance.mjs`. Phần triển khai này không cung cấp gói R02 và không đổi điều kiện tương thích S01/S02.

Handoff tracking chỉ được kiểm tra trong vùng `04_tracking` đã được cấp quyền. Tại thời điểm kiểm tra, vị trí reviewed seed còn trống nên chưa có gói R02 đầy đủ. Mapping S01/S02 lịch sử mà runner nhận diện không thể mặc định áp dụng cho R02. Không tự tạo mapping, reviewed seed, ACL/giấy phép hay checksum. Không truy cập gold hoặc đường dẫn đánh giá.

Trước khi chạy R02, Lead cần bàn giao gói nguồn được phép, gồm index và mapping đầy đủ, kích thước và checksum ảnh, danh tính/revision reviewed seed cùng taxonomy VF50-BP1, điều khoản ACL/giấy phép, thuật toán/cấu hình đã khóa độc lập và revision đầu ra mới không ghi đè. Cho tới khi nhận đủ, không chạy dữ liệu thật.

## Synthetic execution acceptance — 08/12/2026

The manifest CLI ran M0, M1 and M2 on five independent synthetic sequences, 120 frames each. It published 15 real freezes (not mocked tracker calls), each with 119 targets and 5,950 nominal semantic slots. Total: 29,750 nominal slots per method and 89,250 across methods. The report verifies sequence/frame identity, original-frame mapping, all 50 unique semantic IDs per target, proposed/lost state rules, lineage, config/source/runtime provenance and every output checksum. Lost remains null/unknown; synthetic approval is never labeled human-reviewed. These counts are nominal slots, not coverage or gold denominator. Exact M1/M2 prediction parity also passed on the same synthetic S01 PNGs and seed through the legacy and manifest paths.

Reproduce with `node research/tracking/run-q6-synthetic-acceptance.mjs "$env:TEMP\vf046-q6-acceptance-rerun"`. Final freeze directories and summary are in the machine-local Temp path `%TEMP%\vf046-q6-acceptance-20261208-head0b4cd20`; the report SHA-256 is `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B`. Synthetic-only evidence does not unblock R02, establish accuracy, or replace independent evaluation.
