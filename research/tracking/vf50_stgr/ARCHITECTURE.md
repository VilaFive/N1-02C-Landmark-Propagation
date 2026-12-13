# Architecture

Input is `[B,T,50,74]`: 37 measured values and 37 availability masks, plus separate immutable lineage. `features.py` is shared between training and inference. Target/eligibility/corruption labels are never arguments to the extractor; only the explicit seed coordinates are an input anchor.

`fb` and `coarse_margin` come from available M2 traces. The historical channel names `lk_residual`, `min_eigen` and `coarse_score` are **research patch proxies**: 9×9 patch SSD/eigenvalue at the measured NCC peak, not internal 21×21 LK residual/eigenvalue or the native coarse-search best score. The default tracker does not expose those native values for every successful point. Missing pixel/diagnostic measurements have zero availability; they are never reported as zero-error native diagnostics.

Seven BP1 groups and 47 undirected edges are parsed from the locked taxonomy. Message passing uses bounded tanh messages, reliability weighting and safe masked normalization. GAT, GRU, left-padded causal TCN and a small causal transformer are implemented. D10 has two graph layers; D1–D9 compare simpler encoders. Selected config: `{"spatial": "gnn", "temporal": "gru", "hidden": 16, "embedding": 4, "residual_limit": 0.25, "budget": 10000, "depth": 2}`; causal window 32.

Geometry V2 is an independently conditioned affine fit with IRLS, spread/rank, scale/reflection, leave-one-out and extrapolation guards. NCC/peak uniqueness/patch statistics are measured from actual rendered pixels. IoU was not retained: it is not independent evidence and has no demonstrated added value.

Four heads produce bounded normalized residual, V/O/Outside logits, bounded log variance and five rejection logits. Output coordinate is base plus residual times a valid seed scale. Missing base/scale/evidence abstains. Valid M2 is preserved exactly; recovery stays a separate review proposal and never propagates as seed.
