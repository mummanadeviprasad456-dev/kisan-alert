#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.VERCEL = '1';
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-gemini-key-placeholder';

const { PNG } = require('pngjs');
const firebaseCfg = require('../dist/config/firebase');
firebaseCfg.auth.verifyIdToken = async () => ({
  uid: 'disease_test_farmer',
  email: 'disease@test.local',
  role: 'farmer',
});
const geminiCfg = require('../dist/config/gemini');
const { validateLeafImageQuality } = require('../dist/services/imageQualityService');
const app = require('../dist/index').default;

function makePngBuffer(width, height, pixelFn) {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = pixelFn(x, y, width, height);
      const idx = (y * width + x) * 4;
      png.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      png.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      png.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      png.data[idx + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

// 1. Sharp healthy leaf-like image (crisp leaf veins + green texture => high Laplacian variance + foliage ratio)
const sharpHealthyLeafPng = makePngBuffer(160, 160, (x, y) => {
  const isVein = x % 12 === 0 || y % 12 === 0 || Math.abs(x - y) < 2;
  return isVein ? [95, 195, 70] : [45, 130, 40];
});

// 2. Sharp diseased leaf-like image (crisp green leaf with brown lesions)
const sharpDiseasedLeafPng = makePngBuffer(160, 160, (x, y) => {
  const inLesion = (x - 80) ** 2 + (y - 80) ** 2 < 26 ** 2 && (x + y) % 5 !== 0;
  if (inLesion) return [135, 85, 35];
  const isVein = x % 10 === 0 || y % 10 === 0;
  return isVein ? [95, 185, 65] : [48, 135, 42];
});

// 3. Blurred leaf image (normal contrast but smooth/out-of-focus => low Laplacian variance)
const blurredLeafPng = makePngBuffer(160, 160, (x, y) => {
  const smooth = 45 * Math.sin(x / 20) + 35 * Math.cos(y / 20);
  return [55 + smooth * 0.4, 135 + smooth * 0.7, 48 + smooth * 0.3];
});

// 4. Dark image (mean brightness < 42)
const darkPng = makePngBuffer(160, 160, (x, y) => {
  const edge = x % 12 === 0 ? 12 : 4;
  return [8 + edge, 18 + edge, 8 + edge];
});

// 5. Non-plant image (sharp blue-gray geometric grid, zero green/leaf tones)
const nonPlantPng = makePngBuffer(160, 160, (x, y) => {
  const grid = x % 10 === 0 || y % 10 === 0;
  return grid ? [60, 95, 190] : [130, 145, 210];
});

// Unit quality checks on synthetic buffers
assert.equal(validateLeafImageQuality(sharpHealthyLeafPng, 'image/png').passed, true);
assert.equal(validateLeafImageQuality(sharpDiseasedLeafPng, 'image/png').passed, true);
assert.equal(validateLeafImageQuality(blurredLeafPng, 'image/png').issue, 'blurred');
assert.equal(validateLeafImageQuality(darkPng, 'image/png').issue, 'too_dark');
assert.equal(validateLeafImageQuality(nonPlantPng, 'image/png').issue, 'non_leaf');

// Check real leaf artifact from workspace if present
const realLeafPath = new URL(
  'file:///C:/Users/mumma/.gemini/antigravity/brain/aaa47da9-b42d-49b5-8585-dc2e1460679e/rice_leaf_1797601390752.jpg'
);
if (fs.existsSync(realLeafPath)) {
  const realBuf = fs.readFileSync(realLeafPath);
  const realQuality = validateLeafImageQuality(realBuf, 'image/jpeg');
  assert.equal(realQuality.passed, true, `Expected real rice leaf artifact to pass quality gate, got ${realQuality.issue}`);
}

let mockGeminiPayload = null;
let geminiCalls = 0;
geminiCfg.getGeminiModel = () => ({
  generateContent: async () => {
    geminiCalls += 1;
    return {
      response: {
        text: () => JSON.stringify(mockGeminiPayload),
      },
    };
  },
});

const server = http.createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

async function postLeaf(buf, filename = 'leaf.png') {
  const fd = new FormData();
  fd.append('image', new Blob([buf], { type: 'image/png' }), filename);
  const res = await fetch(`${base}/api/ai/disease-detection`, {
    method: 'POST',
    headers: { Authorization: 'Bearer test-disease-token' },
    body: fd,
  });
  return { status: res.status, body: await res.json() };
}

try {
  // Case 1: Clear healthy leaf (confidence 92 >= 85) -> prediction shown
  mockGeminiPayload = {
    unclear: false,
    disease: 'Healthy',
    confidence: 92,
    crop: 'Rice',
    symptoms: [],
    treatment: { organic: [], chemical: [] },
    prevention: ['Continue routine field scouting.'],
  };
  const c1 = await postLeaf(sharpHealthyLeafPng, 'healthy.png');
  assert.equal(c1.status, 200);
  assert.equal(c1.body.unclear, false);
  assert.equal(c1.body.lowConfidence, false);
  assert.equal(c1.body.predictionSuppressed, false);
  assert.equal(c1.body.disease, 'Healthy');
  assert.equal(c1.body.confidence, 92);

  // Case 2: Clear diseased leaf (confidence 90 >= 85) -> prediction shown
  mockGeminiPayload = {
    unclear: false,
    disease: 'Rice Blast',
    confidence: 90,
    crop: 'Rice',
    symptoms: ['Spindle-shaped lesions with gray centers'],
    treatment: { organic: ['Neem oil spray'], chemical: ['Tricyclazole as per KVK label'] },
    prevention: ['Avoid excess nitrogen'],
  };
  const c2 = await postLeaf(sharpDiseasedLeafPng, 'diseased.png');
  assert.equal(c2.status, 200);
  assert.equal(c2.body.unclear, false);
  assert.equal(c2.body.lowConfidence, false);
  assert.equal(c2.body.predictionSuppressed, false);
  assert.equal(c2.body.disease, 'Rice Blast');
  assert.equal(c2.body.confidence, 90);

  // Case 3: Blurred leaf image -> rejected BEFORE calling Gemini
  const callsBeforeBlur = geminiCalls;
  const c3 = await postLeaf(blurredLeafPng, 'blurred.png');
  assert.equal(c3.status, 200);
  assert.equal(geminiCalls, callsBeforeBlur, 'Blurred image must be rejected before calling Gemini');
  assert.equal(c3.body.unclear, true);
  assert.equal(c3.body.qualityIssue, 'blurred');
  assert.equal(c3.body.predictionSuppressed, true);
  assert.equal(c3.body.disease, 'Unclear');
  assert.equal(
    c3.body.message,
    'The uploaded image is unclear or blurred. Please capture another clear photograph of the affected leaf.'
  );

  // Case 4: Dark image -> rejected BEFORE calling Gemini
  const callsBeforeDark = geminiCalls;
  const c4 = await postLeaf(darkPng, 'dark.png');
  assert.equal(c4.status, 200);
  assert.equal(geminiCalls, callsBeforeDark, 'Dark image must be rejected before calling Gemini');
  assert.equal(c4.body.unclear, true);
  assert.equal(c4.body.qualityIssue, 'too_dark');
  assert.equal(c4.body.predictionSuppressed, true);

  // Case 5: Non-plant image -> rejected BEFORE calling Gemini
  const callsBeforeNonPlant = geminiCalls;
  const c5 = await postLeaf(nonPlantPng, 'non_plant.png');
  assert.equal(c5.status, 200);
  assert.equal(geminiCalls, callsBeforeNonPlant, 'Non-plant image must be rejected before calling Gemini');
  assert.equal(c5.body.unclear, true);
  assert.equal(c5.body.qualityIssue, 'non_leaf');
  assert.equal(c5.body.predictionSuppressed, true);

  // Case 6: Low-confidence prediction (78% < 85%) -> prediction suppressed, asks for another photo
  mockGeminiPayload = {
    unclear: false,
    disease: 'Rice Blast',
    confidence: 78,
    crop: 'Rice',
    symptoms: ['Possible faint spots'],
    treatment: { organic: ['Should be suppressed'], chemical: ['Should be suppressed'] },
    prevention: ['Should be suppressed'],
  };
  const c6 = await postLeaf(sharpDiseasedLeafPng, 'low_conf.png');
  assert.equal(c6.status, 200);
  assert.equal(c6.body.lowConfidence, true);
  assert.equal(c6.body.confidenceThreshold, 85);
  assert.equal(c6.body.predictionSuppressed, true);
  assert.equal(c6.body.disease, 'Unclear');
  assert.deepEqual(c6.body.symptoms, []);
  assert.deepEqual(c6.body.treatment, { organic: [], chemical: [] });
  assert.match(c6.body.message, /85%/);

  console.log('ALL 6 DISEASE IMAGE QUALITY & 85% CONFIDENCE TESTS PASSED');
} finally {
  server.close();
}
