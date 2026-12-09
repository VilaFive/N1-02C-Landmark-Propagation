import {makePoints, makeTexture} from "./synthetic-fixtures.mjs";

function randomGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function clamp(value) {
  return Math.max(0, Math.min(255, value));
}

function sample(image, width, height, x, y, channel) {
  if (x < 0 || y < 0 || x > width - 1 || y > height - 1) return 0;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const dx = x - x0;
  const dy = y - y0;
  const a = image[(y0 * width + x0) * 4 + channel];
  const b = image[(y0 * width + x1) * 4 + channel];
  const c = image[(y1 * width + x0) * 4 + channel];
  const d = image[(y1 * width + x1) * 4 + channel];
  return (a * (1 - dx) + b * dx) * (1 - dy) + (c * (1 - dx) + d * dx) * dy;
}

function makeScene(width, height, seed, texture) {
  if (!texture || texture === "random" || texture === "face-proxy") {
    const image = makeTexture(width, height, seed);
    if (texture !== "face-proxy") return image;
    const centerX = (width - 1) / 2;
    const centerY = (height - 1) / 2;
    const rx = width * 0.34;
    const ry = height * 0.43;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        const nx = (x - centerX) / rx;
        const ny = (y - centerY) / ry;
        const insideFace = nx * nx + ny * ny <= 1;
        const eyeLine = -0.12;
        const eyeCenters = [-0.28, 0.28];
        let value = insideFace ? 147 : 40;
        value += (image[offset] - 127) * (insideFace ? 0.14 : 0.04);
        for (const eyeX of eyeCenters) {
          const ex = (nx - eyeX) / 0.13;
          const ey = (ny - eyeLine) / 0.055;
          const ring = Math.abs(ex * ex + ey * ey - 1);
          if (ring < 0.22 || (ex * ex + ey * ey < 0.12)) value = 35;
          if (ny < -0.21 && ny > -0.31 && Math.abs(nx - eyeX) < 0.16) value = 50;
        }
        const nose = Math.abs(nx) < 0.035 && ny > -0.05 && ny < 0.38;
        if (nose) value = 75;
        const mouthRadius = ((nx / 0.25) ** 2) + (((ny - 0.53) / 0.09) ** 2);
        if (Math.abs(mouthRadius - 1) < 0.18 || (Math.abs(nx) < 0.24 && Math.abs(ny - 0.53) < 0.025)) value = 45;
        image[offset] = clamp(value);
        image[offset + 1] = clamp(value * 0.94);
        image[offset + 2] = clamp(value * 0.86);
      }
    }
    return image;
  }

  const image = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value;
      if (texture === "low") {
        value = 126 + 2 * Math.sin(x / 31) + 2 * Math.cos(y / 27);
      } else if (texture === "checker") {
        value = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 220 : 30;
      } else if (texture === "stripes") {
        value = Math.floor(x / 12) % 2 ? 210 : 45;
      } else {
        throw new RangeError(`Unknown synthetic texture: ${texture}`);
      }
      const offset = (y * width + x) * 4;
      image[offset] = image[offset + 1] = image[offset + 2] = value;
      image[offset + 3] = 255;
    }
  }
  return image;
}

