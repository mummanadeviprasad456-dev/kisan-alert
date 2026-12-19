import axios from 'axios';
import { db } from '../config/firebase';
import {
  calculateDegreeDays,
  PEST_THERMAL_MODELS,
  type DailyTempPoint,
} from './pestRiskEngine';

export interface DailyGddPoint {
  date: string;
  tempMax: number;
  tempMin: number;
  dailyDD: number;
  cumulativeDD: number;
  riskLevel: 'Low' | 'Moderate' | 'High';
}

export interface PestHistoricalGddSeries {
  pestId: string;
  pestName: string;
  totalCumulativeDD: number;
  daysEvaluated: number;
  series: DailyGddPoint[];
}

export interface HistoricalGddResult {
  available: boolean;
  source: 'open-meteo-archive' | 'unavailable';
  startDate: string | null;
  endDate: string | null;
  dailyTemperatures: DailyTempPoint[];
  seriesByPest: Record<string, PestHistoricalGddSeries>;
  reason?: string;
}

const getYesterdayIstDate = (now: Date = new Date()): string => {
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(yesterday);
};

export const isValidPastIsoDate = (raw?: string, now: Date = new Date()): boolean => {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return false;
  const ts = Date.parse(`${raw.trim()}T00:00:00Z`);
  if (!Number.isFinite(ts)) return false;
  const yesterday = getYesterdayIstDate(now);
  return raw.trim() <= yesterday;
};

/**
 * Builds cumulative daily GDD series for each pest model from a daily temperature array.
 */
export const computeCumulativeGddSeries = (
  dailyTemps: DailyTempPoint[],
  cropName?: string
): Record<string, PestHistoricalGddSeries> => {
  const normalizedCrop = (cropName || '').toLowerCase().trim();
  const out: Record<string, PestHistoricalGddSeries> = {};

  for (const model of PEST_THERMAL_MODELS) {
    const isHost =
      normalizedCrop.length > 0 &&
      model.hostCrops.some((h) => normalizedCrop.includes(h) || h.includes(normalizedCrop));

    let cumulative = 0;
    const series: DailyGddPoint[] = [];

    for (const day of dailyTemps) {
      if (
        !day?.date ||
        typeof day.temp_max !== 'number' ||
        typeof day.temp_min !== 'number' ||
        !Number.isFinite(day.temp_max) ||
        !Number.isFinite(day.temp_min)
      ) {
        continue;
      }

      const { totalDD } = calculateDegreeDays([day], model.baseTempC, model.upperTempC);
      cumulative = Math.round((cumulative + totalDD) * 10) / 10;

      let riskLevel: 'Low' | 'Moderate' | 'High' = 'Low';
      if (cumulative >= model.generationDegreeDays && isHost) {
        riskLevel = 'High';
      } else if (cumulative >= model.windowModerateDD && isHost) {
        riskLevel = 'Moderate';
      }

      series.push({
        date: day.date,
        tempMax: day.temp_max,
        tempMin: day.temp_min,
        dailyDD: totalDD,
        cumulativeDD: cumulative,
        riskLevel,
      });
    }

    out[model.pestId] = {
      pestId: model.pestId,
      pestName: model.pestName,
      totalCumulativeDD: cumulative,
      daysEvaluated: series.length,
      series,
    };
  }

  return out;
};

/**
 * Fetches historical daily max/min temperatures from Open-Meteo Archive API
 * from sowingDate (capped at 120 days) through yesterday in Asia/Kolkata.
 */
