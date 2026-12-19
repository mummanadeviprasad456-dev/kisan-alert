import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// Enable local alert evaluation for this isolated benchmark
process.env.ENABLE_LOCAL_ALERTS = 'true';
process.env.NODE_ENV = 'test';
process.env.CRON_SECRET = 'nfr1-perf-cron-secret';
process.env.OPENWEATHER_API_KEY = 'mock-openweather-key';

// ─── Isolated In-Memory Firestore & Axios Mock (NO real DB, NO paid API) ────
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
const mockDb = {
  collection: (n) => makeColRef(n),
  batch() {
    const ops = [];
    return {
      set(ref, payload, opts) {
        ops.push({ type: 'set', ref, payload, opts });
      },
      delete(ref) {
        ops.push({ type: 'delete', ref });
      },
      async commit() {
        for (const op of ops) {
          if (op.type === 'set') await op.ref.set(op.payload, op.opts);
          if (op.type === 'delete') store.delete(op.ref.path);
        }
      },
    };
  },
};

const firebaseModulePath = require.resolve('../dist/config/firebase.js');
require.cache[firebaseModulePath] = {
  id: firebaseModulePath,
  filename: firebaseModulePath,
  loaded: true,
  exports: { auth: { verifyIdToken: async () => ({ uid: 'admin_uid', role: 'admin' }) }, db: mockDb, messaging: null, default: {} },
};

// Mock axios OpenWeather responses so 0 external network/paid calls occur
const axios = require('axios');
let weatherApiCalls = 0;
axios.get = async (url) => {
  weatherApiCalls += 1;
  if (String(url).includes('weather')) {
    return {
      data: {
        main: { temp: 37.5, humidity: 88, temp_max: 38, temp_min: 27 },
        wind: { speed: 3.1 },
        rain: { '1h': 12 },
        weather: [{ description: 'heavy intensity rain' }],
      },
    };
  }
  return {
    data: {
      city: { timezone: 19800 },
      list: [
        { dt: Math.floor(Date.now() / 1000) + 86400, main: { temp_max: 38, temp_min: 27, humidity: 88 }, weather: [{ description: 'moderate rain' }], pop: 0.85 },
      ],
    },
  };
};

// Seed 1,000 synthetic test farmers across multiple crops, languages & locations
const CROPS = ['rice', 'maize', 'cotton', 'wheat'];
const LANGS = ['en', 'te', 'hi'];
const FARMER_COUNT = 1000;
const sowingDate = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10);

for (let i = 1; i <= FARMER_COUNT; i++) {
  const farmerId = `perf_farmer_${String(i).padStart(4, '0')}`;
  const cluster = i % 20;
  store.set(`farms/${farmerId}_default`, {
    farmerId,
    farmId: 'default',
    preferredLanguage: LANGS[i % LANGS.length],
    activeCrop: CROPS[i % CROPS.length],
    sowingDate,
    location: {
      lat: 16.5 + cluster * 0.05,
      lon: 80.5 + cluster * 0.05,
      name: `Synthetic Cluster ${cluster}`,
    },
  });
}

const express = require('express');
const routes = require('../dist/routes/index.js').default;
const app = express();
app.use(express.json());
app.use('/api', routes);

const server = app.listen(0);
const { port } = server.address();
const url = `http://127.0.0.1:${port}/api/alerts/process`;

try {
  const t0 = performance.now();
  const res1 = await fetch(url, {
    method: 'POST',
    headers: { 'x-cron-secret': process.env.CRON_SECRET },
  });
  const body1 = await res1.json();
  const elapsedMs = performance.now() - t0;

  assert.equal(res1.status, 200, `Expected 200, got ${res1.status}`);
  assert.equal(body1.farmsProcessed, FARMER_COUNT);
  assert.equal(body1.farmsFailed, 0);
  assert.ok(body1.alertsCreated >= FARMER_COUNT, `Expected >=${FARMER_COUNT} alerts, got ${body1.alertsCreated}`);
  assert.ok(elapsedMs < 60000, `Expected < 60,000 ms, took ${elapsedMs.toFixed(1)} ms`);

  // Verify idempotent re-run produces 0 duplicate alerts
  const res2 = await fetch(url, {
    method: 'POST',
    headers: { 'x-cron-secret': process.env.CRON_SECRET },
  });
  const body2 = await res2.json();
  assert.equal(res2.status, 200);
  assert.equal(body2.farmsProcessed, FARMER_COUNT);
  assert.equal(body2.alertsCreated, 0, 'Idempotent retry must create 0 duplicate alerts');

  const throughput = (FARMER_COUNT / (elapsedMs / 1000)).toFixed(1);
  console.log(
    JSON.stringify(
      {
        mode: 'ISOLATED_IN_MEMORY_FIRESTORE_AND_MOCKED_WEATHER',
        farmersProcessed: body1.farmsProcessed,
        farmsFailed: body1.farmsFailed,
        alertsCreated: body1.alertsCreated,
        idempotentRetryAlertsCreated: body2.alertsCreated,
        weatherApiCallsMadeFor1000Farms: weatherApiCalls,
        executionTimeMs: Number(elapsedMs.toFixed(2)),
        executionTimeSec: Number((elapsedMs / 1000).toFixed(3)),
        throughputFarmersPerSec: Number(throughput),
        under60sTargetMet: elapsedMs < 60000,
        databaseOrApiErrors: 0,
      },
      null,
      2
    )
  );
  console.log(`NFR 1 PERFORMANCE TEST PASSED: ${FARMER_COUNT} synthetic farmers in ${elapsedMs.toFixed(1)} ms (${throughput} farmers/s)`);
} finally {
  server.close();
}
