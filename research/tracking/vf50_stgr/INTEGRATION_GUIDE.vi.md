# Hướng dẫn tích hợp

Adapter ở `packages/qc-core/src/tracking/vf50-stgr/index.ts` không được đăng ký vào production entry. `DEFAULT_RECOVERY_CONFIG.vf50StgrEnabled=false`; handler disabled trả exact baseline và không gọi model. Bật research bằng config đã calibration, provider feature74 channels và model version/config hash đã kiểm.

`proposeVF50Recovery(input, model, currentContext, signal, config)` nhận baseline bất biến, 50 slots/base/evidence/anchor visibility, valid seed scale, bounded causal feature window, native-ID set và lineage. Context phải đúng sequence/driver/frame/revision/generation/seed/config; kiểm lại sau await. Model missing/throw, stale/cancel, malformed IDs/nonfinite input fail closed. Native annotation wins; valid M2 không sửa. Lost/null vẫn giữ trong baseline; chỉ `proposals[]` có state recovery-proposal, visibility unknown, humanReviewRequired=true, autoApply=false. Không có writer/Save/seed factory.

Research JSON runtime cung cấp `runModel` và `summarizeLast(output,scale)`; provider chuyển flat tensor sang `[T][50][74]`, kiểm asset và calibration hash, không tự fetch model ngoài gói được duyệt. JS runtime dùng feature tính trước; browser feature extraction và liên kết approved native anchor là integration task riêng. Python RecoverySession/FeatureExtractor reset khi sequence/driver/generation/seed/revision/gap đổi và cache hữu hạn.

Lead chỉ nối sản phẩm sau evaluator độc lập, dữ liệu được cấp quyền, runtime/browser/CSP/license/packaging, Stop/reseed/stale/native checks và nghiệm thu người gán. Không tự cấp grant hoặc nâng trạng thái thành production-ready từ test synthetic.