export const fetchHistoricalGdd = async (params: {
  lat?: number | null;
  lon?: number | null;
  sowingDate?: string;
  cropName?: string;
  now?: Date;
}): Promise<HistoricalGddResult> => {
  const { lat, lon, sowingDate, cropName, now = new Date() } = params;
  if (
    typeof lat !== 'number' ||
    !Number.isFinite(lat) ||
    typeof lon !== 'number' ||
    !Number.isFinite(lon)
  ) {
    return {
      available: false,
      source: 'unavailable',
      startDate: null,
      endDate: null,
      dailyTemperatures: [],
      seriesByPest: {},
      reason: 'Farm coordinates are required to fetch historical daily temperatures.',
    };
  }

  const endDate = getYesterdayIstDate(now);
  let startDate = sowingDate && isValidPastIsoDate(sowingDate, now) ? sowingDate.trim() : null;
  if (!startDate) {
    return {
      available: false,
      source: 'unavailable',
      startDate: null,
      endDate,
      dailyTemperatures: [],
      seriesByPest: {},
      reason: 'A valid past sowing date is required to calculate cumulative GDD since sowing.',
    };
  }

  // Cap window to 180 days max so archive queries stay fast and bounded
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const maxSpanMs = 180 * 24 * 3600 * 1000;
  if (endMs - startMs > maxSpanMs) {
    startDate = new Date(endMs - maxSpanMs).toISOString().slice(0, 10);
  }

  try {
    const res = await axios.get('https://archive-api.open-meteo.com/v1/archive', {
      params: {
        latitude: lat,
        longitude: lon,
        start_date: startDate,
        end_date: endDate,
        daily: 'temperature_2m_max,temperature_2m_min',
        timezone: 'Asia/Kolkata',
      },
      timeout: 6000,
    });

    const times: unknown[] = Array.isArray(res.data?.daily?.time) ? res.data.daily.time : [];
    const maxes: unknown[] = Array.isArray(res.data?.daily?.temperature_2m_max)
      ? res.data.daily.temperature_2m_max
      : [];
    const mins: unknown[] = Array.isArray(res.data?.daily?.temperature_2m_min)
      ? res.data.daily.temperature_2m_min
      : [];

    const dailyTemperatures: DailyTempPoint[] = [];
    for (let i = 0; i < times.length; i += 1) {
      const date = typeof times[i] === 'string' ? (times[i] as string) : undefined;
      const tMax = maxes[i];
      const tMin = mins[i];
      if (date && typeof tMax === 'number' && typeof tMin === 'number') {
        dailyTemperatures.push({ date, temp_max: tMax, temp_min: tMin });
      }
    }

    if (dailyTemperatures.length === 0) {
      return {
        available: false,
        source: 'unavailable',
        startDate,
        endDate,
        dailyTemperatures: [],
        seriesByPest: {},
        reason: 'Open-Meteo Archive returned no valid daily temperature records for this window.',
      };
    }

    return {
      available: true,
      source: 'open-meteo-archive',
      startDate,
      endDate,
      dailyTemperatures,
      seriesByPest: computeCumulativeGddSeries(dailyTemperatures, cropName),
    };
  } catch (err: any) {
    return {
      available: false,
      source: 'unavailable',
      startDate,
      endDate,
      dailyTemperatures: [],
      seriesByPest: {},
      reason: err?.message || 'Historical weather archive request failed.',
    };
  }
};

/**
 * Persists daily GDD & pest-risk snapshots in Firestore under users/{uid}/pest_history
 * using deterministic doc IDs (${farmId}_${pestId}_${date}) to avoid duplicate daily records.
 */
export const persistPestHistorySnapshots = async (params: {
  farmerId: string;
  farmId: string;
  cropName: string;
  seriesByPest: Record<string, PestHistoricalGddSeries>;
}): Promise<number> => {
  const { farmerId, farmId, cropName, seriesByPest } = params;
  const col = db.collection('users').doc(farmerId).collection('pest_history');
  const existingSnap = await col.get();
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));

  const pendingWrites: Array<{ docId: string; payload: Record<string, unknown> }> = [];
  const nowIso = new Date().toISOString();

  for (const [pestId, pestSeries] of Object.entries(seriesByPest)) {
    for (const point of pestSeries.series) {
      const docId = `${farmId}_${pestId}_${point.date}`;
      if (existingIds.has(docId)) continue;
      pendingWrites.push({
        docId,
        payload: {
          id: docId,
          farmerId,
          farmId,
          cropName,
          pestId,
          pestName: pestSeries.pestName,
          date: point.date,
          tempMax: point.tempMax,
          tempMin: point.tempMin,
          dailyDD: point.dailyDD,
          cumulativeDD: point.cumulativeDD,
          riskLevel: point.riskLevel,
          source: 'open-meteo-archive',
          createdAt: nowIso,
        },
      });
    }
  }

  let written = 0;
  for (let i = 0; i < pendingWrites.length; i += 50) {
    const slice = pendingWrites.slice(i, i + 50);
    await Promise.all(slice.map((item) => col.doc(item.docId).set(item.payload)));
    written += slice.length;
  }

  return written;
};
