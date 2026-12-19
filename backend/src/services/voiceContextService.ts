import axios from 'axios';
import { db } from '../config/firebase';
import { estimateGrowthStageFromSowingDate } from '../config/cropStages';
import { resolveAlertForLanguage } from './alertLocalization';
import { assessPestRisks } from './pestRiskEngine';
import { marketService } from './marketService';
import { getRelevantSchemes, GovernmentSchemeInfo } from './schemeService';

export interface VoiceSourceCitation {
  title: string;
  url: string;
  retrievedAt: string;
  category: 'weather' | 'pest' | 'market' | 'scheme' | 'crop_stage' | 'alerts';
  isDemo?: boolean;
}

export interface FarmerVoiceContext {
  farmerUid: string;
  farmerName: string | null;
  preferredLanguage: 'en' | 'te' | 'hi';
  activeCrop: string | null;
  sowingDate: string | null;
  acreage: number | null;
  growthStage: {
    stageId: string;
    stageName: string;
    daysAfterSowing: number | null;
    irrigationPriority?: string;
    harvestRelevance?: string;
  } | null;
  location: { lat: number; lon: number; name?: string } | null;
  weather: {
    available: boolean;
    isDemo: boolean;
    temp?: number;
    humidity?: number;
    windSpeed?: number;
    rainfall?: number;
    description?: string;
    forecastSummary?: string;
    reason?: string;
  };
  unreadAlerts: Array<{
    id: string;
    title: string;
    severity: string;
    category: string;
    recommendedAction?: string;
  }>;
  pestRisks: Array<{
    pestName: string;
    riskLevel: string;
    accumulatedDegreeDays: number | null;
    isHostCropMatch: boolean;
    sourceUrl?: string;
  }>;
  mandi: {
    available: boolean;
    isLiveData: boolean;
    dataLabel: 'LIVE DATA' | 'DEMO DATA' | 'UNAVAILABLE';
    crop: string | null;
    marketName?: string;
    pricePerQuintal?: number;
    priceUnit?: string;
    priceTimestamp?: string;
    dataSource?: string;
    reason?: string;
  };
  schemes: GovernmentSchemeInfo[];
  schemeDisclaimer: string;
  sources: VoiceSourceCitation[];
  missingFields: string[];
}

