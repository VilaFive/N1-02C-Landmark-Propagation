import numpy as np

def mask_iou(prediction: np.ndarray, gold: np.ndarray) -> float | None:
    """IoU of two same-shaped binary masks; empty union is undefined."""
    p, g = np.asarray(prediction), np.asarray(gold)
    if p.ndim != 2 or p.shape != g.shape or not p.size:
        raise ValueError("Masks must be nonempty 2D arrays of equal shape")
    if not np.isin(p, [0, 1]).all() or not np.isin(g, [0, 1]).all():
        raise ValueError("Masks must be binary (0/1)")
    union = np.count_nonzero(np.logical_or(p, g))
    return float(np.count_nonzero(np.logical_and(p, g)) / union) if union else None
