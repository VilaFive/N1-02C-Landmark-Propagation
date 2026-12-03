export function makeTexture(width = 256, height = 192, seed = 42046) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  let state = seed >>> 0;
  const hash = (x, y) => {
    let value = Math.imul(x ^ seed, 0x45d9f3b) ^ Math.imul(y + seed, 0x119de1f3);
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    return ((value ^ (value >>> 16)) >>> 0) / 0xffffffff;
  };
  const smoothNoise = (x, y, cellSize) => {
    const gx = x / cellSize;
    const gy = y / cellSize;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const tx = gx - x0;
    const ty = gy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const top = hash(x0, y0) * (1 - sx) + hash(x0 + 1, y0) * sx;
    const bottom = hash(x0, y0 + 1) * (1 - sx) + hash(x0 + 1, y0 + 1) * sx;
    return top * (1 - sy) + bottom * sy;
  };
  for (let i = 0; i < width * height; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const noise = ((state >>> 24) / 255 - 0.5) * 18;
    const x = i % width;
    const y = Math.floor(i / width);
    const value = 100 +
      smoothNoise(x, y, 24) * 90 +
      smoothNoise(x, y, 8) * 45 +
      24 * Math.sin(x * 0.13 + y * 0.07) + noise;
    const offset = i * 4;
    rgba[offset] = value;
    rgba[offset + 1] = value * 0.83 + 20 * Math.sin(x * 0.21 - y * 0.08);
    rgba[offset + 2] = value * 0.61 + 24 * Math.cos(y * 0.17 + x * 0.04);
    rgba[offset + 3] = 255;
  }
  return rgba;
}

function sampleChannel(image, width, height, x, y, channel) {
  if (x < 0 || y < 0 || x > width - 1 || y > height - 1) return 0;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const dx = x - x0;
  const dy = y - y0;
  const at = (px, py) => image[(py * width + px) * 4 + channel];
  return (at(x0, y0) * (1 - dx) + at(x1, y0) * dx) * (1 - dy) +
    (at(x0, y1) * (1 - dx) + at(x1, y1) * dx) * dy;
}

export function transformTexture(image, width, height, {dx = 0, dy = 0, scale = 1, angle = 0} = {}) {
  const transformed = new Uint8ClampedArray(image.length);
  const centerX = (width - 1) / 2;
  const centerY = (height - 1) / 2;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const targetX = x - centerX - dx;
      const targetY = y - centerY - dy;
      const sourceX = (cosine * targetX + sine * targetY) / scale + centerX;
      const sourceY = (-sine * targetX + cosine * targetY) / scale + centerY;
      const offset = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        transformed[offset + channel] = sampleChannel(image, width, height, sourceX, sourceY, channel);
      }
      transformed[offset + 3] = 255;
    }
  }
  return transformed;
}

export function makePoints(width = 256, height = 192, count = 50) {
  const points = [];
  const scale = width >= 512 && height >= 384 ? 8 : 4;
  const margin = 15 * scale + 4;
  const left = margin;
  const right = width - margin;
  const top = margin;
  const bottom = height - margin;
  for (let semanticId = 0; semanticId < count; semanticId++) {
    const column = semanticId % 8;
    const row = Math.floor(semanticId / 8);
    points.push({
      semanticId,
      position: {
        x: left + (right - left) * column / 7,
        y: top + (bottom - top) * row / 6,
      },
      visibility: "visible",
      state: "seed",
    });
  }
  return points;
}

export function makePair({
  width = 256,
  height = 192,
  seed = 42046,
  transform = {},
  points = makePoints(width, height),
} = {}) {
  const previous = makeTexture(width, height, seed);
  const next = transformTexture(previous, width, height, transform);
  const previousKey = {sequenceId: "synthetic-sequence", frameIndex: 0, revision: "seed-revision"};
  const nextKey = {sequenceId: "synthetic-sequence", frameIndex: 1, revision: "target-revision"};
  const landmarkSeed = {
    key: previousKey,
    source: "mock",
    profile: "vf50",
    width,
    height,
    algorithm: "synthetic-seed",
    faces: [{faceId: "synthetic-driver", points}],
  };
  return {
    input: {
      previous: {key: previousKey, width, height, rgba: new Uint8ClampedArray(previous)},
      next: {key: nextKey, width, height, rgba: new Uint8ClampedArray(next)},
      seed: landmarkSeed,
    },
    sourcePixels: previous,
    targetPixels: next,
    expected: points.map(point => ({
      semanticId: point.semanticId,
      position: point.position === null
        ? null
        : {x: point.position.x + (transform.dx ?? 0), y: point.position.y + (transform.dy ?? 0)},
    })),
  };
}

export function blurTexture(image, width, height, radius = 1) {
  const blurred = new Uint8ClampedArray(image.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0;
        let count = 0;
        for (let oy = -radius; oy <= radius; oy++) {
          for (let ox = -radius; ox <= radius; ox++) {
            const px = x + ox;
            const py = y + oy;
            if (px < 0 || px >= width || py < 0 || py >= height) continue;
            sum += image[(py * width + px) * 4 + channel];
            count++;
          }
        }
        blurred[(y * width + x) * 4 + channel] = sum / count;
      }
      blurred[(y * width + x) * 4 + 3] = 255;
    }
  }
  return blurred;
}