function makeFaceProxyPoints(width, height, expression) {
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const points = [];
  const append = (semanticId, x, y) => points.push({
    semanticId,
    position: {x, y},
    visibility: "visible",
    state: "seed",
  });
  const appendArcPoint = (semanticId, centerX, centerY, radiusX, radiusY, angle) => {
    append(semanticId, centerX + radiusX * Math.cos(angle), centerY + radiusY * Math.sin(angle));
  };

  for (let i = 0; i < 5; i++) {
    const angle = -Math.PI * i / 4;
    appendArcPoint(0 + i, cx + width * 0.14, cy - height * 0.11, width * 0.09, height * 0.025, angle);
    appendArcPoint(5 + i, cx - width * 0.14, cy - height * 0.11, width * 0.09, height * 0.025, angle);
  }
  [
    cy - height * 0.045,
    cy + height * 0.025,
    cy + height * 0.105,
    cy + height * 0.19,
  ].forEach((y, index) => append(10 + index, cx, y));
  const eyeRadiusY = expression === "closed-eyes" ? 0 : height * 0.03;
  for (let i = 0; i < 8; i++) {
    const angle = -Math.PI * i / 4;
    appendArcPoint(14 + i, cx + width * 0.14, cy - height * 0.045, width * 0.055, eyeRadiusY, angle);
    appendArcPoint(22 + i, cx - width * 0.14, cy - height * 0.045, width * 0.055, eyeRadiusY, angle);
  }
  const mouthCenterY = cy + height * 0.20;
  const mouthRadiusX = width * 0.14;
  const mouthRadiusY = height * 0.055;
  appendArcPoint(30, cx, mouthCenterY, mouthRadiusX, mouthRadiusY, 0);
  for (let i = 1; i <= 5; i++) {
    appendArcPoint(30 + i, cx, mouthCenterY, mouthRadiusX, mouthRadiusY, -Math.PI * i / 6);
  }
  appendArcPoint(36, cx, mouthCenterY, mouthRadiusX, mouthRadiusY, -Math.PI);
  for (let i = 1; i <= 5; i++) {
    appendArcPoint(36 + i, cx, mouthCenterY, mouthRadiusX, mouthRadiusY, -Math.PI - Math.PI * i / 6);
  }
  const innerRadiusY = expression === "open-mouth" ? height * 0.035 : 0;
  for (let i = 0; i < 8; i++) {
    const angle = -Math.PI * i / 4;
    appendArcPoint(42 + i, cx, mouthCenterY, width * 0.10, innerRadiusY, angle);
  }
  return points.sort((a, b) => a.semanticId - b.semanticId);
}

function standardPoints(width, height, kind) {
  if (kind === "face-proxy" || kind === "closed-eyes" || kind === "open-mouth") {
    return makeFaceProxyPoints(width, height, kind);
  }
  if (kind === "single-center") {
    return [{semanticId: 24, position: {x: 16, y: 16}, visibility: "visible", state: "seed"}];
  }
  if (kind === "near-boundary") {
    return [{semanticId: 7, position: {x: 13, y: 13}, visibility: "visible", state: "seed"}];
  }
  if (kind === "outside-seed") {
    return [{semanticId: 7, position: {x: -1, y: height / 2}, visibility: "visible", state: "seed"}];
  }
  const points = makePoints(width, height);
  if (kind === "duplicate-pair") points[15].position = {...points[14].position};
  return points;
}

function transformPoint(point, transform, deformation, width, height) {
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const scale = transform.scale ?? 1;
  const angle = transform.angle ?? 0;
  const shear = transform.shear ?? 0;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const x = point.x - cx;
  const y = point.y - cy;
  let result = {
    x: scale * cosine * x + (-scale * sine + shear) * y + cx + (transform.dx ?? 0),
    y: scale * sine * x + scale * cosine * y + cy + (transform.dy ?? 0),
  };
  if (deformation) {
    const [centerX, centerY] = deformation.center;
    const dx = result.x - centerX * width;
    const dy = result.y - centerY * height;
    const weight = Math.exp(-(dx * dx + dy * dy) / (2 * deformation.sigma ** 2));
    result = {
      x: result.x + deformation.amplitude[0] * weight,
      y: result.y + deformation.amplitude[1] * weight,
    };
  }
  return result;
}

