import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

process.env.ENABLE_LOCAL_ALERTS = 'true';
process.env.NODE_ENV = 'test';

// ─── Isolated In-Memory Firestore & Firebase Auth Mock ────────────────────────
// NOTE: Uses mocked Firebase Auth and in-memory Firestore; NO real farmer data
// or external notifications (SMS/FCM) are touched.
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
    collection(subName) {
      return makeColRef(`${docPath}/${subName}`);
    },
  };
}
function makeColRef(colPath) {
  return {
    path: colPath,
    doc(id) {
      return makeDocRef(`${colPath}/${id || `auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`}`);
    },
    orderBy() {
      return this;
    },
    limit() {
      return this;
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

const mockAuth = {
  async verifyIdToken(token) {
    if (token === 'token-e2e-farmer-a') {
      return { uid: 'e2e_farmer_a', email: 'e2e-a@test.local', role: 'farmer' };
    }
    if (token === 'token-e2e-farmer-b') {
      return { uid: 'e2e_farmer_b', email: 'e2e-b@test.local', role: 'farmer' };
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

const callApi = async (method, route, token, body) => {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json() };
};

try {
  const sowingDate = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10);

  // 1. Farmer A signs in and saves profile + crop info
  const putProfile = await callApi('PUT', '/farmer/profile', 'token-e2e-farmer-a', {
    name: 'E2E Test Farmer',
    activeCrop: 'rice',
    sowingDate,
    acreage: 2.5,
    preferredLanguage: 'te',
    location: { lat: 16.5062, lon: 80.648, name: 'Vijayawada Test' },
  });
  assert.equal(putProfile.status, 200);

  // 2. Load Farmer A profile
  const getProfile = await callApi('GET', '/farmer/profile', 'token-e2e-farmer-a');
  assert.equal(getProfile.status, 200);
  assert.equal(getProfile.data.activeCrop, 'rice');
  assert.equal(getProfile.data.preferredLanguage, 'te');

  // 3. Obtain crop-stage context
  const stageRes = await callApi('GET', `/crop-stages?crop=rice&sowingDate=${sowingDate}`);
  assert.equal(stageRes.status, 200);
  assert.ok(stageRes.data.estimate?.estimatedStage?.stageId);

  // 4. Trigger alert generation using controlled weather & soil fixture
  const evalRes = await callApi('POST', '/farmer/alerts/evaluate', 'token-e2e-farmer-a', {
    soil: { moisture: 22 },
    weather: {
      isDemo: true,
      current: { temp: 38.5, humidity: 92, wind_speed: 2.5, rainfall: 18, description: 'heavy rain' },
      forecast: [{ date: new Date().toISOString().slice(0, 10), temp_max: 39, temp_min: 27, humidity: 92, rain_chance: 85 }],
    },
  });
  assert.equal(evalRes.status, 200);
  assert.ok(evalRes.data.createdCount >= 1, 'Expected at least 1 generated alert');

  // 5. Generated alert appears in Alerts & Notifications (unread)
  const listRes = await callApi('GET', '/farmer/alerts', 'token-e2e-farmer-a');
  assert.equal(listRes.status, 200);
  assert.ok(listRes.data.alerts.length >= 1);
  const targetAlert = listRes.data.alerts[0];
  assert.equal(targetAlert.read, false);
  assert.equal(targetAlert.deliveryStatus.inApp, 'delivered');
  assert.equal(targetAlert.deliveryStatus.sms, 'unavailable');
  assert.equal(targetAlert.deliveryStatus.push, 'unavailable');

  // Cross-farmer ownership check: Farmer B cannot see or mark Farmer A's alert
  const listB = await callApi('GET', '/farmer/alerts', 'token-e2e-farmer-b');
  assert.equal(listB.status, 200);
  assert.equal(listB.data.alerts.length, 0);
  const hijackRead = await callApi('PATCH', `/farmer/alerts/${targetAlert.alertId}/read`, 'token-e2e-farmer-b', { read: true });
  assert.equal(hijackRead.status, 404);

  // 6. Farmer A marks alert as read
  const readRes = await callApi('PATCH', `/farmer/alerts/${targetAlert.alertId}/read`, 'token-e2e-farmer-a', { read: true });
  assert.equal(readRes.status, 200);

  // 7. Verify final state
  const afterRead = await callApi('GET', '/farmer/alerts', 'token-e2e-farmer-a');
  assert.equal(afterRead.status, 200);
  const updated = afterRead.data.alerts.find((a) => a.alertId === targetAlert.alertId);
  assert.equal(updated.read, true);

  console.log('NFR 3 E2E FARMER INTEGRATION TEST PASSED (MOCKED AUTH & IN-MEMORY FIRESTORE)');
} finally {
  server.close();
}
