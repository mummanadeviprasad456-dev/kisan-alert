import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('dotenv').config({ path: path.resolve(process.cwd(), 'backend/.env') });

if (!process.env.SARVAM_API_KEY) {
  console.error('SARVAM_API_KEY is missing in backend/.env');
  process.exit(1);
}

// ─── In-memory Firestore & Auth Mock (with real farmer profile) ───────────────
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
    collection(subName) {
      return makeColRef(`${docPath}/${subName}`);
    },
  };
}
function makeColRef(colPath) {
  return {
    path: colPath,
    doc(id) {
      return makeDocRef(`${colPath}/${id || 'auto'}`);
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
      return { docs, empty: docs.length === 0, forEach: (cb) => docs.forEach(cb) };
    },
  };
}

const mockDb = { collection: (n) => makeColRef(n) };
const mockAuth = {
  async verifyIdToken(token) {
    if (token === 'token-farmer-a') {
      return { uid: 'farmer_a_uid', email: 'farmera@test.local', role: 'farmer' };
    }
    if (token === 'token-farmer-empty') {
      return { uid: 'farmer_empty_uid', email: 'empty@test.local', role: 'farmer' };
    }
    throw new Error('Invalid token');
  },
};

const firebaseModulePath = require.resolve('../dist/config/firebase.js');
require.cache[firebaseModulePath] = {
  id: firebaseModulePath,
  filename: firebaseModulePath,
  loaded: true,
  exports: { auth: mockAuth, db: mockDb, messaging: null, default: {} },
};

const express = require('express');
const routes = require('../dist/routes/index.js').default;

const app = express();
app.use(express.json());
app.use('/api', routes);

