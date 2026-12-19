import { Response } from 'express';
import axios from 'axios';
import { db } from '../config/firebase';
import { AuthenticatedRequest } from '../middleware/auth';
import { evaluatePersonalizedAlerts, PersonalizedAlert } from '../services/alertEngine';
import { resolveAlertForLanguage } from '../services/alertLocalization';
import { writeAuditLog } from '../services/auditLogService';
import {
  deliverPushToFarmer,
  deliverSmsNotification,
  isValidE164Phone,
  isValidFcmToken,
} from '../services/notificationService';

const ALLOWED_LANGUAGES = new Set(['en', 'te', 'hi']);
const THIRTY_DAYS_MS = 30 * 24 * 3600 * 1000;

export const isLocalAlertsEnabled = (): boolean => {
  if (process.env.ENABLE_LOCAL_ALERTS === 'false') return false;
  if (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VERCEL_ENV === 'preview'
  ) {
    return false;
  }
  if (process.env.VERCEL === '1') {
    return process.env.ENABLE_LOCAL_ALERTS === 'true';
  }
  return true;
};

export interface FarmerFarmProfile {
  farmerId: string;
  farmId: string;
  name: string;
  preferredLanguage: 'en' | 'te' | 'hi';
  location: { lat: number; lon: number; name?: string } | null;
  activeCrop: string;
  sowingDate: string;
  phone?: string;
  smsOptIn?: boolean;
  updatedAt: string;
}

const sanitizeFarmId = (raw?: unknown): string => {
  if (typeof raw !== 'string') return 'default';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'default';
};

