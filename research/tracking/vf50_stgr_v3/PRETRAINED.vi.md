# Đối chứng pretrained — kiểm tra ngày 13/12/2026

Trạng thái: **BLOCKED_ASSETS_NOT_APPROVED**, chưa inference. Không cài package, tải weights, gọi torch.hub hoặc chuyển ảnh ra ngoài. `pretrained.py` chỉ chuẩn bị 50 query theo thứ tự seed và chặn inference; chưa là một tracker đã chạy. Offline cần protocol được Lead duyệt riêng.

| Nội dung | CoTracker3 | TAPIR |
|---|---|---|
| Upstream đã kiểm | `facebookresearch/co-tracker` revision `82e02e8029753ad4ef13cf06be7f4fc5facdda4d` | `google-deepmind/tapnet` revision `ceedd60bb9f6c9f7c74796e4445aff6c6ddf7c9b` |
| Code/license | Phần lớn CC BY-NC 4.0; components có license riêng | Apache 2.0, trừ materials/datasets có điều kiện riêng |
| Weights | README liệt kê checkpoints; chưa tải, chưa có hash/receipt cho artifact cụ thể nên chưa xác nhận riêng từng weights | README hiện ghi các checkpoints được liên kết, gồm TAPIR/BootsTAPIR, Apache 2.0; chưa tải/hash artifact cụ thể |
| Chọn model | `cotracker3_online`, checkpoint online, không thay bằng model offline | causal TAPIR/BootsTAPIR; không dùng standard whole-video mode làm số causal |
| Query | `[1,50,3]`, `(t,x,y)` pixel gốc, `grid_size=0`, không support grid thay ID | `[1,50,3]`, `(t,y,x)` tại kích thước input; phải đổi cả ảnh/query nếu resize |
| Output | tracks `[B,T,N,2]`; visibility/confidence chỉ là evidence | tracks `[B,N,T,2]`, occlusion/expected_dist logits chỉ là evidence |
| Runtime dependency | PyTorch/TorchVision theo hướng dẫn upstream; demo còn imageio/ffmpeg/matplotlib; `setup.py` không khai báo toàn bộ inference requirements | Bản PyTorch import `tree`/tapnet modules; default inference requirements còn JAX/Haiku/chex/optax… Không mặc định cần cài toàn bộ JAX cho bản Torch |
| Causal caveat | Online API dùng window/chunk `2*step`; chỉ phát hành khi toàn bộ chunk đã đến, ghi latency. Không gán output hồi tố là zero-latency causal | Causal model/config/context khác standard; phải kiểm state và future perturbation bằng weights thật |
| GPU/VRAM | Upstream khuyến nghị GPU; chưa có đo local nên không cam kết vừa 4 GB | Chưa có đo local nên không cam kết vừa 4 GB; query chunk size là tham số cần profile |

GPU local kiểm bằng PyTorch: RTX 3050 Ti Laptop, 4095 MiB. Torch `2.9.1+cu128` và NumPy `2.2.6` hiện có. Không dùng số VRAM hoặc benchmark của model khác để tuyên bố hai đối chứng này chạy được.

Để tiếp tục cần phê duyệt source/weights cụ thể, license/receipt, vị trí local và SHA256; nếu thiếu package thì xin đúng dependency nghiên cứu, không sửa production. Sau đó mới viết và kiểm adapter inference với đúng 50 VF50 seed, test reappearance/full loss/distractor và đo latency/peak memory. Query adapter hiện không tự chọn face hoặc tự đổi semantic ID. License công khai không thay cho approval của dự án.

Nguồn đã đọc: [CoTracker README](https://github.com/facebookresearch/co-tracker/blob/82e02e8029753ad4ef13cf06be7f4fc5facdda4d/README.md), [license](https://github.com/facebookresearch/co-tracker/blob/82e02e8029753ad4ef13cf06be7f4fc5facdda4d/LICENSE.md), [predictor API](https://github.com/facebookresearch/co-tracker/blob/82e02e8029753ad4ef13cf06be7f4fc5facdda4d/cotracker/predictor.py), [setup](https://github.com/facebookresearch/co-tracker/blob/82e02e8029753ad4ef13cf06be7f4fc5facdda4d/setup.py); [TAP README/license weights](https://github.com/google-deepmind/tapnet/blob/ceedd60bb9f6c9f7c74796e4445aff6c6ddf7c9b/README.md#license-and-disclaimer), [Torch API](https://github.com/google-deepmind/tapnet/blob/ceedd60bb9f6c9f7c74796e4445aff6c6ddf7c9b/tapnet/torch/tapir_model.py), [requirements](https://github.com/google-deepmind/tapnet/blob/ceedd60bb9f6c9f7c74796e4445aff6c6ddf7c9b/requirements_inference.txt).
