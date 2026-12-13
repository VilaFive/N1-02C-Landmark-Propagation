# Model card

Model `R2-window32` / VF50-STGR0.1.0, **5428 trainable parameters**, checkpoint SHA256 `bd9e6b54e0d4bbd848799d0a951b6f4ff0513c37d27b18a4a48d2e6e76e0a38f`. Selected from dev utility; all four heads supervised. Best checkpoint is reloaded for inference. Final training max12 epochs, actual 12; seed17; window32 (training videos24 frames, so the longest fully observed training context is24).

Use: research review proposals for synthetic lost landmarks with a valid affine base and pixel evidence. Unsupported: production annotation, DMD claims, automatic reappearance/identity association, clinical use, native Apply/Save, unconfirmed-seed propagation. Visibility logits are synthetic supervision only and are not accepted annotation labels. Uncertainty is a raw learned scale, not probability of correctness.

Research locked recovery precision 100.00%, recall 71.16%, FAR 0.00%; TP=4574, WL=0, FA=0, negative denominator=152. Detailed limitations and internal evaluation status are mandatory whenever these numbers are used.

Assets: checkpoint and custom JSON export stay local/private; no weights are in Git. Export is 245391 bytes including metadata/text overhead; JSON contains source FP32 weights, JavaScript arithmetic uses Number. Code uses existing installed PyTorch/NumPy/Matplotlib and repository tracker; no new root/runtime dependency or external pretrained asset.
