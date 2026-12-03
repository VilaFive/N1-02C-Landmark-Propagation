export function forwardBackwardError(original, returned) {
    if (!Number.isFinite(original.x) || !Number.isFinite(original.y) ||
        !Number.isFinite(returned.x) || !Number.isFinite(returned.y)) {
        return null;
    }
    const error = Math.hypot(original.x - returned.x, original.y - returned.y);
    return Number.isFinite(error) ? error : null;
}
export function passesForwardBackwardCheck(error, threshold) {
    return error !== null && Number.isFinite(threshold) && threshold > 0 && error <= threshold;
}