function inverseTransformPoint(point, transform, deformation, width, height) {
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const scale = transform.scale ?? 1;
  const angle = transform.angle ?? 0;
  const shear = transform.shear ?? 0;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const a = scale * cosine;
  const b = -scale * sine + shear;
  const c = scale * sine;
  const d = scale * cosine;
  const determinant = a * d - b * c;
  if (!Number.isFinite(determinant) || determinant <= 0) {
    throw new RangeError("Synthetic affine transform must be invertible");
  }
  const invertAffine = (x, y) => ({
    x: (d * x - b * y) / determinant,
    y: (-c * x + a * y) / determinant,
  });
  const target = {x: point.x - cx - (transform.dx ?? 0), y: point.y - cy - (transform.dy ?? 0)};
  if (!deformation) {
    const source = invertAffine(target.x, target.y);
    return {x: source.x + cx, y: source.y + cy};
  }

  const [centerX, centerY] = deformation.center;
  let mapped = target;
  for (let i = 0; i < 8; i++) {
    const absoluteX = mapped.x + cx;
    const absoluteY = mapped.y + cy;
    const dx = absoluteX - centerX * width;
    const dy = absoluteY - centerY * height;
    const weight = Math.exp(-(dx * dx + dy * dy) / (2 * deformation.sigma ** 2));
    mapped = {
      x: target.x - deformation.amplitude[0] * weight,
      y: target.y - deformation.amplitude[1] * weight,
    };
  }
  const source = invertAffine(mapped.x, mapped.y);
  return {x: source.x + cx, y: source.y + cy};
}

function transformTexture(image, width, height, transform, deformation) {
  const output = new Uint8ClampedArray(image.length);
  const identity = transform ?? {};
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const source = inverseTransformPoint({x, y}, identity, deformation, width, height);
      const offset = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        output[offset + channel] = sample(image, width, height, source.x, source.y, channel);
      }
      output[offset + 3] = 255;
    }
  }
  return output;
}

function gaussianBlur(image, width, height, radius) {
  if (radius <= 0) return image;
  const sigma = Math.max(0.5, radius / 1.5);
  const weights = [];
  let total = 0;
  for (let i = -radius; i <= radius; i++) {
    const weight = Math.exp(-(i * i) / (2 * sigma * sigma));
    weights.push(weight);
    total += weight;
  }
  const normalized = weights.map(weight => weight / total);
  const horizontal = new Uint8ClampedArray(image.length);
  const output = new Uint8ClampedArray(image.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let channel = 0; channel < 3; channel++) {
        let value = 0;
        for (let k = -radius; k <= radius; k++) {
          const px = Math.max(0, Math.min(width - 1, x + k));
          value += image[(y * width + px) * 4 + channel] * normalized[k + radius];
        }
        horizontal[(y * width + x) * 4 + channel] = value;
      }
      horizontal[(y * width + x) * 4 + 3] = 255;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let channel = 0; channel < 3; channel++) {
        let value = 0;
        for (let k = -radius; k <= radius; k++) {
          const py = Math.max(0, Math.min(height - 1, y + k));
          value += horizontal[(py * width + x) * 4 + channel] * normalized[k + radius];
        }
        output[(y * width + x) * 4 + channel] = value;
      }
      output[(y * width + x) * 4 + 3] = 255;
    }
  }
  return output;
}

function applyEffects(image, width, height, effects, seed) {
  let output = effects.gaussianBlurRadius ? gaussianBlur(image, width, height, effects.gaussianBlurRadius) : image;
  if (effects.motionBlurRadius) {
    const blurred = new Uint8ClampedArray(output.length);
    const radius = effects.motionBlurRadius;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        for (let channel = 0; channel < 3; channel++) {
          let sum = 0;
          let count = 0;
          for (let k = -radius; k <= radius; k++) {
            const px = Math.max(0, Math.min(width - 1, x + k));
            sum += output[(y * width + px) * 4 + channel];
            count++;
          }
          blurred[(y * width + x) * 4 + channel] = sum / count;
        }
        blurred[(y * width + x) * 4 + 3] = 255;
      }
    }
    output = blurred;
  }
  if (effects.completeLoss) {
    output = new Uint8ClampedArray(image.length);
    for (let i = 0; i < output.length; i += 4) {
      output[i] = output[i + 1] = output[i + 2] = 128;
      output[i + 3] = 255;
    }
  }
  const noise = effects.noiseSigma ?? 0;
  const illuminationGradient = effects.gradient ?? 0;
  const random = randomGenerator(seed ^ 0x9e3779b9);
  for (let i = 0; i < output.length; i += 4) {
    let gaussian = 0;
    if (noise > 0) {
      const u1 = Math.max(Number.EPSILON, random());
      const u2 = random();
      gaussian = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * noise;
    }
    const spatialBias = illuminationGradient * 255 * ((i / 4 % width) / Math.max(1, width - 1) - 0.5);
    for (let channel = 0; channel < 3; channel++) {
      const value = output[i + channel] * (effects.exposure ?? 1);
      output[i + channel] = clamp((value - 127.5) * (effects.contrast ?? 1) + 127.5 +
        (effects.brightness ?? 0) + spatialBias + gaussian);
    }
  }
  if (effects.occlusion) {
    const [cx, cy] = effects.occlusion.center;
    const [fractionWidth, fractionHeight] = effects.occlusion.size;
    const left = Math.floor((cx - fractionWidth / 2) * width);
    const right = Math.ceil((cx + fractionWidth / 2) * width);
    const top = Math.floor((cy - fractionHeight / 2) * height);
    const bottom = Math.ceil((cy + fractionHeight / 2) * height);
    for (let y = Math.max(0, top); y < Math.min(height, bottom); y++) {
      for (let x = Math.max(0, left); x < Math.min(width, right); x++) {
        const offset = (y * width + x) * 4;
        output[offset] = output[offset + 1] = output[offset + 2] = 0;
      }
    }
  }
  return output;
}

