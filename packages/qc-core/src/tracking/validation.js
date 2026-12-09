const VISIBILITIES = new Set(["visible", "occluded", "outside", "unknown"]);
function validKey(key) {
    return key !== null && key !== undefined &&
        typeof key.sequenceId === "string" && key.sequenceId.length > 0 &&
        Number.isSafeInteger(key.frameIndex) && key.frameIndex >= 0 &&
        typeof key.revision === "string" && key.revision.length > 0;
}
function sameKey(a, b) {
    return a.sequenceId === b.sequenceId && a.frameIndex === b.frameIndex && a.revision === b.revision;
}
function validFrame(frame) {
    if (!frame || !validKey(frame.key) ||
        !Number.isSafeInteger(frame.width) || frame.width <= 0 ||
        !Number.isSafeInteger(frame.height) || frame.height <= 0 ||
        !(frame.rgba instanceof Uint8ClampedArray)) {
        return false;
    }
    const bytes = frame.width * frame.height * 4;
    return Number.isSafeInteger(bytes) && frame.rgba.length === bytes;
}
function validVf50Identity(frame) {
    const faceIds = new Set();
    for (const face of frame.faces) {
        if (!face || typeof face.faceId !== "string" || face.faceId.length === 0 ||
            faceIds.has(face.faceId) || !Array.isArray(face.points) || face.points.length !== 50) {
            return "Invalid face identity or VF50 point count";
        }
        faceIds.add(face.faceId);
        const pointIds = new Set();
        for (const point of face.points) {
            if (!point || !Number.isInteger(point.semanticId) || point.semanticId < 0 || point.semanticId > 49 ||
                pointIds.has(point.semanticId)) {
                return "Invalid or duplicate semantic ID";
            }
            pointIds.add(point.semanticId);
        }
        if (pointIds.size !== 50)
            return "Incomplete VF50 semantic IDs";
    }
    return faceIds.size === frame.faces.length ? null : "Invalid face identity";
}
function validFrameRef(ref) {
    if (!ref || typeof ref.sequenceId !== "string" || ref.sequenceId.length === 0 ||
        !Number.isSafeInteger(ref.originalFrame) || ref.originalFrame < 0 ||
        !Number.isSafeInteger(ref.cvatFrame) || ref.cvatFrame < 0 ||
        !/^[0-9a-f]{64}$/i.test(ref.contentHash)) {
        return "Invalid human seed reference or SHA-256 content hash";
    }
    return null;
}
function validateHumanSeedReference(frame, ref) {
    if (frame.key.sequenceId !== ref.sequenceId || frame.key.frameIndex !== ref.cvatFrame) {
        return "Human seed frame identity differs from its reference";
    }
    const identityError = validVf50Identity(frame);
    if (identityError)
        return identityError;
    for (const face of frame.faces) {
        for (const point of face.points) {
            if ((point.state !== "seed" && point.state !== "corrected") || !VISIBILITIES.has(point.visibility)) {
                return "Human seed requires reviewed landmarks";
            }
            if (point.position === null) {
                if (point.visibility === "visible" || point.visibility === "occluded") {
                    return "Visible or occluded seed landmark is missing its position";
                }
            }
            else if (!Number.isFinite(point.position.x) || !Number.isFinite(point.position.y) ||
                point.position.x < 0 || point.position.x >= frame.width ||
                point.position.y < 0 || point.position.y >= frame.height ||
                point.visibility === "outside") {
                return "Invalid human seed coordinate; seed QC failed";
            }
        }
    }
    return null;
}
function validateDraftReference(frame) {
    const identityError = validVf50Identity(frame);
    if (identityError)
        return identityError;
    for (const face of frame.faces) {
        for (const point of face.points) {
            if (point.state !== "proposed" && point.state !== "lost") {
                return "Draft reference cannot be relabelled as a human seed";
            }
            if (point.visibility !== "unknown")
                return "Draft reference visibility must remain unknown";
            if (point.state === "lost") {
                if (point.position !== null)
                    return "Lost draft point must not have a position";
            }
            else if (!point.position || !Number.isFinite(point.position.x) || !Number.isFinite(point.position.y) ||
                point.position.x < 0 || point.position.x >= frame.width ||
                point.position.y < 0 || point.position.y >= frame.height) {
                return "Proposed draft point must have finite coordinates";
            }
        }
    }
    return null;
}
function validSeed(seed) {
    if (!seed || !validKey(seed.key) || seed.profile !== "vf50" ||
        !["mock", "offline", "live"].includes(seed.source) ||
        !Number.isSafeInteger(seed.width) || seed.width <= 0 ||
        !Number.isSafeInteger(seed.height) || seed.height <= 0 ||
        !Array.isArray(seed.faces) || seed.faces.length === 0) {
        return "Invalid VF50 seed frame";
    }
    const faceIds = new Set();
    for (const face of seed.faces) {
        if (!face || typeof face.faceId !== "string" || face.faceId.length === 0 ||
            faceIds.has(face.faceId) || !Array.isArray(face.points)) {
            return "Invalid or duplicate face ID";
        }
        faceIds.add(face.faceId);
        const pointIds = new Set();
        for (const point of face.points) {
            if (!point || !Number.isInteger(point.semanticId) || point.semanticId < 0 || point.semanticId > 49 ||
                pointIds.has(point.semanticId) || !VISIBILITIES.has(point.visibility) ||
                (point.state !== "seed" && point.state !== "corrected")) {
                return "Invalid, duplicate or unreviewed landmark";
            }
            pointIds.add(point.semanticId);
            if (point.position === null) {
                if (point.visibility === "visible" || point.visibility === "occluded") {
                    return "Visible or occluded seed landmark is missing its position";
                }
            }
            else if (!point.position || !Number.isFinite(point.position.x) || !Number.isFinite(point.position.y) ||
                point.position.x < 0 || point.position.x >= seed.width ||
                point.position.y < 0 || point.position.y >= seed.height ||
                point.visibility === "outside") {
                return "Invalid seed landmark coordinate";
            }
        }
    }
    return null;
}
export function validateTrackPair(input, signal) {
    if (!input || !validFrame(input.previous) || !validFrame(input.next)) {
        return "Invalid frame pixels or RGBA buffer length";
    }
    if (!signal || typeof signal.aborted !== "boolean") {
        return "Invalid AbortSignal";
    }
    const seedError = validSeed(input.seed);
    if (seedError)
        return seedError;
    const { previous, next, seed } = input;
    if (!validKey(previous.key) || !validKey(next.key) || !validKey(seed.key) ||
        !sameKey(previous.key, seed.key) ||
        previous.key.sequenceId !== next.key.sequenceId ||
        next.key.frameIndex !== previous.key.frameIndex + 1) {
        return "Frame identity, sequence or order differs";
    }
    if (previous.width !== next.width || previous.height !== next.height ||
        seed.width !== previous.width || seed.height !== previous.height) {
        return "Frame and seed dimensions differ";
    }
    return null;
}
export function validateStepReference(seed) {
    if (!seed || !validKey(seed.key) || seed.profile !== "vf50" ||
        !["mock", "offline", "live"].includes(seed.source) ||
        !Number.isSafeInteger(seed.width) || seed.width <= 0 ||
        !Number.isSafeInteger(seed.height) || seed.height <= 0 ||
        !Array.isArray(seed.faces) || seed.faces.length === 0) {
        return "Invalid VF50 step reference";
    }
    const faceIds = new Set();
    for (const face of seed.faces) {
        if (!face || typeof face.faceId !== "string" || face.faceId.length === 0 ||
            faceIds.has(face.faceId) || !Array.isArray(face.points)) {
            return "Invalid or duplicate face ID";
        }
        faceIds.add(face.faceId);
        const pointIds = new Set();
        for (const point of face.points) {
            if (!point || !Number.isInteger(point.semanticId) || point.semanticId < 0 || point.semanticId > 49 ||
                pointIds.has(point.semanticId) || !VISIBILITIES.has(point.visibility) ||
                !["seed", "corrected", "proposed", "lost"].includes(point.state)) {
                return "Invalid landmark identity or step state";
            }
            pointIds.add(point.semanticId);
            if (point.position === null) {
                if (point.visibility === "visible" || point.visibility === "occluded") {
                    return "Visible or occluded step landmark is missing its position";
                }
                if (point.state !== "lost" && point.state !== "seed" && point.state !== "corrected") {
                    return "Null step landmark must be lost";
                }
            }
            else if (!point.position || !Number.isFinite(point.position.x) || !Number.isFinite(point.position.y) ||
                point.position.x < 0 || point.position.x >= seed.width ||
                point.position.y < 0 || point.position.y >= seed.height ||
                point.visibility === "outside") {
                return "Invalid step landmark coordinate";
            }
        }
    }
    return null;
}
export function validateStepPair(input, signal) {
    if (!input || !validFrame(input.previous) || !validFrame(input.next)) {
        return "Invalid frame pixels or RGBA buffer length";
    }
    if (!signal || typeof signal.aborted !== "boolean") {
        return "Invalid AbortSignal";
    }
    const seedError = validateStepReference(input.seed);
    if (seedError)
        return seedError;
    const { previous, next, seed } = input;
    if (!validKey(previous.key) || !validKey(next.key) || !validKey(seed.key) ||
        !sameKey(previous.key, seed.key) ||
        previous.key.sequenceId !== next.key.sequenceId ||
        next.key.frameIndex !== previous.key.frameIndex + 1) {
        return "Frame identity, sequence or order differs";
    }
    if (previous.width !== next.width || previous.height !== next.height ||
        seed.width !== previous.width || seed.height !== previous.height) {
        return "Frame and seed dimensions differ";
    }
    return null;
}
/** Research-only validation for explicitly non-adjacent reference-to-target pairs. */
export function validateResearchReferencePair(input, signal) {
    if (!input || !validFrame(input.previous) || !validFrame(input.next)) {
        return "Invalid reference or target frame pixels";
    }
    if (!signal || typeof signal.aborted !== "boolean")
        return "Invalid AbortSignal";
    const referenceError = validateStepReference(input.seed);
    if (referenceError)
        return referenceError;
    const { previous, next, seed } = input;
    if (!validKey(previous.key) || !validKey(next.key) || !validKey(seed.key) ||
        !sameKey(previous.key, seed.key) || previous.key.sequenceId !== next.key.sequenceId ||
        next.key.frameIndex <= previous.key.frameIndex) {
        return "Reference and target identity or order differs";
    }
    if (previous.width !== next.width || previous.height !== next.height ||
        seed.width !== previous.width || seed.height !== previous.height) {
        return "Reference and target dimensions differ";
    }
    return null;
}
export function validateStepInput(input, signal) {
    if (!input || !validFrame(input.previous) || !validFrame(input.next)) {
        return "Invalid frame pixels or RGBA buffer length";
    }
    if (!signal || typeof signal.aborted !== "boolean")
        return "Invalid AbortSignal";
    if (signal.aborted)
        return "Tracking cancelled";
    const refError = validFrameRef(input.humanSeed);
    if (refError)
        return refError;
    const { previous, next, reference, humanSeed } = input;
    if (!reference || !validKey(reference.key) || reference.profile !== "vf50" ||
        !["mock", "offline", "live"].includes(reference.source) ||
        !Number.isSafeInteger(reference.width) || reference.width <= 0 ||
        !Number.isSafeInteger(reference.height) || reference.height <= 0 ||
        !Array.isArray(reference.faces) || reference.faces.length === 0) {
        return "Invalid VF50 step reference";
    }
    if (reference.key.sequenceId !== humanSeed.sequenceId ||
        reference.key.frameIndex < humanSeed.cvatFrame) {
        return "Step reference precedes or differs from the human seed";
    }
    const referenceError = reference.key.frameIndex === humanSeed.cvatFrame
        ? validateHumanSeedReference(reference, humanSeed)
        : validateDraftReference(reference);
    if (referenceError)
        return referenceError;
    if (!sameKey(previous.key, reference.key) ||
        previous.key.sequenceId !== next.key.sequenceId ||
        next.key.frameIndex !== previous.key.frameIndex + 1) {
        return "Frame identity, sequence or order differs";
    }
    if (previous.width !== next.width || previous.height !== next.height ||
        reference.width !== previous.width || reference.height !== previous.height) {
        return "Frame and reference dimensions differ";
    }
    return null;
}
export function validateStepOutput(frame, input, algorithm, reasons) {
    if (!frame || !validKey(frame.key) || !sameKey(frame.key, input.next.key) ||
        frame.profile !== "vf50" || frame.source !== input.reference.source ||
        frame.width !== input.next.width || frame.height !== input.next.height ||
        frame.algorithm !== algorithm || frame.faces.length !== input.reference.faces.length) {
        return "StepTracker returned an invalid target frame";
    }
    const referenceFaces = new Map(input.reference.faces.map(face => [face.faceId, face]));
    const outputFaces = new Set();
    for (const face of frame.faces) {
        const reference = referenceFaces.get(face.faceId);
        if (!reference || outputFaces.has(face.faceId) || face.points.length !== 50) {
            return "StepTracker changed face identity or VF50 point count";
        }
        outputFaces.add(face.faceId);
        const expectedIds = new Set(reference.points.map(point => point.semanticId));
        const outputIds = new Set();
        for (const point of face.points) {
            if (!expectedIds.has(point.semanticId) || outputIds.has(point.semanticId) ||
                point.visibility !== "unknown" || (point.state !== "proposed" && point.state !== "lost")) {
                return "StepTracker changed semantic identity or proposal state";
            }
            outputIds.add(point.semanticId);
            if (point.state === "lost") {
                if (point.position !== null)
                    return "Lost prediction must not have a position";
            }
            else if (!point.position || !Number.isFinite(point.position.x) || !Number.isFinite(point.position.y)) {
                return "Proposed prediction must have finite coordinates";
            }
        }
        if (outputIds.size !== expectedIds.size)
            return "StepTracker omitted semantic IDs";
    }
    if (outputFaces.size !== referenceFaces.size)
        return "StepTracker omitted faces";
    const allowedReasons = new Set([
        "seed-outside", "edge", "tracker-lost", "fb-inconsistent", "ambiguous", "step-failed",
    ]);
    for (const [key, reason] of Object.entries(reasons)) {
        const separator = key.lastIndexOf(":");
        const faceId = key.slice(0, separator);
        const semanticId = Number(key.slice(separator + 1));
        const face = frame.faces.find(candidate => candidate.faceId === faceId);
        const point = face?.points.find(candidate => candidate.semanticId === semanticId);
        if (separator <= 0 || !Number.isInteger(semanticId) || !point || !allowedReasons.has(reason)) {
            return "StepTracker returned an invalid point loss reason";
        }
        if (reason === "edge" &&
            (!point.position || (point.position.x >= 0 && point.position.x < frame.width &&
                point.position.y >= 0 && point.position.y < frame.height))) {
            return "Edge reason requires an out-of-bounds raw prediction";
        }
    }
    for (const face of frame.faces) {
        for (const point of face.points) {
            if (point.state === "lost" && !reasons[`${face.faceId}:${point.semanticId}`]) {
                return "Lost prediction requires a point-specific reason";
            }
        }
    }
    return null;
}