export const summarizeDeviceLabel = (rawUserAgent?: unknown): string => {
  const ua = typeof rawUserAgent === 'string' ? rawUserAgent : '';
  if (!ua) return 'Unknown Browser';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let os = 'Unknown OS';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} on ${os}`;
};

export const getFarmerPestHistory = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const farmFilter = typeof req.query.farmId === 'string' ? sanitizeFarmId(req.query.farmId) : null;
    const snap = await db.collection('users').doc(uid).collection('pest_history').get();
    const records: any[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (data.farmerId && data.farmerId !== uid) return;
      if (farmFilter && data.farmId !== farmFilter) return;
      records.push({ ...data, id: docSnap.id });
    });
    records.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    return res.json({ records, count: records.length });
  } catch (err: any) {
    console.error('Get pest history error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to retrieve pest GDD history.' });
  }
};

export const getFarmerProfile = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const farmId = sanitizeFarmId(req.query.farmId);
    const farmDocId = `${uid}_${farmId}`;

    const [userSnap, farmSnap] = await Promise.all([
      db.collection('users').doc(uid).get(),
      db.collection('farms').doc(farmDocId).get(),
    ]);

    const userData = userSnap.exists ? userSnap.data() : {};
    const farmData = farmSnap.exists ? farmSnap.data() : null;

    if (farmData && farmData.farmerId !== uid) {
      return res.status(403).json({ error: 'Access denied to requested farm.' });
    }

    return res.json({
      farmerId: uid,
      farmId,
      name: farmData?.name || userData?.name || 'Farmer',
      preferredLanguage: ALLOWED_LANGUAGES.has(farmData?.preferredLanguage || userData?.language)
        ? (farmData?.preferredLanguage || userData?.language)
        : 'en',
      location: farmData?.location || null,
      activeCrop: farmData?.activeCrop || 'Rice',
      sowingDate: farmData?.sowingDate || '',
      phone: farmData?.phone || userData?.phone || '',
      smsOptIn: Boolean(farmData?.smsOptIn),
      updatedAt: farmData?.updatedAt || null,
    });
  } catch (err: any) {
    console.error('Get farmer profile error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to retrieve farmer profile.' });
  }
};

export const upsertFarmerProfile = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const {
      farmId: rawFarmId,
      name,
      preferredLanguage,
      location,
      activeCrop,
      sowingDate,
      phone,
      smsOptIn,
    } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Farmer name is required.' });
    }

    const lang = typeof preferredLanguage === 'string' && ALLOWED_LANGUAGES.has(preferredLanguage)
      ? (preferredLanguage as 'en' | 'te' | 'hi')
      : null;
    if (!lang) {
      return res.status(400).json({ error: 'preferredLanguage must be one of en, te, or hi.' });
    }

    if (!activeCrop || typeof activeCrop !== 'string' || !activeCrop.trim()) {
      return res.status(400).json({ error: 'activeCrop is required.' });
    }

    let parsedLocation: { lat: number; lon: number; name?: string } | null = null;
    if (location !== undefined && location !== null) {
      const lat = Number(location.lat);
      const lon = Number(location.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return res.status(400).json({ error: 'Invalid farm location coordinates.' });
      }
      parsedLocation = {
        lat,
        lon,
        ...(typeof location.name === 'string' && location.name.trim() ? { name: location.name.trim() } : {}),
      };
    }

    if (sowingDate && (typeof sowingDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(sowingDate.trim()))) {
      return res.status(400).json({ error: 'sowingDate must use YYYY-MM-DD format.' });
    }

    const farmId = sanitizeFarmId(rawFarmId);
    const farmDocId = `${uid}_${farmId}`;
    const existingFarm = await db.collection('farms').doc(farmDocId).get();
    const existingData = existingFarm.exists ? existingFarm.data() : null;
    if (existingData && existingData.farmerId !== uid) {
      return res.status(403).json({ error: 'Access denied to requested farm.' });
    }

    const cleanedPhone =
      phone !== undefined
        ? (typeof phone === 'string' ? phone.trim() : '')
        : (typeof existingData?.phone === 'string' ? existingData.phone : '');
    if (cleanedPhone && !isValidE164Phone(cleanedPhone)) {
      return res.status(400).json({ error: 'Phone number must be in valid E.164 format (e.g., +919876543210).' });
    }

    const optIn =
      smsOptIn !== undefined ? Boolean(smsOptIn) : Boolean(existingData?.smsOptIn);
    if (optIn && !cleanedPhone) {
      return res.status(400).json({ error: 'A valid E.164 phone number is required to enable SMS alerts.' });
    }

    const nowIso = new Date().toISOString();
    const profilePayload: FarmerFarmProfile = {
      farmerId: uid,
      farmId,
      name: name.trim(),
      preferredLanguage: lang,
      location: parsedLocation,
      activeCrop: activeCrop.trim(),
      sowingDate: typeof sowingDate === 'string' ? sowingDate.trim() : '',
      phone: cleanedPhone,
      smsOptIn: Boolean(optIn && cleanedPhone),
      updatedAt: nowIso,
    };

    await Promise.all([
      db.collection('farms').doc(farmDocId).set(profilePayload, { merge: true }),
      db.collection('users').doc(uid).set(
        {
          uid,
          name: profilePayload.name,
          language: lang,
          phone: profilePayload.phone || '',
          updatedAt: nowIso,
        },
        { merge: true }
      ),
    ]);

    await writeAuditLog({
      actorUid: uid,
      actorRole: req.user?.role || 'farmer',
      action: 'farmer.profile_updated',
      resourceType: 'farm',
      resourceId: farmDocId,
      metadata: {
        farmId,
        activeCrop: profilePayload.activeCrop,
        preferredLanguage: lang,
        smsOptIn: profilePayload.smsOptIn,
      },
    });

    return res.json(profilePayload);
  } catch (err: any) {
    console.error('Upsert farmer profile error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to save farmer profile.' });
  }
};

/**
 * Filters alerts to the last 30 days and deletes records older than 30 days.
 */
export const filterAndCleanup30DayAlerts = <T extends { createdAt: string; id?: string }>(
  records: T[],
  nowMs: number = Date.now()
): { valid: T[]; expiredIds: string[] } => {
  const cutoff = nowMs - THIRTY_DAYS_MS;
  const valid: T[] = [];
  const expiredIds: string[] = [];

  for (const r of records) {
    const ts = Date.parse(r.createdAt);
    if (Number.isFinite(ts) && ts < cutoff) {
      if (r.id) expiredIds.push(r.id);
    } else {
      valid.push(r);
    }
  }

  valid.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { valid, expiredIds };
};

export const commitChunkedDeletes = async (
  farmerId: string,
  expiredIds: string[],
  chunkSize: number = 450
): Promise<number> => {
  if (expiredIds.length === 0) return 0;
  let deleted = 0;
  for (let i = 0; i < expiredIds.length; i += chunkSize) {
    const slice = expiredIds.slice(i, i + chunkSize);
    const batch = db.batch();
    for (const id of slice) {
      batch.delete(db.collection('users').doc(farmerId).collection('alerts').doc(id));
    }
    await batch.commit();
    deleted += slice.length;
  }
  return deleted;
};

export const getFarmerAlerts = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const farmFilter = typeof req.query.farmId === 'string' ? sanitizeFarmId(req.query.farmId) : null;
    const queryLang = typeof req.query.lang === 'string' ? req.query.lang : undefined;

    let resolvedLang = queryLang;
    if (!resolvedLang) {
      const targetFarmId = farmFilter || 'default';
      const farmSnap = await db.collection('farms').doc(`${uid}_${targetFarmId}`).get();
      if (farmSnap.exists) {
        resolvedLang = farmSnap.data()?.preferredLanguage;
      }
    }

    const snap = await db.collection('users').doc(uid).collection('alerts').get();
    const raw: PersonalizedAlert[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as PersonalizedAlert;
      if (data.farmerId && data.farmerId !== uid) return;
      raw.push({ ...data, id: docSnap.id, alertId: data.alertId || docSnap.id });
    });

    const { valid, expiredIds } = filterAndCleanup30DayAlerts(raw);
    const cleanedUpCount = await commitChunkedDeletes(uid, expiredIds);

    const filtered = (farmFilter ? valid.filter((a) => a.farmId === farmFilter) : valid).map((a) =>
      resolveAlertForLanguage(a, resolvedLang)
    );
    return res.json({
      alerts: filtered,
      retentionDays: 30,
      cleanedUpCount,
    });
  } catch (err: any) {
    console.error('Get farmer alerts error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to retrieve 30-day alert history.' });
  }
};

export const evaluateAndPersistFarmerAlerts = async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!isLocalAlertsEnabled()) {
      return res.status(403).json({
        error: 'Farmer alert generation is disabled in production and enabled only in local development.',
        alertsDisabledInProduction: true,
        evaluated: [],
        createdCount: 0,
      });
    }

    const uid = req.user!.uid;
    const {
      farmId: rawFarmId,
      language,
      lat,
      lon,
      locationName,
      crop,
      sowingDate,
      growthStage,
      acreage,
      soil,
      weather,
      deliverExternal,
    } = req.body || {};

    const farmId = sanitizeFarmId(rawFarmId);
    const farmSnap = await db.collection('farms').doc(`${uid}_${farmId}`).get();
    const farmData = farmSnap.exists ? farmSnap.data() : null;

    const evaluated = evaluatePersonalizedAlerts({
      farmerId: uid,
      farmId,
      language: typeof language === 'string' ? language : farmData?.preferredLanguage || 'en',
      lat: typeof lat === 'number' ? lat : farmData?.location?.lat ?? null,
      lon: typeof lon === 'number' ? lon : farmData?.location?.lon ?? null,
      locationName: typeof locationName === 'string' ? locationName : farmData?.location?.name,
      cropName: typeof crop === 'string' ? crop : farmData?.activeCrop,
      sowingDate: typeof sowingDate === 'string' ? sowingDate : farmData?.sowingDate,
      growthStage: typeof growthStage === 'string' ? growthStage : undefined,
      acreage: typeof acreage === 'number' ? acreage : undefined,
      soil: soil && typeof soil === 'object' ? soil : undefined,
      weather: weather && typeof weather === 'object' ? weather : undefined,
    });

    const alertsCol = db.collection('users').doc(uid).collection('alerts');
    const existingSnap = await alertsCol.get();
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    const createdAlerts: PersonalizedAlert[] = [];

    for (const alert of evaluated) {
      if (existingIds.has(alert.alertId)) {
        continue; // Idempotent: do not duplicate alerts or re-deliver
      }

      // Website-only alert delivery: keep in-app Firestore alerts active while
      // disabling external FCM push and Twilio SMS delivery (preserve configs/tokens).
      alert.deliveryStatus.inApp = 'delivered';
      alert.deliveryStatus.push = 'unavailable';
      alert.deliveryStatus.sms = 'unavailable';
      void deliverExternal;
      void deliverPushToFarmer;
      void deliverSmsNotification;

      await alertsCol.doc(alert.alertId).set(alert);
      createdAlerts.push(alert);
    }

    const smsConfigured = Boolean(
      process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_PHONE_NUMBER
    );

    await writeAuditLog({
      actorUid: uid,
      actorRole: req.user?.role || 'farmer',
      action: 'farmer.alerts_evaluated',
      resourceType: 'alerts',
      resourceId: `${uid}_${farmId}`,
      metadata: {
        farmId,
        evaluatedCount: evaluated.length,
        createdCount: createdAlerts.length,
      },
    });

    return res.json({
      evaluated,
      createdCount: createdAlerts.length,
      deduplicatedCount: evaluated.length - createdAlerts.length,
      smsConfigured,
      evaluatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Evaluate farmer alerts error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to evaluate and store personalized alerts.' });
  }
};

export const updateAlertReadStatus = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const alertId = typeof req.params.alertId === 'string' ? req.params.alertId.trim() : '';
    if (!alertId) {
      return res.status(400).json({ error: 'alertId is required.' });
    }

    const read = req.body?.read !== false;
    const alertRef = db.collection('users').doc(uid).collection('alerts').doc(alertId);
    const snap = await alertRef.get();

    if (!snap.exists) {
      return res.status(404).json({ error: 'Alert not found for this farmer.' });
    }

    const data = snap.data();
    if (data?.farmerId && data.farmerId !== uid) {
      return res.status(403).json({ error: 'Access denied to this alert.' });
    }

    await alertRef.update({
      read,
      readStatus: read ? 'read' : 'unread',
    });

    await writeAuditLog({
      actorUid: uid,
      actorRole: req.user?.role || 'farmer',
      action: 'alert.read_status_updated',
      resourceType: 'alert',
      resourceId: alertId,
      metadata: { read },
    });

    return res.json({ alertId, read, readStatus: read ? 'read' : 'unread' });
  } catch (err: any) {
    console.error('Update alert read status error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to update alert status.' });
  }
};

export const getPushSubscriptions = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const [subsSnap, farmSnap] = await Promise.all([
      db.collection('users').doc(uid).collection('push_subscriptions').get(),
      db.collection('farms').doc(`${uid}_default`).get(),
    ]);

    const subscriptions = subsSnap.docs
      .filter((d) => d.data()?.type === 'fcm' && d.data()?.token)
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          type: data.type,
          deviceLabel: typeof data.deviceLabel === 'string' ? data.deviceLabel : 'Unknown Browser',
          updatedAt: data.updatedAt || null,
        };
      });

    const farmData = farmSnap.exists ? farmSnap.data() : null;
    const pushOptIn = farmData?.pushOptIn !== false && subscriptions.length > 0;

    return res.json({
      registered: subscriptions.length > 0,
      count: subscriptions.length,
      deviceCount: subscriptions.length,
      pushOptIn,
      fcmAdminConfigured: Boolean(
        process.env.FIREBASE_PROJECT_ID &&
        process.env.FIREBASE_CLIENT_EMAIL &&
        process.env.FIREBASE_PRIVATE_KEY
      ),
      subscriptions,
    });
  } catch (err: any) {
    console.error('Get push subscriptions error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to load push subscription status.' });
  }
};

export const registerPushSubscription = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const { type, token } = req.body || {};

    if (type !== 'fcm' || !isValidFcmToken(token)) {
      return res.status(400).json({ error: 'A valid FCM registration token (type: "fcm") is required.' });
    }

    const nowIso = new Date().toISOString();
    const trimmedToken = token.trim();
    const subId = Buffer.from(trimmedToken).toString('base64url').slice(0, 48);
    const deviceLabel = summarizeDeviceLabel(req.headers['user-agent']);

    await Promise.all([
      db
        .collection('users')
        .doc(uid)
        .collection('push_subscriptions')
        .doc(subId)
        .set({
          id: subId,
          farmerId: uid,
          type: 'fcm',
          token: trimmedToken,
          deviceLabel,
          updatedAt: nowIso,
          createdAt: nowIso,
        }),
      db.collection('farms').doc(`${uid}_default`).set({ farmerId: uid, pushOptIn: true, updatedAt: nowIso }, { merge: true }),
    ]);

    await writeAuditLog({
      actorUid: uid,
      actorRole: req.user?.role || 'farmer',
      action: 'farmer.push_subscription_registered',
      resourceType: 'push_subscription',
      resourceId: subId,
      metadata: { deviceLabel },
    });

    return res.json({ id: subId, type: 'fcm', deviceLabel, status: 'registered', pushOptIn: true });
  } catch (err: any) {
    console.error('Register push subscription error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to register push subscription.' });
  }
};

export const removePushSubscription = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const subId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!subId) {
      return res.status(400).json({ error: 'Subscription ID is required.' });
    }

    const subsCol = db.collection('users').doc(uid).collection('push_subscriptions');
    const nowIso = new Date().toISOString();

    if (subId === 'all') {
      const snap = await subsCol.get();
      await Promise.all(snap.docs.map((d) => d.ref.delete()));
      await db
        .collection('farms')
        .doc(`${uid}_default`)
        .set({ farmerId: uid, pushOptIn: false, updatedAt: nowIso }, { merge: true });
      await writeAuditLog({
        actorUid: uid,
        actorRole: req.user?.role || 'farmer',
        action: 'farmer.push_subscription_removed',
        resourceType: 'push_subscription',
        resourceId: 'all',
        metadata: { removedAll: true },
      });
      return res.json({ id: 'all', status: 'removed', pushOptIn: false });
    }

    const subRef = subsCol.doc(subId);
    const existing = await subRef.get();
    if (existing.exists && existing.data()?.farmerId && existing.data()?.farmerId !== uid) {
      return res.status(403).json({ error: 'Access denied to this push subscription.' });
    }

    await subRef.delete();
    const remaining = await subsCol.get();
    const hasRemaining = remaining.docs.some((d) => d.data()?.type === 'fcm' && d.data()?.token);
    if (!hasRemaining) {
      await db
        .collection('farms')
        .doc(`${uid}_default`)
        .set({ farmerId: uid, pushOptIn: false, updatedAt: nowIso }, { merge: true });
    }

    await writeAuditLog({
      actorUid: uid,
      actorRole: req.user?.role || 'farmer',
      action: 'farmer.push_subscription_removed',
      resourceType: 'push_subscription',
      resourceId: subId,
      metadata: { removedAll: false },
    });

    return res.json({ id: subId, status: 'removed', pushOptIn: hasRemaining });
  } catch (err: any) {
    console.error('Remove push subscription error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to remove push subscription.' });
  }
};

/**
 * POST /api/alerts/process
 * Scheduled worker endpoint (designed for 5-minute cron execution).
 * Evaluates all registered farms with per-farm error isolation,
 * 30-day expired alert cleanup, and idempotent delivery.
 */
export const processScheduledAlerts = async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!isLocalAlertsEnabled()) {
      return res.status(403).json({
        error: 'Scheduled alert processing is disabled in production.',
        alertsDisabledInProduction: true,
        farmsProcessed: 0,
        alertsCreated: 0,
      });
    }

    const openWeatherKey = process.env.OPENWEATHER_API_KEY || '';
    const farmsSnap = await db.collection('farms').get();

    let farmsProcessed = 0;
    let farmsFailed = 0;
    let alertsCreated = 0;
    let alertsCleanedUp = 0;

    // Cache weather lookups by rounded coordinate grid (~1.1 km) within this batch run
    // to avoid redundant OpenWeather requests and duplicate concurrent fetches.
    const weatherCache = new Map<string, Promise<any>>();
    const getBatchWeather = (lat: number, lon: number): Promise<any> => {
      if (!openWeatherKey) return Promise.resolve(undefined);
      const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
      const cached = weatherCache.get(key);
      if (cached) return cached;

      const reqPromise = (async () => {
        try {
          const [cur, fc] = await Promise.all([
            axios.get('https://api.openweathermap.org/data/2.5/weather', {
              params: { lat, lon, appid: openWeatherKey, units: 'metric' },
              timeout: 5000,
            }),
            axios.get('https://api.openweathermap.org/data/2.5/forecast', {
              params: { lat, lon, appid: openWeatherKey, units: 'metric' },
              timeout: 5000,
            }),
          ]);
          const tz = typeof fc.data?.city?.timezone === 'number' ? fc.data.city.timezone : 0;
          const daily = new Map<string, any>();
          for (const item of fc.data.list || []) {
            const date = new Date((item.dt + tz) * 1000).toISOString().split('T')[0];
            if (!daily.has(date)) {
              daily.set(date, {
                date,
                temp_max: item.main.temp_max,
                temp_min: item.main.temp_min,
                humidity: item.main.humidity,
                description: item.weather[0].description,
                rain_chance: item.pop ? Math.round(item.pop * 100) : 0,
              });
            }
          }
          return {
            isDemo: false,
            source: 'openweathermap',
            current: {
              temp: cur.data.main.temp,
              humidity: cur.data.main.humidity,
              wind_speed: cur.data.wind.speed,
              rainfall: cur.data.rain ? cur.data.rain['1h'] || 0 : 0,
              description: cur.data.weather[0].description,
            },
            forecast: Array.from(daily.values()).slice(0, 5),
            isVerifiedExternal: true,
          };
        } catch {
          return undefined;
        }
      })();

      weatherCache.set(key, reqPromise);
      return reqPromise;
    };

    const validFarms = farmsSnap.docs.filter((farmDoc) => {
      const farm = farmDoc.data() as FarmerFarmProfile;
      return (
        Boolean(farm?.farmerId) &&
        typeof farm?.location?.lat === 'number' &&
        typeof farm?.location?.lon === 'number'
      );
    });

    const CONCURRENCY = 25;
    let cursor = 0;

    const processOneFarm = async (farmDoc: FirebaseFirestore.QueryDocumentSnapshot) => {
      const farm = farmDoc.data() as FarmerFarmProfile;
      if (
        !farm?.farmerId ||
        !farm?.location ||
        typeof farm.location.lat !== 'number' ||
        typeof farm.location.lon !== 'number'
      ) {
        return;
      }
      try {
        const weatherPayload = await getBatchWeather(farm.location.lat, farm.location.lon);

        const alertsCol = db.collection('users').doc(farm.farmerId).collection('alerts');
        const existingSnap = await alertsCol.get();
        const existingRecords: Array<{ id: string; createdAt: string }> = [];
        const existingIds = new Set<string>();
        existingSnap.forEach((d) => {
          existingIds.add(d.id);
          const data = d.data();
          if (typeof data?.createdAt === 'string') {
            existingRecords.push({ id: d.id, createdAt: data.createdAt });
          }
        });

        // 30-day retention cleanup for this farmer (isolated)
        const { expiredIds } = filterAndCleanup30DayAlerts(existingRecords);
        if (expiredIds.length > 0) {
          alertsCleanedUp += await commitChunkedDeletes(farm.farmerId, expiredIds);
          for (const id of expiredIds) existingIds.delete(id);
        }

        const evaluated = evaluatePersonalizedAlerts({
          farmerId: farm.farmerId,
          farmId: farm.farmId || 'default',
          language: farm.preferredLanguage || 'en',
          lat: farm.location.lat,
          lon: farm.location.lon,
          locationName: farm.location.name,
          cropName: farm.activeCrop,
          sowingDate: farm.sowingDate,
          weather: weatherPayload,
        });

        const newAlerts = evaluated.filter((a) => !existingIds.has(a.alertId));
        if (newAlerts.length > 0) {
          for (const alert of newAlerts) {
            // Website-only alert delivery: disable external FCM push and Twilio SMS
            alert.deliveryStatus.inApp = 'delivered';
            alert.deliveryStatus.push = 'unavailable';
            alert.deliveryStatus.sms = 'unavailable';
          }
          const batch = typeof db.batch === 'function' ? (db.batch() as any) : null;
          if (batch && typeof batch.set === 'function') {
            for (const alert of newAlerts) {
              batch.set(alertsCol.doc(alert.alertId), alert);
            }
            await batch.commit();
          } else {
            await Promise.all(newAlerts.map((alert) => alertsCol.doc(alert.alertId).set(alert)));
          }
          alertsCreated += newAlerts.length;
        }

        farmsProcessed += 1;
      } catch (farmErr: any) {
        farmsFailed += 1;
        console.error(`Scheduled alert error for farm ${farmDoc.id}:`, farmErr?.message || 'Processing failed');
      }
    };

    const workers = Array.from({ length: Math.min(CONCURRENCY, Math.max(1, validFarms.length)) }, async () => {
      while (cursor < validFarms.length) {
        const idx = cursor++;
        await processOneFarm(validFarms[idx]);
      }
    });
    await Promise.all(workers);

    await writeAuditLog({
      actorUid: req.user?.uid || 'cron_scheduler',
      actorRole: req.user?.role || 'admin',
      action: 'alerts.scheduled_processed',
      resourceType: 'alerts',
      resourceId: 'scheduled_batch',
      metadata: {
        farmsProcessed,
        farmsFailed,
        alertsCreated,
        alertsCleanedUp,
      },
    });

    return res.json({
      farmsProcessed,
      farmsFailed,
      alertsCreated,
      newAlertsCreated: alertsCreated,
      alertsCleanedUp,
      processedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Scheduled alert processor error:', err?.message || 'Unknown error');
    return res.status(500).json({ error: 'Scheduled alert processing failed.' });
  }
};
