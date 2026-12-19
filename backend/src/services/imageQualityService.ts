import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

export type ImageQualityIssue =
  | 'invalid_image'
  | 'too_small'
  | 'too_dark'
  | 'overexposed'
  | 'low_contrast'
  | 'blurred'
  | 'non_leaf';

export interface ImageQualityMetrics {
  width: number;
  height: number;
  meanBrightness: number;
  brightnessStdDev: number;
  laplacianVariance: number;
  foliageRatio: number;
}

export interface ImageQualityResult {
  passed: boolean;
  decoded: boolean;
  issue: ImageQualityIssue | null;
  message: string | null;
  metrics: ImageQualityMetrics | null;
}

const getThreshold = (envKey: string, fallback: number): number => {
  const parsed = Number(process.env[envKey]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const decodeImageBuffer = (
  buffer: Buffer,
  mimeType: string
): { width: number; height: number; data: Uint8Array } | null => {
  try {
    if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
      const decoded = jpeg.decode(buffer, { useTArray: true, formatAsRGBA: true });
      if (decoded?.width && decoded?.height && decoded?.data) {
        return { width: decoded.width, height: decoded.height, data: decoded.data };
      }
    }
    if (mimeType === 'image/png') {
      const decoded = PNG.sync.read(buffer);
      if (decoded?.width && decoded?.height && decoded?.data) {
        return { width: decoded.width, height: decoded.height, data: decoded.data };
      }
    }
  } catch {
    return null;
  }
  return null;
};

const downsampleToGrayAndFoliage = (
  width: number,
  height: number,
  rgba: Uint8Array,
  maxSide = 256
): { w: number; h: number; gray: Float32Array; foliageRatio: number } => {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const gray = new Float32Array(w * h);
  let foliagePixels = 0;

  for (let y = 0; y < h; y += 1) {
    const srcY = Math.min(height - 1, Math.floor((y / h) * height));
    for (let x = 0; x < w; x += 1) {
      const srcX = Math.min(width - 1, Math.floor((x / w) * width));
      const idx = (srcY * width + srcX) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      gray[y * w + x] = lum;

      const isGreenFoliage = g >= 30 && g > r * 0.96 && g > b * 1.06;
      const isDiseasedLeafTone =
        r >= 60 && g >= 45 && r > b * 1.18 && g > b * 1.05 && Math.abs(r - g) < 85;
      if (isGreenFoliage || isDiseasedLeafTone) {
        foliagePixels += 1;
      }
    }
  }

  return {
    w,
    h,
    gray,
    foliageRatio: foliagePixels / (w * h),
  };
};

/**
 * Validates uploaded leaf image quality (resolution, brightness, contrast,
 * Laplacian focus/blur variance, and plant/foliage color presence) before AI inference.
 */
export const validateLeafImageQuality = (
  buffer: Buffer,
  mimeType: string
): ImageQualityResult => {
  if (!buffer || buffer.length === 0) {
    return {
      passed: false,
      decoded: false,
      issue: 'invalid_image',
      message: 'The uploaded image file is empty or invalid. Please upload another photograph.',
      metrics: null,
    };
  }

  const decoded = decodeImageBuffer(buffer, mimeType);
  if (!decoded) {
    // WebP or unsupported binary decoder: let downstream checks handle if WebP, reject corrupt JPEG/PNG
    if (mimeType === 'image/jpeg' || mimeType === 'image/jpg' || mimeType === 'image/png') {
      return {
        passed: false,
        decoded: false,
        issue: 'invalid_image',
        message: 'Could not read this image file. Please upload a clear JPG or PNG photograph.',
        metrics: null,
      };
    }
    return {
      passed: true,
      decoded: false,
      issue: null,
      message: null,
      metrics: null,
    };
  }

  if (decoded.width < 80 || decoded.height < 80) {
    return {
      passed: false,
      decoded: true,
      issue: 'too_small',
      message: 'The uploaded image resolution is too small. Please capture another clear photograph of the affected leaf.',
      metrics: {
        width: decoded.width,
        height: decoded.height,
        meanBrightness: 0,
        brightnessStdDev: 0,
        laplacianVariance: 0,
        foliageRatio: 0,
      },
    };
  }

  const { w, h, gray, foliageRatio } = downsampleToGrayAndFoliage(
    decoded.width,
    decoded.height,
    decoded.data
  );

  const n = w * h;
  let sum = 0;
  for (let i = 0; i < n; i += 1) sum += gray[i];
  const meanBrightness = sum / n;

  let varSum = 0;
  for (let i = 0; i < n; i += 1) {
    const diff = gray[i] - meanBrightness;
    varSum += diff * diff;
  }
  const brightnessStdDev = Math.sqrt(varSum / n);

  // 2D discrete Laplacian variance on interior pixels to detect blur/out-of-focus
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const c = gray[y * w + x];
      const lap =
        4 * c -
        gray[(y - 1) * w + x] -
        gray[(y + 1) * w + x] -
        gray[y * w + (x - 1)] -
        gray[y * w + (x + 1)];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount += 1;
    }
  }
  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const laplacianVariance =
    lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;

  const metrics: ImageQualityMetrics = {
    width: decoded.width,
    height: decoded.height,
    meanBrightness: Number(meanBrightness.toFixed(1)),
    brightnessStdDev: Number(brightnessStdDev.toFixed(1)),
    laplacianVariance: Number(laplacianVariance.toFixed(1)),
    foliageRatio: Number(foliageRatio.toFixed(3)),
  };

  const minBrightness = getThreshold('DISEASE_MIN_BRIGHTNESS', 42);
  const maxBrightness = getThreshold('DISEASE_MAX_BRIGHTNESS', 242);
  const minContrast = getThreshold('DISEASE_MIN_CONTRAST', 12);
  const minBlurVariance = getThreshold('DISEASE_BLUR_VARIANCE_THRESHOLD', 55);
  const minFoliageRatio = getThreshold('DISEASE_MIN_FOLIAGE_RATIO', 0.04);

  if (meanBrightness < minBrightness) {
    return {
      passed: false,
      decoded: true,
      issue: 'too_dark',
      message: 'The uploaded image is too dark to inspect the leaf clearly. Please capture another clear photograph in natural lighting.',
      metrics,
    };
  }

  if (meanBrightness > maxBrightness) {
    return {
      passed: false,
      decoded: true,
      issue: 'overexposed',
      message: 'The uploaded image is overexposed or washed out. Please capture another clear photograph in natural lighting.',
      metrics,
    };
  }

  if (brightnessStdDev < minContrast || laplacianVariance < minBlurVariance) {
    return {
      passed: false,
      decoded: true,
      issue: brightnessStdDev < minContrast ? 'low_contrast' : 'blurred',
      message: 'The uploaded image is unclear or blurred. Please capture another clear photograph of the affected leaf.',
      metrics,
    };
  }

  if (foliageRatio < minFoliageRatio) {
    return {
      passed: false,
      decoded: true,
      issue: 'non_leaf',
      message: 'No plant leaf was clearly detected in this image. Please capture another clear photograph of the affected leaf.',
      metrics,
    };
  }

  return {
    passed: true,
    decoded: true,
    issue: null,
    message: null,
    metrics,
  };
};
