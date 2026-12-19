#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.VERCEL = '1';

// Clear Twilio env vars BEFORE importing controllers so tests never hit live Twilio
const origSid = process.env.TWILIO_ACCOUNT_SID;
const origTok = process.env.TWILIO_AUTH_TOKEN;
const origPhone = process.env.TWILIO_PHONE_NUMBER;
const origCron = process.env.CRON_SECRET;
process.env.TWILIO_ACCOUNT_SID = '';
process.env.TWILIO_AUTH_TOKEN = '';
process.env.TWILIO_PHONE_NUMBER = '';
process.env.CRON_SECRET = 'super-secret-cron-token-123';

const { evaluatePersonalizedAlerts, getLocalCalendarDate } = require('../dist/services/alertEngine');
const { filterAndCleanup30DayAlerts } = require('../dist/controllers/farmerController');
const { deliverSmsNotification, deliverPushToFarmer, isValidE164Phone } = require('../dist/services/notificationService');
const firebaseCfg = require('../dist/config/firebase');
const app = require('../dist/index').default;

// 0. Firestore rules security assertions (static check)
const rulesText = fs.readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
assert.ok(rulesText.includes("request.resource.data.role == 'farmer'"), 'Users create rule must enforce farmer role');
assert.ok(rulesText.includes('request.resource.data.role == resource.data.role'), 'Users update rule must preserve existing role');
assert.ok(
  rulesText.includes('resource.data.farmerId == request.auth.uid && request.resource.data.farmerId == request.auth.uid'),
  'Farms update rule must verify both existing and incoming farmerId'
);

// 1. Weather alerts (rain, heat, wind) + Irrigation suppression when rain expected
const rainWeather = {
  isDemo: false,
  source: 'openweathermap',
  current: { temp: 40, humidity: 80, wind_speed: 12.5, rainfall: 0, description: 'hot and windy' },
  forecast: [
    { date: '2026-12-20', temp_max: 34, temp_min: 24, humidity: 82, description: 'heavy rain', rain_chance: 85 },
    { date: '2026-12-21', temp_max: 33, temp_min: 23, humidity: 78, description: 'moderate rain', rain_chance: 70 },
    { date: '2026-12-22', temp_max: 34, temp_min: 24, humidity: 75, description: 'cloudy', rain_chance: 40 },
    { date: '2026-12-23', temp_max: 35, temp_min: 24, humidity: 72, description: 'partly cloudy', rain_chance: 20 },
    { date: '2026-12-24', temp_max: 35, temp_min: 25, humidity: 70, description: 'clear', rain_chance: 10 },
  ],
};

const riceRainAlerts = evaluatePersonalizedAlerts({
  farmerId: 'farmer_a',
  farmId: 'farm_1',
  language: 'en',
  lat: 17.215,
  lon: 82.011,
  locationName: 'Peddapuram',
  cropName: 'Rice',
  growthStage: 'flowering',
  soil: { moisture: 20, nitrogen: 80, pH: 6.5 },
  weather: rainWeather,
});

assert.ok(riceRainAlerts.some((a) => a.id.includes('weather-rain')), 'Expected heavy rainfall alert');
assert.ok(riceRainAlerts.some((a) => a.id.includes('weather-heat')), 'Expected high temperature alert');
assert.ok(riceRainAlerts.some((a) => a.id.includes('weather-wind')), 'Expected strong wind alert');
assert.ok(!riceRainAlerts.some((a) => a.category === 'irrigation'), 'Expected irrigation alert suppressed when rain expected');

