# Bàn giao triển khai VF50-STGR

Đã triển khai source extractor/topology/geometry, MLP/GNN/GAT/GRU/TCN/Transformer, bốn head và bảy loss; rendered dataset, real M1/M2 bridge, augmentation, train/resume/infer/evaluate/calibrate/freeze, custom JSON export, Node inference, research demo và opt-in TS adapter. Trạng thái **IMPLEMENTED / TRAINED / MEASURED / VERIFIED / RESEARCH_ONLY**.

Selected model 5428 parameters; main training runs 28, tổng 334.47s; dataset 50×24 synthetic. Locked result `RESEARCH_GATE_PASS` là research target pass, **không PRODUCTION_APPROVED**. Input/output và kiến trúc trong ARCHITECTURE; metrics/ID7 trong EXPERIMENT_RESULTS; runtime, memory, limits và source approval phân biệt rõ trong các card/report.

Kiểm chứng mới: `{"npm_build": "PASS (included in npm test)", "node_tests": {"pass": 397, "fail": 0, "skip": 0}, "python_tests": {"pass": 33, "fail": 0, "skip": 0}, "legacy_research_tests": {"pass": 26, "fail": 0, "skip": 0}, "total_distinct_tests": 456, "all_architecture_js_parity_max_abs": 2.785999653198701e-07, "frozen_python_source_hashes_unchanged": true, "runtime_optimization_parity_max_abs": 0, "browser": "BLOCKED_NOT_MEASURED", "onnx": "BLOCKED_DEPENDENCY", "production": "NOT_APPROVED"}`. Không tái dùng số403 Phase0. Báo cáo được sinh từ artifact mới; frozen output/checkpoint/threshold không đổi sau locked. Browser và ONNX bị chặn như BROWSER_RUNTIME_REPORT; DMD/gold/production permissions chưa được cấp.

Làm trực tiếp trên `tracking/VF-046-optical-flow` theo yêu cầu mới nhất. Nhánh cũ được giữ; PR#78 đã có lịch sử phân kỳ/xung đột trước task. Không gọi toàn branch diff là PR sạch chỉ vì commit STGR đúng scope. Lead cần review commit mới chọn lọc và quyết định integration; không merge/reset/rebase/force push.

Đóng góp kỹ thuật Tracking của Nguyễn Thanh Quang: chuyển thiết kế thành pipeline neural chạy được, bằng chứng train/reload/ablation/calibration/export thật, và guards giữ semantic identity/M2/native precedence. Không nhận là nghiệm thu Lead hoặc thắng Build Phase.
