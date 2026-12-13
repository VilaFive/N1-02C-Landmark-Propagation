# Bàn giao chọn lọc VF50-STGR V2.1

**Research only — NO_GO cho thay baseline, integration và production.** Lượt này thêm riêng `research/tracking/vf50_stgr_v21/`, giữ nguyên V1/V2, production M0–M2, shared contracts, dependency và CI/publisher. Không chuyển toàn bộ lịch sử PR #78 vào main. PR tiếp tục Draft/conflicting; scope PASS không phải merge-ready hoặc approval của Lead.

GitHub login đã kiểm bằng API: `ThanhQuangPK03714`, đúng tracking trong PLAN. Branch tiếp tục `tracking/VF-046-optical-flow`; checkpoint đầu lượt `8d0d350ecee78c75266d5a8057d0dc9cb9c83b86`. Không tạo branch mới, merge/rebase/reset/stash hoặc force-push. Lead quyết định clean integration branch và review/squash sau khi đủ điều kiện; lượt này không có production approval.

## Các revision cần review

| Commit | Nội dung |
|---|---|
| `b6f2e70` | Đăng ký fixtures mới và so Geometry 2.0.0/2.0.1 trên cùng dev mới |
| `c56531d` | Temporal clocks/depth/dt, bounded references, pose search và local image-supported geometry |
| `fcff381` | Six candidate-ranking architectures và fresh-session calibration |
| `fe184cf` | On-policy continuation, final numerical kernel, independent neural parity, runtime/demo |
| `f62bc8c` | Mixed keyframe giữ machine provenance theo từng slot |
| Commit docs/evidence tiếp theo | Báo cáo tiếng Việt, aggregate evidence và manifest này |

Final geometry/finalists/calibration/ablations và Node timings được đo trên numerical kernel `fe184cf`. `f62bc8c` chỉ sửa metadata nguồn theo slot: rerun toàn bộ 780 frame dev xác minh exact prediction/features/accepted/ranked-candidate equality; state digest đổi có chủ đích vì chứa provenance. Bằng chứng ở `reports/provenance-invariance.json`. Full regression mới trên `f62bc8c`: **591 distinct PASS**, không cộng lặp rerun hoặc parity checks. `reports/verification.json` ghi source HEAD và từng nhóm test. Commit docs sau đó không sửa numerical source.

Architecture screens và training feature traces ở các development revision trước final registration-grid/scale fix. Hai finalist MLP/GNN+GRU được chấm lại bằng final kernel trước calibration; bảng final không trộn số preliminary. Source/history/intermediate outputs giữ riêng trong ignored run. V2.0.0 snapshot read-only được copy sang output mới để import; không sửa snapshot cũ. V2.0.1 là source giữ nguyên tại checkpoint đầu lượt. Không mở lại old locked arrays, predictions hay gold.

## Dependencies trên clean checkout

Không chỉ copy folder V2.1 rồi gọi package tự đủ. Main hiện chưa có các research dependencies V1/V2 cần dùng. Manifest `reports/handoff-manifest.json` liệt kê file, SHA256 và Python import closure; chọn lọc từ đúng checkpoint, hoặc refactor trong task được duyệt rồi chạy/freeze lại.

- V1: `common.py`, `dataset.py`, `geometry.py`, `features.py`, `metrics.py`, `engine.py`, `models.py`, `losses.py`, `safety.py` và transitive imports trong manifest. Dùng cho renderer primitives, metrics, encoders/export và frozen comparator; giữ behavior comparator cũ, bao gồm pre-residual evidence limitation.
- V2: `dataset.py` procedural markerless renderer, `experiments.py` episode helper và transitive source imports; `memory.py`/`session.py` cũng cần cho regression reproducer và Phase 1 comparator. V2.1 runtime recovery không gọi V2 recovery.
- JS: V1 `runtime/model.mjs` cho custom neural encoders; V1 `track_fixture.mjs` và `research/tracking/geometry-recovery.mjs` bridge tới real compiled M0/M1/M2. Cần `scripts/vf50_bp1_labels.json`, existing TypeScript tracker/build và NumPy/PyTorch/Node hiện có. Không copy `dist` từ branch cũ đè tracker trên main.
- Local private inputs: Phase 1 cần frozen V2.0.0 source/config/hash record; V1 comparator cần exact frozen weights/config. Demo preparation cần các comparator outputs. Thiếu artifacts phải báo BLOCKED, không dựng kết quả giả hoặc lấy lại old holdout để thay thế.

Không chuyển datasets, weights/checkpoints, pixel/target arrays, detailed per-slot predictions, private links hoặc extension-build lên Git. Trained asset schema `geometry-candidates-74-v1` có config/topology/checkpoint checksums; runtime fail closed khi model required mà thiếu/sai asset. Chỉ schema/constants/unit fixtures nằm trong source. Handoff artifact riêng phải qua kênh được phép và kiểm SHA256.

