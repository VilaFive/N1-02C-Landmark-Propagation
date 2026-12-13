# Bàn giao V3.2 — NO_GO

GitHub đã xác minh `ThanhQuangPK03714`, repository WRITE; giữ branch `tracking/VF-046-optical-flow`, nền `de7c3896391a3c66ddae5b90162b1b7331360d01`. Không đổi writer/worktree hoặc scope. Draft PR #78 giữ Draft; không merge/rebase/reset/stash/force-push hoặc push main.

**Không promote model hoặc recovery policy.** Full trên dev hợp lệ mới: 9.169/24.375 recovery đúng, precision 65,86%, recall 37,62%, negative FA 4.073, point wrong-face 3.553/13.921 acceptance. Ambiguous overlap 1.096 báo riêng. Control và candidate trên cùng dữ liệu ở [RESULTS](RESULTS.vi.md); không so trực tiếp với số V3.1 cũ.

Giữ toàn bộ artifact candidate để review, không thay baseline. Face bootstrap còn dùng global sparse correspondences; một shared Kalman posterior và reacquisition bỏ motion gate sau gap dài chưa giữ đúng driver. Context gate có lợi trong vài ca face ổn định nhưng unsafe nếu face association sai. Semantic filter hiện mất 22 TP để giảm 1 FA nên không giữ vào candidate triển khai. Contour fitting, adaptive reference bank, ranking mới, calibration, browser port và independent pilot dừng theo gate.

24 train/24 dev đã sinh và train thật 600 steps. Dataset audit phát hiện eyes/mouth/long_term có 0 lost-eligible recovery support; không claim long recovery 600 frame. Đã chạy đủ 600 frame thực cho association/M2 tracking. Không sửa frozen dataset hoặc giấu negative results.

## Gói review

- `reports/summary.json`: chín method, mẫu số, các oracle, per-ID/PCK/pixel error, common support, conditional identity rates, episodes/fragmentation và continuous runs. Region proxy và point audit tách riêng; semantic swap là diagnostic proximity, chưa human QC.
- `reports/dataset-audit.json`, `reports/association-audit.json`: coverage thực tế và reacquisition sau gap, không thêm inference/training trial.
- `reports/training.json`, `reports/runtime.json`: optimizer/parent/model hashes và runtime thật; không browser hay annotation-time claim.
- `reports/verification.json`: suite ở registered bytes. `reports/verification-final.json`: đủ 645 test lại trên release sau chỉnh whitespace, không suy từ pass lịch sử.
- `reports/provenance.json`, `reports/format-receipt.json`, `reports/handoff-manifest.json`: registration, source closure, environment và liên kết source đã đo/release.

Private ignored run `.local/vf50-stgr-v32-r1-registered/` giữ registration/ledger, input manifests/hashes, pixels/targets synthetic, actual StepTracker outputs/config, weights/loss, full predictions/proposals và runtime. `.local/v32-registered-sources/` giữ đúng 131 file source bytes đã hash, không phải Git repo lồng. Controller/audit scripts `.local/v32-*.py` và verification logs giữ SHA256 để reviewer được phép tái lập. Chỉ bàn giao qua đích local/private đã xác minh quyền; không upload dữ liệu hoặc weights lên Git/dịch vụ ngoài.

Chỉ copy V3.2 sẽ thiếu dependency V1/V2/V2.1/V3/V3.1 và shared tracking/core. Danh sách 131 file hash không bao gồm toàn bộ node_modules/dist; foundation pin và build/test giữ phần còn lại. Lead review đúng source closure dựa trên foundation, không merge toàn bộ lịch sử PR phân kỳ hoặc bật production. Byte hashes của worktree Windows và format receipt phải được giữ khi replay; integration cần freeze/check lại trong branch Lead. Passing tests/build/scope hoặc full QC không thay độc lập annotation QC/acceptance.

Chưa có DMD mới được cấp quyền, evaluator protocol/QC độc lập, Chrome/Edge neural runtime hoặc pilot. Không tự duyệt nhãn/seed, không Apply/Save native và không mở calibration/holdout để tìm số đẹp.
