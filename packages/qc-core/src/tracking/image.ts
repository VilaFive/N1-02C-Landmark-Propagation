export type GrayImage = Readonly<{
  width: number;
  height: number;
  data: Float32Array;
}>;

export type Point = Readonly<{x: number; y: number}>;

export type FlowResult =
  | Readonly<{ok: true; position: Point; levelsUsed: number; iterations: number}>
  | Readonly<{ok: false; reason: string; levelsUsed: number; iterations: number}>;

export type Gradient = Readonly<{x: number; y: number}>;

const GAUSSIAN = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];
const YIELD_MASK = 0x3ffff;

async function checkpoint(signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return false;
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  return !signal.aborted;
}

export async function rgbaToGray(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  signal: AbortSignal,
): Promise<GrayImage | null> {
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++) {
    if ((i & YIELD_MASK) === 0 && !(await checkpoint(signal))) return null;
    const offset = i * 4;
    data[i] = (0.299 * pixels[offset] + 0.587 * pixels[offset + 1] + 0.114 * pixels[offset + 2]) / 255;
  }
  return {width, height, data};
}

function reflected(index: number, size: number): number {
  if (size <= 1) return 0;
  if (index < 0) return -index;
  if (index >= size) return 2 * size - index - 2;
  return index;
}

async function downsampleGaussian(image: GrayImage, signal: AbortSignal): Promise<GrayImage | null> {
  const horizontal = new Float32Array(image.data.length);
  for (let y = 0; y < image.height; y++) {
    const row = y * image.width;
    for (let x = 0; x < image.width; x++) {
      const index = row + x;
      if ((index & YIELD_MASK) === 0 && !(await checkpoint(signal))) return null;
      let value = 0;
      for (let k = -2; k <= 2; k++) {
        value += image.data[row + reflected(x + k, image.width)] * GAUSSIAN[k + 2];
      }
      horizontal[index] = value;
    }
  }

  const width = Math.floor(image.width / 2);
  const height = Math.floor(image.height / 2);
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if ((index & YIELD_MASK) === 0 && !(await checkpoint(signal))) return null;
      const sourceX = 2 * x;
      const sourceY = 2 * y;
      let value = 0;
      for (let k = -2; k <= 2; k++) {
        value += horizontal[reflected(sourceY + k, image.height) * image.width + sourceX] * GAUSSIAN[k + 2];
      }
      data[index] = value;
    }
  }
  return {width, height, data};
}

export async function buildPyramid(
  image: GrayImage,
  maxLevel: number,
  windowSize: number,
  signal: AbortSignal,
): Promise<readonly GrayImage[] | null> {
  const pyramid = [image];
  for (let level = 0; level < maxLevel; level++) {
    const previous = pyramid[pyramid.length - 1];
    const nextWidth = Math.floor(previous.width / 2);
    const nextHeight = Math.floor(previous.height / 2);
    if (nextWidth < windowSize + 2 || nextHeight < windowSize + 2) break;
    const next = await downsampleGaussian(previous, signal);
    if (!next) return null;
    pyramid.push(next);
  }
  return pyramid;
}

export function sampleBilinear(image: GrayImage, x: number, y: number): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 ||
      x > image.width - 1 || y > image.height - 1) {
    return null;
  }
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, image.width - 1);
  const y1 = Math.min(y0 + 1, image.height - 1);
  const dx = x - x0;
  const dy = y - y0;
  const top = image.data[y0 * image.width + x0] * (1 - dx) +
    image.data[y0 * image.width + x1] * dx;
  const bottom = image.data[y1 * image.width + x0] * (1 - dx) +
    image.data[y1 * image.width + x1] * dx;
  return top * (1 - dy) + bottom * dy;
}

export function centralGradient(image: GrayImage, x: number, y: number): Gradient | null {
  const left = sampleBilinear(image, x - 1, y);
  const right = sampleBilinear(image, x + 1, y);
  const top = sampleBilinear(image, x, y - 1);
  const bottom = sampleBilinear(image, x, y + 1);
  if (left === null || right === null || top === null || bottom === null) return null;
  return {x: (right - left) / 2, y: (bottom - top) / 2};
}

function patchFits(image: GrayImage, x: number, y: number, radius: number, gradient: boolean): boolean {
  const margin = radius + (gradient ? 1 : 0);
  return x - margin >= 0 && y - margin >= 0 &&
    x + margin <= image.width - 1 && y + margin <= image.height - 1;
}

