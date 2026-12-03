# DMD — acquisition and first evaluation dataset

Checked 01/12/2026. Official website: https://dmd.vicomtech.org/ (Download → Get download links). Current portals:
- Gaze & Hands (ưu tiên): https://opendatasets.vicomtech.org/di21-dmd-dataset-gaze/8433939e
- Drowsiness: https://opendatasets.vicomtech.org/di21-dmd-dataset-drowsiness/99e2fbd7
- Distraction: https://opendatasets.vicomtech.org/di21-dmd-dataset-distraction-rgb-ir/a268f10c
- Official repository/readme: https://github.com/Vicomtech/DMD-Driver-Monitoring-Dataset
- Contact: info-dmd@vicomtech.org
These are official distribution portal URLs, not direct MP4 links; browser JS required, public portal file listing not verified by chat; Lead's local Codex report confirms Gaze access and 3 archives. Follow portal terms/README; adult academic use only. No mirrors of withdrawn material or bypass. Current 2026 release RGB real-car only, excludes simulator/IR/depth. Official README subject allowlist: 1,5,6,7,9,10,13,14,23,28,29,33,36,37. Check current version/terms before acquiring. CC BY-NC-ND 4.0; attribute, no commercial use, no redistribution of modified material; confirm permission for clip sharing, CVAT uploads, screenshots/demo and labels with provider/mentor. Keep source videos intact locally; select temporal ranges, not upload modified clips without authorization. Each authorized member obtains data through permitted channel. Do not commit data even in private repo. No assumption public source grants access to school Online jobs. Ask mentor about authorized IR/grayscale material; synthetic grayscale from RGB is a distinct condition, not real IR, only internal testing if allowed.

## Dữ liệu đã kiểm (01/12)
Theo báo cáo kiểm tra local của Codex do Lead cung cấp:
- **Nguồn:** Lead được cấp quyền tải Gaze; 3 archive hoàn chỉnh, CRC/tar pass, giữ nguyên nguồn. Chỉ trích face MP4 và gaze JSON (~1,12 GB). Archive thứ tư được thấy khi kiểm local nhưng chưa kiểm tra hay đưa vào dùng.
- **Video:** 17.145 frame đã decode, RGB H.264 1280×720, ~29,76 FPS, timestamp tăng đều. Metadata gaze/blink không có VF50 trong phần đã kiểm.
- **Clip:** 10 khoảng ứng viên × 120 frame liên tiếp (~4,03 s). Lead đã xem contact sheet và duyệt S01/S02 làm dev. Hai clip cùng source/session nên **không** phải held-out độc lập. S01 gần chính diện, ổn định; S02 có thay đổi hướng đầu/nhìn và môi nhẹ.
- **Chưa xác nhận:** IR, thiếu sáng thật, ngược sáng mạnh, che landmark, quay nghiêng cực đoan. Tay ở tiền cảnh không được gọi là occlusion khi chưa chứng minh che landmark.

Dữ liệu ở root `data/DMD/gaze/`; `data/sequence_manifest.csv`, `data/inspection/BUILD_PHASE_INSPECTION.vi.md` và ảnh mẫu chỉ có trên máy Lead (không phải link cho người khác). `/data/` đã gitignore; kiểm lại trước mỗi commit, không copy data sang worktree hay push. Seed + 4 gold theo inventory, dùng frame index gốc, không giả định trùng với index CVAT. Không đưa file source, khóa subject/session chính xác, hash, contact sheet, ảnh/nhãn vào Git. Không tải/giải nén thêm khi chưa cần; Hùng tiếp quản inventory và chọn clip, không tải tự động. Quyền tải không đồng nghĩa quyền chia sẻ/upload: xác minh riêng trước khi tạo job hay gửi cho thành viên.

Các slot S01–S10 trong bảng bên dưới là điều kiện mục tiêu ban đầu, không phải danh sách điều kiện đã xác minh; inventory local mới là nguồn cho quan sát. S09/S10 chưa chứng minh thiếu/quá sáng; tay tiền cảnh chưa chắc che landmark. Gắn nhãn ca đúng theo chứng cứ.

