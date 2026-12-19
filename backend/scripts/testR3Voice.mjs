import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// ─── In-memory Firestore & Auth Mock ─────────────────────────────────────────
const store = new Map();

function makeDocRef(docPath) {
  return {
    path: docPath,
    id: docPath.split('/').pop(),
    async get() {
      const data = store.get(docPath);
      return {
        exists: data !== undefined,
        id: docPath.split('/').pop(),
        data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined),
      };
    },
    async set(payload, opts = {}) {
      const existing = opts.merge && store.get(docPath) ? store.get(docPath) : {};
      store.set(docPath, { ...existing, ...JSON.parse(JSON.stringify(payload)) });
    },
    async update(payload) {
      const existing = store.get(docPath) || {};
      store.set(docPath, { ...existing, ...JSON.parse(JSON.stringify(payload)) });
    },
    async delete() {
      store.delete(docPath);
    },
    collection(subName) {
      return makeColRef(`${docPath}/${subName}`);
    },
  };
}

function makeColRef(colPath) {
  return {
    path: colPath,
    doc(id) {
      const docId = id || `auto_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      return makeDocRef(`${colPath}/${docId}`);
    },
    async get() {
      const prefix = `${colPath}/`;
      const docs = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
          docs.push({
            id: k.slice(prefix.length),
            ref: makeDocRef(k),
            data: () => JSON.parse(JSON.stringify(v)),
          });
        }
      }
      return {
        docs,
        empty: docs.length === 0,
        forEach(cb) {
          docs.forEach(cb);
        },
      };
    },
  };
}

const mockDb = {
  collection(name) {
    return makeColRef(name);
  },
};

const tokens = {
  'token-farmer-a': { uid: 'farmer_a_uid', email: 'farmera@test.local', role: 'farmer' },
  'token-farmer-empty': { uid: 'farmer_empty_uid', email: 'empty@test.local', role: 'farmer' },
};

const mockAuth = {
  async verifyIdToken(token) {
    if (!tokens[token]) throw new Error('Invalid token');
    return tokens[token];
  },
};

const firebaseModulePath = require.resolve('../dist/config/firebase.js');
require.cache[firebaseModulePath] = {
  id: firebaseModulePath,
  filename: firebaseModulePath,
  loaded: true,
  exports: {
    auth: mockAuth,
    db: mockDb,
    messaging: null,
    default: {},
  },
};

const origSarvamKey = process.env.SARVAM_API_KEY;
const origAgmarknetKey = process.env.AGMARKNET_API_KEY;
const origOpenWeatherKey = process.env.OPENWEATHER_API_KEY;

process.env.SARVAM_API_KEY = process.env.SARVAM_API_KEY || 'test-sarvam-key-placeholder';
delete process.env.AGMARKNET_API_KEY;
delete process.env.OPENWEATHER_API_KEY;

const { buildFarmerVoiceContext } = require('../dist/services/voiceContextService.js');
const { isVerifiedSchemeSourceUrl, getRelevantSchemes } = require('../dist/services/schemeService.js');

const express = require('express');
const routes = require('../dist/routes/index.js').default;

const app = express();
app.use(express.json());
app.use('/api', routes);

const server = app.listen(0);
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/api`;

// Mock global fetch ONLY for Sarvam endpoints during unit assertions
const realFetch = global.fetch;
global.fetch = async (url, init) => {
  const urlStr = String(url);
  if (urlStr.startsWith('https://api.sarvam.ai/v2/chat/completions')) {
    const body = JSON.parse(init.body);
    const userMsg = body.messages?.[1]?.content || '';
    const isTe = /[\u0C00-\u0C7F]/.test(userMsg);
    const isHi = /[\u0900-\u097F]/.test(userMsg);
    const lang = isTe ? 'te' : isHi ? 'hi' : 'en';
    const reply = isTe
      ? 'మీ వరి పంటకు ప్రస్తుతం నీటి పారుదల పై దృష్టి పెట్టండి.'
      : isHi
        ? 'आपकी धान की फसल के लिए वर्तमान मंडी भाव DEMO DATA के रूप में उपलब्ध है।'
        : 'Your active crop is Rice. Mandi rates are currently DEMO DATA because AGMARKNET_API_KEY is not configured.';
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({ reply, language: lang, action: { type: 'none' } }),
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  if (urlStr.startsWith('https://api.sarvam.ai/text-to-speech')) {
    return new Response(JSON.stringify({ audios: ['UklGRg=='] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return realFetch(url, init);
};

try {
  // Seed Farmer A with real farm data & unread alert, and Farmer Empty with missing fields
  await mockDb.collection('users').doc('farmer_a_uid').set({
    uid: 'farmer_a_uid',
    name: 'Deviprasad',
    role: 'farmer',
    language: 'te',
  });
  await mockDb.collection('farms').doc('farmer_a_uid_default').set({
    farmerId: 'farmer_a_uid',
    farmId: 'default',
    name: 'Deviprasad',
    preferredLanguage: 'te',
    activeCrop: 'Rice',
    sowingDate: '2026-11-01',
    acreage: 2,
    location: { lat: 17.385, lon: 78.4867, name: 'Guntur, Andhra Pradesh' },
  });
  await mockDb.collection('users').doc('farmer_a_uid').collection('alerts').doc('alert_rice_1').set({
    id: 'alert_rice_1',
    farmerId: 'farmer_a_uid',
    category: 'irrigation',
    severity: 'warning',
    title: 'Irrigation Advisory',
    recommendedAction: 'Irrigate lightly in the morning.',
    read: false,
    readStatus: 'unread',
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  });

  await mockDb.collection('users').doc('farmer_empty_uid').set({
    uid: 'farmer_empty_uid',
    name: 'New Farmer',
    role: 'farmer',
  });

  // 1. Authenticated farmer context
  const ctxA = await buildFarmerVoiceContext('farmer_a_uid', 'What is the mandi price and scheme?');
  assert.equal(ctxA.farmerUid, 'farmer_a_uid');
  assert.equal(ctxA.activeCrop, 'Rice');
  assert.equal(ctxA.preferredLanguage, 'te');
  assert.equal(ctxA.unreadAlerts.length, 1);
  assert.ok(ctxA.growthStage?.stageName);

  // 2. Cross-farmer data isolation
  const ctxEmpty = await buildFarmerVoiceContext('farmer_empty_uid', 'What is my crop?');
  assert.equal(ctxEmpty.activeCrop, null);
  assert.equal(ctxEmpty.unreadAlerts.length, 0);
  assert.notEqual(ctxEmpty.farmerName, 'Deviprasad');

  // 3. Missing farm fields handled honestly without inventing values
  assert.ok(ctxEmpty.missingFields.includes('activeCrop'));
  assert.ok(ctxEmpty.missingFields.includes('location'));
  assert.equal(ctxEmpty.weather.available, false);
  assert.equal(ctxEmpty.mandi.available, false);
  assert.equal(ctxEmpty.mandi.dataLabel, 'UNAVAILABLE');

  // 4. Missing Agmarknet API configuration -> explicit DEMO DATA label
  assert.equal(ctxA.mandi.available, true);
  assert.equal(ctxA.mandi.isLiveData, false);
  assert.equal(ctxA.mandi.dataLabel, 'DEMO DATA');

  // 5. Invalid/unavailable scheme sources rejected; verified official sources allowed
  assert.equal(isVerifiedSchemeSourceUrl('https://fake-scheme.example.com/pm'), false);
  assert.equal(isVerifiedSchemeSourceUrl('http://pmkisan.gov.in/'), false);
  assert.equal(isVerifiedSchemeSourceUrl('https://pmfby.gov.in/'), true);
  const apSchemes = getRelevantSchemes({ lat: 16.3, lon: 80.4, locationName: 'Guntur, Andhra Pradesh' });
  assert.ok(apSchemes.schemes.some((s) => s.id === 'pm_kisan'));
  assert.ok(apSchemes.schemes.some((s) => s.id === 'ap_agriculture'));
  assert.ok(apSchemes.schemes.every((s) => s.eligibilityStatus === 'general_information_only'));

  // 6. Voice endpoint: source metadata, timing metadata, DEMO market label, Telugu & Hindi handling
  const turnEn = await realFetch(`${baseUrl}/ai/sarvam/voice-turn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
    body: JSON.stringify({ text: 'What is the current mandi price for my crop?', language: 'en' }),
  }).then((r) => r.json());
  assert.equal(turnEn.isDemoMarketData, true);
  assert.ok(Array.isArray(turnEn.sources) && turnEn.sources.some((s) => s.category === 'market' && s.isDemo === true));
  assert.equal(typeof turnEn.timingsMs?.totalMs, 'number');
  assert.equal(typeof turnEn.timingsMs?.contextMs, 'number');
  assert.equal(typeof turnEn.timingsMs?.llmMs, 'number');

  const turnTe = await realFetch(`${baseUrl}/ai/sarvam/voice-turn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
    body: JSON.stringify({ text: 'నా పంటకు ఏమి చేయాలి?', language: 'te' }),
  }).then((r) => r.json());
  assert.equal(turnTe.language, 'te');
  assert.ok(/[\u0C00-\u0C7F]/.test(turnTe.reply));

  const turnHi = await realFetch(`${baseUrl}/ai/sarvam/voice-turn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
    body: JSON.stringify({ text: 'मेरी फसल के लिए कौन सी सरकारी योजना है?', language: 'hi' }),
  }).then((r) => r.json());
  assert.equal(turnHi.language, 'hi');
  assert.ok(/[\u0900-\u097F]/.test(turnHi.reply));
  assert.ok(turnHi.sources.some((s) => s.category === 'scheme'));

  // 7. Validate 30-question R3 dataset structure
  const datasetPath = path.resolve(process.cwd(), 'backend/data/r3-voice-eval-30.json');
  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
  assert.equal(dataset.length, 30);

  // 8. Source matching across English, Telugu, and Hindi phrases
  const { selectRelevantSources } = require('../dist/controllers/sarvamController.js');
  const sampleSources = ctxA.sources;
  for (const phrase of [
    'Where can I get a Soil Health Card?',
    'Tell me about soil health',
    'Which government scheme applies?',
    'What schemes are available?',
    'ప్రభుత్వ పథకం ఏమిటి?',
    'ప్రభుత్వ పథకాలు ఏమున్నాయి?',
    'ఈ పథకాలకు అర్హత ఏమిటి?',
    'सरकारी योजना बताओ',
  ]) {
    const matched = selectRelevantSources(phrase, sampleSources);
    assert.ok(matched.some((s) => s.category === 'scheme'), `Expected scheme source for "${phrase}"`);
  }

  console.log('ALL R3 VOICE CONTEXT, MANDI DEMO, SCHEME, TIMING & MULTILINGUAL TESTS PASSED');
} finally {
  global.fetch = realFetch;
  if (origSarvamKey !== undefined) process.env.SARVAM_API_KEY = origSarvamKey;
  else delete process.env.SARVAM_API_KEY;
  if (origAgmarknetKey !== undefined) process.env.AGMARKNET_API_KEY = origAgmarknetKey;
  if (origOpenWeatherKey !== undefined) process.env.OPENWEATHER_API_KEY = origOpenWeatherKey;
  server.close();
}
