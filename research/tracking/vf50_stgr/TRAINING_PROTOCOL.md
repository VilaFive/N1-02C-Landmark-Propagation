# Training protocol

The original bounded protocol is [configs/protocol.json](configs/protocol.json). Local CUDA, PyTorch 2.9.1+cu128; CPU fallback; AdamW lr 0.004, clipping 1, batch 16, plateau scheduler, early stopping patience 4. R1: ten candidates, max16 epochs/90s each. R2: sixteen comparative trials, max12 epochs/60s; an equal-epoch control and one masked-reconstruction auxiliary run bring the total to 28 main runs. Actual summed training wall time 334.47s, within the 2700s ceiling. Dataset generation took 366.59s.

Seed17 screens architectures; full-model seeds29/43 and windows4/8/16/32, hidden32/64 budgets are measured in R2. Adjacent windows overlap only within each split. Checkpoints store model, optimizer, scheduler, torch/CUDA/loader RNG and source/config/dataset hashes. Resume equality with uninterrupted training is tested; incompatible metadata is rejected.

Loss terms: Huber position/residual, graph vector consistency, target-relative velocity/acceleration, masked visibility CE, heteroscedastic Gaussian NLL and independent five-class rejection CE. Empty masks give differentiable zero. Negative NLL and total loss values can be valid.

Development amendment recorded before calibration/locked opening: head-removal ablations are ineligible for the delivered four-supervised-head model. The unfiltered round2 winner removed visibility supervision; among fully supervised models the same utility selects window32. This is a disclosed dev eligibility amendment, not claimed as original preregistration. A 12-epoch control was added for fair removal comparisons; raw R1 uses up to16 epochs.
