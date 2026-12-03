"""Offline VF-045 diagnostics for a proposed integer point in grayscale pixels."""

from dataclasses import dataclass
from math import hypot, sqrt
from statistics import pvariance


@dataclass(frozen=True)
class Quality:
    mean: float
    contrast: float
    dark: float
    bright: float
    laplacian_variance: float
    min_eigenvalue: float
    conditioning: float
    residual: float
    margin: float


def patch(image, center, radius):
    """Extract a complete patch in original pixels, or return None at a border."""
    x, y = center
    if not (radius <= y < len(image) - radius
            and radius <= x < len(image[0]) - radius):
        return None
    return tuple(tuple(row[x - radius:x + radius + 1])
                 for row in image[y - radius:y + radius + 1])


def residual(reference, candidate):
    differences = [(p - q) ** 2 for row, other in zip(reference, candidate)
                   for p, q in zip(row, other)]
    return sqrt(sum(differences) / len(differences))


def probe(reference, image, center, radius=6, offset=4):
    """Return metrics, or None when the patch or comparison ring is incomplete."""
    side = 2 * radius + 1
    if radius < 1 or offset < 1 or len(reference) != side or any(len(row) != side for row in reference):
        raise ValueError("Expected a square reference patch and positive radius and offset.")
    x, y = center
    if patch(image, center, radius + offset) is None:
        return None
    current = patch(image, center, radius)
    pixels = [value for row in current for value in row]
    laplacian = []
    xx = xy = yy = 0.0
    for j in range(1, len(current) - 1):
        for i in range(1, len(current[j]) - 1):
            left, right = current[j][i - 1], current[j][i + 1]
            up, down = current[j - 1][i], current[j + 1][i]
            gx, gy = (right - left) / 2, (down - up) / 2
            xx += gx * gx
            xy += gx * gy
            yy += gy * gy
            laplacian.append(left + right + up + down - 4 * current[j][i])
    count = len(laplacian)
    spread = hypot(xx - yy, 2 * xy)
    low = max(0.0, (xx + yy - spread) / (2 * count))
    high = (xx + yy + spread) / (2 * count)
    match = residual(reference, current)
    alternatives = (
        residual(reference, patch(image, (x + dx, y + dy), radius))
        for dx in (-offset, 0, offset)
        for dy in (-offset, 0, offset)
        if dx or dy
    )
    return Quality(
        sum(pixels) / len(pixels),
        sqrt(pvariance(pixels)),
        sum(v <= 8 for v in pixels) / len(pixels),
        sum(v >= 247 for v in pixels) / len(pixels),
        pvariance(laplacian),
        low,
        low / high if high else 0.0,
        match,
        min(alternatives) - match,
    )


def signals(quality):
    """Exploratory cutoffs for synthetic 8-bit fixtures at radius six."""
    if quality is None:
        return ("incomplete_patch",)
    checks = {
        "blur": quality.laplacian_variance < 100,
        "exposure": quality.dark >= 0.25 or quality.bright >= 0.25,
        "low_contrast": quality.contrast < 12,
        "texture": quality.min_eigenvalue < 45 or quality.conditioning < 0.08,
        "residual": quality.residual > 38,
        "ambiguity": quality.margin < 5,
    }
    return tuple(reason for reason, triggered in checks.items() if triggered)


def recommend(reasons, previous_stops):
    """Classify evidence for review, with a reseed request after two bad frames."""
    if not reasons:
        return "continue"
    if ({"incomplete_patch", "residual", "ambiguity"}.intersection(reasons)
            or len(reasons) >= 2):
        return "reseed" if previous_stops else "stop"
    return "warn"
