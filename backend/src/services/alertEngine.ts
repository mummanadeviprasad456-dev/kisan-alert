import { getCropConfig, getCropStageInfo } from '../config/cropStages';
import { calculateIrrigation } from './irrigationEngine';

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertCategory =
  | 'weather'
  | 'disease_pest'
  | 'irrigation'
  | 'soil_water'
  | 'market'
  | 'crop_activity';

export type AlertSourceType = 'verified_external' | 'rule_based' | 'demo';

export interface PersonalizedAlert {
  id: string;
  title: string;
  description: string;
  severity: AlertSeverity;
  category: AlertCategory;
  affectedCrop: string;
  affectedLocation: string;
  source: string;
  sourceType: AlertSourceType;
  isDemo: boolean;
  createdAt: string;
  expiresAt: string;
  read: boolean;
  archived: boolean;
}

export interface AlertEvaluationInput {
  lat?: number | null;
  lon?: number | null;
  locationName?: string;
  cropName?: string;
  growthStage?: string;
  acreage?: number;
  soil?: {
    nitrogen?: number;
    phosphorus?: number;
    potassium?: number;
    pH?: number;
    moisture?: number;
  };
  weather?: {
    current?: {
      temp?: number;
      humidity?: number;
      wind_speed?: number;
      rainfall?: number;
      description?: string;
    };
    forecast?: Array<{
      date: string;
      temp_max: number;
      temp_min: number;
      humidity: number;
      description: string;
      rain_chance: number;
    }>;
    isVerifiedExternal?: boolean;
  };
}

const addHoursIso = (base: Date, hours: number): string =>
  new Date(base.getTime() + hours * 3600 * 1000).toISOString();

