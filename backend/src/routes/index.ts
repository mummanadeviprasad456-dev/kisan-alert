import { Router } from 'express';
import multer from 'multer';
import { getCurrentWeather, getIrrigationAdvice } from '../controllers/weatherController';
import { getCropRecommendation, detectDisease, getAiAdvisory, getPestRisk } from '../controllers/aiController';
import { getSarvamStatus, handleSarvamVoiceTurn } from '../controllers/sarvamController';
import { getAuditLogs, updateUserRole } from '../controllers/adminController';
import { sendSMS, sendBulkAlerts } from '../controllers/smsController';
import { getMarketPrices } from '../controllers/marketController';
import { evaluateAlerts } from '../controllers/alertController';
import {
  getFarmerProfile,
  upsertFarmerProfile,
  getFarmerAlerts,
  getFarmerPestHistory,
  evaluateAndPersistFarmerAlerts,
  updateAlertReadStatus,
  getPushSubscriptions,
  registerPushSubscription,
  removePushSubscription,
  processScheduledAlerts,
} from '../controllers/farmerController';
import { verifyFirebaseAuth, verifyCronOrAdmin, requireRoles, createRateLimiter } from '../middleware/auth';
import {
  validateWeatherQuery,
  validateIrrigationBody,
  validateCropRecommendationBody,
  validateAdvisoryBody,
  validateSarvamVoiceBody,
  validateMarketPricesQuery,
  validatePestRiskBody,
  validateAdminRoleUpdate,
} from '../middleware/validate';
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

const standardApiRateLimiter = createRateLimiter(60 * 1000, 60, 'api');
const aiVoiceRateLimiter = createRateLimiter(60 * 1000, 20, 'ai-voice');

// ─── Health Check (Public) ───────────────────────────────────────
router.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), service: 'Kisan Alert API' });
});

// ─── Weather Routes (Authenticated: Farmer / Agri Officer / Admin)
router.get(
  '/weather',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  standardApiRateLimiter,
  validateWeatherQuery,
  getCurrentWeather
);
router.post(
  '/weather/irrigation',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  standardApiRateLimiter,
  validateIrrigationBody,
  getIrrigationAdvice
);

const voiceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// ─── AI & Voice Routes ───────────────────────────────────────────
router.post(
  '/ai/crop-recommendation',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  aiVoiceRateLimiter,
  validateCropRecommendationBody,
  getCropRecommendation
);
router.post(
  '/ai/disease-detection',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  aiVoiceRateLimiter,
  upload.single('image'),
  detectDisease
);
router.post(
  '/ai/advisory',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  aiVoiceRateLimiter,
  advisoryUpload.single('attachment'),
  validateAdvisoryBody,
  getAiAdvisory
);
router.get('/ai/sarvam/status', standardApiRateLimiter, getSarvamStatus);
router.post(
  '/ai/sarvam/voice-turn',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  aiVoiceRateLimiter,
  voiceUpload.single('audio'),
  validateSarvamVoiceBody,
  handleSarvamVoiceTurn
);
router.post(
  '/pest-risk',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  standardApiRateLimiter,
  validatePestRiskBody,
  getPestRisk
);

// ─── MEDHA 2026 Intelligence Routes ──────────────────────────────
router.get('/crop-stages', standardApiRateLimiter, (req, res) => {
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
router.get(
  '/market/prices',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  standardApiRateLimiter,
  validateMarketPricesQuery,
  getMarketPrices
);
router.post(
  '/ai/harvest-timing',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  aiVoiceRateLimiter,
  getHarvestTiming
);
router.post(
  '/ai/action-alternatives',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  aiVoiceRateLimiter,
  getActionAlternatives
);
router.post(
  '/ai/scenario-simulate',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  aiVoiceRateLimiter,
  simulateScenario
);

// ─── Alerts & Authenticated Farmer R1 Routes ─────────────────────
router.post(
  '/alerts/evaluate',
  verifyFirebaseAuth,
  requireRoles(['farmer', 'agri_officer', 'admin']),
  standardApiRateLimiter,
  evaluateAlerts
);
router.post('/alerts/process', verifyCronOrAdmin, standardApiRateLimiter, processScheduledAlerts);

router.get('/farmer/profile', verifyFirebaseAuth, requireRoles(['farmer', 'admin']), standardApiRateLimiter, getFarmerProfile);
router.put('/farmer/profile', verifyFirebaseAuth, requireRoles(['farmer', 'admin']), standardApiRateLimiter, upsertFarmerProfile);
router.get('/farmer/pest-history', verifyFirebaseAuth, requireRoles(['farmer', 'admin']), standardApiRateLimiter, getFarmerPestHistory);
router.get('/farmer/alerts', verifyFirebaseAuth, requireRoles(['farmer', 'admin']), standardApiRateLimiter, getFarmerAlerts);
router.post('/farmer/alerts/evaluate', verifyFirebaseAuth, requireRoles(['farmer', 'admin']), standardApiRateLimiter, evaluateAndPersistFarmerAlerts);
router.patch('/farmer/alerts/:alertId/read', verifyFirebaseAuth, requireRoles(['farmer', 'admin']), standardApiRateLimiter, updateAlertReadStatus);
router.get('/farmer/push-subscriptions', verifyFirebaseAuth, requireRoles(['farmer', 'admin']), standardApiRateLimiter, getPushSubscriptions);
router.post('/farmer/push-subscriptions', verifyFirebaseAuth, requireRoles(['farmer', 'admin']), standardApiRateLimiter, registerPushSubscription);
router.delete('/farmer/push-subscriptions/:id', verifyFirebaseAuth, requireRoles(['farmer', 'admin']), standardApiRateLimiter, removePushSubscription);

// ─── SMS Routes (restricted to admin / agri_officer / expert) ────
router.post('/sms/send', verifyFirebaseAuth, requireRoles(['admin', 'agri_officer']), standardApiRateLimiter, sendSMS);
router.post('/sms/bulk', verifyFirebaseAuth, requireRoles(['admin', 'agri_officer']), standardApiRateLimiter, sendBulkAlerts);

// ─── Admin Routes (restricted strictly to admin) ─────────────────
router.get('/admin/audit-logs', verifyFirebaseAuth, requireRoles(['admin']), standardApiRateLimiter, getAuditLogs);
router.patch('/admin/users/:uid/role', verifyFirebaseAuth, requireRoles(['admin']), standardApiRateLimiter, validateAdminRoleUpdate, updateUserRole);

export default router;

