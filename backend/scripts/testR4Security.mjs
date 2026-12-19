import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// ─── In-memory Firestore & Firebase Auth Mock ────────────────────────────────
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
    async add(payload) {
      const ref = this.doc();
      await ref.set(payload);
      return ref;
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
  batch() {
    const ops = [];
    return {
      delete(ref) {
        ops.push(() => ref.delete());
      },
      async commit() {
        await Promise.all(ops.map((fn) => fn()));
      },
    };
  },
};

const tokens = {
  'token-farmer-a': { uid: 'farmer_a_uid', email: 'farmera@test.local', role: 'farmer' },
  'token-farmer-b': { uid: 'farmer_b_uid', email: 'farmerb@test.local', role: 'farmer' },
  'token-expert': { uid: 'expert_uid', email: 'expert@test.local', role: 'expert' },
  'token-agri-officer': { uid: 'officer_uid', email: 'officer@test.local', role: 'agri_officer' },
  'token-admin': { uid: 'admin_uid', email: 'admin@test.local', role: 'admin' },
};

const mockAuth = {
  async verifyIdToken(token) {
    if (!tokens[token]) {
      const err = new Error('Invalid token');
      err.code = 'auth/argument-error';
      throw err;
    }
    return tokens[token];
  },
};

// Inject mock firebase config before loading routes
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

const express = require('express');
const routes = require('../dist/routes/index.js').default;

const app = express();
app.use(express.json());
app.use('/api', routes);