export const evaluatePersonalizedAlerts = (input: AlertEvaluationInput): PersonalizedAlert[] => {
  const now = new Date();
  const createdAt = now.toISOString();
  const cropConfig = getCropConfig(input.cropName);
  const stageInfo = getCropStageInfo(input.cropName, input.growthStage);
  const cropId = cropConfig.cropId;
  const cropLabel = cropConfig.cropName;

  const hasCoords = typeof input.lat === 'number' && Number.isFinite(input.lat) && typeof input.lon === 'number' && Number.isFinite(input.lon);
  const locKey = hasCoords ? `${input.lat!.toFixed(2)}_${input.lon!.toFixed(2)}` : 'no_loc';
  const locationLabel = input.locationName
    ? input.locationName
    : hasCoords
    ? `${input.lat!.toFixed(3)}, ${input.lon!.toFixed(3)}`
    : 'Location not set';

  const alerts: PersonalizedAlert[] = [];

  // 1. WEATHER & RAINFALL (only from real weather payload for the farmer's location)
  const currentWeather = input.weather?.current;
  const forecast = input.weather?.forecast || [];
  const highRainDays = forecast.filter((d) => d.rain_chance >= 65 || d.description?.toLowerCase().includes('heavy rain'));

  if (hasCoords && highRainDays.length > 0) {
    const nextRain = highRainDays[0];
    alerts.push({
      id: `weather-rain-${locKey}-${nextRain.date}`,
      title: `Rain Expected (${nextRain.rain_chance}% chance)`,
      description: `Forecast for ${locationLabel} indicates ${nextRain.description} on ${nextRain.date} with ${nextRain.rain_chance}% rain probability. Plan spraying and field drainage accordingly.`,
      severity: nextRain.rain_chance >= 80 ? 'warning' : 'info',
      category: 'weather',
      affectedCrop: 'All Crops',
      affectedLocation: locationLabel,
      source: 'OpenWeatherMap Forecast',
      sourceType: 'verified_external',
      isDemo: false,
      createdAt,
      expiresAt: addHoursIso(now, 24),
      read: false,
      archived: false,
    });
  }

  if (hasCoords && typeof currentWeather?.temp === 'number' && currentWeather.temp >= 38) {
    alerts.push({
      id: `weather-heat-${locKey}-${now.toISOString().slice(0, 10)}`,
      title: `High Temperature Advisory (${currentWeather.temp.toFixed(1)}°C)`,
      description: `Current temperature at ${locationLabel} is ${currentWeather.temp.toFixed(1)}°C. Schedule irrigation during early morning or evening to reduce evapotranspiration losses.`,
      severity: currentWeather.temp >= 42 ? 'critical' : 'warning',
      category: 'weather',
      affectedCrop: 'All Crops',
      affectedLocation: locationLabel,
      source: 'OpenWeatherMap Current Weather',
      sourceType: 'verified_external',
      isDemo: false,
      createdAt,
      expiresAt: addHoursIso(now, 18),
      read: false,
      archived: false,
    });
  }

  // 2. CROP DISEASE & PEST RISK (strictly matched to farmer's active crop & stage)
  const humidity = currentWeather?.humidity ?? 65;
  if (cropId === 'rice' && (stageInfo.stageId === 'flowering' || stageInfo.stageId === 'grain_filling') && humidity >= 75) {
    alerts.push({
      id: `disease-rice-blast-${stageInfo.stageId}-${now.toISOString().slice(0, 10)}`,
      title: 'Rice Leaf & Neck Blast Humidity Watch',
      description: `High humidity (${humidity}%) during ${stageInfo.stageName} increases fungal risk in Rice (Paddy). Inspect leaves and panicle necks for spindle-shaped lesions.`,
      severity: humidity >= 85 ? 'warning' : 'info',
      category: 'disease_pest',
      affectedCrop: cropLabel,
      affectedLocation: locationLabel,
      source: 'Kisan Alert Agronomic Rules',
      sourceType: 'rule_based',
      isDemo: false,
      createdAt,
      expiresAt: addHoursIso(now, 48),
      read: false,
      archived: false,
    });
  } else if (cropId === 'maize' && (stageInfo.stageId === 'vegetative' || stageInfo.stageId === 'flowering')) {
    alerts.push({
      id: `disease-maize-faw-${stageInfo.stageId}-${now.toISOString().slice(0, 10)}`,
      title: 'Maize Fall Armyworm Scouting Reminder',
      description: `During ${stageInfo.stageName}, inspect maize whorls for pinhole feeding or frass. Early scouting helps prevent severe whorl damage.`,
      severity: 'info',
      category: 'disease_pest',
      affectedCrop: cropLabel,
      affectedLocation: locationLabel,
      source: 'Kisan Alert Agronomic Rules',
      sourceType: 'rule_based',
      isDemo: false,
      createdAt,
      expiresAt: addHoursIso(now, 48),
      read: false,
      archived: false,
    });
  } else if (cropId === 'cotton' && (stageInfo.stageId === 'flowering' || stageInfo.stageId === 'grain_filling')) {
    alerts.push({
      id: `disease-cotton-bollworm-${stageInfo.stageId}-${now.toISOString().slice(0, 10)}`,
      title: 'Cotton Bollworm & Sucking Pest Watch',
      description: `Monitor squares and young bolls weekly during ${stageInfo.stageName} for bollworm or whitefly activity.`,
      severity: 'info',
      category: 'disease_pest',
      affectedCrop: cropLabel,
      affectedLocation: locationLabel,
      source: 'Kisan Alert Agronomic Rules',
      sourceType: 'rule_based',
      isDemo: false,
      createdAt,
      expiresAt: addHoursIso(now, 48),
      read: false,
      archived: false,
    });
  }

  // 3. IRRIGATION REMINDERS (ETc-based rule engine)
  const moisture = input.soil?.moisture;
  if (typeof moisture === 'number') {
    const irr = calculateIrrigation({
      soilMoisture: moisture,
      temp: currentWeather?.temp,
      humidity: currentWeather?.humidity,
      cropType: cropId,
      growthStage: stageInfo.stageId,
      acreage: input.acreage || 2,
      rainfall: currentWeather?.rainfall,
    });

    if (irr.urgency === 'critical' || irr.urgency === 'high' || irr.waterNeededMm >= 3) {
      alerts.push({
        id: `irrigation-${cropId}-${stageInfo.stageId}-${Math.round(moisture / 5) * 5}`,
        title: `Irrigation Reminder (${irr.waterNeededMm} mm needed)`,
        description: `${cropLabel} in ${stageInfo.stageName} has ${moisture}% soil moisture. ${irr.recommendation}`,
        severity: irr.urgency === 'critical' ? 'critical' : irr.urgency === 'high' ? 'warning' : 'info',
        category: 'irrigation',
        affectedCrop: cropLabel,
        affectedLocation: locationLabel,
        source: 'Kisan Alert ETc Irrigation Engine',
        sourceType: 'rule_based',
        isDemo: false,
        createdAt,
        expiresAt: addHoursIso(now, 24),
        read: false,
        archived: false,
      });
    }
  }

  // 4. SOIL & WATER CONDITIONS
  const pH = input.soil?.pH;
  const nitrogen = input.soil?.nitrogen;
  if (typeof pH === 'number' && (pH < 5.5 || pH > 8.0)) {
    alerts.push({
      id: `soil-ph-${cropId}-${pH.toFixed(1)}`,
      title: pH < 5.5 ? `Acidic Soil pH (${pH})` : `Alkaline Soil pH (${pH})`,
      description: `Configured soil pH (${pH}) is outside the optimal 6.0–7.5 range for ${cropLabel}. Consider soil amendment guidance before top-dressing.`,
      severity: 'warning',
      category: 'soil_water',
      affectedCrop: cropLabel,
      affectedLocation: locationLabel,
      source: 'Kisan Alert Soil Rules',
      sourceType: 'rule_based',
      isDemo: false,
      createdAt,
      expiresAt: addHoursIso(now, 72),
      read: false,
      archived: false,
    });
  } else if (typeof nitrogen === 'number' && nitrogen < 40) {
    alerts.push({
      id: `soil-n-${cropId}-${Math.round(nitrogen / 10) * 10}`,
      title: `Low Soil Nitrogen (${nitrogen} kg/ha)`,
      description: `Nitrogen level is low for ${cropLabel} (${stageInfo.stageName}). Plan balanced split nitrogen application per soil test.`,
      severity: 'info',
      category: 'soil_water',
      affectedCrop: cropLabel,
      affectedLocation: locationLabel,
      source: 'Kisan Alert Soil Rules',
      sourceType: 'rule_based',
      isDemo: false,
      createdAt,
      expiresAt: addHoursIso(now, 72),
      read: false,
      archived: false,
    });
  }

  // 5. CROP ACTIVITY REMINDERS (stage-specific)
  alerts.push({
    id: `activity-${cropId}-${stageInfo.stageId}`,
    title: `${cropLabel}: ${stageInfo.stageName}`,
    description: stageInfo.harvestRelevance,
    severity: stageInfo.stageId === 'maturity' ? 'warning' : 'info',
    category: 'crop_activity',
    affectedCrop: cropLabel,
    affectedLocation: locationLabel,
    source: 'Kisan Alert Crop Stage Calendar',
    sourceType: 'rule_based',
    isDemo: false,
    createdAt,
    expiresAt: addHoursIso(now, 72),
    read: false,
    archived: false,
  });

  // 6. MARKET PRICE UPDATES (visibly marked DEMO when AGMARKNET_API_KEY is absent)
  if (!process.env.AGMARKNET_API_KEY) {
    alerts.push({
      id: `market-demo-${cropId}-${now.toISOString().slice(0, 10)}`,
      title: `[DEMO] ${cropLabel} Benchmark Market Watch`,
      description: `Live Agmarknet feed is not configured (AGMARKNET_API_KEY missing). View simulated benchmark APMC comparisons for ${cropLabel} in the Market & Harvest tab.`,
      severity: 'info',
      category: 'market',
      affectedCrop: cropLabel,
      affectedLocation: locationLabel,
      source: 'DEMO Agmarknet Benchmark',
      sourceType: 'demo',
      isDemo: true,
      createdAt,
      expiresAt: addHoursIso(now, 24),
      read: false,
      archived: false,
    });
  }

  return alerts;
};
