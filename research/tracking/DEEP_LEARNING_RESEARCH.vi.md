# Nghiên cứu Deep Learning cho tracking VF50

**Cập nhật nguồn:** 11/12/2026 · **Trạng thái:** `RESEARCH_ONLY`, `NOT_MEASURED` trên DMD.

Phạm vi lượt này là literature review và thiết kế. Không tải checkpoint, dependency/weights, không train/fine-tune/inference, không gửi dữ liệu ra ngoài, không thêm model vào extension.

## So sánh các hướng point tracking

| Hướng | Khả năng khớp đầu vào VF50 | Bằng chứng/giới hạn | Rào cản hiện tại |
|---|---|---|---|
| **TAPIR** | Seed một/vài query points; matching per-frame kết hợp temporal refinement; trả vị trí cùng ước lượng visibility/occlusion và hỗ trợ tái tìm sau che khuất. Có thể giữ 50 query ID bằng thứ tự truy vấn có mapping tường minh. | Paper đánh giá trên TAP-Vid; không tương đương landmark giải phẫu mặt, BP1 hay DMD. | Checkpoint/runtime/CPU/browser và quyền model asset phải kiểm riêng; official repo code Apache-2.0 không tự chứng minh mọi checkpoint/weights có cùng license. |
| **TAPNext** | Mô hình causal sinh track từng frame bằng forward pass token; phù hợp nghiên cứu online/latency, giữ query identity về thiết kế. | Website báo TAP-Vid DAVIS/Kinetics và độ trễ GPU H100/V100; không có kết luận CPU/browser hay VF50. | Cần benchmark CPU/wasm, kích thước weights/VRAM/RAM, latency sequence dài, license exact checkpoint và visibility calibration. |
| **TAPNext++** | Bản mới hơn chính thức của TAPNext; recurrent transformer với ViT/SSM blocks, train chuỗi 1,024 frame, mục tiêu cải thiện long-horizon, occlusion và re-detection. Đây là ưu tiên literature spike cho online recovery. | Paper/project báo TAP benchmark, gồm AJ_RD và kết quả RoboTAP/PointOdyssey; test lại trên VF50 vẫn bắt buộc. Công bố tốc độ là H100/GPU, không CPU/browser. | Repo chính thức hiện ghi checkpoint TAPNext++ theo Apache-2.0 và maintainer đã xác nhận trong issue; vẫn phải pin đúng file, revision và checksum nếu xin spike. Browser/local runtime chưa xác nhận. |
| **CoTracker3** | Joint multi-point transformer, online/offline; có thể nhận query VF50 đồng thời, khai thác tương tác điểm và theo dõi qua occlusion. | Paper/site báo hiệu quả tốt trên TAP-Vid và qualitative occlusion recovery; domain khác DMD. | Repo nêu phần lớn code CC BY-NC 4.0; checkpoint model card cũng CC BY-NC 4.0. Đây là chặn phân phối thương mại đến khi pháp lý duyệt; code và weights phải xét riêng. |