## Interface và reproduction

`PersistentRecovery({gray,seed,width,height,identity,config,asset,policy,ablation})` và `.step(gray,m2,identity,frame,{signal,nativeIds,seedOutside,collect})` trong canonical `runtime/kernel.mjs`. `policy.config_hash` kiểm model/config compatibility; IO wrapper/demo kiểm SHA256 asset trước khi khởi tạo. Python `experiment.rollout` tạo input chỉ pixels/M2/human seed/identity/policy, chấm targets sau khi Node trả kết quả. Tọa độ ảnh gốc, 50 BP1 semantic slots, left/right theo driver. Missing JSON là null; seed visibility và identity/revision thay đổi phải tạo session hợp lệ mới. Native IDs thắng; cancel/revision/identity mismatch invalidates. Proposal visibility unknown, autoApply false; không có native write hoặc Save.

Đây là một shared numerical engine cho Python-controller/browser, không hai independent Python/JS geometry ports. Python temporal reference có state/forecast parity; neural PyTorch CPU vs custom JS độc lập đo cả sáu architectures. General 3D/perspective full-loss registration, continuous bundle optimizer, full annotation QC và complete wrong-driver benchmark chưa có.

Fresh output root, theo đúng thứ tự để không ghi đè:

```powershell
npm run build
python -m research.tracking.vf50_stgr_v21 register .local/v21-new
python -m research.tracking.vf50_stgr_v21 generate .local/v21-new --split train
python -m research.tracking.vf50_stgr_v21 generate .local/v21-new --split dev
python -m research.tracking.vf50_stgr_v21 generate .local/v21-new --split calibration
python -m research.tracking.vf50_stgr_v21 phase1 .local/v21-new
python -m research.tracking.vf50_stgr_v21 rollout .local/v21-new --split train --name geometry-clock
python -m research.tracking.vf50_stgr_v21 rollout .local/v21-new --split dev --name persistent-clock
python -m research.tracking.vf50_stgr_v21 train .local/v21-new
```

Sau training gọi `neural.refine_on_policy(root)`, rồi `calibration.final_dev(root)` từ Python; các hàm tạo folder/record mới. `legacy.compare(root)` cần frozen V1 artifact; `artifacts.neural_parity(root)`, `performance_fixture(root)` và `demo(root)` tạo riêng artifacts local. `report.aggregates(root, output)` chỉ aggregate sau khi đã có các rollout names mà module quy định. Các lệnh trên là rerun current source; không relabel chúng thành historical trial bytes. Có thể kiểm `python -m unittest discover -s research/tracking/vf50_stgr_v21/tests` và `node --test research/tracking/vf50_stgr_v21/runtime/kernel.test.mjs`.

Run hiện tại `.local/vf50-stgr-v21-r1/` chứa registration/manifests/hash/mapping, inference-only requests, true online state/features, evaluator outputs/slot atlas, six training histories/assets, own-policy continuations, preliminary/final calibration, serial Node120/600, parity và verification. Cả tám calibration policy evaluations được giữ. Không có risk-qualified freeze và không sinh/mở locked vì recall/risk gate chưa đạt; identity benchmark chưa đầy đủ cũng fail closed. Không tune hoặc báo kết quả holdout mới.

## Các blocker và quyết định tiếp theo

1. Candidate ceiling/rankable oracle quá thấp; geometry thêm đúng nhưng cũng thêm sai. Learned ranking giảm recall mạnh. Chưa có winner đủ usefulness/risk để thay 2.0.1.
2. Full-loss registration chỉ similarity 2D; duplicate/semantic proxy không chứng minh wrong-driver risk trên dữ liệu thật. Full annotation QC/seed review độc lập chưa thực hiện.
3. Browser provider không có Chrome/Edge: HTTP/module smoke không thay UI acceptance hoặc browser timing. Local server demo port 8767 dùng research threshold .5, chưa policy production.
4. Pilot/native wiring và matched-scope manual vs assisted chưa thực hiện; ba metric giảm thao tác/human-active-time/end-to-end-time đều NOT_MEASURED. Chỉ reuse PilotLog schema cũ, không giả telemetry thật.
5. Runtime Node600 khoảng 118s, M2 chiếm phần lớn; chưa chứng minh realtime hoặc tiết kiệm tổng thời gian. Không lấy số synthetic làm số thực DMD.
6. PR #78 chứa lịch sử phân kỳ/conflicts. Lead cần review selective dependencies và cho phép branch sạch nếu tiếp tục; không merge toàn PR hoặc auto-enable proposals từ tests PASS.