// 1b. Asia/Kolkata local calendar date across 00:00 UTC (05:30 IST) rollover
const beforeUtcMidnight = new Date('2026-12-18T20:47:37.850Z'); // 2026-12-19 02:17:37 IST
const afterUtcMidnight = new Date('2026-12-19T01:21:05.834Z');  // 2026-12-19 06:51:05 IST
assert.equal(getLocalCalendarDate(beforeUtcMidnight), '2026-12-19');
assert.equal(getLocalCalendarDate(afterUtcMidnight), '2026-12-19');
const blastBefore = evaluatePersonalizedAlerts({
  farmerId: 'farmer_a',
  farmId: 'default',
  now: beforeUtcMidnight,
  lat: 17.215,
  lon: 82.011,
  cropName: 'Rice',
  growthStage: 'flowering',
  weather: { ...rainWeather, current: { ...rainWeather.current, humidity: 92 } },
}).find((a) => a.id.startsWith('disease-rice-blast-'));
const blastAfter = evaluatePersonalizedAlerts({
  farmerId: 'farmer_a',
  farmId: 'default',
  now: afterUtcMidnight,
  lat: 17.215,
  lon: 82.011,
  cropName: 'Rice',
  growthStage: 'flowering',
  weather: { ...rainWeather, current: { ...rainWeather.current, humidity: 94 } },
}).find((a) => a.id.startsWith('disease-rice-blast-'));
assert.equal(blastBefore.alertId, 'disease-rice-blast-default-flowering-2026-12-19');
assert.equal(blastAfter.alertId, blastBefore.alertId, 'Same IST day must produce identical Rice Blast alertId');

// 2. Demo weather must NEVER produce verified_external weather or pest alerts
const demoWeatherAlerts = evaluatePersonalizedAlerts({
  farmerId: 'farmer_a',
  farmId: 'farm_1',
  language: 'en',
  lat: 17.215,
  lon: 82.011,
  cropName: 'Rice',
  growthStage: 'flowering',
  weather: {
    isDemo: true,
    source: 'demo',
    current: { temp: 45, humidity: 90, wind_speed: 20, rainfall: 30, description: 'heavy rain' },
    forecast: [{ date: '2026-12-20', temp_max: 42, temp_min: 30, humidity: 90, description: 'heavy rain', rain_chance: 95 }],
  },
});
assert.ok(!demoWeatherAlerts.some((a) => a.sourceType === 'verified_external'), 'Demo weather must never be labeled verified_external');
assert.ok(!demoWeatherAlerts.some((a) => a.id.includes('pest-dd-')), 'Demo weather must not generate forecast pest alerts');
assert.ok(demoWeatherAlerts.some((a) => a.isDemo && a.sourceType === 'demo'), 'Demo weather notice should be marked isDemo');

// 3. Dry weather -> irrigation + host-matched pest + Telugu/Hindi scripts
const dryWeather = {
  isDemo: false,
  source: 'openweathermap',
  current: { temp: 31, humidity: 55, wind_speed: 3, rainfall: 0, description: 'clear' },
  forecast: [
    { date: '2026-12-20', temp_max: 32, temp_min: 22, humidity: 55, description: 'sunny', rain_chance: 5 },
    { date: '2026-12-21', temp_max: 33, temp_min: 22, humidity: 55, description: 'sunny', rain_chance: 5 },
    { date: '2026-12-22', temp_max: 33, temp_min: 23, humidity: 55, description: 'sunny', rain_chance: 10 },
    { date: '2026-12-23', temp_max: 34, temp_min: 23, humidity: 55, description: 'sunny', rain_chance: 10 },
    { date: '2026-12-24', temp_max: 34, temp_min: 24, humidity: 55, description: 'sunny', rain_chance: 10 },
  ],
};

const dryRiceAlerts = evaluatePersonalizedAlerts({
  farmerId: 'farmer_a',
  cropName: 'Rice',
  growthStage: 'flowering',
  lat: 17.215,
  lon: 82.011,
  soil: { moisture: 20, nitrogen: 80, pH: 6.5 },
  weather: dryWeather,
});
assert.ok(dryRiceAlerts.some((a) => a.category === 'irrigation'), 'Expected irrigation reminder');
assert.ok(dryRiceAlerts.some((a) => a.id.includes('rice_yellow_stem_borer')), 'Expected Rice Yellow Stem Borer for Rice');
assert.ok(!dryRiceAlerts.some((a) => a.id.includes('maize_fall_armyworm')), 'Did not expect Fall Armyworm for Rice');

const teAlerts = evaluatePersonalizedAlerts({
  farmerId: 'farmer_a',
  language: 'te',
  cropName: 'Rice',
  growthStage: 'flowering',
  lat: 17.215,
  lon: 82.011,
  soil: { moisture: 20 },
  weather: dryWeather,
});
assert.ok(/[\u0C00-\u0C7F]/.test(teAlerts[0].title) && /[\u0C00-\u0C7F]/.test(teAlerts[0].recommendedAction), 'Expected Telugu script');