CoTracker3 tự mô tả online/offline point tracking, pseudo-labeling trên video không nhãn và code/checkpoint công khai; upstream ghi phần lớn code theo CC BY-NC 4.0, còn model card cũng ghi `cc-by-nc-4.0` ([repo chính thức](https://github.com/facebookresearch/co-tracker), [project/paper](https://cotracker3.github.io/), [model card](https://huggingface.co/facebook/cotracker3)). TAPIR định nghĩa output vị trí/visibility và xử lý occlusion/reappearance ([paper ICCV 2023](https://openaccess.thecvf.com/content/ICCV2023/papers/Doersch_TAPIR_Tracking_Any_Point_with_Per-Frame_Initialization_and_Temporal_Refinement_ICCV_2023_paper.pdf), [repo TAP](https://github.com/google-deepmind/tapnet)). TAPNext dùng causal token decoding ([project ICCV 2025](https://tap-next.github.io/)); TAPNext++ là checkpoint/method mới hơn, được công bố tại CVPR 2026 Findings, nhắm chuỗi dài và re-detection qua occlusion, với báo cáo benchmark gồm AJ_RD ([project chính thức](https://tap-next-plus-plus.github.io/), [repo TAP](https://github.com/google-deepmind/tapnet)). Repo TAP hiện ghi Apache-2.0 cho code và checkpoint TAPNext++; maintainer cũng xác nhận điều khoản trong [issue #164](https://github.com/google-deepmind/tapnet/issues/164). Đây chỉ giải quyết câu hỏi license công bố, không chứng minh quyền dùng data huấn luyện hoặc CPU/browser fit. Tốc độ công bố TAPNext/TAPNext++ là GPU. Không so các số này như một bảng accuracy chung: dataset, metric, hardware và protocol khác nhau.

## Dense optical flow và detector landmark

- **RAFT** dự đoán dense 2D flow bằng all-pairs correlation và recurrent updates. Có thể warp point/ROI khi LK thất bại vì motion lớn, nhưng không tự giữ semantic identity, occlusion label hay reappearance policy. Official implementation yêu cầu PyTorch/CUDA theo README và có pretrained weights riêng; code BSD-3-Clause không thay license checkpoint ([repo](https://github.com/princeton-vl/RAFT), [paper](https://arxiv.org/abs/2003.12039)).
- **GMFlow** biến flow thành global matching/correspondence rồi refinement; là một hướng đối chứng cho displacement lớn, nhưng vẫn dense flow chứ không phải query-point tracker ([repo chính thức](https://github.com/haofeixu/gmflow)). Độ trễ công bố trên GPU không suy ra tốc độ CPU/browser.
- **MediaPipe Face Landmarker** chạy trên WebAssembly và trả 478 mesh points/3D coordinates/blendshape, có thể làm proposal detector per frame; mapping 478→VF50-BP1 không chính danh, đặc biệt với bên trái/phải giải phẫu, profile/occlusion và điểm BP1 không trùng mesh vertex. Docs minh họa SDK tải WASM qua CDN và yêu cầu task model asset; browser support không đồng nghĩa browser-local offline bundle hoặc được phép thêm dependency ([Web docs](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web)). License SDK và model asset cần kiểm riêng.

## Thiết kế model VF50 tương lai

### Nhiệm vụ và biểu diễn

Ưu tiên **geometry residual recovery** thay vì ép model dự đoán mọi tọa độ:

```text
X[t, id] = [normalized_xy, displacement, velocity,
            M2_valid, FB_error, geometry_residual,
            neighbor_agreement, time_since_valid, missing_mask]
base[t, id] = M2 position, else approved geometry proposal
output = [delta_xy, visibility_logits, uncertainty, reject_score]
proposal = base + delta_xy
```

Node là ID 0–49 theo VF50-BP1; cạnh chỉ từ topology guideline được khóa cùng version, không hardcode theo khoảng cách pixel. Spatial encoder có thể là 1–2 lớp Graph Attention/Message Passing chia sẻ trọng số; temporal encoder causal TCN hoặc GRU trước Transformer nhỏ. So sánh parameter count/CPU cost trước khi giữ Transformer. Mặt/driver identity và generation nằm ngoài tensor như hard guards; model không được đổi ID. Dự đoán về landmark ngoài ảnh/lost phải đi qua rejection policy, không clamp/null giả.

### Loss và dữ liệu

`L = λpos Lpos + λgeom Lgeom + λtemp Ltemp + λvis Lvis + λunc Lunc`.

- `Lpos`: Huber trên tọa độ chỉ khi ground truth tọa độ hợp lệ; chuẩn hóa theo interocular distance/ảnh và mask Outside/null.
- `Lgeom`: residual/edge consistency theo nhóm giải phẫu; không áp cứng template để tránh xóa biểu cảm/pose.
- `Ltemp`: Huber velocity/acceleration hoặc trajectory consistency theo thời gian; không làm mượt nhanh hơn motion thật. Causal evaluation chỉ dùng frame quá khứ.
- `Lvis`: BCE/focal chỉ khi có nhãn visibility được reviewer QC; `unknown` không biến thành negative.
- `Lunc`: heteroscedastic Laplace/Gaussian NLL hoặc selective risk; hiệu chuẩn trên split riêng, không gọi heuristic score là probability.

Masked self-supervision có thể che ngẫu nhiên ID, skeleton, chuỗi liên tục, rồi đo reconstruction. Synthetic noise/outlier/pose/motion là auxiliary data; không thay held-out annotation. Pseudo-label tracker chỉ dùng nếu confidence source được lọc và đo; nếu không, model sẽ học lại lỗi M2. Không train trên gold/held-out hoặc dữ liệu chưa có license/ACL.

### Missing base, rejection và ngân sách model

Đây là thiết kế nghiên cứu, chưa phải model đã cài hoặc đã train. Giữ tensor có mask tường minh: `X ∈ R^(T×50×C)`, `M_valid ∈ {0,1}^(T×50)` và `M_state` riêng cho trạng thái Visible/Occluded/Outside/Unknown nếu có nhãn hợp lệ. Không mã hóa missing/null thành `(0,0)`. Tọa độ và vector chuyển động được chuẩn hóa theo kích thước ảnh và một scale mặt hợp lệ; scale thiếu hoặc không dương phải tạo mask, không thay bằng bbox/giá trị mặc định.

Nếu M2 có điểm hợp lệ thì proposal của model không được thay thế nó. Nhánh recovery chỉ được gọi cho slot mất dấu và giữ riêng `baseline`, `geometry_base`, `residual`, `uncertainty`, `visibility` và `reject`. Khi geometry base không có, chỉ xét anchor-relative propagation nếu còn seed/anchor người xác nhận hợp lệ, đúng face/sequence/generation, đủ gần theo giới hạn đã duyệt và có quan sát ảnh hỗ trợ. Nếu điều kiện đó không đủ, abstain. Một coordinate head độc lập là candidate riêng: chỉ được xem xét khi có ground truth tọa độ phù hợp và protocol huấn luyện riêng; không dùng nó để lấp null bằng tọa độ tùy tiện.

Loss candidate:

```text
L = λpos Lpos + λres Lres + λgeo Lgeo + λtemp Ltemp
  + λvis Lvis + λunc Lunc + λrej Lrej
```

- `Lpos`: Huber trên tọa độ target hợp lệ; `Lres`: Huber trên residual so với base hợp lệ. Mask ngoài ảnh, null, sai identity và unknown.
- `Lgeo`: consistency của cạnh trong topology VF50-BP1 đã pin; mask cạnh khi một đầu không hợp lệ. Không ép độ dài cứng để bảo toàn biểu cảm và biến dạng không cứng.
- `Ltemp`: causal velocity/acceleration trên đoạn liên tục đã xác nhận; không phạt qua mất dấu, đổi identity hoặc khoảng trống thời gian.
- `Lvis`: BCE/focal chỉ trên visibility đã QC; unknown bị mask, không xem là Occluded.
- `Lunc`: Gaussian/Laplace heteroscedastic NLL cho residual; kiểm calibration trên split riêng. Log-variance phải bị chặn số học và được audit NaN/Infinity.
- `Lrej`: nhị phân/multi-class cho `accept`, `wrong-location`, `negative/invalid`, `identity-ambiguous` và `insufficient-evidence`. Nhãn chỉ sinh từ protocol có ground truth/negative synthetic được định nghĩa trước, không lấy score của chính candidate làm nhãn. Dùng sampling/trọng số lớp đã khóa để model không đạt điểm tốt bằng cách luôn abstain hoặc bằng cách bỏ qua lớp hiếm.

Không chọn `λ` hoặc ngưỡng acceptance trên locked holdout. Sau train, đặt calibration split theo sequence/subject; báo risk-coverage curve, precision/recall theo từng loại lỗi, bootstrap CI theo sequence và tỷ lệ sai identity. Ngưỡng cần Lead duyệt trước khi chạy xác nhận; nếu risk mục tiêu không đạt ở coverage hữu dụng thì giữ NO_GO. Confidence/uncertainty là đầu ra chưa hiệu chuẩn cho đến khi phép calibration được đánh giá độc lập.

Thứ tự ablation ít rủi ro: MLP residual chia sẻ theo ID làm baseline; thêm GRU/TCN causal; thêm graph message passing với topology BP1; sau cùng mới thử GAT/Transformer. Các ngân sách thăm dò trước benchmark là `≤10k`, `≤50k` và `≤250k` tham số học được; đây là giới hạn thiết kế, không phải số model đã tạo. FLOPs phải được tính từ graph/sequence shape đã pin và kiểm bằng profiler; latency, RAM, model size và FLOPs hiện đều `NOT_MEASURED`. Chỉ giữ nhánh graph/temporal nếu cải thiện false-recovery risk ở coverage tương đương so với MLP, rồi mới cân nhắc browser/CPU spike.

Training augmentation cần mô phỏng single-ID/semantic-group/contiguous-time masking, neighbor outlier, coordinate noise, motion reversal, non-rigid deformation, blur/texture ambiguity và occlusion. Split theo video/subject/session, không chia frame liền kề ngẫu nhiên. Synthetic image feature phải được tính từ pixel fixture thực; không đưa nhãn eligibility, loại corruption hoặc oracle coordinates vào inference features. Những fixture này chưa được tạo trong checkpoint hiện tại.

## Protocol trước khi xin tích hợp

1. Chốt task: seeded point tracking vs missing-point recovery vs per-frame landmark detector; đây là ba bài toán khác nhau.
2. Chốt BP1 map, face association, visibility/lost policy, causal setting, exact model/code/weights/checksum/license, browser asset packaging.
3. Đăng ký dev/locked split và evaluator độc lập. So M2, geometry, learned tracker, geometry+learned residual trên đúng cùng slots; metric gồm PCK@2/5/10, pixel/NME, coverage, precision/risk-coverage, loss/reappearance, wrong-ID/face, runtime p50/p95, RAM.
4. Chạy synthetic trước; sau khi ACL được xác nhận chỉ dev data được phép. Không tune held-out. Báo cáo dataset/protocol benchmark gốc riêng (TAP-Vid không chứng minh DMD).
5. Kiểm offline browser execution, CPU fallback, cancellation/stale guard, memory theo chuỗi dài, không network egress, native-label precedence và human review. Chỉ sau đó xin Lead duyệt integration/build/pilot riêng.

**Ưu tiên nghiên cứu:** TAPNext++ trước cho query tracking online dài hạn/re-detection; TAPIR làm phương án baseline dễ diễn giải, TAPNext đời trước làm comparator; CoTracker3 là đối chứng mạnh nhưng license NC chặn phân phối cho đến khi được giải quyết. RAFT/GMFlow chỉ là flow hỗ trợ; MediaPipe chỉ là detector phụ trợ với mapping chưa có. Đây là thứ tự literature/spike, không phải khuyến nghị triển khai đã nghiệm thu. Cần Lead duyệt exact branch/task, split/ACL/evaluator, runtime/dependency, model+weights license, acceptance/risk budget và quyền integration. `BLOCKED` cho inference/training hiện tại.

## Tình trạng và nguồn được kiểm tra 11/12/2026

- TAPNext++ paper mô tả tracking online frame-by-frame, chuỗi train 1,024 frame, re-detection qua che khuất/rời ảnh và metric AJ_RD; các số paper là benchmark point tracking công bố, không phải dự đoán VF50 ([paper](https://tap-next-plus-plus.github.io/static/papers/paper.pdf), [README model/checkpoint](https://github.com/google-deepmind/tapnet/blob/main/tapnet/tapnextpp/README.md)).
- Repo TAP ghi code và checkpoint được liên kết trong README theo Apache-2.0; maintainer trả lời rõ vấn đề checkpoint trong [issue #164](https://github.com/google-deepmind/tapnet/issues/164). Pin file/revision/hash và xác minh lại trước mọi tải; không tải trong lượt này.
- CoTracker3 upstream mô tả online/offline mode và ghi phần lớn repository theo CC BY-NC; CPU khả dụng với task nhỏ theo README nhưng đây không chứng minh tốc độ đủ cho 50 điểm/chuỗi VF50 ([README](https://github.com/facebookresearch/co-tracker)).
- RAFT và GMFlow vẫn là dense-flow candidates, không có semantic identity/occlusion policy VF50; mọi code/weight license và CPU cost phải kiểm theo exact release trước khi xin tích hợp ([RAFT](https://github.com/princeton-vl/RAFT), [GMFlow](https://github.com/haofeixu/gmflow)).
- Không có kiểm tra model checkpoint, RAM/VRAM, FLOPs, browser/WASM hoặc latency trong lượt này. Không có training, inference, download, dependency hay pixel-rendered benchmark.