const server = app.listen(0);
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/api`;

async function req(method, urlPath, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

try {
  // Seed user roles in mock Firestore
  await mockDb.collection('users').doc('farmer_a_uid').set({ uid: 'farmer_a_uid', role: 'farmer', name: 'Farmer A' });
  await mockDb.collection('users').doc('farmer_b_uid').set({ uid: 'farmer_b_uid', role: 'farmer', name: 'Farmer B' });
  await mockDb.collection('users').doc('expert_uid').set({ uid: 'expert_uid', role: 'expert', name: 'Expert' });
  await mockDb.collection('users').doc('officer_uid').set({ uid: 'officer_uid', role: 'agri_officer', name: 'Officer' });
  await mockDb.collection('users').doc('admin_uid').set({ uid: 'admin_uid', role: 'admin', name: 'Admin' });

  // 1. Unauthenticated protected endpoints return 401
  const protectedPaths = [
    ['GET', '/weather?lat=17.385&lon=78.4867'],
    ['POST', '/weather/irrigation', { soilMoisture: 40 }],
    ['POST', '/ai/crop-recommendation', { nitrogen: 60 }],
    ['POST', '/ai/sarvam/voice-turn', { text: 'hello' }],
    ['GET', '/market/prices?lat=17.385&lon=78.4867'],
    ['POST', '/pest-risk', { crop: 'Rice' }],
    ['POST', '/alerts/evaluate', { crop: 'Rice' }],
    ['GET', '/admin/audit-logs'],
    ['PATCH', '/admin/users/farmer_a_uid/role', { role: 'farmer' }],
  ];
  for (const [m, p, b] of protectedPaths) {
    const r = await req(m, p, { body: b });
    assert.equal(r.status, 401, `Expected 401 for unauthenticated ${m} ${p}, got ${r.status}`);
  }

  // Public endpoints remain accessible
  const healthRes = await req('GET', '/health');
  assert.equal(healthRes.status, 200);
  const stagesRes = await req('GET', '/crop-stages');
  assert.equal(stagesRes.status, 200);

  // 2. Farmer access allowed to farmer-owned resources + audit log created
  const upsertRes = await req('PUT', '/farmer/profile', {
    token: 'token-farmer-a',
    body: {
      name: 'Farmer A',
      preferredLanguage: 'te',
      activeCrop: 'Rice',
      sowingDate: '2026-11-01',
      location: { lat: 17.385, lon: 78.4867, name: 'Hyderabad' },
    },
  });
  assert.equal(upsertRes.status, 200);

  const profileRes = await req('GET', '/farmer/profile', { token: 'token-farmer-a' });
  assert.equal(profileRes.status, 200);
  assert.equal(profileRes.data.farmerId, 'farmer_a_uid');

  // 3. Cross-farmer data isolation: Farmer B has no access to Farmer A's farm data
  const profileBRes = await req('GET', '/farmer/profile', { token: 'token-farmer-b' });
  assert.equal(profileBRes.status, 200);
  assert.equal(profileBRes.data.farmerId, 'farmer_b_uid');
  assert.notEqual(profileBRes.data.name, 'Farmer A');

  // 4. Role-based 403 checks
  const farmerAdminLogs = await req('GET', '/admin/audit-logs', { token: 'token-farmer-a' });
  assert.equal(farmerAdminLogs.status, 403);

  const farmerRoleUpdate = await req('PATCH', '/admin/users/farmer_b_uid/role', {
    token: 'token-farmer-a',
    body: { role: 'admin' },
  });
  assert.equal(farmerRoleUpdate.status, 403);

  const officerAdminLogs = await req('GET', '/admin/audit-logs', { token: 'token-agri-officer' });
  assert.equal(officerAdminLogs.status, 403);

  const expertAdminLogs = await req('GET', '/admin/audit-logs', { token: 'token-expert' });
  assert.equal(expertAdminLogs.status, 403);

  // Compatibility: both 'expert' and 'agri_officer' pass agri-officer role gate (400 validation, not 403)
  const expertSms = await req('POST', '/sms/send', { token: 'token-expert', body: {} });
  assert.equal(expertSms.status, 400);
  const officerSms = await req('POST', '/sms/send', { token: 'token-agri-officer', body: {} });
  assert.equal(officerSms.status, 400);

  // 5. Input validation returns 400
  const badLat = await req('GET', '/weather?lat=999&lon=78.4', { token: 'token-farmer-a' });
  assert.equal(badLat.status, 400);

  const badPh = await req('POST', '/ai/crop-recommendation', {
    token: 'token-farmer-a',
    body: { pH: 25 },
  });
  assert.equal(badPh.status, 400);

  const badPestDate = await req('POST', '/pest-risk', {
    token: 'token-farmer-a',
    body: { crop: 'Rice', sowingDate: 'invalid-date' },
  });
  assert.equal(badPestDate.status, 400);

  const badMarket = await req('GET', '/market/prices?lat=abc&lon=78', { token: 'token-farmer-a' });
  assert.equal(badMarket.status, 400);

  const badRole = await req('PATCH', '/admin/users/farmer_b_uid/role', {
    token: 'token-admin',
    body: { role: 'superuser' },
  });
  assert.equal(badRole.status, 400);

  // 6. Admin role update + Admin audit log access (with pagination & filtering)
  const adminRoleUpdate = await req('PATCH', '/admin/users/farmer_b_uid/role', {
    token: 'token-admin',
    body: { role: 'agri_officer' },
  });
  assert.equal(adminRoleUpdate.status, 200);
  assert.equal(adminRoleUpdate.data.role, 'agri_officer');

  const adminLogs = await req('GET', '/admin/audit-logs?limit=10&offset=0', { token: 'token-admin' });
  assert.equal(adminLogs.status, 200);
  assert.ok(adminLogs.data.total >= 2, 'Expected audit logs to be recorded for profile update and role update');
  const actions = adminLogs.data.logs.map((l) => l.action);
  assert.ok(actions.includes('farmer.profile_updated'));
  assert.ok(actions.includes('admin.user_role_updated'));

  // Bad pagination rejected with 400
  const badLogsQuery = await req('GET', '/admin/audit-logs?limit=500', { token: 'token-admin' });
  assert.equal(badLogsQuery.status, 400);

  // 7. Rate limiting returns 429 after exceeding AI/voice limit (20/min)
  let got429 = false;
  for (let i = 0; i < 25; i++) {
    const r = await req('POST', '/ai/sarvam/voice-turn', {
      token: 'token-farmer-b',
      body: { text: '' }, // hits rate limiter before/with 400, 21st request must be 429
    });
    if (r.status === 429) {
      got429 = true;
      break;
    }
  }
  assert.equal(got429, true, 'Expected HTTP 429 after exceeding AI/voice rate limit');

  // 8. Firestore rules deny client-side audit_logs writes
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rulesText, /match \/audit_logs\/\{logId\}/);
  assert.match(rulesText, /allow create, update, delete: if false;/);

  // 9. Admin cannot change their own role (400) and Firestore remains unchanged
  const selfRoleUpdate = await req('PATCH', '/admin/users/admin_uid/role', {
    token: 'token-admin',
    body: { role: 'farmer' },
  });
  assert.equal(selfRoleUpdate.status, 400);
  const adminSnap = await mockDb.collection('users').doc('admin_uid').get();
  assert.equal(adminSnap.data().role, 'admin');

  // 10. Agri Officer and legacy Expert receive 403 for admin-only role updates
  const officerRoleUpdate = await req('PATCH', '/admin/users/farmer_a_uid/role', {
    token: 'token-agri-officer',
    body: { role: 'admin' },
  });
  assert.equal(officerRoleUpdate.status, 403);

  const expertRoleUpdate = await req('PATCH', '/admin/users/farmer_a_uid/role', {
    token: 'token-expert',
    body: { role: 'admin' },
  });
  assert.equal(expertRoleUpdate.status, 403);

  // 11. Farmer B cannot update Farmer A's farm or alert
  await mockDb.collection('users').doc('farmer_a_uid').collection('alerts').doc('farmer_a_alert_1').set({
    id: 'farmer_a_alert_1',
    farmerId: 'farmer_a_uid',
    read: false,
    readStatus: 'unread',
  });
  const crossFarmerAlertRead = await req('PATCH', '/farmer/alerts/farmer_a_alert_1/read', {
    token: 'token-farmer-b',
    body: { read: true },
  });
  assert.equal(crossFarmerAlertRead.status, 404);
  const farmerAAlert = await mockDb.collection('users').doc('farmer_a_uid').collection('alerts').doc('farmer_a_alert_1').get();
  assert.equal(farmerAAlert.data().read, false);

  await req('PUT', '/farmer/profile', {
    token: 'token-farmer-b',
    body: { farmId: 'default', name: 'Farmer B', preferredLanguage: 'en', activeCrop: 'Cotton' },
  });
  const farmASnap = await mockDb.collection('farms').doc('farmer_a_uid_default').get();
  assert.equal(farmASnap.data().farmerId, 'farmer_a_uid');
  assert.equal(farmASnap.data().name, 'Farmer A');

  // 12. Audit metadata sanitizer strips password, token, phone, and apiKey
  const { sanitizeAuditMetadata } = require('../dist/services/auditLogService.js');
  const sanitized = sanitizeAuditMetadata({
    password: 'secret-password',
    token: 'jwt-token',
    phone: '+919876543210',
    apiKey: 'sk_test_123',
    safeField: 'Rice',
    count: 2,
  });
  assert.equal(sanitized.password, undefined);
  assert.equal(sanitized.token, undefined);
  assert.equal(sanitized.phone, undefined);
  assert.equal(sanitized.apiKey, undefined);
  assert.equal(sanitized.safeField, 'Rice');
  assert.equal(sanitized.count, 2);

  // 13. Expired / malformed Bearer tokens return 401
  const malformedAuth = await req('GET', '/farmer/profile', { token: 'malformed.jwt.token' });
  assert.equal(malformedAuth.status, 401);
  const emptyBearerRes = await fetch(`${baseUrl}/farmer/profile`, {
    headers: { Authorization: 'Bearer ' },
  });
  assert.equal(emptyBearerRes.status, 401);

  // 14. Standard API and AI/voice rate-limit buckets remain separate
  const farmerBStandardAfterAiLimit = await req('GET', '/farmer/profile', { token: 'token-farmer-b' });
  assert.equal(farmerBStandardAfterAiLimit.status, 200);

  // 15. Audit failure does not crash primary request
  const origCollection = mockDb.collection.bind(mockDb);
  mockDb.collection = (name) => {
    if (name === 'audit_logs') {
      return {
        doc() {
          return {
            async set() {
              throw new Error('Simulated audit_logs write outage');
            },
          };
        },
      };
    }
    return origCollection(name);
  };
  const resilientProfileUpdate = await req('PUT', '/farmer/profile', {
    token: 'token-farmer-a',
    body: {
      name: 'Farmer A',
      preferredLanguage: 'en',
      activeCrop: 'Rice',
    },
  });
  assert.equal(resilientProfileUpdate.status, 200);
  mockDb.collection = origCollection;

  // 16. Admin audit_logs_viewed event recorded for admin audit-log reads
  const logsAfterView = await req('GET', '/admin/audit-logs?limit=20&offset=0', { token: 'token-admin' });
  assert.equal(logsAfterView.status, 200);
  assert.ok(logsAfterView.data.logs.some((l) => l.action === 'admin.audit_logs_viewed'));

  console.log('ALL 16 R4 SECURITY, RBAC, VALIDATION, RATE-LIMIT & AUDIT LOG TESTS PASSED');
} finally {
  server.close();
}