const hiAlerts = evaluatePersonalizedAlerts({
  farmerId: 'farmer_a',
  language: 'hi',
  cropName: 'Rice',
  growthStage: 'flowering',
  lat: 17.215,
  lon: 82.011,
  soil: { moisture: 20 },
  weather: dryWeather,
});
assert.ok(/[\u0900-\u097F]/.test(hiAlerts[0].title) && /[\u0900-\u097F]/.test(hiAlerts[0].recommendedAction), 'Expected Hindi script');

// 4. E.164 phone validation + SMS unavailable check
assert.equal(isValidE164Phone('+919876543210'), true);
assert.equal(isValidE164Phone('9876543210'), false);
assert.equal(isValidE164Phone('invalid'), false);

const smsInvalid = await deliverSmsNotification('9876543210', 'Test', 'Body');
assert.equal(smsInvalid.delivered, false);
assert.equal(smsInvalid.status, 'unavailable');

// 5. Mocked Firestore / Auth / Messaging for end-to-end API security & functional tests
const store = new Map();
let failFarmerAlertReadFor = null;
const batchSizes = [];

const makeDocRef = (pathKey) => ({
  id: pathKey.split('/').pop(),
  path: pathKey,
  async get() {
    const data = store.get(pathKey);
    return { exists: Boolean(data), id: this.id, data: () => data, ref: this };
  },
  async set(val, opts) {
    const prev = opts?.merge ? store.get(pathKey) || {} : {};
    store.set(pathKey, { ...prev, ...val });
  },
  async update(val) {
    const prev = store.get(pathKey) || {};
    store.set(pathKey, { ...prev, ...val });
  },
  async delete() {
    store.delete(pathKey);
  },
});

const makeColRef = (prefix) => ({
  doc: (id) => makeDocRef(`${prefix}/${id}`),
  async get() {
    if (failFarmerAlertReadFor && prefix === `users/${failFarmerAlertReadFor}/alerts`) {
      throw new Error('Simulated Firestore read failure for failing farm');
    }
    const docs = [];
    for (const [k, v] of store.entries()) {
      if (k.startsWith(`${prefix}/`) && !k.slice(prefix.length + 1).includes('/')) {
        docs.push({ id: k.split('/').pop(), data: () => v, ref: makeDocRef(k) });
      }
    }
    return { empty: docs.length === 0, docs, forEach: (fn) => docs.forEach(fn) };
  },
});

firebaseCfg.db.collection = (name) => ({
  doc: (id) => ({
    ...makeDocRef(`${name}/${id}`),
    collection: (sub) => makeColRef(`${name}/${id}/${sub}`),
  }),
  async get() {
    return makeColRef(name).get();
  },
});

firebaseCfg.db.batch = () => {
  const ops = [];
  return {
    delete: (ref) => ops.push(() => ref.delete()),
    commit: async () => {
      assert.ok(ops.length <= 500, `Firestore batch limit exceeded: ${ops.length}`);
      batchSizes.push(ops.length);
      return Promise.all(ops.map((fn) => fn()));
    },
  };
};

firebaseCfg.auth.verifyIdToken = async (tok) => {
  if (tok === 'token-farmer-a') return { uid: 'farmer_a', email: 'a@example.com', role: 'farmer' };
  if (tok === 'token-farmer-b') return { uid: 'farmer_b', email: 'b@example.com', role: 'farmer' };
  if (tok === 'token-expert') return { uid: 'expert_1', email: 'exp@example.com', role: 'expert' };
  if (tok === 'token-admin') return { uid: 'admin_1', email: 'adm@example.com', role: 'admin' };
  throw new Error('invalid token');
};

Object.defineProperty(firebaseCfg.default, 'messaging', {
  configurable: true,
  value: () => ({
    send: async ({ token }) => {
      if (token === 'expired-fcm-token') {
        const e = new Error('Not registered');
        e.code = 'messaging/registration-token-not-registered';
        throw e;
      }
      return 'msg-id-ok';
    },
  }),
});

const server = http.createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

