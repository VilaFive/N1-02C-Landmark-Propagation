# VF50-STGR — audit và thiết kế triển khai chờ duyệt

Ngày kiểm: **13/12/2026**, múi giờ Asia/Saigon. Trạng thái: **VERIFIED** cho audit dưới đây; **RESEARCH_ONLY** cho thiết kế; **BLOCKED** cho triển khai/huấn luyện STGR. Đây là kết quả Phase 0 theo yêu cầu, không phải tuyên bố hoàn thành hệ thống Deep Learning.

## 1. Danh tính, quyền và hiện trạng Git

Đã chạy `gh api user --jq .login`: `ThanhQuangPK03714`, khớp Tracking trong [PLAN §1](../../docs/PLAN.md). GitHub connector trả collaborator permission `write`. Quyền GitHub không thay quyết định giao nhiệm vụ, quyền dữ liệu hoặc phê duyệt model.

Sau `git fetch origin`:

| Mục | Kết quả trực tiếp |
|---|---|
| Branch/worktree hiện tại | `tracking/VF-046-optical-flow`; sạch trước audit |
| HEAD | `8eb6e3265d5b2410e1a6beb559f588b1703f2f54` |
| `origin/main` | `5de3dac811b9ca1f4599b624fa12d19147370ae1` |
| Merge base | `cbb60e72679afed3244bab4258e69dd3d537827f` |
| Ahead / behind main | **73 / 24**, từ `git rev-list --left-right --count HEAD...origin/main` |
| [PR #78](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/78) | OPEN, Draft, `mergeable=false`; không có comment/review trong timeline được connector trả về |
| [PR #79](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/79) | MERGED; merge commit `7b9f14fc5b851b52510f22b6f4507957d02a941e`; chỉ chọn lọc bốn tài liệu tracking |
| Tracking source hiện tại so với main | `git diff --stat origin/main HEAD -- packages/qc-core/src/tracking/` không có khác biệt |

Đã xem danh sách worktree; không chuyển branch hoặc sửa worktree khác. Không tạo branch STGR, merge, rebase, reset, stash, commit hay push. Số divergence trong các báo cáo 11/12 là lịch sử.

`docs/ARCHITECTURE.md` và `docs/CHECKPOINT_2026-12-11.md` thiếu trên branch hiện tại nhưng có trên main; đã đọc bằng `git show origin/main:<path>`, không checkout file về nhánh cũ. Checkpoint 11/12 trên main là nguồn điều phối ưu tiên hơn CHAT_HANDOFF 08/12 của nhánh hiện tại. Architecture trên main xác nhận VF50-STGR mới ở mức thiết kế.

Đã đọc tài liệu dự án/role, các tài liệu nghiên cứu được yêu cầu, bảy module tracking được chỉ định và đường thực thi/test liên quan. [DEEP_LEARNING_RESEARCH](DEEP_LEARNING_RESEARCH.vi.md) có trên branch tracking, chưa có model implementation. Tìm issue với `STGR OR "deep learning"` không trả kết quả; tìm PR `STGR` chỉ trả #78. Kết quả tìm kiếm này không loại trừ phê duyệt ngoài GitHub.

## 2. Gate quyền đang chặn

[AGENTS](../../AGENTS.md), PLAN và checkpoint hiện hành quy định branch mới do Lead duyệt; Codex chỉ tích hợp trong phân công hiện tại. Tại `origin/main:docs/CHECKPOINT_2026-12-11.md` §4, Quang được duyệt audit/evidence/regression và prototype geometry/IoU nhẹ độc lập; không model weights/dependency/runtime mới, không đổi tracker/extension/freeze, không tune gold/held-out. Role tracking còn ghi “Không train model”. [Nghiên cứu Deep Learning](DEEP_LEARNING_RESEARCH.vi.md) ghi rõ `BLOCKED` cho inference/training hiện tại.

Yêu cầu mới §3.1 cũng yêu cầu xác nhận Lead đã mở nhiệm vụ trước training, dependency, production hoặc branch tích hợp; nếu chưa có thì hoàn thành audit và thiết kế. Không tìm thấy quyết định mở VF50-STGR trong các nguồn đã kiểm. Vì vậy chưa viết neural model, tạo dataset train, chạy train/inference, tải checkpoint hoặc cài package. Báo cáo này là phần audit/thiết kế được yêu cầu rõ ràng, chỉ thêm tài liệu trong scope tracking.

### Gói quyết định để Lead xem xét

Lead PHai237 cần xác nhận riêng các nội dung sau; bảng này là đề xuất, chưa phải approval:

| Gate | Đề xuất cụ thể để duyệt |
|---|---|
| Nhiệm vụ/writer | Giao VF50-STGR research cho Quang; nếu Codex viết thuật toán, giao riêng quyền writer tại `research/tracking/vf50_stgr/` và bàn giao writer rõ ràng |
| Branch | `tracking/VF-046-vf50-stgr` từ main mới nhất; dùng worktree mới ở vùng ignored, bảo toàn branch/worktree cũ |
| Code scope | Research độc lập và tests trong `research/tracking/vf50_stgr/`; chỉ tái sử dụng selective tracking source đã ở main, không nhập toàn bộ PR #78 |
| Môi trường | PyTorch/NumPy đã cài, offline; pin phiên bản và manifest môi trường riêng; chưa xin thêm ONNX/runtime/root dependency |
| Dữ liệu | Synthetic tự dựng; chưa dùng bất kỳ DMD, gold, R02 hoặc holdout lịch sử nào để train/calibrate/chọn candidate |
| Ngân sách lượt đầu | CPU mặc định; một smoke run và tối đa hai vòng development, tổng tối đa 45 phút tính toán, dừng sớm khi chạm giới hạn; GPU chỉ dùng sau kiểm tương thích và duyệt ngân sách |
| Protocol | Lead/evaluator duyệt split, eligibility, tolerance, risk/recall gates trước train; chỉ evaluator độc lập mở locked test |
| Tích hợp | Chỉ adapter/proposal research; production, shared contract, model asset, package và CVAT là quyết định sau |

Không có quyền train DMD được xác minh. Quyền mở `04_tracking` không tự cấp quyền huấn luyện. Chưa mở Drive, folder dữ liệu thật, ảnh, nhãn, gold hoặc artifact R02 trong audit này. Chưa kiểm ACL/license/hash/mapping cho dataset train vì chưa có dataset train được giao; trạng thái **BLOCKED**, không suy quyền từ filesystem hay repo.

## 3. Cơ chế hiện có và khả năng tái sử dụng

- **M0** copy vị trí reference hợp lệ; không dùng pixel để theo chuyển động. **M1** coarse search rồi pyramidal LK. **M2** thêm backward LK/FB và ambiguity rejection theo effective config. Phải lưu config/hash thực, không mặc định M1/M2 chỉ khác FB.
- `image.ts` chuyển grayscale về thang `[0,1]`, giải LK trên patch và kiểm structure tensor. Min eigenvalue/conditioning không đạt thì dừng trước cập nhật; coarse pass không làm LK đủ điều kiện.
- Nếu forward fail, backward không chạy, FB là null. FB nhỏ chỉ chứng minh nhất quán vòng, không xác nhận correspondence semantic/visibility.
- StepTracker nhận human seed hoặc draft hợp lệ của frame trước, giữ human root/hash, generation và adjacent-frame lineage. Draft luôn là `proposed`/`lost`, visibility `unknown`; không đổi draft thành human seed. Lost tiếp tục null trong cùng segment; recovery cần protocol khác.
- Native correction/reseed/revision thay đổi phải làm stale downstream; kiểm hủy/stale cả trước và sau await. `motion-prior.ts` là robust median displacement opt-in, cần tối thiểu hai mẫu; không phải temporal neural model.
- **P1** tối ưu runtime/cache; **P2** đối chứng factorial FB/ambiguity và audit; **P3** accuracy/reference/photometric/retry candidates. Không có candidate nâng cao nào được hồ sơ hiện hành xác nhận vượt toàn bộ gate để bật mặc định.

`PointTrackingDiagnostic`/`StepPointTrace` có FB, coarse margin, displacement, failure stage và failure eigenvalue. **Không có đủ LK residual/min eigenvalue/coarse best score cho mọi điểm thành công** trong diagnostic mặc định. Feature extractor không được bịa các giá trị này hoặc coi null là zero-error: cần tính từ pixel riêng trong research, hoặc mask thiếu. Không sửa production chỉ để thêm feature khi chưa duyệt.

Geometry G1–G3 dựa trên chuyển động/fit similarity; conditioned affine thêm spread/condition, regularization, consensus, reflection, leave-one-out và extrapolation guard. NCC so patch thật; IoU giữa ROI geometry và ROI NCC không là bằng chứng độc lập vì search đã quanh geometry. Prototype cũ thiếu pixel-rendered benchmark đại diện và calibration. Phase 2 có false acceptance cao; graph R1 trùng local R1; nhiều score chỉ là scalar fixture. Không đưa nguyên trạng prototype `NO_GO` vào production. Giữ implementation cũ làm comparator lịch sử, không mở lại holdout để chọn STGR.

## 4. Phát hiện audit: carriedLoss mất episode đã kết thúc

Trong `phase2-recovery.mjs:analyzeFailureSequence`, gặp `stage="ok"` đặt lại `count=0`; `carriedLoss` chỉ được push khi kết thúc toàn bộ chuỗi. Điều này bỏ mất carried-loss của episode đã hồi phục, và chỉ còn đếm episode cuối. Test hiện có chỉ kiểm loss ở cuối chuỗi nên không phát hiện.

Reproducer trực tiếp, synthetic, không sửa file:

```javascript
import {analyzeFailureSequence} from './research/tracking/phase2-recovery.mjs';
const out = analyzeFailureSequence([
  {semanticId:7, frame:0, stage:'ok'},
  {semanticId:7, frame:1, stage:'first-loss'},
  {semanticId:7, frame:2, stage:'carried-loss'},
  {semanticId:7, frame:3, stage:'ok'},
]);
console.log(out.carriedLoss); // Kết quả thực: []; cần giữ count=1.
```

`stageCounts['carried-loss']` vẫn là 1 nhưng `carriedLoss` rỗng, nên hai aggregate không nhất quán. Đây là lỗi analyzer research, không chứng minh lỗi StepTracker production. Không sửa hoặc relabel benchmark lịch sử trong audit. Trước khi tái sử dụng: duyệt revision mới, tách episode counter khỏi total counter, group/sort/validate sequence-face-generation-frame-ID; test một/nhiều episode kết thúc bằng ok, loss cuối chuỗi, seed Outside, gap/reseed và duplicate/out-of-order. Không dùng analyzer này để tạo training labels hiện tại.

## 5. Topology đã xác minh từ nguồn BP1

Đã parse SVG của `scripts/vf50_bp1_labels.json`, map `data-node-id` cục bộ sang `data-label-name` semantic; không coi node ID SVG là semantic ID. Kết quả: **50 ID 0–49, 7 nhóm, 47 cạnh vô hướng**, không có cạnh liên nhóm. SHA256 của file code taxonomy: `d3dcc80307cb72b7485ce6847908121510f620f1d1e6f9aa6c5d43c462747ea4`.

| Nhóm | ID | Cạnh chuẩn |
|---|---|---|
| Mày trái người | 0–4 | Chuỗi kề 0→1→2→3→4 |
| Mày phải người | 5–9 | Chuỗi kề 5→6→7→8→9 |
| Sống mũi | 10–13 | Chuỗi kề 10→11→12→13 |
| Mắt trái người | 14–21 | Chuỗi kề và cạnh đóng 21–14 |
| Mắt phải người | 22–29 | Chuỗi kề và cạnh đóng 29–22 |
| Môi ngoài | 30–41 | Chuỗi kề và cạnh đóng 41–30 |
| Môi trong | 42–49 | Chuỗi kề và cạnh đóng 49–42 |

Self-loop của message passing là lựa chọn kiến trúc ghi riêng, không tính thành cạnh BP1. Cross-group edges chỉ là ablation candidate riêng. Bên trái/phải theo giải phẫu người lái; không đảo ID theo tọa độ ảnh.

## 6. Thiết kế implementation để review — chưa có code/model

### Input, features và masks

Research adapter chỉ đọc input theo lineage hiện có; tách rõ predictor payload khỏi target/evaluator payload. Input gồm pixel gốc, original/CVAT frame mapping, M2 snapshot bất biến, diagnostic, human anchor, base hợp lệ và metadata identity/revision/generation/config. GT/eligibility/corruption tag không thuộc payload inference.

Tensor `[B,T,50,C]` đi cùng feature-availability mask, observed-coordinate mask, base mask và temporal-valid mask. Zero padding trong tensor chỉ được dùng kèm mask; không deserialize padding thành tọa độ. API/output lost vẫn `null/unknown`. Outside, Unknown, Occluded và tracking failure có mask/ngữ nghĩa khác nhau.

| Feature | Cách tính causal dự kiến | Khi thiếu |
|---|---|---|
| Normalized xy/base xy | Tọa độ pixel chia W/H; base tách observed position | Mask position/base tương ứng |
| Displacement/velocity | Hiệu quan sát hợp lệ; velocity chia delta-frame/thời gian đã xác minh | Mask nếu mất một đầu hoặc có gap |
| Acceleration | Hiệu hai velocity hợp lệ trong cùng segment | Mask nếu thiếu lịch sử |
| M2 valid/missing/state | Đọc snapshot/state; unknown là lớp/mask riêng | Không tự suy visibility |
| FB/coarse margin | Đọc diagnostic thực cùng slot/revision | Availability=0 nếu chưa chạy |
| LK residual/eigenvalue/coarse score | Pixel research measurement đã định nghĩa hoặc diagnostic có thật | Availability=0, không bù số giả |
| Geometry residual/agreement | So base/fit với anchors hợp lệ, theo topology và conditioning | Mask nếu fit/scale thiếu |
| Patch quality/evidence | NCC/uniqueness/gradient từ patch pixel gốc, bounds hợp lệ | Reject recovery khi evidence bắt buộc thiếu |
| Time since valid/anchor age | Hiệu frame cùng sequence/identity/generation | Reset khi discontinuity |

Nếu dùng scale mặt cho residual/loss, phải có scale được định nghĩa và hợp lệ từ seed/observation inference; thiếu thì abstain. Normalizer NME của evaluator là nguồn GT độc lập, không chuyển sang input model. Không thay normalizer NME thiếu bằng W/H hoặc bbox.

### Model, outputs và safety

Pipeline đề xuất: feature projection + semantic embedding → masked spatial message passing → causal GRU hoặc left-padded dilated TCN → fusion → residual 2D, visibility logits, bounded log-variance 2D và rejection logits. GAT và causal Transformer là candidate riêng. Mask cả sender/receiver và attention; all-masked neighborhoods phải hữu hạn. Temporal padding không được cập nhật hidden state; future-frame perturbation phải không đổi prefix output.

`P_proposal = P_base + delta`; residual có giới hạn theo scale hợp lệ/config khóa trước. Geometry/anchor-relative base đều phải đúng identity, còn hạn, đủ conditioning và có pixel evidence. Missing/invalid base → abstain, không fallback coordinate head ngầm. M2 valid được giữ nguyên chính xác. Learned visibility chỉ là research output, không sửa annotation hoặc đổi lost thành Occluded.

Research result giữ riêng original M2, base/provenance, residual, proposal, raw uncertainty, rejection reason, model/config hash, semantic ID, driver, anchor hash, revision, generation. Không tạo HumanSeed, không cho proposal hồi phục thành reference của frame sau. Reset state khi sequence/driver/reseed/generation/revision/gap đổi; AbortSignal + stale check trước/sau inference; weights thiếu/malformed thì abstain. Native label luôn ưu tiên ở integration sau.

### Loss, training và dữ liệu

Loss gồm position Huber, residual Huber, geometry edge-vector consistency, temporal velocity/acceleration, QC visibility CE, bounded Gaussian/Laplace NLL và rejection CE. Mỗi loss có eligibility mask riêng, denominator ghi rõ; empty mask tạo differentiable zero, không chia zero. Geometry/temporal loss so quan hệ với target hợp lệ, không ép template hoặc phạt chuyển động nhanh đúng. Rejection targets do protocol synthetic/GT độc lập xác định; không lấy candidate confidence tự sinh nhãn. Báo class balance và gradient finite.

Synthetic renderer cần deformable VF50 với appearance/pixel thực, nhiều identity/texture/motion seeds; blur/noise/lighting/occluder/repeated texture/pose/bounds và negative candidate wrong-location. Chạy M0/M1/M2 hiện hữu từ đúng code/hash để lấy failure, không viết LK thay thế. Corruption/masking self-supervision là auxiliary, báo riêng với failure do M2 thật.

Đề xuất split đầu: 64 train, 16 dev, 16 calibration, 16 locked sequences, mỗi sequence 120 frame; **đây là quy mô đề xuất, chưa sinh dữ liệu**. Split theo synthetic identity/renderer-session trước tạo window; windows của cùng sequence không sang split khác. Manifest lưu generator/version/config/seed/checksum, BP1 topology hash và M2 effective config; evaluator giữ locked manifest. Không dùng holdout Phase 2/P3 đã xem hoặc R02 làm locked test mới.

Loader stream pixel/window thay vì giữ toàn dataset trên RAM/VRAM. Train loop cần config validation, deterministic seeds, optimizer/scheduler, clipping, finite-loss check, early stopping, checkpoint best/latest tách biệt, resume kèm optimizer/RNG/split/config hashes và refuse mismatch/overwrite. Artifact vào `checkpoints/`/`results/` ignored, không trong cây source. Model count thực dùng số parameter trainable sau instantiate; Tiny ≤10k, Small ≤50k, Extended ≤250k chỉ là budget, hiện **chưa có số tham số model thực**.

### Ablation, evaluator và gates đề xuất

B0/B1/B2 là M0/M1/M2 hiện hữu; B3 geometry standalone trên input mới; D1 MLP, D2 MLP+GRU, D3 MLP+TCN, D4 GNN, D5 GNN+GRU, D6 GNN+TCN, D7 GAT+temporal, D8 Transformer nhỏ, D9 multi-task. Đánh giá cùng slots/seed/split, báo tham số/runtime thực. Ablate spatial/temporal, geometry/temporal loss, uncertainty/rejection, image/motion features và windows 4/8/16/32 theo ngân sách được duyệt; không chạy hết ma trận trong ngân sách lượt đầu nếu không đủ. Chọn dev, calibrate riêng, freeze rồi independent locked evaluation một lần; failure giữ NO_GO.

Định nghĩa tại tolerance đã duyệt: TP=accepted eligible recovery đúng vị trí; WL=accepted eligible sai vị trí; FN=eligible không TP (kể cả WL); FA=accepted negative; TN=negative abstain. Precision=`TP/(TP+WL+FA)`; recall=`TP/N_eligible`; FAR=`FA/N_negative`; false-recovery fraction=`(WL+FA)/N_accepted`. Empty denominator là N/A. Tách coverage toàn bộ khỏi recovery coverage trên M2-lost. PCK tính lost eligible là fail; NME/common support báo cùng support/count/coverage, invalid normalizer vẫn giữ pixel/PCK/coverage.

Evaluator cần pixel mean/median/p95, NME/common NME, PCK@2/5/10, recovery precision/recall/F1, WL/FAR/identity errors, reappearance/drift, risk-coverage và uncertainty calibration; nhóm semantic/ID7/mày và các event synthetic tách riêng. Calibration của variance dùng empirical residual coverage/NLL, không gọi raw variance là probability. Sequence-bootstrap CI khi đủ mẫu; không bootstrap frame như sequence độc lập. Plots chỉ đọc CSV/JSON output có provenance.

Gates để Lead/evaluator chốt trước train: M2 valid preservation 100%, zero identity/semantic errors; mục tiêu precision ≥95%, FAR ≤5%, recovery recall ≥20% trên eligible M2-lost để loại always-abstain; báo CI và số mẫu tối thiểu do evaluator duyệt. Các ngưỡng này là **đề xuất chưa được duyệt/chưa đạt**, không thay gate sau locked test.

Export/runtime: sau nghiên cứu đạt gate mới chọn exact runtime/license/CSP/packaging. ONNX và ONNX Runtime chưa cài; không tự cài. TypeScript tiny-model inference là comparator research khả dĩ, cần parity theo tensor/mask/weights thực, CPU/browser p50/p95/load/memory/long sequence/cancel. Chưa có export, parity hoặc browser benchmark. Literature hiện hữu là tài liệu tham khảo, không xác nhận license exact asset; mọi external-model comparator cần pin code+weights/version/checksum/license và quyền tải riêng.

## 7. Môi trường đã kiểm trực tiếp

CPU Intel Core i5-12500H (12 core/16 logical), RAM 15.71 GiB. `nvidia-smi` thấy RTX 3050 Ti Laptop GPU, VRAM 4096 MiB, driver 621.47. Đây là inventory, chưa xác nhận CUDA/PyTorch execution hoặc ngân sách huấn luyện GPU.

Python 3.11.9; Node v22.17.1. Package metadata hiện có: torch `2.9.1+cu128`, numpy `2.2.6`, matplotlib `3.11.2`; `onnx` và `onnxruntime` không tìm thấy. Chỉ đọc import spec/distribution metadata, không import model hoặc chạy inference/training. Installed package không là phê duyệt sử dụng/dependency/license. Không cài tool mới.

## 8. Kiểm chứng thực tế trong lượt audit

| Lệnh/check | Kết quả mới, 13/12 |
|---|---|
| `npm test` | **PASS 377/377**, 0 fail/cancel/skip; duration 14576.4192 ms theo Node; bao gồm `npm run build` thành công |
| Tracking regression trong npm suite | **PASS 43/43**; là subset của 377, không cộng lần nữa |
| Bốn research suites dưới đây | **PASS 26/26**, 0 fail/cancel/skip; duration 169.0622 ms theo Node |
| Reproducer carriedLoss §4 | **VERIFIED DEFECT**, expected 1, actual `[]`; không phải test PASS |
| Parse topology BP1 §5 | **PASS**, 50 ID đầy đủ/47 cạnh/7 nhóm |
| `python scripts/check_scope.py --layout` | **PASS**, kiểm index đang có |
| `python scripts/check_scope.py --base origin/main --head HEAD --branch tracking/VF-046-optical-flow` | **PASS**, 144 changed files lịch sử; không chứng minh PR mergeable hoặc nhiệm vụ STGR được duyệt |
| `git diff --check` | **PASS** trên diff tracked; file audit mới cần kiểm riêng vì chưa stage |

Lệnh research đã chạy:

```powershell
node --test --test-reporter=spec research/tracking/geometry-recovery.test.mjs research/tracking/id7-diagnostic-fixture.test.mjs research/tracking/phase2-recovery.test.mjs research/tracking/p3-synthetic-metrics.test.mjs
```

Tổng **403 test hiện có PASS** (377+26). Mốc 69/69 trong handoff cũ tương ứng subset tracking 43 + research 26; không phải test STGR. Output research lưu tại `.local/vf50-stgr-audit-20261213-01/research-regression.txt` ignored; output npm và metadata có trong phiên công cụ, summary được lưu riêng ignored. Không chạy lại candidate benchmark, R02, pilot hoặc holdout.

Tests STGR (feature/mask/causality/loss-gradient/train-reload/resume/export/parity/memory/cancel) đều **BLOCKED_NOT_RUN** vì chưa có implementation/approval; không nằm trong skipped count của Node. Không có Python STGR suite để tuyên bố pass.

## 9. Evidence matrix và bàn giao

| Đầu ra được yêu cầu | Trạng thái thực tế |
|---|---|
| Phase 0 identity/Git/permission/source audit | **VERIFIED**, §1–4 |
| Kiến trúc/input-output/loss/data/split/train/evaluator/safety | **RESEARCH_ONLY**, thiết kế §6, chưa implement |
| Feature extractor, BP1 graph neural code | **BLOCKED**; chỉ topology nguồn đã xác minh §5 |
| MLP/GNN/GAT/GRU/TCN/Transformer và bốn heads | **BLOCKED**, chưa có model/parameter count thực |
| Synthetic renderer, manifest, training/inference pipeline | **BLOCKED**, chưa có dataset/run/checkpoint STGR |
| Training config và weights | **RESEARCH_ONLY** cho đề xuất; **BLOCKED** cho TRAINED |
| STGR benchmark, ablation, calibration, plots, ID7 recovery | **BLOCKED**, không có số đo/cải thiện STGR |
| Runtime/RAM/FLOPs/STGR model size | **BLOCKED**, chỉ hardware inventory đã đo |
| Export/browser inference/demo | **BLOCKED**, chưa có artifact/parity/browser evidence |
| M0/M1/M2 | Source hiện hữu; regression **VERIFIED**; aggregate R02 là báo cáo lịch sử, không đo lại |
| Geometry Recovery | **RESEARCH_ONLY / NO_GO** cho tích hợp theo handoff; test PASS không nâng thành GO |
| ID7 ảnh thật | **BLOCKED** cho xác minh nguyên nhân ảnh; fixture/code-path hiện hữu PASS |
| Production integration | **BLOCKED**, cần quyết định riêng sau evaluation/runtime gates |
| Commit/branch STGR/Draft PR mới | **BLOCKED**, chưa tạo; HEAD và PR hiện có ở §1 |
| Đóng góp mới trong lượt này | Audit quyền/Git/môi trường/topology, xác minh defect analyzer, regression và thiết kế triển khai cụ thể; không nhận là đóng góp neural model đã huấn luyện |

File mới duy nhất: `research/tracking/VF50_STGR_IMPLEMENTATION_AUDIT_20261213.vi.md`; không sửa tài liệu bàn giao đã merge, tracker, shared contract, dependency, CI hoặc settings. Chưa commit/push, nên không có commit SHA mới hay PR mới. Báo cáo ở working tree để review; logs ignored không là source deliverable.

Lead cần cung cấp quyết định giao nhiệm vụ/writer/branch và chốt gói quyền/protocol/ngân sách §2. Khi có quyết định đó mới triển khai research trong branch sạch; production integration và dữ liệu DMD vẫn có gate riêng. Hệ thống VF50-STGR **chưa hoàn thành và chưa được huấn luyện**.
