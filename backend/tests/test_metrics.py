import numpy as np
import pytest
from app.metrics import mask_iou

def test_iou():
    a = np.array([[1, 1], [0, 0]])
    b = np.array([[1, 0], [1, 0]])
    assert mask_iou(a, a) == 1
    assert mask_iou(a, b) == pytest.approx(1 / 3)
    assert mask_iou(a, 1-a) == 0
    assert mask_iou(np.zeros_like(a), np.zeros_like(a)) is None

def test_invalid_masks():
    with pytest.raises(ValueError):
        mask_iou(np.zeros((2, 2)), np.zeros((3, 2)))
    with pytest.raises(ValueError):
        mask_iou(np.array([[2]]), np.array([[1]]))