try {
  // Auth & ownership tests
  assert.equal((await fetch(`${base}/api/farmer/alerts`)).status, 401);

  // Save Farmer A profile
  assert.equal(
    (
      await fetch(`${base}/api/farmer/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
        body: JSON.stringify({
          name: 'Ravi',
          preferredLanguage: 'te',
          activeCrop: 'Rice',
          sowingDate: '2026-10-15',
          location: { lat: 17.215, lon: 82.011, name: 'Peddapuram' },
        }),
      })
    ).status,
    200
  );

  // Deduplication
  const eval1 = await fetch(`${base}/api/farmer/alerts/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
    body: JSON.stringify({ soil: { moisture: 20 }, weather: dryWeather }),
  }).then((r) => r.json());
  assert.ok(eval1.createdCount > 0);

  const eval2 = await fetch(`${base}/api/farmer/alerts/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
    body: JSON.stringify({ soil: { moisture: 20 }, weather: dryWeather }),
  }).then((r) => r.json());
  assert.equal(eval2.createdCount, 0);

  // Farmer B cannot see or mark Farmer A's alerts
  const bAlerts = await fetch(`${base}/api/farmer/alerts`, {
    headers: { Authorization: 'Bearer token-farmer-b' },
  }).then((r) => r.json());
  assert.equal(bAlerts.alerts.length, 0);

  const firstId = eval1.evaluated[0].alertId;
  assert.equal(
    (
      await fetch(`${base}/api/farmer/alerts/${firstId}/read`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
        body: JSON.stringify({ read: true }),
      })
    ).status,
    404
  );

  // 520 expired alerts (> 500 batch limit) + 2 recent alerts -> chunked cleanup!
  const now = Date.now();
  for (let i = 0; i < 520; i++) {
    store.set(`users/farmer_b/alerts/old_${i}`, {
      id: `old_${i}`,
      alertId: `old_${i}`,
      farmerId: 'farmer_b',
      createdAt: new Date(now - 35 * 86400000).toISOString(),
    });
  }
  store.set('users/farmer_b/alerts/valid_recent', {
    id: 'valid_recent',
    alertId: 'valid_recent',
    farmerId: 'farmer_b',
    createdAt: new Date(now - 2 * 86400000).toISOString(),
  });
  const bCleaned = await fetch(`${base}/api/farmer/alerts`, {
    headers: { Authorization: 'Bearer token-farmer-b' },
  }).then((r) => r.json());
  assert.equal(bCleaned.cleanedUpCount, 520);
  assert.deepEqual(batchSizes, [450, 70], 'Expected chunked Firestore batches of 450 and 70');
  assert.equal(bCleaned.alerts.length, 1);
  assert.equal(bCleaned.alerts[0].alertId, 'valid_recent');

  // Scheduler auth tests
  assert.equal((await fetch(`${base}/api/alerts/process`, { method: 'POST' })).status, 401);
  assert.equal(
    (
      await fetch(`${base}/api/alerts/process`, {
        method: 'POST',
        headers: { 'x-cron-secret': 'wrong-secret' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${base}/api/alerts/process`, {
        method: 'POST',
        headers: { Authorization: 'Bearer token-farmer-a' },
      })
    ).status,
    403
  );

  // Per-farm isolation in scheduler: seed 1 failing farm + 1 healthy farm
  store.set('farms/farmer_fail_default', {
    farmerId: 'farmer_fail',
    farmId: 'default',
    activeCrop: 'Maize',
    preferredLanguage: 'hi',
    location: { lat: 17.1, lon: 82.1, name: 'FailFarm' },
  });
  store.set('farms/farmer_b_default', {
    farmerId: 'farmer_b',
    farmId: 'default',
    activeCrop: 'Maize',
    preferredLanguage: 'hi',
    location: { lat: 17.2, lon: 82.2, name: 'OkFarm' },
  });
  failFarmerAlertReadFor = 'farmer_fail';
  const schedRes = await fetch(`${base}/api/alerts/process`, {
    method: 'POST',
    headers: { 'x-cron-secret': 'super-secret-cron-token-123' },
  });
  assert.equal(schedRes.status, 200);
  const schedJson = await schedRes.json();
  assert.equal(schedJson.farmsFailed, 1);
  assert.ok(schedJson.farmsProcessed >= 1);
  failFarmerAlertReadFor = null;

  // Push subscription consistency (rejects webpush, accepts fcm, cleans up expired FCM token)
  assert.equal(
    (
      await fetch(`${base}/api/farmer/push-subscriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
        body: JSON.stringify({ type: 'webpush', subscription: { endpoint: 'https://push.example/1' } }),
      })
    ).status,
    400
  );
  assert.equal(
    (
      await fetch(`${base}/api/farmer/push-subscriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
        body: JSON.stringify({ type: 'fcm', token: 'expired-fcm-token' }),
      })
    ).status,
    200
  );
  assert.equal(
    (
      await fetch(`${base}/api/farmer/push-subscriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
        body: JSON.stringify({ type: 'fcm', token: 'valid-fcm-token' }),
      })
    ).status,
    200
  );
  const pushResult = await deliverPushToFarmer('farmer_a', 'Alert', 'Body', 'a1');
  assert.equal(pushResult.status, 'sent');
  assert.equal(pushResult.deliveredCount, 1);
  assert.equal(pushResult.removedInvalidCount, 1);

  // SMS role restriction & E.164 validation
  assert.equal(
    (
      await fetch(`${base}/api/sms/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
        body: JSON.stringify({ to: '+919876543210', message: 'Test' }),
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${base}/api/sms/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-expert' },
        body: JSON.stringify({ to: '98765', message: 'Test' }),
      })
    ).status,
    400
  );
  const sms503 = await fetch(`${base}/api/sms/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-expert' },
    body: JSON.stringify({ to: '+919876543210', message: 'Test' }),
  });
  assert.equal(sms503.status, 503);
  assert.equal((await sms503.json()).delivered, false);

  // Farmer SMS opt-in, E.164 validation, severity filter, deduplication & mocked Twilio failure
  // 1. Invalid phone rejected on profile save
  assert.equal(
    (
      await fetch(`${base}/api/farmer/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
        body: JSON.stringify({
          name: 'Sita',
          preferredLanguage: 'en',
          activeCrop: 'Rice',
          phone: '9876543210',
          smsOptIn: true,
        }),
      })
    ).status,
    400
  );
  // 2. smsOptIn: true without phone rejected
  assert.equal(
    (
      await fetch(`${base}/api/farmer/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
        body: JSON.stringify({
          name: 'Sita',
          preferredLanguage: 'en',
          activeCrop: 'Rice',
          phone: '',
          smsOptIn: true,
        }),
      })
    ).status,
    400
  );

  // 3. opt-in false with deliverExternal: true -> SMS not sent, smsConfigured: false
  await fetch(`${base}/api/farmer/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
    body: JSON.stringify({
      name: 'Sita',
      preferredLanguage: 'en',
      activeCrop: 'Rice',
      location: { lat: 17.215, lon: 82.011, name: 'Kakinada' },
      phone: '+919876543210',
      smsOptIn: false,
    }),
  });
  const evalNoOptIn = await fetch(`${base}/api/farmer/alerts/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
    body: JSON.stringify({ soil: { moisture: 20 }, weather: dryWeather, deliverExternal: true }),
  }).then((r) => r.json());
  assert.equal(evalNoOptIn.smsConfigured, false);
  const irrNoOptIn = evalNoOptIn.evaluated.find((a) => a.category === 'irrigation');
  assert.equal(irrNoOptIn.deliveryStatus.sms, 'unavailable');

  // 4. opt-in true + mocked Twilio -> sends ONLY for warning/critical, NOT info, and deduplicates
  let twilioCalls = 0;
  let twilioShouldFail = false;
  const twilioModule = require('twilio');
  const origTwilioExport = require.cache[require.resolve('twilio')].exports;
  require.cache[require.resolve('twilio')].exports = () => ({
    messages: {
      create: async () => {
        twilioCalls += 1;
        if (twilioShouldFail) throw new Error('Simulated Twilio 500');
        return { sid: 'SM_MOCK_123' };
      },
    },
  });
  process.env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000000';
  process.env.TWILIO_AUTH_TOKEN = 'test-auth-token';
  process.env.TWILIO_PHONE_NUMBER = '+15005550006';

  await fetch(`${base}/api/farmer/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
    body: JSON.stringify({
      name: 'Sita',
      preferredLanguage: 'en',
      activeCrop: 'Maize',
      location: { lat: 17.215, lon: 82.011, name: 'Kakinada' },
      phone: '+919876543210',
      smsOptIn: true,
    }),
  });
  const evalOptIn = await fetch(`${base}/api/farmer/alerts/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
    body: JSON.stringify({ soil: { moisture: 20 }, weather: rainWeather, deliverExternal: true }),
  }).then((r) => r.json());
  assert.equal(evalOptIn.smsConfigured, true);
  assert.ok(twilioCalls > 0, 'Expected mocked Twilio calls for warning/critical alerts');
  const callsAfterFirst = twilioCalls;
  // Info-level crop_activity alert must NOT trigger SMS
  const infoActivity = evalOptIn.evaluated.find((a) => a.category === 'crop_activity');
  assert.equal(infoActivity.severity, 'info');
  assert.equal(infoActivity.deliveryStatus.sms, 'pending');
  // Warning/critical weather alert must show sent
  const heatAlert = evalOptIn.evaluated.find((a) => a.id.includes('weather-heat'));
  assert.equal(heatAlert.deliveryStatus.sms, 'sent');

  // Re-evaluating same alerts (even after opt-in or omitted deliverExternal) must deduplicate and NOT send retroactive/duplicate SMS
  const evalDupSms = await fetch(`${base}/api/farmer/alerts/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
    body: JSON.stringify({ soil: { moisture: 20 }, weather: rainWeather }),
  }).then((r) => r.json());
  assert.equal(evalDupSms.createdCount, 0);
  assert.equal(twilioCalls, callsAfterFirst, 'Existing/duplicate alert must not send retroactive or duplicate SMS');

  // Existing alert created BEFORE opt-in must NOT trigger retroactive SMS when opt-in is later enabled
  await fetch(`${base}/api/farmer/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
    body: JSON.stringify({
      farmId: 'pre_optin_farm',
      name: 'Ravi',
      preferredLanguage: 'en',
      activeCrop: 'Rice',
      location: { lat: 17.215, lon: 82.011, name: 'Peddapuram' },
      phone: '+919876543210',
      smsOptIn: false,
    }),
  });
  await fetch(`${base}/api/farmer/alerts/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
    body: JSON.stringify({ farmId: 'pre_optin_farm', soil: { moisture: 20 }, weather: rainWeather }),
  });
  await fetch(`${base}/api/farmer/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
    body: JSON.stringify({
      farmId: 'pre_optin_farm',
      name: 'Ravi',
      preferredLanguage: 'en',
      activeCrop: 'Rice',
      location: { lat: 17.215, lon: 82.011, name: 'Peddapuram' },
      phone: '+919876543210',
      smsOptIn: true,
    }),
  });
  const callsBeforeRetro = twilioCalls;
  const evalRetro = await fetch(`${base}/api/farmer/alerts/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-a' },
    body: JSON.stringify({ farmId: 'pre_optin_farm', soil: { moisture: 20 }, weather: rainWeather, deliverExternal: true }),
  }).then((r) => r.json());
  assert.equal(evalRetro.createdCount, 0);
  assert.equal(twilioCalls, callsBeforeRetro, 'Existing pre-opt-in alert must not trigger retroactive SMS');

  // 5. Mocked Twilio failure -> deliveryStatus.sms === 'failed'
  twilioShouldFail = true;
  await fetch(`${base}/api/farmer/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
    body: JSON.stringify({
      farmId: 'farm_fail_sms',
      name: 'Sita',
      preferredLanguage: 'en',
      activeCrop: 'Maize',
      location: { lat: 17.215, lon: 82.011, name: 'Kakinada' },
      phone: '+919876543210',
      smsOptIn: true,
    }),
  });
  const evalFailSms = await fetch(`${base}/api/farmer/alerts/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-farmer-b' },
    body: JSON.stringify({ farmId: 'farm_fail_sms', soil: { moisture: 20 }, weather: rainWeather, deliverExternal: true }),
  }).then((r) => r.json());
  const failedHeat = evalFailSms.evaluated.find((a) => a.id.includes('weather-heat'));
  assert.equal(failedHeat.deliveryStatus.sms, 'failed');

  require.cache[require.resolve('twilio')].exports = origTwilioExport;
  void twilioModule;

  console.log('ALL R1 SECURITY & FUNCTIONAL AUDIT TESTS PASSED');
} finally {
  process.env.TWILIO_ACCOUNT_SID = origSid;
  process.env.TWILIO_AUTH_TOKEN = origTok;
  process.env.TWILIO_PHONE_NUMBER = origPhone;
  process.env.CRON_SECRET = origCron;
  server.close();
}
