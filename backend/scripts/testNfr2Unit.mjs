import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const { estimateGrowthStageFromSowingDate, getAvailableStages } = require('../dist/config/cropStages.js');
const {
  DEFAULT_ALERT_TIMEZONE,
  evaluatePersonalizedAlerts,
  getLocalCalendarDate,
} = require('../dist/services/alertEngine.js');
const { resolveAlertForLanguage } = require('../dist/services/alertLocalization.js');
const { assessPestRisks } = require('../dist/services/pestRiskEngine.js');
const {
  calculateDistanceKm,
  calculateTransportCost,
  calculateGrossRevenue,
  calculateNetProfit,
  marketService,
} = require('../dist/services/marketService.js');
const {
  calculateHarvestTiming,
  generateActionAlternatives,
  simulateScenario,
} = require('../dist/services/scenarioEngine.js');
const { getRelevantSchemes, isVerifiedSchemeSourceUrl } = require('../dist/services/schemeService.js');
const { validateLeafImageQuality } = require('../dist/services/imageQualityService.js');
const { sanitizeAuditMetadata } = require('../dist/services/auditLogService.js');
const {
  validateWeatherQuery,
  validateIrrigationBody,
  validateCropRecommendationBody,
  validatePestRiskBody,
  validateMarketPricesQuery,
  validateAdminRoleUpdate,
  validateSarvamVoiceBody,
} = require('../dist/middleware/validate.js');

function makeRes() {
  const res = { statusCode: 200, body: null };
  res.status = (c) => {
    res.statusCode = c;
    return res;
  };
  res.json = (b) => {
    res.body = b;
    return res;
  };
  return res;
}

test('cropStages estimates rice/maize/cotton stages and handles invalid dates', () => {
  const stages = getAvailableStages();
  assert.ok(stages.length >= 5);
  const d45 = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10);
  const rice = estimateGrowthStageFromSowingDate('rice', d45);
  assert.equal(rice.estimatedStage.stageId, 'vegetative');
  const invalid = estimateGrowthStageFromSowingDate('rice', 'not-a-date');
  assert.equal(invalid.daysAfterSowing, null);
});

test('alertEngine evaluates weather, irrigation, crop-stage & localization', () => {
  assert.equal(DEFAULT_ALERT_TIMEZONE, 'Asia/Kolkata');
  assert.match(getLocalCalendarDate(new Date('2026-12-19T20:00:00Z')), /^\d{4}-\d{2}-\d{2}$/);
  const alerts = evaluatePersonalizedAlerts({
    farmerId: 'u1',
    farmId: 'f1',
    language: 'te',
    lat: 16.5,
    lon: 80.6,
    cropName: 'rice',
    sowingDate: new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10),
    soil: { moisture: 20 },
    weather: {
      isDemo: false,
      current: { temp: 40, humidity: 93, wind_speed: 3, rainfall: 22, description: 'heavy rain' },
      forecast: [{ date: '2026-12-20', temp_max: 41, temp_min: 28, humidity: 90, rain_chance: 90 }],
    },
  });
  assert.ok(alerts.length >= 3);
  const localizedHi = resolveAlertForLanguage(alerts[0], 'hi');
  assert.ok(localizedHi.title.length > 0);
});

test('pestRiskEngine computes degree-days and host match', () => {
  const risks = assessPestRisks({
    cropName: 'rice',
    growthStage: 'vegetative',
    tempMax: 34,
    tempMin: 24,
    humidity: 85,
  });
  assert.ok(Array.isArray(risks) && risks.length >= 2);
  assert.ok(risks.some((r) => r.isHostCropMatch === true));
});

