import { getCropConfig, getCropStageInfo, estimateGrowthStageFromSowingDate } from '../config/cropStages';
import { calculateIrrigation } from './irrigationEngine';
import { assessPestRisks } from './pestRiskEngine';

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

const normalizeLang = (lang?: string): SupportedAlertLanguage => {
  if (lang === 'te' || lang === 'hi') return lang;
  return 'en';
};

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

const pickLocalized = (
  lang: SupportedAlertLanguage,
  en: string,
  te: string,
  hi: string
): string => (lang === 'te' ? te : lang === 'hi' ? hi : en);

export const evaluatePersonalizedAlerts = (input: AlertEvaluationInput): PersonalizedAlert[] => {
  const now = input.now instanceof Date && !Number.isNaN(input.now.getTime()) ? input.now : new Date();
  const localDate = getLocalCalendarDate(now);
  const createdAt = now.toISOString();
  const expiresAt = addDaysIso(now, 30); // 30-day alert history retention
  const lang = normalizeLang(input.language);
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
      makeAlert({
        id: `weather-demo-notice-${farmId}-${localDate}`,
        title: pickLocalized(
          lang,
          '[DEMO] Live Weather Feed Unavailable',
          '[DEMO] ప్రత్యక్ష వాతావరణ సమాచారం అందుబాటులో లేదు',
          '[DEMO] लाइव मौसम डेटा उपलब्ध नहीं है'
        ),
        message: pickLocalized(
          lang,
          'Current weather payload is DEMO data. Verified weather and forecast pest alerts are suppressed until live OpenWeather data is available.',
          'ప్రస్తుత వాతావరణం డెమో డేటా మాత్రమే. ప్రత్యక్ష వాతావరణం వచ్చే వరకు వాతావరణ/పురుగు హెచ్చరికలు నిలిపివేయబడ్డాయి.',
          'वर्तमान मौसम डेटा डेमो है। लाइव मौसम उपलब्ध होने तक मौसम और कीट पूर्वानुमान अलर्ट रोके गए हैं।'
        ),
        recommendedAction: pickLocalized(
          lang,
          'Verify field conditions locally before spraying or irrigating.',
          'పిచికారీ లేదా నీరు పెట్టే ముందు పొలంలో పరిస్థితిని నేరుగా పరిశీలించండి.',
          'छिड़काव या सिंचाई से पहले खेत की स्थिति स्वयं जांचें।'
        ),
        severity: 'info',
        category: 'weather',
        affectedCrop: 'All Crops',
        affectedLocation: locationLabel,
        source: 'DEMO Weather Placeholder',
        sourceType: 'demo',
        isDemo: true,
      })
    );
  }

  if (hasCoords && highRainDays.length > 0) {
    const nextRain = highRainDays[0];
    alerts.push(
      makeAlert({
        id: `weather-rain-${farmId}-${locKey}-${nextRain.date}`,
        title: pickLocalized(
          lang,
          `Heavy Rainfall Watch (${nextRain.rain_chance}% chance)`,
          `భారీ వర్ష సూచన (${nextRain.rain_chance}% అవకాశం)`,
          `भारी वर्षा चेतावनी (${nextRain.rain_chance}% संभावना)`
        ),
        message: pickLocalized(
          lang,
          `Forecast for ${locationLabel} indicates ${nextRain.description} on ${nextRain.date} (${nextRain.rain_chance}% rain probability).`,
          `${locationLabel} ప్రాంతంలో ${nextRain.date} నాడు ${nextRain.rain_chance}% వర్షం పడే అవకాశం ఉంది.`,
          `${locationLabel} में ${nextRain.date} को ${nextRain.rain_chance}% वर्षा की संभावना है।`
        ),
        recommendedAction: pickLocalized(
          lang,
          'Clear field drainage channels and postpone pesticide or fertilizer spraying.',
          'పంట పొలంలో నీటి కాలువలు శుభ్రం చేసి, పిచికారీ మరియు ఎరువుల వేయడం వాయిదా వేయండి.',
          'खेत की जल निकासी नालियां साफ करें और छिड़काव या उर्वरक डालना स्थगित करें।'
        ),
        severity: nextRain.rain_chance >= 80 ? 'warning' : 'info',
        category: 'weather',
        affectedCrop: 'All Crops',
        affectedLocation: locationLabel,
        source: 'OpenWeatherMap Forecast',
        sourceType: 'verified_external',
        isDemo: false,
      })
    );
  }

  if (hasCoords && typeof currentWeather?.temp === 'number' && currentWeather.temp >= 38) {
    alerts.push(
      makeAlert({
        id: `weather-heat-${farmId}-${locKey}-${localDate}`,
        title: pickLocalized(
          lang,
          `High Temperature Advisory (${currentWeather.temp.toFixed(1)}°C)`,
          `అధిక ఉష్ణోగ్రత హెచ్చరిక (${currentWeather.temp.toFixed(1)}°C)`,
          `उच्च तापमान सलाह (${currentWeather.temp.toFixed(1)}°C)`
        ),
        message: pickLocalized(
          lang,
          `Current temperature at ${locationLabel} is ${currentWeather.temp.toFixed(1)}°C, increasing heat stress risk.`,
          `${locationLabel} వద్ద ఉష్ణోగ్రత ${currentWeather.temp.toFixed(1)}°C కు చేరింది.`,
          `${locationLabel} में वर्तमान तापमान ${currentWeather.temp.toFixed(1)}°C है, जिससे ताप तनाव बढ़ सकता है।`
        ),
        recommendedAction: pickLocalized(
          lang,
          'Irrigate during early morning or late evening to reduce evaporation loss.',
          'ఆవిరి నష్టం తగ్గించడానికి ఉదయం లేదా సాయంత్రం వేళల్లో నీరు పెట్టండి.',
          'वाष्पीकरण हानि कम करने के लिए सुबह जल्दी या शाम को सिंचाई करें।'
        ),
        severity: currentWeather.temp >= 42 ? 'critical' : 'warning',
        category: 'weather',
        affectedCrop: 'All Crops',
        affectedLocation: locationLabel,
        source: 'OpenWeatherMap Current Weather',
        sourceType: 'verified_external',
        isDemo: false,
      })
    );
  }

  if (hasCoords && typeof currentWeather?.wind_speed === 'number' && currentWeather.wind_speed >= 10) {
    alerts.push(
      makeAlert({
        id: `weather-wind-${farmId}-${locKey}-${localDate}`,
        title: pickLocalized(
          lang,
          `Strong Wind Warning (${currentWeather.wind_speed.toFixed(1)} m/s)`,
          `బలమైన గాలుల హెచ్చరిక (${currentWeather.wind_speed.toFixed(1)} m/s)`,
          `तेज हवा चेतावनी (${currentWeather.wind_speed.toFixed(1)} m/s)`
        ),
        message: pickLocalized(
          lang,
          `Wind speed at ${locationLabel} is ${currentWeather.wind_speed.toFixed(1)} m/s. Spraying and tall crops may be affected.`,
          `${locationLabel} వద్ద గాలి వేగం ${currentWeather.wind_speed.toFixed(1)} m/s గా ఉంది.`,
          `${locationLabel} में हवा की गति ${currentWeather.wind_speed.toFixed(1)} m/s है। छिड़काव और खड़ी फसल प्रभावित हो सकती है।`
        ),
        recommendedAction: pickLocalized(
          lang,
          'Pause foliar spraying until wind subsides and check support for tall crops.',
          'గాలి తగ్గే వరకు పిచికారీ ఆపి, ఎత్తైన పంటలకు మద్దతు పరిశీలించండి.',
          'हवा शांत होने तक छिड़काव रोकें और लंबी फसलों की जांच करें।'
        ),
        severity: currentWeather.wind_speed >= 14 ? 'critical' : 'warning',
        category: 'weather',
        affectedCrop: 'All Crops',
        affectedLocation: locationLabel,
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
          makeAlert({
            id: `pest-dd-${farmId}-${pest.pestId}-${localDate}`,
            title: pickLocalized(
              lang,
              `Forecast Pest Risk: ${pest.pestName} (${pest.riskLevel})`,
              `పురుగు ప్రమాద సూచన: ${pest.pestName} (${pest.riskLevel})`,
              `कीट जोखिम अनुमान: ${pest.pestName} (${pest.riskLevel})`
            ),
            message: pickLocalized(
              lang,
              `5-day forecast degree-day estimate (${pest.accumulatedDegreeDays} °D, Tb=${pest.baseTempC}°C) indicates ${pest.riskLevel} thermal suitability for ${pest.pestName} on ${cropLabel}. This is a forecast-based risk estimate, not a confirmed infestation.`,
              `5 రోజుల వాతావరణ అంచనా (${pest.accumulatedDegreeDays} °D) ప్రకారం ${cropLabel} పంటపై ${pest.pestName} పురుగు వచ్చే అవకాశం ఉంది. ఇది ముందస్తు అంచనా మాత్రమే, నిర్ధారిత దాడి కాదు.`,
              `5-दिन के मौसम पूर्वानुमान (${pest.accumulatedDegreeDays} °D) के अनुसार ${cropLabel} फसल पर ${pest.pestName} का जोखिम है। यह पूर्वानुमान है, पुष्ट संक्रमण नहीं।`
            ),
            recommendedAction: pickLocalized(
              lang,
              pest.preventiveRecommendations[0] || 'Scout the field and install pheromone traps before spraying.',
              'పొలాన్ని పరిశీలించి ఫెరోమోన్ ట్రాప్స్ అమర్చండి; నిర్ధారణ తర్వాతే పిచికారీ చేయండి.',
              'खेत की निगरानी करें और फेरोमोन ट्रैप लगाएं; पुष्टि के बाद ही छिड़काव करें।'
            ),
            severity: pest.riskLevel === 'High' ? 'warning' : 'info',
            category: 'disease_pest',
            affectedCrop: cropLabel,
            affectedLocation: locationLabel,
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
      makeAlert({
        id: `disease-rice-blast-${farmId}-${stageInfo.stageId}-${localDate}`,
        title: pickLocalized(
          lang,
          'Rice Blast Humidity Watch',
          'వరి అగ్గితెగులు తేమ హెచ్చరిక',
          'धान झोंका रोग आर्द्रता चेतावनी'
        ),
        message: pickLocalized(
          lang,
          `High humidity (${humidity}%) during ${stageInfo.stageName} increases fungal risk in ${cropLabel}.`,
          `${stageInfo.stageName} దశలో అధిక తేమ (${humidity}%) వరి అగ్గితెగులు ప్రమాదాన్ని పెంచుతుంది.`,
          `${stageInfo.stageName} अवस्था में अधिक आर्द्रता (${humidity}%) धान में झोंका रोग का जोखिम बढ़ाती है।`
        ),
        recommendedAction: pickLocalized(
          lang,
          'Inspect leaves and panicle necks for spindle-shaped lesions and avoid excess nitrogen.',
          'ఆకులు మరియు కంకి మెడపై మచ్చలను గమనించి, అధిక నత్రజని ఎరువులను నివారించండి.',
          'पत्तियों और बालियों की गर्दन पर धब्बों की जांच करें और अधिक नाइट्रोजन से बचें।'
        ),
        severity: humidity >= 85 ? 'warning' : 'info',
        category: 'disease_pest',
        affectedCrop: cropLabel,
        affectedLocation: locationLabel,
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
        makeAlert({
          id: `irrigation-${farmId}-${cropId}-${stageInfo.stageId}-${Math.round(moisture / 5) * 5}`,
          title: pickLocalized(
            lang,
            `Irrigation Reminder (${irr.waterNeededMm} mm needed)`,
            `నీటిపారుదల సూచన (${irr.waterNeededMm} మి.మీ అవసరం)`,
            `सिंचाई अनुस्मारक (${irr.waterNeededMm} मिमी आवश्यक)`
          ),
          message: pickLocalized(
            lang,
            `${cropLabel} in ${stageInfo.stageName} has ${moisture}% soil moisture. ${irr.recommendation}`,
            `${cropLabel} (${stageInfo.stageName}) లో నేల తేమ ${moisture}% ఉంది. ${irr.recommendation}`,
            `${cropLabel} (${stageInfo.stageName}) में मिट्टी की नमी ${moisture}% है। ${irr.recommendation}`
          ),
          recommendedAction: pickLocalized(
            lang,
            `Apply ~${irr.waterNeededMm} mm irrigation (${irr.irrigationSchedule.recommendedTime}).`,
            `సుమారు ${irr.waterNeededMm} మి.మీ నీరు పెట్టండి (${irr.irrigationSchedule.recommendedTime}).`,
            `लगभग ${irr.waterNeededMm} मिमी सिंचाई करें (${irr.irrigationSchedule.recommendedTime})।`
          ),
          severity: irr.urgency === 'critical' ? 'critical' : irr.urgency === 'high' ? 'warning' : 'info',
          category: 'irrigation',
          affectedCrop: cropLabel,
          affectedLocation: locationLabel,
          source: 'Kisan Alert ETc Irrigation Engine',
          sourceType: 'rule_based',
          isDemo: false,
        })
      );
    }
  }

  // 4. FIELD OPERATION REMINDERS (stage-based: sowing, fertilizer, protection, harvesting)
  const stageActions: Record<string, { en: string; te: string; hi: string }> = {
    sowing: {
      en: 'Ensure uniform seedbed moisture and follow recommended basal fertilizer placement.',
      te: 'విత్తన మడిలో సమాన తేమ ఉండేలా చూసి, ప్రాథమిక ఎరువులు వేయండి.',
      hi: 'बीज क्यारी में समान नमी बनाए रखें और अनुशंसित आधार उर्वरक डालें।',
    },
    vegetative: {
      en: 'Apply scheduled split nitrogen top-dressing and scout for early foliage pests.',
      te: 'దశలవారీ నత్రజని పైపాటు ఎరువు వేసి, ఆకు పురుగుల కోసం పరిశీలించండి.',
      hi: 'निर्धारित नाइट्रोजन की टॉप-ड्रेसिंग करें और प्रारंभिक कीटों की जांच करें।',
    },
    flowering: {
      en: 'Protect crop from moisture stress and inspect flowers/panicles for pests or disease.',
      te: 'పూత దశలో నీటి ఎద్దడి లేకుండా చూసి, పురుగులు లేదా తెగుళ్ల కోసం తనిఖీ చేయండి.',
      hi: 'फूल आने की अवस्था में नमी की कमी न होने दें और कीट/रोग की निगरानी करें।',
    },
    grain_filling: {
      en: 'Maintain steady moisture for grain/pod filling and plan drainage before maturity.',
      te: 'గింజ/కాయ నిండే దశలో సరైన తేమను కొనసాగించి, కోతకు ముందు నీటిని తీసేందుకు సిద్ధం చేయండి.',
      hi: 'दाने भरने के लिए स्थिर नमी बनाए रखें और पकने से पहले जल निकासी की योजना बनाएं।',
    },
    maturity: {
      en: 'Stop irrigation, check grain moisture, and schedule harvesting during dry weather.',
      te: 'నీరు పెట్టడం ఆపి, గింజ తేమను పరిశీలించి పొడి వాతావరణంలో కోత పూర్తి చేయండి.',
      hi: 'सिंचाई बंद करें, दाने की नमी जांचें और सूखे मौसम में कटाई करें।',
    },
  };

  const actionText = stageActions[stageInfo.stageId] || stageActions.vegetative;
  alerts.push(
    makeAlert({
      id: `activity-${farmId}-${cropId}-${stageInfo.stageId}`,
      title: pickLocalized(
        lang,
        `${cropLabel}: ${stageInfo.stageName}`,
        `${cropLabel}: ${stageInfo.stageName} దశ సూచన`,
        `${cropLabel}: ${stageInfo.stageName} चरण अनुस्मारक`
      ),
      message: pickLocalized(
        lang,
        stageInfo.harvestRelevance,
        `${cropLabel} ప్రస్తుతం ${stageInfo.stageName} దశలో ఉంది. ${stageInfo.harvestRelevance}`,
        `${cropLabel} वर्तमान में ${stageInfo.stageName} अवस्था में है। ${stageInfo.harvestRelevance}`
      ),
      recommendedAction: pickLocalized(lang, actionText.en, actionText.te, actionText.hi),
      severity: stageInfo.stageId === 'maturity' ? 'warning' : 'info',
      category: 'crop_activity',
      affectedCrop: cropLabel,
      affectedLocation: locationLabel,
      source: 'Kisan Alert Crop Stage Calendar',
      sourceType: 'rule_based',
      isDemo: false,
    })
  );

  return alerts;
};
