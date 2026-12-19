import { Request, Response } from 'express';
import { evaluatePersonalizedAlerts } from '../services/alertEngine';
import { isLocalAlertsEnabled } from './farmerController';

/**
 * POST /api/alerts/evaluate
 * Evaluates personalized, rule-based and verified-weather alerts for a farmer's
 * location, active crop, growth stage, and soil conditions.
 */
export const evaluateAlerts = (req: Request, res: Response) => {
  try {
    if (!isLocalAlertsEnabled()) {
      return res.status(403).json({
        error: 'Alert generation is disabled in production and enabled only in local development.',
        alertsDisabledInProduction: true,
        alerts: [],
      });
    }

    const { lat, lon, locationName, crop, sowingDate, growthStage, acreage, soil, weather, language } = req.body || {};

    const parsedLat = typeof lat === 'number' ? lat : typeof lat === 'string' ? parseFloat(lat) : null;
    const parsedLon = typeof lon === 'number' ? lon : typeof lon === 'string' ? parseFloat(lon) : null;

    const alerts = evaluatePersonalizedAlerts({
      language: typeof language === 'string' ? language : 'en',
      lat: parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null,
      lon: parsedLon !== null && Number.isFinite(parsedLon) ? parsedLon : null,
      locationName: typeof locationName === 'string' ? locationName : undefined,
      cropName: typeof crop === 'string' ? crop : undefined,
      sowingDate: typeof sowingDate === 'string' ? sowingDate : undefined,
      growthStage: typeof growthStage === 'string' ? growthStage : undefined,
      acreage: typeof acreage === 'number' ? acreage : undefined,
      soil: soil && typeof soil === 'object' ? soil : undefined,
      weather: weather && typeof weather === 'object' ? weather : undefined,
    });

    res.json({
      alerts,
      evaluatedAt: new Date().toISOString(),
      pushNotificationsConfigured: Boolean(process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL),
      smsConfigured: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER),
    });
  } catch (error: any) {
    console.error('Evaluate alerts error:', error?.message || 'Unknown error');
    res.status(500).json({ error: 'Failed to evaluate personalized alerts' });
  }
};
