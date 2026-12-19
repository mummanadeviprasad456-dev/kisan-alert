import { getCropConfig, getCropStageInfo, estimateGrowthStageFromSowingDate } from '../config/cropStages';
import { calculateIrrigation } from './irrigationEngine';
import { assessPestRisks } from './pestRiskEngine';
import {
  buildLocalizedVariants,
  normalizeAlertLang,
  type AlertTemplateKey,
  type AlertTemplateParams,
  type LocalizedAlertContent,
} from './alertLocalization';

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertCategory =
  | 'weather'
  | 'disease_pest'
  | 'irrigation'
  | 'soil_water'
  | 'market'
  | 'crop_activity';

export type AlertSourceType = 'verified_external' | 'rule_based' | 'demo';
export type SupportedAlertLanguage = 'en' | 'te' | 'hi';

export interface AlertDeliveryStatus {
  inApp: 'delivered';
  push: 'pending' | 'sent' | 'unavailable' | 'failed';
  sms: 'pending' | 'sent' | 'unavailable' | 'failed';
}

export interface PersonalizedAlert {
  id: string;
  alertId: string;
  farmerId: string;
  farmId: string;
  title: string;
  message: string;
  description: string;
  recommendedAction: string;
  language: SupportedAlertLanguage;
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
  readStatus: 'unread' | 'read';
  archived: boolean;
  deliveryStatus: AlertDeliveryStatus;
  localized?: Record<SupportedAlertLanguage, LocalizedAlertContent>;
}

