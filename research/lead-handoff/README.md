# Bàn giao C1–C4 — prototype synthetic và test nghiệm thu (Lead, VF-069)

Gói tham khảo từ review tích hợp 03/12. **Không phải code sản phẩm, không phải evaluator chính thức**, không chứa ảnh/nhãn thật, không chạy trong CI. **Người phụ trách từng phần chỉ ghi ở [PLAN §6](../../docs/PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp)**; mỗi người đưa phần của mình vào đúng scope bằng PR riêng. Đề xuất trong contract-proposal là bản lịch sử. Lead đã duyệt phạm vi C1; implementation hiện hành ở PR38 b43f307, packages/qc-core/src/contracts/lineage.ts và docs/CONTRACTS.md. Dùng phiên bản đó (hoặc main sau merge), không dùng proposal làm API chuẩn.

## 1. Vấn đề → cơ chế → người phụ trách

| Mã | Vấn đề | Cơ chế đề xuất | File | Nghiệm thu | Đích (scope) |
|---|---|---|---|---|---|
| C1 | Draft `proposed` không làm reference bước sau, nên không lan truyền quá 1 frame | `HumanSeed` (chỉ do người xác nhận) tách khỏi `DraftFrame`. Mỗi bước nhận seed **hoặc** draft trước; giữ `humanSeed`, `parent`, `hops`, `method`, `configHash`, `generation`; tracker không suy visibility; `lost` là trạng thái hấp thụ; điểm Outside ở seed không tính là mất dấu; gặp khe frame thì dừng | `contract-proposal/lineage.ts`, `prototype/lineage.mjs` | `lineage.test.mjs` L1–L7; acceptance I5 | contracts, tracking, extension |
| C2 | Proposal không hiện trên frame đích: revision là bộ đếm theo lượt mở, draft bị xóa khi chuyển frame | `contentHash` của nhãn thay cho bộ đếm. `DraftStore` theo `(sequence, cvatFrame)`; chỉ hiện khi hash seed còn hiện hành, frame chưa có nhãn người, không nằm sau frame vừa sửa, đúng generation | `prototype/lineage.mjs` (`DraftStore`, `contentHash`) | L8, L9; acceptance I2, I3 | `extension/` |
| C3 | Chưa có đường XML/PNG → prediction → evaluator | `cvat_xml_to_vf50.py` (fail-closed, kiểm hướng BP1) → `run_offline.mjs` (kiểm SHA256/khe frame, cửa sổ 2 frame, từ chối seed `pending_review`) → JSON vf50 strict + lineage sidecar | `prototype/cvat_xml_to_vf50.py`, `run_offline.mjs`, `png.mjs` | `test_cvat_xml_to_vf50.py` 3/3; chạy 120 frame synthetic | `benchmark/evaluation/`, `research/tracking/` |
| C4 | Evaluator cũ từ chối prediction dày, bỏ cả frame khi mất 1 điểm, chấm cả frame seed | E/V/coverage; NME trên điểm hợp lệ; **success@BP1** (≤5 px Visible, ≤20 px Occluded, chia \|E\|; điểm mất dấu tính là không đạt); common support; theo offset; normalizer = khoảng cách tâm mắt từ **gold**, thiếu thì đếm riêng | `prototype/eval_v2.py` | `test_eval_v2.py` 8/8 | `backend/app/benchmark.py`, `docs/BENCHMARK.md` (định nghĩa cần Lead duyệt trước khi chấm) |

## 2. Test nghiệm thu xuyên module (`acceptance/integration.test.mjs`)
Chạy trên bản merge main + PR38 + VF-046 với tracker thật và adapter thật. Audit ban đầu 03/12: **9/9 fail**. Sau Codex b43f307, báo cáo 7/9 probe nguyên bản pass. I4 cũ yêu cầu silently lost human seed bị thay bằng QC rejection và per-point loss của prediction; I5 cần StepTracker thật từ Quang. Giữ test lịch sử để tái lập, không coi tiêu chí cũ là gate mới.

| Test | Hiện tại | Phần cần sửa |
|---|---|---|
| I1 ×4 | Session PR38 từ chối M0/M1/M2 và `copyBaseline` ("không được tự suy visibility") | session `extension/` |
| I2 | Draft bị xóa khi mở frame đích | DraftStore `extension/` |
| I3 | Quay lại frame có cùng nhãn nhưng revision khác | contentHash adapter |
| I4 | Một điểm ở `x = width` làm hỏng cả frame (adapter `<=`, session `>`, tracker `>=`) | regression mới: seed QC, predicted point lost riêng; tracker validation TV4 |
| I5 | Draft bước 1 không làm reference cho bước 2 | StepTracker/validation TV4 theo contract PR38 đã duyệt |
| I6 | `web_accessible_resources` thiếu `packages/qc-core/src/**` | manifest |

