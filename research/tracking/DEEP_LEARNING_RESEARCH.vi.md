# Nghiên cứu Deep Learning cho tracking VF50

**Cập nhật nguồn:** 11/12/2026 · **Trạng thái:** `RESEARCH_ONLY`, `NOT_MEASURED` trên DMD.

Phạm vi lượt này là literature review và thiết kế. Không tải checkpoint, dependency/weights, không train/fine-tune/inference, không gửi dữ liệu ra ngoài, không thêm model vào extension.

## So sánh các hướng point tracking

| Hướng | Khả năng khớp đầu vào VF50 | Bằng chứng/giới hạn | Rào cản hiện tại |
|---|---|---|---|
| **TAPIR** | Seed một/vài query points; matching per-frame kết hợp temporal refinement; trả vị trí cùng ước lượng visibility/occlusion và hỗ trợ tái tìm sau che khuất. Có thể giữ 50 query ID bằng thứ tự truy vấn có mapping tường minh. | Paper đánh giá trên TAP-Vid; không tương đương landmark giải phẫu mặt, BP1 hay DMD. | Checkpoint/runtime/CPU/browser và quyền model asset phải kiểm riêng; official repo code Apache-2.0 không tự chứng minh mọi checkpoint/weights có cùng license. |
| **TAPNext** | Mô hình causal sinh track từng frame bằng forward pass token; phù hợp nghiên cứu online/latency, giữ query identity về thiết kế. | Website báo TAP-Vid DAVIS/Kinetics và độ trễ GPU H100/V100; không có kết luận CPU/browser hay VF50. | Cần benchmark CPU/wasm, kích thước weights/VRAM/RAM, latency sequence dài, license exact checkpoint và visibility calibration. |
| **TAPNext++** | Bản mới hơn chính thức của TAPNext; recurrent transformer với ViT/SSM blocks, train chuỗi 1,024 frame, mục tiêu cải thiện long-horizon, occlusion và re-detection. Đây là ưu tiên literature spike cho online recovery. | Paper/project báo TAP benchmark, gồm AJ_RD và kết quả RoboTAP/PointOdyssey; test lại trên VF50 vẫn bắt buộc. Công bố tốc độ là H100/GPU, không CPU/browser. | README TAPNext++ trong repo chính thức xác nhận checkpoint phát hành theo Apache-2.0; browser/local runtime chưa xác nhận. |
| **CoTracker3** | Joint multi-point transformer, online/offline; có thể nhận query VF50 đồng thời, khai thác tương tác điểm và theo dõi qua occlusion. | Paper/site báo hiệu quả tốt trên TAP-Vid và qualitative occlusion recovery; domain khác DMD. | Repo nêu phần lớn code CC BY-NC 4.0; checkpoint model card cũng CC BY-NC 4.0. Đây là chặn phân phối thương mại đến khi pháp lý duyệt; code và weights phải xét riêng. |

CoTracker3 tự mô tả online/offline point tracking, pseudo-labeling trên video không nhãn và code/checkpoint công khai; upstream ghi phần lớn code theo CC BY-NC 4.0, còn model card cũng ghi `cc-by-nc-4.0` ([repo chính thức](https://github.com/facebookresearch/co-tracker), [project/paper](https://cotracker3.github.io/), [model card](https://huggingface.co/facebook/cotracker3)). TAPIR định nghĩa output vị trí/visibility và xử lý occlusion/reappearance ([paper ICCV 2023](https://openaccess.thecvf.com/content/ICCV2023/papers/Doersch_TAPIR_Tracking_Any_Point_with_Per-Frame_Initialization_and_Temporal_Refinement_ICCV_2023_paper.pdf), [repo TAP](https://github.com/google-deepmind/tapnet)). TAPNext dùng causal token decoding ([project ICCV 2025](https://tap-next.github.io/)); TAPNext++ là checkpoint/method mới hơn, được công bố tại CVPR 2026 Findings, nhắm chuỗi dài và re-detection qua occlusion, với báo cáo benchmark gồm AJ_RD ([project chính thức](https://tap-next-plus-plus.github.io/), [repo TAP](https://github.com/google-deepmind/tapnet)). TAP repo code và README TAPNext++ ghi Apache-2.0 cho code/checkpoint TAPNext++; điều này không chứng minh CPU/browser fit. Tốc độ công bố TAPNext/TAPNext++ là GPU. Không so các số này như một bảng accuracy chung: dataset, metric, hardware và protocol khác nhau.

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

## Protocol trước khi xin tích hợp

1. Chốt task: seeded point tracking vs missing-point recovery vs per-frame landmark detector; đây là ba bài toán khác nhau.
2. Chốt BP1 map, face association, visibility/lost policy, causal setting, exact model/code/weights/checksum/license, browser asset packaging.
3. Đăng ký dev/locked split và evaluator độc lập. So M2, geometry, learned tracker, geometry+learned residual trên đúng cùng slots; metric gồm PCK@2/5/10, pixel/NME, coverage, precision/risk-coverage, loss/reappearance, wrong-ID/face, runtime p50/p95, RAM.
4. Chạy synthetic trước; sau khi ACL được xác nhận chỉ dev data được phép. Không tune held-out. Báo cáo dataset/protocol benchmark gốc riêng (TAP-Vid không chứng minh DMD).
5. Kiểm offline browser execution, CPU fallback, cancellation/stale guard, memory theo chuỗi dài, không network egress, native-label precedence và human review. Chỉ sau đó xin Lead duyệt integration/build/pilot riêng.

**Ưu tiên nghiên cứu:** TAPNext++ trước cho query tracking online dài hạn/re-detection; TAPIR làm phương án baseline dễ diễn giải, TAPNext đời trước làm comparator; CoTracker3 là đối chứng mạnh nhưng license NC chặn phân phối cho đến khi được giải quyết. RAFT/GMFlow chỉ là flow hỗ trợ; MediaPipe chỉ là detector phụ trợ với mapping chưa có. Đây là thứ tự literature/spike, không phải khuyến nghị triển khai đã nghiệm thu. Cần Lead duyệt exact branch/task, split/ACL/evaluator, runtime/dependency, model+weights license, acceptance/risk budget và quyền integration. `BLOCKED` cho inference/training hiện tại.
