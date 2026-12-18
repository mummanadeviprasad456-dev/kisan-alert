import { Request, Response } from 'express';
import { marketService } from '../services/marketService';

/**
 * GET /api/market/prices
 * Query parameters:
 *  - lat: latitude (e.g. 17.385)
 *  - lon: longitude (e.g. 78.4867)
 *  - crop: crop name (e.g. "Rice", "Cotton", "Groundnut", "Maize", "Wheat")
 *  - acreage: farm size in acres (default: 2.0)
 *  - seedCost, fertilizerCost, pesticideCost, otherCost, totalInputCost: optional input costs
 */
export const getMarketPrices = async (req: Request, res: Response) => {
  try {
    const rawLat = req.query.lat as string | undefined;
    const rawLon = req.query.lon as string | undefined;
    const lat = rawLat !== undefined ? parseFloat(rawLat) : NaN;
    const lon = rawLon !== undefined ? parseFloat(rawLon) : NaN;

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return res.status(400).json({
        error: 'Valid lat and lon coordinates are required to discover nearby markets.',
      });
    }

    const cropName = (req.query.crop as string) || 'Rice';
    const acreage = req.query.acreage ? parseFloat(req.query.acreage as string) : 2.0;

    // Optional input costs from query
    const inputCosts = {
      seedCost: req.query.seedCost ? parseFloat(req.query.seedCost as string) : undefined,
      fertilizerCost: req.query.fertilizerCost ? parseFloat(req.query.fertilizerCost as string) : undefined,
      pesticideCost: req.query.pesticideCost ? parseFloat(req.query.pesticideCost as string) : undefined,
      otherCost: req.query.otherCost ? parseFloat(req.query.otherCost as string) : undefined,
      totalInputCost: req.query.totalInputCost ? parseFloat(req.query.totalInputCost as string) : undefined,
    };

    const marketData = await marketService.getMarketPrices({
      lat,
      lon,
      cropName,
      acreage,
      inputCosts,
    });

    res.json(marketData);
  } catch (error: any) {
    console.error('Market prices controller error:', error.message);
    res.status(500).json({ error: 'Failed to fetch market price intelligence' });
  }
};