export function makeValidationPair(scenario, seed) {
  const width = scenario.width ?? 512;
  const height = scenario.height ?? 384;
  const sourcePixels = makeScene(width, height, seed, scenario.texture ?? "random");
  const points = standardPoints(width, height, scenario.points);
  for (const id of scenario.missingIds ?? []) {
    const point = points.find(candidate => candidate.semanticId === id);
    if (point) {
      point.position = null;
      point.visibility = "unknown";
    }
  }
  if (scenario.shufflePoints) points.reverse();

  const targetPixels = applyEffects(
    transformTexture(sourcePixels, width, height, scenario.transform ?? {}, scenario.deformation),
    width,
    height,
    scenario.effects ?? {},
    seed,
  );
  const expected = points.map(point => ({
    semanticId: point.semanticId,
    position: point.position === null
      ? null
      : transformPoint(point.position, scenario.transform ?? {}, scenario.deformation, width, height),
  }));
  const targetOcclusion = scenario.effects?.occlusion;
  const eligible = [];
  const unobservable = [];
  const missingSeed = [];
  const outsideFrame = [];
  for (const point of expected) {
    if (point.position === null) {
      missingSeed.push(point.semanticId);
      continue;
    }
    const inBounds = point.position.x >= 0 && point.position.x < width &&
      point.position.y >= 0 && point.position.y < height;
    if (!inBounds) {
      outsideFrame.push(point.semanticId);
      unobservable.push(point.semanticId);
      continue;
    }
    const occluded = targetOcclusion && Math.abs(point.position.x / width - targetOcclusion.center[0]) <
      targetOcclusion.size[0] / 2 && Math.abs(point.position.y / height - targetOcclusion.center[1]) <
      targetOcclusion.size[1] / 2;
    if (scenario.observable === false || occluded || scenario.effects?.completeLoss) {
      unobservable.push(point.semanticId);
    } else {
      eligible.push(point.semanticId);
    }
  }

  const sequenceId = `synthetic-validation-${scenario.name}-${seed}`;
  const previousKey = {sequenceId, frameIndex: 0, revision: "synthetic-source"};
  const nextKey = {sequenceId, frameIndex: 1, revision: "synthetic-target"};
  const seedFrame = {
    key: previousKey,
    source: "mock",
    profile: "vf50",
    width,
    height,
    algorithm: "synthetic-validation-seed",
    faces: [{faceId: "synthetic-proxy", points}],
  };
  return {
    input: {
      previous: {key: previousKey, width, height, rgba: new Uint8ClampedArray(sourcePixels)},
      next: {key: nextKey, width, height, rgba: targetPixels},
      seed: seedFrame,
    },
    expected,
    eligible,
    unobservable,
    missingSeed,
    outsideFrame,
    metadata: {scenario: scenario.name, group: scenario.group, seed, width, height},
  };
}