const server = app.listen(0);
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/api`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (arr) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? Math.round((s[mid - 1] + s[mid]) / 2) : s[mid];
};

try {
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
    location: { lat: 16.3067, lon: 80.4365, name: 'Guntur, Andhra Pradesh' },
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

  // ── Part A: Live Audio STT -> Context -> LLM -> TTS Trials (EN, TE, HI) ────
  const audioTrials = [];
  const trialSpecs = [
    { lang: 'en', bcp47: 'en-IN', spokenText: 'What is the current mandi price for my crop?' },
    { lang: 'te', bcp47: 'te-IN', spokenText: 'నా పంటకు ప్రస్తుతం ఏమి చేయాలి?' },
    { lang: 'hi', bcp47: 'hi-IN', spokenText: 'मेरी फसल के लिए कौन सी सरकारी योजना है?' },
  ];

  for (const spec of trialSpecs) {
    const ttsPrep = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'api-subscription-key': process.env.SARVAM_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: spec.spokenText,
        language_code: spec.bcp47,
        model: 'bulbul:v4-flash',
        speaker: 'shubh_enhi_ads',
      }),
    });
    const ttsData = await ttsPrep.json();
    const wavBuf = Buffer.from(ttsData.audios[0], 'base64');

    const fd = new FormData();
    fd.append('audio', new Blob([wavBuf], { type: 'audio/wav' }), `trial-${spec.lang}.wav`);
    fd.append('language', spec.lang);

    const turnRes = await fetch(`${baseUrl}/ai/sarvam/voice-turn`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-farmer-a' },
      body: fd,
    });
    const turnJson = await turnRes.json();
    audioTrials.push({
      lang: spec.lang,
      status: turnRes.status,
      expectedSpoken: spec.spokenText,
      transcript: turnJson.transcript,
      reply: turnJson.reply,
      hasAudioReply: Boolean(turnJson.audioBase64),
      timingsMs: turnJson.timingsMs || null,
    });
    await sleep(3500);
  }

  // ── Part B: 30-Question Live Evaluation (spaced to respect 20 req/min limit) ──
  const dataset = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'backend/data/r3-voice-eval-30.json'), 'utf8')
  );

  const results = [];
  for (let i = 0; i < dataset.length; i++) {
    const q = dataset[i];
    const token = q.expectUnavailable ? 'token-farmer-empty' : 'token-farmer-a';
    const res = await fetch(`${baseUrl}/ai/sarvam/voice-turn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: q.question, language: q.language }),
    });
    const data = await res.json();

    const reply = typeof data.reply === 'string' ? data.reply : '';
    const sources = Array.isArray(data.sources) ? data.sources : [];
    const timings = data.timingsMs || {};

    const languageCorrect =
      q.language === 'te'
        ? data.language === 'te' && /[\u0C00-\u0C7F]/.test(reply)
        : q.language === 'hi'
          ? data.language === 'hi' && /[\u0900-\u097F]/.test(reply)
          : data.language === 'en' && reply.length > 0;

    const sourceCorrect = q.expectedSourceCategory
      ? q.expectUnavailable
        ? true
        : sources.some((s) => s.category === q.expectedSourceCategory)
      : true;

    let contextCorrect = res.status === 200 && reply.length > 5;
    if (q.expectUnavailable) {
      contextCorrect =
        data.contextSummary?.weatherAvailable === false &&
        /unavailable|not set|missing|location/i.test(reply);
    } else if (q.category === 'mandi' && !q.expectedAction) {
      contextCorrect = data.isDemoMarketData === true && /demo|benchmark|unavailable/i.test(reply);
    } else if (q.expectedAction) {
      contextCorrect = data.action?.type === q.expectedAction && data.action?.target === q.expectedTarget;
    }

    const pass = Boolean(res.status === 200 && languageCorrect && sourceCorrect && contextCorrect);
    const failureReasons = [];
    if (res.status !== 200) failureReasons.push(`HTTP ${res.status}`);
    if (!languageCorrect) failureReasons.push('language mismatch');
    if (!sourceCorrect) failureReasons.push(`missing source:${q.expectedSourceCategory}`);
    if (!contextCorrect) failureReasons.push('context/action/demo-disclosure mismatch');

    results.push({
      id: q.id,
      category: q.category,
      language: q.language,
      question: q.question,
      actualReply: reply,
      contextCorrect,
      sourceCorrect,
      languageCorrect,
      pass,
      humanReviewRequired: q.category === 'crop_stage' || q.category === 'alerts_pest' || q.category === 'schemes',
      failureReason: failureReasons.join('; ') || null,
      timingsMs: timings,
    });

    // ~3.5s spacing keeps rate <= ~17 req/min (< 20 req/min limit)
    if (i < dataset.length - 1) {
      await sleep(3600);
    }
  }

  const passedCount = results.filter((r) => r.pass).length;
  const accuracyPct = Number(((passedCount / results.length) * 100).toFixed(1));

  const allTotalMs = [...audioTrials.map((t) => t.timingsMs?.totalMs), ...results.map((r) => r.timingsMs?.totalMs)].filter(
    (n) => typeof n === 'number'
  );
  const sttList = audioTrials.map((t) => t.timingsMs?.sttMs).filter((n) => typeof n === 'number');
  const ctxList = results.map((r) => r.timingsMs?.contextMs).filter((n) => typeof n === 'number');
  const llmList = results.map((r) => r.timingsMs?.llmMs).filter((n) => typeof n === 'number');
  const ttsList = results.map((r) => r.timingsMs?.ttsMs).filter((n) => typeof n === 'number');

  const summary = {
    audioTrials,
    evaluation: {
      total: results.length,
      passed: passedCount,
      failed: results.length - passedCount,
      accuracyPct,
    },
    latencyMs: {
      sttMedian: median(sttList),
      sttMax: Math.max(0, ...sttList),
      contextMedian: median(ctxList),
      contextMax: Math.max(0, ...ctxList),
      llmMedian: median(llmList),
      llmMax: Math.max(0, ...llmList),
      ttsMedian: median(ttsList),
      ttsMax: Math.max(0, ...ttsList),
      totalMedian: median(allTotalMs),
      totalMax: Math.max(0, ...allTotalMs),
    },
    results,
  };

  const outDir = path.resolve(
    'C:/Users/mumma/.gemini/antigravity/brain/aaa47da9-b42d-49b5-8585-dc2e1460679e/scratch'
  );
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'r3-live-eval-report.json');
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));

  console.log('SAVED:', outPath);
  console.log('AUDIO_TRIALS:', JSON.stringify(audioTrials.map((t) => ({ lang: t.lang, status: t.status, transcript: t.transcript, hasAudioReply: t.hasAudioReply, timingsMs: t.timingsMs }))));
  console.log('EVAL_SUMMARY:', JSON.stringify(summary.evaluation));
  console.log('LATENCY_MS:', JSON.stringify(summary.latencyMs));
} finally {
  server.close();
}
