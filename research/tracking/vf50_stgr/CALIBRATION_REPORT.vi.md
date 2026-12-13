# Calibration

Dedicated calibration split: threshold **0.55**, sigma limit **1.0 px**; precision 99.80%, recall 62.68%, FAR 2.01%. Đây là calibration acceptance gate, không chứng minh mọi variance đã là xác suất chính xác.

[Recovery-only uncertainty diagnostic](reports/uncertainty-recovery-only.json) và [plot](reports/calibration.svg) chỉ dùng accepted eligible recovered slots, n=4574; không dùng sigma của model cho M2-valid như uncertainty của baseline. Các sigma fields trong per-sequence raw report có cả baseline-valid support, nên không dùng chúng để claim calibration của recovery. Addendum này mô tả lại output bất biến, không đổi threshold/checkpoint hoặc chấm lại candidate.

Reference radial Gaussian là xấp xỉ isotropic cho head variance theo hai trục; sai khác là diagnostic, không ECE xác suất đúng/sai. Sequence bootstrap trên mười sequence có hạn chế, đặc biệt zero-event FAR. Cần evaluator độc lập và dataset thực được cấp quyền trước production.
