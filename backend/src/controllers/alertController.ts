import { Request, Response } from 'express';
import { evaluatePersonalizedAlerts } from '../services/alertEngine';

/**
 * POST /api/alerts/evaluate
 * Evaluates personalized, rule-based and verified-weather alerts for a farmer's
 * location, active crop, growth stage, and soil conditions.
 */
export const evaluateAlerts = (req: Request, res: Response) => {
  try {
    const { lat, lon, locationName, crop, growthStage, acreage, soil, weather } = req.body || {};

    const parsedLat = typeof lat === 'number' ? lat : typeof lat === 'string' ? parseFloat(lat) : null;
    const parsedLon = typeof lon === 'number' ? lon : typeof lon === 'string' ? parseFloat(lon) : null;

    const alerts = evaluatePersonalizedAlerts({
      lat: parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null,
      lon: parsedLon !== null && Number.isFinite(parsedLon) ? parsedLon : null,
      locationName: typeof locationName === 'string' ? locationName : undefined,
      cropName: typeof crop === 'string' ? crop : undefined,
      growthStage: typeof growthStage === 'string' ? growthStage : undefined,
      acreage: typeof acreage === 'number' ? acreage : undefined,
      soil: soil && typeof soil === 'object' ? soil : undefined,
      weather: weather && typeof weather === 'object' ? weather : undefined,
    });

    res.json({
      alerts,
      evaluatedAt: new Date().toISOString(),
      pushNotificationsConfigured: false,
    });
  } catch (error: any) {
    console.error('Evaluate alerts error:', error?.message || 'Unknown error');
    res.status(500).json({ error: 'Failed to evaluate personalized alerts' });
  }
};