## Team handoff
Đọc [DATA_HANDOFF.md](DATA_HANDOFF.md) trước khi chia sẻ bất cứ thứ gì: Drive restricted có quyền tracker/gold tách riêng, hoặc mỗi thành viên tự lấy dữ liệu local theo quyền được cấp. Không upload/phân phối lại DMD khi chưa được duyệt. Job CVAT hiện chỉ chạy localhost. Không chia sẻ credentials hay link cấp quyền.

## Selection (member 3 coordinates)
Download/select face-view RGB MP4 only, preferably multiple allowed subjects/sessions, no camera/driver switches within a clip. Start with 1 normal and 1 moving head; deliver local source file reference + timestamps/frame range to algorithm owner immediately. Keep source resolution, FPS, decoded ordering; verify exact frame index/timestamp and stride. Do not concatenate unrelated lab images or different shots. If video is long, use 3–5s temporal range in original file. Choose seed where driver's face can be labeled reliably; keep hard transitions later, no-face segments explicitly marked. No promise these conditions exist in downloaded files before inspection.
| Slot | Target condition | Priority source |
|---|---|---|
| S01 | Frontal/normal | Gaze |
| S02 | Small head movement | Gaze |
| S03 | Head turn/profile | Gaze |
| S04 | Bow/raise head | Gaze |
| S05 | Speech/open mouth | Distraction/Drowsiness |
| S06 | Blink/eyes closed | Drowsiness |
| S07 | Glasses/reflection | Any |
| S08 | Hand/object occlusion | Distraction |
| S09 | Low light | Any |
| S10 | Bright/backlight | Any |
Multi-label if needed; if actual dark/bright cases unavailable record missing, don't manufacture evidence. Optional grayscale/IR and synthetic exposure variants separately tagged; no modified data redistribution. Additional condition slots can be added later.
 
## Inventory and splits (local only)
Use benchmark/evaluation/sequence_manifest.schema.csv as blank column template; copy locally into approved storage (data/, datasets/ or private/, ignored by Git). Fields: anonymous sequence ID, source portal/file reference/allowed subject-session key, camera, modality, original width/height/FPS, start/end frame/time, stride and frame count, seed index, gold indices, multi-label conditions, dev/heldout/pilot split, annotator/reviewer/status, permission note. Record source file hash locally if possible, no personal identifiers in repo. Choose split by source subject/session/clip before tuning; do not mix neighboring frames across dev/held-out. If limited subjects, state limitations, never pretend independent generalization. Keep gold outside tracker/annotator pilot workspace. Use source range and frame mapping; if sampled playback differs, record explicit original indices. For CVAT, create approved local job from authorized material only and use VF-50 taxonomy, not mandatory job transfer. Verify metadata/permissions and mapping in CVAT.
 
## Annotation and evaluation
Per target clip one seed and four approximately spaced subsequent gold frames (e.g. 0,25,50,75,99 if 100 frames); adapt for short clips or failure events, record selection before comparing tracker, seed not scored as prediction. Gold hand annotated/independently reviewed from original image, no predictor as gold. Seed available to all methods, gold hidden; run every ordered frame, not only samples. Corrected user labels separate from gold and original predictions. Label per VF50_GUIDELINE including state and no-face cases; disagreements majority/mentor, mark unresolved. A real pilot separately covers all frames in selected short segment, manual vs assisted comparable scope/quality and timing; see BENCHMARK. Do not count every manual point as tracker error or estimate actual corrections from pixel distance alone. Use normalized research format CONTRACTS only on authorized local data. Member 5 asynchronous QC small batches; members 2/3/Lead backup independent reviewer. No real labels/images/videos or download credentials in Git. Batch layout, revision and review flow: [DATA_HANDOFF](DATA_HANDOFF.md); upload/review status: [CHAT_HANDOFF](CHAT_HANDOFF.md).