export interface AlertEvaluationInput {
  farmerId?: string;
  farmId?: string;
  language?: string;
  now?: Date;
  lat?: number | null;
  lon?: number | null;
  locationName?: string;
  cropName?: string;
  sowingDate?: string;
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
    isDemo?: boolean;
    source?: string;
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

const addDaysIso = (base: Date, days: number): string =>
  new Date(base.getTime() + days * 24 * 3600 * 1000).toISOString();

export const DEFAULT_ALERT_TIMEZONE = 'Asia/Kolkata';

/**
 * Formats a Date into YYYY-MM-DD in the farmer's local timezone (default Asia/Kolkata)
 * so evaluations before and after 00:00 UTC (05:30 IST) share the same local calendar day.
 */
export const getLocalCalendarDate = (
  date: Date = new Date(),
  timeZone: string = DEFAULT_ALERT_TIMEZONE
): string => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

export const evaluatePersonalizedAlerts = (input: AlertEvaluationInput): PersonalizedAlert[] => {
  const now = input.now instanceof Date && !Number.isNaN(input.now.getTime()) ? input.now : new Date();
  const localDate = getLocalCalendarDate(now);
  const createdAt = now.toISOString();
  const expiresAt = addDaysIso(now, 30); // 30-day alert history retention
  const lang = normalizeAlertLang(input.language);
  const farmerId = input.farmerId || 'anonymous';
  const farmId = input.farmId || 'default';

  const cropConfig = getCropConfig(input.cropName);
  const stageEstimate = input.sowingDate
    ? estimateGrowthStageFromSowingDate(input.cropName, input.sowingDate, now)
    : null;
  const resolvedStageId =
    stageEstimate?.status === 'estimated' && stageEstimate.estimatedStage
      ? stageEstimate.estimatedStage.stageId
      : input.growthStage;
  const stageInfo = getCropStageInfo(input.cropName, resolvedStageId);
  const cropId = cropConfig.cropId;
  const cropLabel = cropConfig.cropName;

  const hasCoords =
    typeof input.lat === 'number' &&
    Number.isFinite(input.lat) &&
    typeof input.lon === 'number' &&
    Number.isFinite(input.lon);
  const locKey = hasCoords ? `${input.lat!.toFixed(2)}_${input.lon!.toFixed(2)}` : 'no_loc';
  const locationLabel = input.locationName
    ? input.locationName
    : hasCoords
      ? `${input.lat!.toFixed(3)}, ${input.lon!.toFixed(3)}`
      : 'Location not set';

  const makeAlert = (
    base: Omit<
      PersonalizedAlert,
      'alertId' | 'farmerId' | 'farmId' | 'language' | 'description' | 'createdAt' | 'expiresAt' | 'read' | 'readStatus' | 'archived' | 'deliveryStatus'
    >
  ): PersonalizedAlert => ({
    ...base,
    alertId: base.id,
    farmerId,
    farmId,
    language: lang,
    description: base.message,
    createdAt,
    expiresAt,
    read: false,
    readStatus: 'unread',
    archived: false,
    deliveryStatus: {
      inApp: 'delivered',
      push: 'pending',
      sms: 'pending',
    },
  });

  const makeLocalizedAlert = (opts: {
    id: string;
    templateKey: AlertTemplateKey;
    params: AlertTemplateParams;
    severity: AlertSeverity;
    category: AlertCategory;
    source: string;
    sourceType: AlertSourceType;
    isDemo: boolean;
  }): PersonalizedAlert => {
    const localized = buildLocalizedVariants(opts.templateKey, opts.params, opts.source);
    const active = localized[lang];
    return makeAlert({
      id: opts.id,
      title: active.title,
      message: active.message,
      recommendedAction: active.recommendedAction,
      severity: opts.severity,
      category: opts.category,
      affectedCrop: active.affectedCrop,
      affectedLocation: active.affectedLocation,
      source: active.source,
      sourceType: opts.sourceType,
      isDemo: opts.isDemo,
      localized,
    });
  };

  const alerts: PersonalizedAlert[] = [];

  // 1. WEATHER ALERTS (Rainfall, High Temperature, Strong Wind)
  // Never label demo weather as verified_external or generate misleading alerts from demo data.
  const isDemoWeather = Boolean(input.weather?.isDemo || input.weather?.source === 'demo');
  const currentWeather = isDemoWeather ? undefined : input.weather?.current;
  const forecast = isDemoWeather ? [] : (input.weather?.forecast || []);
  const highRainDays = forecast.filter(
    (d) => d.rain_chance >= 65 || d.description?.toLowerCase().includes('heavy rain')
  );
  const rainExpectedSoon =
    highRainDays.length > 0 || (typeof currentWeather?.rainfall === 'number' && currentWeather.rainfall >= 5);

  if (isDemoWeather) {
    alerts.push(
      makeLocalizedAlert({
        id: `weather-demo-notice-${farmId}-${localDate}`,
        templateKey: 'weather_demo',
        params: { locationLabel },
        severity: 'info',
        category: 'weather',
        source: 'DEMO Weather Placeholder',
        sourceType: 'demo',
        isDemo: true,
      })
    );
  }

  if (hasCoords && highRainDays.length > 0) {
    const nextRain = highRainDays[0];
    alerts.push(
      makeLocalizedAlert({
        id: `weather-rain-${farmId}-${locKey}-${nextRain.date}`,
        templateKey: 'weather_rain',
        params: {
          locationLabel,
          rainChance: nextRain.rain_chance,
          rainDate: nextRain.date,
          rainDesc: nextRain.description,
        },
        severity: nextRain.rain_chance >= 80 ? 'warning' : 'info',
        category: 'weather',
        source: 'OpenWeatherMap Forecast',
        sourceType: 'verified_external',
        isDemo: false,
      })
    );
  }

  if (hasCoords && typeof currentWeather?.temp === 'number' && currentWeather.temp >= 38) {
    alerts.push(
      makeLocalizedAlert({
        id: `weather-heat-${farmId}-${locKey}-${localDate}`,
        templateKey: 'weather_heat',
        params: { locationLabel, tempC: currentWeather.temp },
        severity: currentWeather.temp >= 42 ? 'critical' : 'warning',
        category: 'weather',
        source: 'OpenWeatherMap Current Weather',
        sourceType: 'verified_external',
        isDemo: false,
      })
    );
  }

  if (hasCoords && typeof currentWeather?.wind_speed === 'number' && currentWeather.wind_speed >= 10) {
    alerts.push(
      makeLocalizedAlert({
        id: `weather-wind-${farmId}-${locKey}-${localDate}`,
        templateKey: 'weather_wind',
        params: { locationLabel, windMs: currentWeather.wind_speed },
        severity: currentWeather.wind_speed >= 14 ? 'critical' : 'warning',
        category: 'weather',
        source: 'OpenWeatherMap Current Weather',
        sourceType: 'verified_external',
        isDemo: false,
      })
    );
  }

  // 2. DEGREE-DAY PEST RISK ALERTS (using pestRiskEngine for active host crop only)
  if (forecast.length > 0) {
    const pestAssessments = assessPestRisks({
      cropName: input.cropName,
      growthStage: stageInfo.stageId,
      temperatures: forecast.map((d) => ({
        date: d.date,
        temp_max: d.temp_max,
        temp_min: d.temp_min,
        humidity: d.humidity,
      })),
      dataWindowType: 'forecast_5day',
    });

    for (const pest of pestAssessments) {
      if (pest.isHostCropMatch && (pest.riskLevel === 'High' || pest.riskLevel === 'Moderate')) {
        alerts.push(
          makeLocalizedAlert({
            id: `pest-dd-${farmId}-${pest.pestId}-${localDate}`,
            templateKey: 'pest_dd',
            params: {
              pestId: pest.pestId,
              pestName: pest.pestName,
              riskLevel: pest.riskLevel,
              degreeDays: pest.accumulatedDegreeDays ?? undefined,
              baseTempC: pest.baseTempC,
              cropId,
              cropName: cropLabel,
              locationLabel,
            },
            severity: pest.riskLevel === 'High' ? 'warning' : 'info',
            category: 'disease_pest',
            source: 'Kisan Alert Degree-Day Pest Engine (5-day forecast)',
            sourceType: 'rule_based',
            isDemo: false,
          })
        );
      }
    }
  }

  // Rice blast humidity watch (stage-matched)
  const humidity = currentWeather?.humidity ?? 65;
  if (
    cropId === 'rice' &&
    (stageInfo.stageId === 'flowering' || stageInfo.stageId === 'grain_filling') &&
    humidity >= 75
  ) {
    alerts.push(
      makeLocalizedAlert({
        id: `disease-rice-blast-${farmId}-${stageInfo.stageId}-${localDate}`,
        templateKey: 'disease_rice_blast',
        params: {
          cropId,
          cropName: cropLabel,
          stageId: stageInfo.stageId,
          stageName: stageInfo.stageName,
          humidity,
          locationLabel,
        },
        severity: humidity >= 85 ? 'warning' : 'info',
        category: 'disease_pest',
        source: 'Kisan Alert Agronomic Rules',
        sourceType: 'rule_based',
        isDemo: false,
      })
    );
  }

  // 3. IRRIGATION ALERTS (suppressed when rainfall is expected)
  const moisture = input.soil?.moisture;
  if (typeof moisture === 'number' && !rainExpectedSoon) {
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
      alerts.push(
        makeLocalizedAlert({
          id: `irrigation-${farmId}-${cropId}-${stageInfo.stageId}-${Math.round(moisture / 5) * 5}`,
          templateKey: 'irrigation',
          params: {
            cropId,
            cropName: cropLabel,
            stageId: stageInfo.stageId,
            stageName: stageInfo.stageName,
            waterNeededMm: irr.waterNeededMm,
            moisture,
            recommendedTime: irr.irrigationSchedule.recommendedTime,
            locationLabel,
          },
          severity: irr.urgency === 'critical' ? 'critical' : irr.urgency === 'high' ? 'warning' : 'info',
          category: 'irrigation',
          source: 'Kisan Alert ETc Irrigation Engine',
          sourceType: 'rule_based',
          isDemo: false,
        })
      );
    }
  }

  // 4. FIELD OPERATION REMINDERS (stage-based: sowing, fertilizer, protection, harvesting)
  alerts.push(
    makeLocalizedAlert({
      id: `activity-${farmId}-${cropId}-${stageInfo.stageId}`,
      templateKey: 'crop_activity',
      params: {
        cropId,
        cropName: cropLabel,
        stageId: stageInfo.stageId,
        stageName: stageInfo.stageName,
        locationLabel,
      },
      severity: stageInfo.stageId === 'maturity' ? 'warning' : 'info',
      category: 'crop_activity',
      source: 'Kisan Alert Crop Stage Calendar',
      sourceType: 'rule_based',
      isDemo: false,
    })
  );

  return alerts;
};