test('marketService & scenarioEngine compute demo mandi prices, harvest timing & scenarios', async () => {
  assert.ok(calculateDistanceKm(16.5, 80.6, 17.3, 78.4) > 0);
  assert.ok(calculateTransportCost(50, 20) > 0);
  assert.equal(calculateGrossRevenue(20, 2200), 44000);
  assert.equal(calculateNetProfit(44000, 10000, 2000), 32000);

  const prices = await marketService.getMarketPrices('rice', 16.5, 80.6);
  assert.equal(prices.isLiveData, false);
  assert.ok(Array.isArray(prices.regionalMarkets) && prices.regionalMarkets.length >= 1);

  const harvest = calculateHarvestTiming({
    crop: 'rice',
    growthStage: 'maturity',
    forecast: [{ date: '2026-12-20', temp_max: 32, temp_min: 22, humidity: 65, rain_chance: 10 }],
    marketTrend: 'rising',
  });
  assert.ok(harvest.recommendedHarvestWindow);

  const alts = generateActionAlternatives({
    crop: 'rice',
    growthStage: 'vegetative',
    soilMoisture: 25,
    forecast: [{ date: '2026-12-20', temp_max: 33, temp_min: 24, humidity: 70, rain_chance: 20 }],
  });
  assert.ok(Array.isArray(alts.strategies) && alts.strategies.length >= 1);

  const sim = simulateScenario({
    crop: 'rice',
    acreage: 2,
    rainfallDeficitPct: -25,
    inputCostChangePct: 15,
    marketPriceChangePct: -10,
  });
  assert.ok(sim && typeof sim === 'object');
});

test('schemeService returns verified official government schemes', () => {
  const result = getRelevantSchemes({ crop: 'rice', state: 'Andhra Pradesh' });
  assert.ok(Array.isArray(result.schemes) && result.schemes.length >= 2);
  assert.ok(result.schemes.every((s) => isVerifiedSchemeSourceUrl(s.officialUrl)));
});

test('imageQualityService marks non-image buffer as decoded=false', async () => {
  const bad = await validateLeafImageQuality(Buffer.from('not-an-image'), 'text/plain');
  assert.equal(bad.decoded, false);
});

test('auditLogService strips sensitive metadata keys', () => {
  const clean = sanitizeAuditMetadata({
    phone: '+919999999999',
    token: 'secret-jwt',
    apiKey: 'sk-123',
    password: 'pw',
    crop: 'rice',
  });
  assert.equal(clean.crop, 'rice');
  assert.equal(clean.phone, undefined);
  assert.equal(clean.token, undefined);
  assert.equal(clean.apiKey, undefined);
  assert.equal(clean.password, undefined);
});

test('validate middleware enforces 400 on invalid inputs and passes valid inputs', () => {
  let called = false;
  const next = () => {
    called = true;
  };
  const badRes = makeRes();
  validateWeatherQuery({ query: { lat: 'abc', lon: '80' } }, badRes, next);
  assert.equal(badRes.statusCode, 400);
  assert.equal(called, false);

  called = false;
  validateWeatherQuery({ query: { lat: '16.5', lon: '80.6' } }, makeRes(), next);
  assert.equal(called, true);

  const badIrr = makeRes();
  validateIrrigationBody({ body: { soilMoisture: 150 } }, badIrr, () => {});
  assert.equal(badIrr.statusCode, 400);

  const badCrop = makeRes();
  validateCropRecommendationBody({ body: { nitrogen: -5 } }, badCrop, () => {});
  assert.equal(badCrop.statusCode, 400);

  const badPest = makeRes();
  validatePestRiskBody({ body: { tempMax: 100 } }, badPest, () => {});
  assert.equal(badPest.statusCode, 400);

  const badMarket = makeRes();
  validateMarketPricesQuery({ query: { lat: '999', lon: '80' } }, badMarket, () => {});
  assert.equal(badMarket.statusCode, 400);

  const badRole = makeRes();
  validateAdminRoleUpdate({ params: { uid: '' }, body: { role: 'superuser' } }, badRole, () => {});
  assert.equal(badRole.statusCode, 400);

  const badVoice = makeRes();
  validateSarvamVoiceBody({ body: { language: 'fr' } }, badVoice, () => {});
  assert.equal(badVoice.statusCode, 400);
});