## 3. Tái lập
Cần Node 22+ và Python 3.11+ (chỉ stdlib). Build một checkout có tracker VF-046; với acceptance, dùng thêm bản merge có PR38. Ví dụ trong một worktree tạm, không phải worktree đang làm việc:
```powershell
git worktree add --detach ..\vf-check origin/main
cd ..\vf-check
git merge --no-edit origin/tracking/VF-046-optical-flow origin/lead/VF-048-integration origin/lead/VF-069-repo-maintenance   # bản merge thử, không push; nếu các PR đã merge thì dùng main mới nhất
npm install --no-audit --no-fund; npm run build
$env:VF_REPO = (Get-Location).Path
```
Từ thư mục `research/lead-handoff` của checkout này:
```powershell
cd prototype; node --test lineage.test.mjs; python -m unittest test_eval_v2 test_cvat_xml_to_vf50
node make_synthetic.mjs $env:VF_REPO <thư mục tạm>\SYN01          # 120 PNG 1280×720 tổng hợp, ~290 MB
node run_offline.mjs --repo $env:VF_REPO --batch <thư mục tạm>\SYN01 --seq SYN01 --out <thư mục tạm>\out
python eval_v2.py --gold <thư mục tạm>\SYN01\gold_sparse.json --pred M1=<thư mục tạm>\out\pred_SYN01_M1.json --seed-frame SYN01:3900
cd ..\acceptance; node --test integration.test.mjs                  # probe lịch sử: b43f307 báo 7 pass; I4 đã đổi quy tắc, I5 chờ Quang
cd ..\probes; python -I geometry_adversarial.py $env:VF_REPO\research\geometry   # cần PR39 trong checkout
python tools\check_md_links.py <repo root>                          # chạy từ research/lead-handoff
```
Prototype runner cũ có shim draft thành seed chỉ để thử toán học; **không dùng shim với dữ liệu thật**. Với batch thật: dùng runner StepTracker đã port/test, chỉ chạy trên máy và folder được cấp quyền, với seed `reviewed`. Output thật lưu ở Drive riêng, không vào Git.

## 4. Kết quả đã đo (synthetic, Node, i5-12500H — không phải DMD)
| Đo | Giá trị |
|---|---|
| 120 frame 1280×720, 119 bước | M0 5,4 s; M1 75,6 s (median 599 ms/bước); M2 84,6 s (666 ms/bước) |
| Bộ nhớ, cửa sổ 2 frame | RSS ≤ 160 MB, ArrayBuffers ≤ 85 MB |
| Hủy | 0,7–1,2 ms |
| Chi phí M1 | 85% nằm ở chuyển xám + pyramid của hai frame. `rgbaToGray` kiểm yield từng pixel 90 ms vs theo hàng 4,6 ms |
| Evaluator cũ vs v2 (M2, cùng file) | Cũ: lỗi với prediction dày; lọc tay còn NME 0,0174 trên 2/4 frame. v2: 0,0279 trên đủ 4 frame (coverage 0,92) |
| Gold thưa vs dày | M0 success@BP1 0,395 (4 frame) vs 0,055 (119 frame): chuyển động có chu kỳ làm gold thưa trông đẹp. Luôn báo theo offset |
| Geometry PR39, frame hợp lệ bị báo sai | Nhiễu 1 px / mắt 130 px: 0,7%. 1,5 px / 100 px: 61%. 2 px / 100 px: 98%. Ngáp (`mouth_open` 3): 100%. Cúi 25°: 100% |
| Geometry PR39, lỗi hợp hình dạng | Cả mặt trễ (như M0): 0% phát hiện. Môi dưới hoặc mí đứng yên: 1,7% |

## 5. Giới hạn
- Texture tổng hợp giàu chi tiết hơn da mặt; LK trên DMD có thể kém hơn nhiều.
- Probe geometry dùng lại template 3D của PR39 cho hình dạng, chỉ đổi điều kiện.
- Chưa chạy trong CVAT/trình duyệt. Worker/CSP, RAM tab CVAT, tham số `number` khi job có `startFrame > 0` chưa xác minh.
- `run_offline` dùng một shim nội bộ (đổi nhãn draft thành `seed` chỉ trong lời gọi tracker) cho tới khi validation VF-046 nhận `proposed`. Shim không bao giờ xuất draft dưới dạng reviewed.
- success@BP1 và normalizer là **ứng viên**, phải được ghi vào BENCHMARK và Lead duyệt trước khi chấm số chính thức.
