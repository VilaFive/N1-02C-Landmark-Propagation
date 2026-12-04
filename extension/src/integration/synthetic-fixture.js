/** Public QA fixture identity, not an image classifier or tracker. No DMD pixels qualify. */
export const FIXTURE_ID = "vf-apply-noise-v1";
export const FIXTURE_WIDTH = 320, FIXTURE_HEIGHT = 240, FIXTURE_FRAMES = 8;
export function fixtureRgba(frame) {
    if (!Number.isSafeInteger(frame) || frame < 0 || frame >= FIXTURE_FRAMES)
        throw Error("Invalid fixture frame");
    const rgba = new Uint8ClampedArray(FIXTURE_WIDTH * FIXTURE_HEIGHT * 4);
    let state = 0x57a31b09;
    for (let i = 0; i < rgba.length; i += 4) {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        rgba[i] = state & 255;
        rgba[i + 1] = (state >>> 8) & 255;
        rgba[i + 2] = (state >>> 16) & 255;
        rgba[i + 3] = 255;
    }
    // Frame identity marker stays outside the tracking points, which see identical texture.
    for (let x = 0; x < 16; x++) {
        rgba[x * 4] = (frame * 31 + x * 7) & 255;
        rgba[x * 4 + 1] = frame;
        rgba[x * 4 + 2] = 255 - x;
    }
    return rgba;
}
async function digest(rgba) {
    return [...new Uint8Array(await crypto.subtle.digest("SHA-256", rgba))].map(n => n.toString(16).padStart(2, "0")).join("");
}
/** Compare decoded ORIGINAL pixels to an independently reproducible, fixed generator. */
export async function verifyFixturePixels(frame, pixels) {
    if (pixels.width !== FIXTURE_WIDTH || pixels.height !== FIXTURE_HEIGHT || !(pixels.rgba instanceof Uint8ClampedArray) ||
        await digest(pixels.rgba) !== await digest(fixtureRgba(frame)))
        throw Error("Pixel không khớp fixture synthetic đã biết; khóa Apply");
}