export async function trackPointLK(
  source: readonly GrayImage[],
  target: readonly GrayImage[],
  point: Point,
  windowSize: number,
  maxIterations: number,
  epsilon: number,
  minEigenvalue: number,
  signal: AbortSignal,
): Promise<FlowResult> {
  const levels = Math.min(source.length, target.length);
  const radius = Math.floor(windowSize / 2);
  let dx = 0;
  let dy = 0;
  let iterations = 0;

  for (let level = levels - 1; level >= 0; level--) {
    if (signal.aborted) return {ok: false, reason: "cancelled", levelsUsed: levels, iterations};
    if (level !== levels - 1) {
      dx *= 2;
      dy *= 2;
    }
    const sourceImage = source[level];
    const targetImage = target[level];
    const scale = 2 ** level;
    const centerX = point.x / scale;
    const centerY = point.y / scale;
    if (!patchFits(sourceImage, centerX, centerY, radius, true)) {
      return {ok: false, reason: "source-window-out-of-bounds", levelsUsed: levels, iterations};
    }

    const area = windowSize * windowSize;
    const sourceValues = new Float32Array(area);
    const gradientX = new Float32Array(area);
    const gradientY = new Float32Array(area);
    let gxx = 0;
    let gxy = 0;
    let gyy = 0;
    let patchIndex = 0;
    for (let oy = -radius; oy <= radius; oy++) {
      for (let ox = -radius; ox <= radius; ox++) {
        const x = centerX + ox;
        const y = centerY + oy;
        const value = sampleBilinear(sourceImage, x, y);
        const gradient = centralGradient(sourceImage, x, y);
        if (value === null || !gradient) {
          return {ok: false, reason: "source-window-out-of-bounds", levelsUsed: levels, iterations};
        }
        sourceValues[patchIndex] = value;
        gradientX[patchIndex] = gradient.x;
        gradientY[patchIndex] = gradient.y;
        const gx = gradient.x;
        const gy = gradient.y;
        gxx += gx * gx;
        gxy += gx * gy;
        gyy += gy * gy;
        patchIndex++;
      }
    }

    const trace = gxx + gyy;
    const discriminant = Math.sqrt(Math.max(0, (gxx - gyy) ** 2 + 4 * gxy * gxy));
    const minEigen = (trace - discriminant) / (2 * area);
    const determinant = gxx * gyy - gxy * gxy;
    if (!Number.isFinite(minEigen) || minEigen < minEigenvalue ||
        !Number.isFinite(determinant) || determinant <= Number.EPSILON * trace * trace) {
      return {ok: false, reason: "low-texture-or-singular-gradient", levelsUsed: levels, iterations};
    }

    let converged = false;
    for (let iteration = 0; iteration < maxIterations; iteration++) {
      if (signal.aborted) return {ok: false, reason: "cancelled", levelsUsed: levels, iterations};
      if (!patchFits(targetImage, centerX + dx, centerY + dy, radius, false)) {
        return {ok: false, reason: "target-window-out-of-bounds", levelsUsed: levels, iterations};
      }

      let bx = 0;
      let by = 0;
      patchIndex = 0;
      for (let oy = -radius; oy <= radius; oy++) {
        for (let ox = -radius; ox <= radius; ox++) {
          const targetValue = sampleBilinear(targetImage, centerX + dx + ox, centerY + dy + oy);
          if (targetValue === null) {
            return {ok: false, reason: "target-window-out-of-bounds", levelsUsed: levels, iterations};
          }
          const gx = gradientX[patchIndex];
          const gy = gradientY[patchIndex];
          const residual = targetValue - sourceValues[patchIndex];
          bx -= gx * residual;
          by -= gy * residual;
          patchIndex++;
        }
      }

      const stepX = (gyy * bx - gxy * by) / determinant;
      const stepY = (gxx * by - gxy * bx) / determinant;
      if (!Number.isFinite(stepX) || !Number.isFinite(stepY)) {
        return {ok: false, reason: "non-finite-flow", levelsUsed: levels, iterations};
      }
      dx += stepX;
      dy += stepY;
      iterations++;
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
        return {ok: false, reason: "non-finite-flow", levelsUsed: levels, iterations};
      }
      if (Math.hypot(stepX, stepY) <= epsilon) {
        converged = true;
        break;
      }
    }
    if (!converged) return {ok: false, reason: "not-converged", levelsUsed: levels, iterations};
  }

  const position = {x: point.x + dx, y: point.y + dy};
  const original = source[0];
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y) ||
      position.x < 0 || position.x >= original.width ||
      position.y < 0 || position.y >= original.height) {
    return {ok: false, reason: "tracked-point-out-of-bounds", levelsUsed: levels, iterations};
  }
  return {ok: true, position, levelsUsed: levels, iterations};
}
