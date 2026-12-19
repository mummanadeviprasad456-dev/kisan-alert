import { Router } from 'express';
import multer from 'multer';
import { getCurrentWeather, getIrrigationAdvice } from '../controllers/weatherController';
import { getCropRecommendation, detectDisease, getAiAdvisory, getPestRisk } from '../controllers/aiController';
import { sendSMS, sendBulkAlerts } from '../controllers/smsController';
import { getMarketPrices } from '../controllers/marketController';
import { evaluateAlerts } from '../controllers/alertController';
import {
  getFarmerProfile,
  upsertFarmerProfile,
  getFarmerAlerts,
  evaluateAndPersistFarmerAlerts,
  updateAlertReadStatus,
  getPushSubscriptions,
  registerPushSubscription,
  removePushSubscription,
  processScheduledAlerts,
} from '../controllers/farmerController';
import { verifyFirebaseAuth, verifyCronOrAdmin, requireRoles, createRateLimiter } from '../middleware/auth';
import {
  getHarvestTiming,
  getActionAlternatives,
  simulateScenario,
} from '../controllers/medhaController';
import { getAvailableStages, estimateGrowthStageFromSowingDate } from '../config/cropStages';

const router = Router();

// Multer for in-memory file uploads (disease detection images)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      const err: any = new Error('Only image files are allowed');
      err.status = 400;
      cb(err);
    }
  },
});

const ADVISORY_ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

// Multer for in-memory Expert Advisor attachments (never persisted to disk)
const advisoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    if (ADVISORY_ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      const err: any = new Error('Unsupported file type. Please upload JPG, PNG, WebP, PDF, TXT, or CSV files.');
      err.status = 400;
      cb(err);
    }
  },
});

// ─── Health Check ────────────────────────────────────────────────
router.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), service: 'Kisan Alert API' });
});

// ─── Weather Routes ──────────────────────────────────────────────
router.get('/weather', getCurrentWeather);
router.post('/weather/irrigation', getIrrigationAdvice);

// ─── AI Routes ───────────────────────────────────────────────────
router.post('/ai/crop-recommendation', getCropRecommendation);
router.post('/ai/disease-detection', upload.single('image'), detectDisease);
router.post('/ai/advisory', advisoryUpload.single('attachment'), getAiAdvisory);
router.post('/pest-risk', getPestRisk);

// ─── MEDHA 2026 Intelligence Routes ──────────────────────────────
router.get('/crop-stages', (req, res) => {
  const crop = typeof req.query.crop === 'string' ? req.query.crop : undefined;
  const sowingDate = typeof req.query.sowingDate === 'string' ? req.query.sowingDate : undefined;

  if (crop || sowingDate) {
    const estimate = estimateGrowthStageFromSowingDate(crop, sowingDate);
    return res.json({
      stages: getAvailableStages(),
      estimate,
    });
  }

  res.json({ stages: getAvailableStages() });
});
router.get('/market/prices', getMarketPrices);
router.post('/ai/harvest-timing', getHarvestTiming);
router.post('/ai/action-alternatives', getActionAlternatives);
router.post('/ai/scenario-simulate', simulateScenario);

const farmerRateLimiter = createRateLimiter(60 * 1000, 60);

// ─── Alerts & Authenticated Farmer R1 Routes ─────────────────────
router.post('/alerts/evaluate', farmerRateLimiter, evaluateAlerts);
router.post('/alerts/process', verifyCronOrAdmin, processScheduledAlerts);

router.get('/farmer/profile', verifyFirebaseAuth, farmerRateLimiter, getFarmerProfile);
router.put('/farmer/profile', verifyFirebaseAuth, farmerRateLimiter, upsertFarmerProfile);
router.get('/farmer/alerts', verifyFirebaseAuth, farmerRateLimiter, getFarmerAlerts);
router.post('/farmer/alerts/evaluate', verifyFirebaseAuth, farmerRateLimiter, evaluateAndPersistFarmerAlerts);
router.patch('/farmer/alerts/:alertId/read', verifyFirebaseAuth, farmerRateLimiter, updateAlertReadStatus);
router.get('/farmer/push-subscriptions', verifyFirebaseAuth, farmerRateLimiter, getPushSubscriptions);
router.post('/farmer/push-subscriptions', verifyFirebaseAuth, farmerRateLimiter, registerPushSubscription);
router.delete('/farmer/push-subscriptions/:id', verifyFirebaseAuth, farmerRateLimiter, removePushSubscription);

// ─── SMS Routes (restricted to admin/expert roles) ───────────────
router.post('/sms/send', verifyFirebaseAuth, requireRoles(['admin', 'expert']), farmerRateLimiter, sendSMS);
router.post('/sms/bulk', verifyFirebaseAuth, requireRoles(['admin', 'expert']), farmerRateLimiter, sendBulkAlerts);

export default router;