export const buildFarmerVoiceContext = async (
  uid: string,
  queryText = ''
): Promise<FarmerVoiceContext> => {
  const retrievedAt = new Date().toISOString();
  const sources: VoiceSourceCitation[] = [];
  const missingFields: string[] = [];

  // 1. Authenticated farmer profile + owned default farm + unread alerts
  const [userSnap, farmSnap, alertsSnap] = await Promise.all([
    db.collection('users').doc(uid).get(),
    db.collection('farms').doc(`${uid}_default`).get(),
    db.collection('users').doc(uid).collection('alerts').get(),
  ]);

  const userData = userSnap.exists ? userSnap.data() : null;
  const farmRaw = farmSnap.exists ? farmSnap.data() : null;
  // Ownership check: ignore farm doc if farmerId does not match authenticated UID
  const farmData = farmRaw && (!farmRaw.farmerId || farmRaw.farmerId === uid) ? farmRaw : null;

  const farmerName: string | null =
    (typeof farmData?.name === 'string' && farmData.name.trim()) ||
    (typeof userData?.name === 'string' && userData.name.trim()) ||
    null;

  const rawLang = farmData?.preferredLanguage || userData?.language;
  const preferredLanguage: 'en' | 'te' | 'hi' =
    rawLang === 'te' || rawLang === 'hi' || rawLang === 'en' ? rawLang : 'en';

  const activeCrop: string | null =
    typeof farmData?.activeCrop === 'string' && farmData.activeCrop.trim()
      ? farmData.activeCrop.trim()
      : null;
  if (!activeCrop) missingFields.push('activeCrop');

  const sowingDate: string | null =
    typeof farmData?.sowingDate === 'string' && farmData.sowingDate.trim()
      ? farmData.sowingDate.trim()
      : null;
  if (!sowingDate) missingFields.push('sowingDate');

  const acreage: number | null =
    typeof farmData?.acreage === 'number' && Number.isFinite(farmData.acreage)
      ? farmData.acreage
      : null;

  const location: { lat: number; lon: number; name?: string } | null =
    farmData?.location &&
    typeof farmData.location.lat === 'number' &&
    typeof farmData.location.lon === 'number'
      ? {
          lat: farmData.location.lat,
          lon: farmData.location.lon,
          ...(typeof farmData.location.name === 'string' ? { name: farmData.location.name } : {}),
        }
      : null;
  if (!location) missingFields.push('location');

  // 2. Growth stage estimation from real crop + sowingDate
  let growthStage: FarmerVoiceContext['growthStage'] = null;
  if (activeCrop) {
    const est = estimateGrowthStageFromSowingDate(activeCrop, sowingDate || undefined);
    if (est?.estimatedStage) {
      growthStage = {
        stageId: est.estimatedStage.stageId,
        stageName: est.estimatedStage.stageName,
        daysAfterSowing: typeof est.daysAfterSowing === 'number' ? est.daysAfterSowing : null,
        irrigationPriority: est.estimatedStage.irrigationPriority,
        harvestRelevance: est.estimatedStage.harvestRelevance,
      };
    }
  }

  // 3. Unread active alerts for this farmer only
  const nowMs = Date.now();
  const unreadAlerts: FarmerVoiceContext['unreadAlerts'] = [];
  alertsSnap.forEach((docSnap) => {
    const d = docSnap.data();
    if (d.farmerId && d.farmerId !== uid) return;
    if (d.read === true || d.readStatus === 'read') return;
    if (d.expiresAt && Date.parse(d.expiresAt) <= nowMs) return;
    const localized = resolveAlertForLanguage(d as any, preferredLanguage);
    unreadAlerts.push({
      id: docSnap.id,
      title: localized.title || d.title || 'Farm Alert',
      severity: d.severity || 'info',
      category: d.category || 'general',
      recommendedAction: localized.recommendedAction || d.recommendedAction,
    });
  });

  // 4 & 5. Fetch live OpenWeather and Mandi Prices in parallel with timeouts & failure isolation
  let weather: FarmerVoiceContext['weather'] = {
    available: false,
    isDemo: false,
    reason: !location
      ? 'Farm location is not set in profile.'
      : 'OPENWEATHER_API_KEY is not configured.',
  };
  let forecastTemps: Array<{ date: string; temp_max: number; temp_min: number; humidity?: number }> = [];

  let mandi: FarmerVoiceContext['mandi'] = {
    available: false,
    isLiveData: false,
    dataLabel: 'UNAVAILABLE',
    crop: activeCrop,
    reason: !location ? 'Farm location is not set for nearby mandi lookup.' : 'Mandi provider unavailable.',
  };

  const owKey = process.env.OPENWEATHER_API_KEY?.trim();

  const weatherTask = async () => {
    if (!location || !owKey) return;
    const [curRes, fcRes] = await Promise.all([
      axios.get('https://api.openweathermap.org/data/2.5/weather', {
        params: { lat: location.lat, lon: location.lon, appid: owKey, units: 'metric' },
        timeout: 2500,
      }),
      axios.get('https://api.openweathermap.org/data/2.5/forecast', {
        params: { lat: location.lat, lon: location.lon, appid: owKey, units: 'metric' },
        timeout: 2500,
      }),
    ]);

    const cur = curRes.data;
    const list = Array.isArray(fcRes.data?.list) ? fcRes.data.list : [];
    const dayBuckets = new Map<string, { max: number; min: number; hum: number }>();
    for (const item of list) {
      const dtTxt = typeof item.dt_txt === 'string' ? item.dt_txt.slice(0, 10) : '';
      if (!dtTxt) continue;
      const tmax = Number(item.main?.temp_max ?? item.main?.temp);
      const tmin = Number(item.main?.temp_min ?? item.main?.temp);
      const hum = Number(item.main?.humidity ?? 60);
      const prev = dayBuckets.get(dtTxt);
      if (!prev) {
        dayBuckets.set(dtTxt, { max: tmax, min: tmin, hum });
      } else {
        prev.max = Math.max(prev.max, tmax);
        prev.min = Math.min(prev.min, tmin);
      }
    }
    forecastTemps = Array.from(dayBuckets.entries())
      .slice(0, 5)
      .map(([date, v]) => ({ date, temp_max: v.max, temp_min: v.min, humidity: v.hum }));

    weather = {
      available: true,
      isDemo: false,
      temp: Number(cur?.main?.temp),
      humidity: Number(cur?.main?.humidity),
      windSpeed: Number(cur?.wind?.speed ?? 0),
      rainfall: Number(cur?.rain?.['1h'] ?? 0),
      description: cur?.weather?.[0]?.description || '',
      forecastSummary: forecastTemps
        .slice(0, 3)
        .map((d) => `${d.date}: ${d.temp_min.toFixed(0)}–${d.temp_max.toFixed(0)}°C`)
        .join('; '),
    };
    sources.push({
      title: 'OpenWeather Live Weather & 5-Day Forecast',
      url: 'https://openweathermap.org/api',
      retrievedAt,
      category: 'weather',
      isDemo: false,
    });
  };

  const mandiTask = async () => {
    if (!location || !activeCrop) return;
    const marketData = await marketService.getMarketPrices({
      lat: location.lat,
      lon: location.lon,
      cropName: activeCrop,
      acreage: acreage ?? 2.0,
    });
    const rec = marketData.recommendedMarket;
    mandi = {
      available: Boolean(rec),
      isLiveData: Boolean(marketData.isLiveData),
      dataLabel: marketData.isLiveData ? 'LIVE DATA' : 'DEMO DATA',
      crop: activeCrop,
      marketName: rec?.name,
      pricePerQuintal: rec?.currentPricePerQuintal,
      priceUnit: 'INR / quintal (100 kg)',
      priceTimestamp: rec?.priceTimestamp || retrievedAt,
      dataSource: rec?.dataSource || marketData.dataSourceSummary,
    };
    sources.push({
      title: marketData.isLiveData
        ? 'data.gov.in Agmarknet Live Mandi Prices'
        : 'DEMO DATA — Simulated Agmarknet Benchmark (AGMARKNET_API_KEY not configured)',
      url: 'https://data.gov.in/',
      retrievedAt: mandi.priceTimestamp || retrievedAt,
      category: 'market',
      isDemo: !marketData.isLiveData,
    });
  };

  const [weatherOutcome, mandiOutcome] = await Promise.allSettled([weatherTask(), mandiTask()]);
  if (weatherOutcome.status === 'rejected' && location && owKey) {
    weather = {
      available: false,
      isDemo: false,
      reason: 'Live weather provider is temporarily unreachable.',
    };
  }
  if (mandiOutcome.status === 'rejected' && location && activeCrop) {
    mandi = {
      available: false,
      isLiveData: false,
      dataLabel: 'UNAVAILABLE',
      crop: activeCrop,
      reason: 'Failed to retrieve mandi prices.',
    };
  }

  // 6. Pest risk (using activeCrop + growthStage + forecastTemps)
  let pestRisks: FarmerVoiceContext['pestRisks'] = [];
  if (activeCrop) {
    try {
      const assessments = assessPestRisks({
        cropName: activeCrop,
        growthStage: growthStage?.stageId || 'vegetative',
        temperatures: forecastTemps,
        dataWindowType: 'forecast_5day',
      });
      pestRisks = assessments.map((a) => ({
        pestName: a.pestName,
        riskLevel: a.riskLevel,
        accumulatedDegreeDays: a.accumulatedDegreeDays,
        isHostCropMatch: a.isHostCropMatch,
        sourceUrl: a.references?.[0]?.url,
      }));
      const firstRef = assessments.find((a) => a.references?.length)?.references?.[0];
      if (firstRef) {
        sources.push({
          title: firstRef.name,
          url: firstRef.url,
          retrievedAt,
          category: 'pest',
        });
      }
    } catch {
      pestRisks = [];
    }
  }

  // 7. Verified Government Schemes
  const schemeResult = getRelevantSchemes({
    lat: location?.lat ?? null,
    lon: location?.lon ?? null,
    locationName: location?.name,
    activeCrop,
    queryText,
  });
  for (const s of schemeResult.schemes.slice(0, 3)) {
    sources.push({
      title: s.name,
      url: s.officialUrl,
      retrievedAt: schemeResult.retrievedAt,
      category: 'scheme',
    });
  }

  return {
    farmerUid: uid,
    farmerName,
    preferredLanguage,
    activeCrop,
    sowingDate,
    acreage,
    growthStage,
    location,
    weather,
    unreadAlerts,
    pestRisks,
    mandi,
    schemes: schemeResult.schemes,
    schemeDisclaimer: schemeResult.disclaimer,
    sources,
    missingFields,
  };
};
