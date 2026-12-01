/** Naive adjacent-frame control, not image-based tracking. */
export function copyBaseline(seed, target, width, height) {
    if (!Number.isInteger(seed.key.frameIndex) || seed.key.frameIndex < 0 || target.sequenceId !== seed.key.sequenceId || target.frameIndex !== seed.key.frameIndex + 1 || !target.revision || width !== seed.width || height !== seed.height || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
        return { status: "unavailable", reason: "Frame identity, order or dimensions differ" };
    if (seed.faces.some(face => face.points.some(p => p.state !== "seed" && p.state !== "corrected")))
        return { status: "unavailable", reason: "Expected human-reviewed seed" };
    return { status: "available", frame: { ...seed, key: { ...target }, algorithm: "copy-baseline-v1", faces: seed.faces.map(face => ({ ...face, points: face.points.map(p => {
                    const pos = p.position;
                    const valid = pos !== null && p.visibility !== "outside" && Number.isFinite(pos.x) && Number.isFinite(pos.y) && pos.x >= 0 && pos.x < width && pos.y >= 0 && pos.y < height;
                    return { ...p, position: valid && pos ? { ...pos } : null, visibility: "unknown", state: valid ? "review" : "lost" };
                }) })) } };
}
