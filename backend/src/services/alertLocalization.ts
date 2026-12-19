import type {
  AlertCategory,
  AlertSeverity,
  PersonalizedAlert,
  SupportedAlertLanguage,
} from './alertEngine';

export interface LocalizedAlertContent {
  title: string;
  message: string;
  recommendedAction: string;
  affectedCrop: string;
  affectedLocation: string;
  source: string;
}

export type AlertTemplateKey =
  | 'weather_demo'
  | 'weather_rain'
  | 'weather_heat'
  | 'weather_wind'
  | 'pest_dd'
  | 'disease_rice_blast'
  | 'irrigation'
  | 'crop_activity';

export interface AlertTemplateParams {
  cropId?: string;
  cropName?: string;
  stageId?: string;
  stageName?: string;
  locationLabel?: string;
  rainChance?: number;
  rainDate?: string;
  rainDesc?: string;
  tempC?: number;
  windMs?: number;
  pestId?: string;
  pestName?: string;
  riskLevel?: string;
  degreeDays?: number;
  baseTempC?: number;
  humidity?: number;
  waterNeededMm?: number;
  moisture?: number;
  recommendedTime?: string;
}

const CROP_TRANSLATIONS: Record<string, Record<SupportedAlertLanguage, string>> = {
  rice: { en: 'Rice (Paddy)', te: 'వరి (ధాన్యం)', hi: 'धान (चावल)' },
  cotton: { en: 'Cotton', te: 'పత్తి', hi: 'कपास' },
  maize: { en: 'Maize (Corn)', te: 'మొక్కజొన్న', hi: 'मक्का' },
  wheat: { en: 'Wheat', te: 'గోధుమ', hi: 'गेहूं' },
  groundnut: { en: 'Groundnut', te: 'వేరుశనగ', hi: 'मूंगफली' },
  sugarcane: { en: 'Sugarcane', te: 'చెరకు', hi: 'गन्ना' },
  chili: { en: 'Chilli', te: 'మిరప', hi: 'मिर्च' },
  tomato: { en: 'Tomato', te: 'టమాటా', hi: 'टमाटर' },
  all: { en: 'All Crops', te: 'అన్ని పంటలు', hi: 'सभी फसलें' },
};

const STAGE_NAME_TRANSLATIONS: Record<string, Record<SupportedAlertLanguage, string>> = {
  sowing: { en: 'Sowing & Germination', te: 'విత్తడం మరియు మొలకెత్తే దశ', hi: 'बुवाई और अंकुरण अवस्था' },
  vegetative: { en: 'Vegetative Growth', te: 'పెరుగుదల దశ', hi: 'वानस्पतिक वृद्धि अवस्था' },
  flowering: { en: 'Flowering & Panicle Initiation', te: 'పూత మరియు కంకి దశ', hi: 'फूल आने की अवस्था' },
  grain_filling: { en: 'Grain Filling Stage', te: 'గింజ నిండే దశ', hi: 'दाने भरने की अवस्था' },
  maturity: { en: 'Maturity & Ripening', te: 'పక్వత మరియు కోత దశ', hi: 'पकने और कटाई की अवस्था' },
};

const STAGE_RELEVANCE_TRANSLATIONS: Record<string, Record<SupportedAlertLanguage, string>> = {
  sowing: {
    en: 'Initial growth phase - ensure uniform moisture for healthy establishment.',
    te: 'ప్రారంభ పెరుగుదల దశ - ఆరోగ్యకరమైన మొక్కల ఎదుగుదలకు సమాన తేమ ఉండేలా చూడండి.',
    hi: 'प्रारंभिक वृद्धि चरण - स्वस्थ अंकुरण के लिए समान नमी बनाए रखें।',
  },
  vegetative: {
    en: 'Active foliage development - focus on nitrogen management and weed control.',
    te: 'ఆకులు మరియు పిలకలు పెరిగే దశ - నత్రజని యాజమాన్యం మరియు కలుపు నియంత్రణపై దృష్టి పెట్టండి.',
    hi: 'सक्रिय पत्तियों के विकास की अवस्था - नाइट्रोजन प्रबंधन और खरपतवार नियंत्रण पर ध्यान दें।',
  },
  flowering: {
    en: 'Critical moisture window - moisture stress reduces yield drastically.',
    te: 'కీలకమైన నీటి దశ - ఈ సమయంలో నీటి ఎద్దడి వస్తే దిగుబడి గణనీయంగా తగ్గుతుంది.',
    hi: 'संवेदनशील नमी अवस्था - इस समय नमी की कमी से उपज काफी कम हो सकती है।',
  },
  grain_filling: {
    en: 'Grains firming up - maintain steady moisture and plan drainage before maturity.',
    te: 'గింజలు గట్టిపడే దశ - సరైన తేమను కొనసాగించి కోతకు ముందు నీటిని తీసేందుకు సిద్ధం చేయండి.',
    hi: 'दाने मजबूत होने की अवस्था - स्थिर नमी बनाए रखें और पकने से पहले जल निकासी की योजना बनाएं।',
  },
  maturity: {
    en: 'Peak harvest window - drain excess water and schedule harvesting in dry weather.',
    te: 'కోతకు సిద్ధమైన దశ - అదనపు నీటిని బయటకు పంపి పొడి వాతావరణంలో కోతను ప్లాన్ చేయండి.',
    hi: 'कटाई की मुख्य अवस्था - अतिरिक्त पानी निकालें और शुष्क मौसम में कटाई तय करें।',
  },
};

const STAGE_ACTIONS: Record<string, Record<SupportedAlertLanguage, string>> = {
  sowing: {
    en: 'Ensure uniform seedbed moisture and follow recommended basal fertilizer placement.',
    te: 'విత్తన మడిలో సమాన తేమ ఉండేలా చూసి, సిఫార్సు చేసిన ప్రాథమిక ఎరువులు వేయండి.',
    hi: 'बीज क्यारी में समान नमी बनाए रखें और अनुशंसित आधार उर्वरक डालें।',
  },
  vegetative: {
    en: 'Apply scheduled split nitrogen top-dressing and scout for early foliage pests.',
    te: 'దశలవారీ నత్రజని పైపాటు ఎరువు వేసి, ఆకు పురుగుల కోసం పొలాన్ని పరిశీలించండి.',
    hi: 'निर्धारित नाइट्रोजन की टॉप-ड्रेसिंग करें और प्रारंभिक पत्तियों के कीटों की निगरानी करें।',
  },
  flowering: {
    en: 'Protect crop from moisture stress and inspect flowers/panicles for pests or disease.',
    te: 'పూత దశలో నీటి ఎద్దడి లేకుండా చూసి, పురుగులు లేదా తెగుళ్ల కోసం పూత/కంకిని తనిఖీ చేయండి.',
    hi: 'फूल आने की अवस्था में नमी की कमी न होने दें और कीट या रोग के लिए फूलों/बालियों की जांच करें।',
  },
  grain_filling: {
    en: 'Maintain steady moisture for grain/pod filling and plan drainage before maturity.',
    te: 'గింజ నిండే దశలో సరైన తేమను కొనసాగించి, కోతకు ముందు నీటిని తీసేందుకు సిద్ధం చేయండి.',
    hi: 'दाने भरने के लिए स्थिर नमी बनाए रखें और पकने से पहले जल निकासी की योजना बनाएं।',
  },
  maturity: {
    en: 'Stop irrigation, check grain moisture, and schedule harvesting during dry weather.',
    te: 'నీరు పెట్టడం ఆపి, గింజ తేమను పరిశీలించి పొడి వాతావరణంలో కోత పూర్తి చేయండి.',
    hi: 'सिंचाई बंद करें, दाने की नमी जांचें और शुष्क मौसम में कटाई करें।',
  },
};

const RISK_LEVEL_TRANSLATIONS: Record<string, Record<SupportedAlertLanguage, string>> = {
  High: { en: 'High', te: 'అధికం', hi: 'उच्च' },
  Moderate: { en: 'Moderate', te: 'మధ్యస్థం', hi: 'मध्यम' },
  Low: { en: 'Low', te: 'తక్కువ', hi: 'कम' },
};

const PEST_NAME_TRANSLATIONS: Record<string, Record<SupportedAlertLanguage, string>> = {
  rice_yellow_stem_borer: {
    en: 'Yellow Stem Borer (Scirpophaga incertulas)',
    te: 'పసుపు కాండం తొలుచు పురుగు (Scirpophaga incertulas)',
    hi: 'पीला तना छेदक (Scirpophaga incertulas)',
  },
  rice_brown_planthopper: {
    en: 'Brown Planthopper (Nilaparvata lugens)',
    te: 'సుడిదోమ / గోధుమ దోమ (Nilaparvata lugens)',
    hi: 'भूरा माहू / फुदका (Nilaparvata lugens)',
  },
  fall_armyworm: {
    en: 'Fall Armyworm (Spodoptera frugiperda)',
    te: 'కత్తెర పురుగు / ఫాల్ ఆర్మీవార్మ్ (Spodoptera frugiperda)',
    hi: 'फॉल आर्मीवर्म (Spodoptera frugiperda)',
  },
};

const SOURCE_TRANSLATIONS: Record<string, Record<SupportedAlertLanguage, string>> = {
  'DEMO Weather Placeholder': {
    en: 'DEMO Weather Placeholder',
    te: 'డెమో వాతావరణ డేటా',
    hi: 'डेमो मौसम डेटा',
  },
  'OpenWeatherMap Forecast': {
    en: 'OpenWeatherMap Forecast',
    te: 'ఓపెన్‌వెదర్‌మ్యాప్ వాతావరణ అంచనా',
    hi: 'ओपनवेदरमैप मौसम पूर्वानुमान',
  },
  'OpenWeatherMap Current Weather': {
    en: 'OpenWeatherMap Current Weather',
    te: 'ఓపెన్‌వెదర్‌మ్యాప్ ప్రస్తుత వాతావరణం',
    hi: 'ओपनवेदरमैप वर्तमान मौसम',
  },
  'Kisan Alert Degree-Day Pest Engine (5-day forecast)': {
    en: 'Kisan Alert Degree-Day Pest Engine (5-day forecast)',
    te: 'కిసాన్ అలర్ట్ డిగ్రీ-డే పురుగు అంచనా వ్యవస్థ (5 రోజులు)',
    hi: 'किसान अलर्ट डिग्री-डे कीट पूर्वानुमान इंजन (5 दिन)',
  },
  'Kisan Alert Agronomic Rules': {
    en: 'Kisan Alert Agronomic Rules',
    te: 'కిసాన్ అలర్ట్ వ్యవసాయ నియమాలు',
    hi: 'किसान अलर्ट कृषि नियम',
  },
  'Kisan Alert ETc Irrigation Engine': {
    en: 'Kisan Alert ETc Irrigation Engine',
    te: 'కిసాన్ అలర్ట్ ETc నీటిపారుదల ఇంజిన్',
    hi: 'किसान अलर्ट ETc सिंचाई इंजन',
  },
  'Kisan Alert Crop Stage Calendar': {
    en: 'Kisan Alert Crop Stage Calendar',
    te: 'కిసాన్ అలర్ట్ పంట దశ క్యాలెండర్',
    hi: 'किसान अलर्ट फसल चरण कैलेंडर',
  },
};

export const normalizeAlertLang = (lang?: string): SupportedAlertLanguage => {
  if (lang === 'te' || lang === 'hi') return lang;
  return 'en';
};

export const translateCropName = (
  cropIdOrName: string | undefined,
  lang: SupportedAlertLanguage
): string => {
  const raw = (cropIdOrName || 'rice').trim();
  const key = raw.toLowerCase();
  if (key === 'all crops' || key === 'all') return CROP_TRANSLATIONS.all[lang];
  if (CROP_TRANSLATIONS[key]) return CROP_TRANSLATIONS[key][lang];
  if (key.includes('rice') || key.includes('paddy')) return CROP_TRANSLATIONS.rice[lang];
  if (key.includes('cotton')) return CROP_TRANSLATIONS.cotton[lang];
  if (key.includes('maize') || key.includes('corn')) return CROP_TRANSLATIONS.maize[lang];
  if (key.includes('wheat')) return CROP_TRANSLATIONS.wheat[lang];
  if (key.includes('groundnut') || key.includes('peanut')) return CROP_TRANSLATIONS.groundnut[lang];
  if (key.includes('sugarcane')) return CROP_TRANSLATIONS.sugarcane[lang];
  if (key.includes('chili') || key.includes('chilli')) return CROP_TRANSLATIONS.chili[lang];
  if (key.includes('tomato')) return CROP_TRANSLATIONS.tomato[lang];
  return raw;
};

export const translateStageName = (
  stageId: string | undefined,
  fallbackName: string | undefined,
  lang: SupportedAlertLanguage
): string => {
  const key = (stageId || '').trim().toLowerCase();
  if (STAGE_NAME_TRANSLATIONS[key]) return STAGE_NAME_TRANSLATIONS[key][lang];
  return fallbackName || stageId || STAGE_NAME_TRANSLATIONS.vegetative[lang];
};

export const translateLocationLabel = (
  locationLabel: string | undefined,
  lang: SupportedAlertLanguage
): string => {
  const raw = (locationLabel || '').trim();
  if (!raw || raw.toLowerCase() === 'location not set') {
    return lang === 'te'
      ? 'ప్రాంతం నమోదు చేయబడలేదు'
      : lang === 'hi'
        ? 'स्थान सेट नहीं है'
        : 'Location not set';
  }
  return raw;
};

export const translateSourceLabel = (
  source: string | undefined,
  lang: SupportedAlertLanguage
): string => {
  const raw = (source || '').trim();
  if (SOURCE_TRANSLATIONS[raw]) return SOURCE_TRANSLATIONS[raw][lang];
  return raw;
};

const translateRecommendedTime = (
  rawTime: string | undefined,
  lang: SupportedAlertLanguage
): string => {
  const val = (rawTime || 'Early morning (06:00–09:00)').trim();
  if (lang === 'en') return val;
  const lower = val.toLowerCase();
  if (lower.includes('morning') || lower.includes('evening')) {
    return lang === 'te'
      ? 'ఉదయం లేదా సాయంత్రం చల్లని వేళల్లో'
      : 'सुबह जल्दी या शाम के समय';
  }
  return val;
};

export const renderLocalizedAlertTemplate = (
  templateKey: AlertTemplateKey,
  params: AlertTemplateParams,
  lang: SupportedAlertLanguage,
  sourceFallback = 'Kisan Alert'
): LocalizedAlertContent => {
  const cropLabel = translateCropName(params.cropId || params.cropName, lang);
  const stageId = (params.stageId || 'vegetative').toLowerCase();
  const stageLabel = translateStageName(stageId, params.stageName, lang);
  const locationLabel = translateLocationLabel(params.locationLabel, lang);

  switch (templateKey) {
    case 'weather_demo':
      return {
        title:
          lang === 'te'
            ? '[DEMO] ప్రత్యక్ష వాతావరణ సమాచారం అందుబాటులో లేదు'
            : lang === 'hi'
              ? '[DEMO] लाइव मौसम डेटा उपलब्ध नहीं है'
              : '[DEMO] Live Weather Feed Unavailable',
        message:
          lang === 'te'
            ? 'ప్రస్తుత వాతావరణ సమాచారం డెమో డేటా మాత్రమే. ప్రత్యక్ష OpenWeather సమాచారం వచ్చే వరకు వాతావరణ మరియు పురుగు అంచనా హెచ్చరికలు నిలిపివేయబడ్డాయి.'
            : lang === 'hi'
              ? 'वर्तमान मौसम डेटा केवल डेमो है। लाइव OpenWeather डेटा उपलब्ध होने तक मौसम और कीट पूर्वानुमान अलर्ट रोके गए हैं।'
              : 'Current weather payload is DEMO data. Verified weather and forecast pest alerts are suppressed until live OpenWeather data is available.',
        recommendedAction:
          lang === 'te'
            ? 'పిచికారీ లేదా నీరు పెట్టే ముందు పొలంలో పరిస్థితిని నేరుగా పరిశీలించండి.'
            : lang === 'hi'
              ? 'छिड़काव या सिंचाई से पहले खेत की स्थिति स्वयं जांचें।'
              : 'Verify field conditions locally before spraying or irrigating.',
        affectedCrop: CROP_TRANSLATIONS.all[lang],
        affectedLocation: locationLabel,
        source: translateSourceLabel('DEMO Weather Placeholder', lang),
      };

    case 'weather_rain': {
      const chance = params.rainChance ?? 70;
      const date = params.rainDate || '';
      return {
        title:
          lang === 'te'
            ? `భారీ వర్ష సూచన (${chance}% అవకాశం)`
            : lang === 'hi'
              ? `भारी वर्षा चेतावनी (${chance}% संभावना)`
              : `Heavy Rainfall Watch (${chance}% chance)`,
        message:
          lang === 'te'
            ? `${locationLabel} ప్రాంతంలో ${date} నాడు ${chance}% వర్షం పడే అవకాశం ఉందని వాతావరణ అంచనా సూచిస్తోంది.`
            : lang === 'hi'
              ? `${locationLabel} क्षेत्र में ${date} को ${chance}% वर्षा की संभावना है।`
              : `Forecast for ${locationLabel} indicates ${params.rainDesc || 'rain'} on ${date} (${chance}% rain probability).`,
        recommendedAction:
          lang === 'te'
            ? 'పంట పొలంలో నీటి కాలువలు శుభ్రం చేసి, పిచికారీ మరియు ఎరువుల వేయడం వాయిదా వేయండి.'
            : lang === 'hi'
              ? 'खेत की जल निकासी नालियां साफ करें और छिड़काव या उर्वरक डालना स्थगित करें।'
              : 'Clear field drainage channels and postpone pesticide or fertilizer spraying.',
        affectedCrop: CROP_TRANSLATIONS.all[lang],
        affectedLocation: locationLabel,
        source: translateSourceLabel('OpenWeatherMap Forecast', lang),
      };
    }

    case 'weather_heat': {
      const tempStr = (params.tempC ?? 38).toFixed(1);
      return {
        title:
          lang === 'te'
            ? `అధిక ఉష్ణోగ్రత హెచ్చరిక (${tempStr}°C)`
            : lang === 'hi'
              ? `उच्च तापमान सलाह (${tempStr}°C)`
              : `High Temperature Advisory (${tempStr}°C)`,
        message:
          lang === 'te'
            ? `${locationLabel} వద్ద ప్రస్తుత ఉష్ణోగ్రత ${tempStr}°C కు చేరింది, దీనివల్ల పంటకు వేడి ఒత్తిడి పెరిగే అవకాశం ఉంది.`
            : lang === 'hi'
              ? `${locationLabel} में वर्तमान तापमान ${tempStr}°C है, जिससे फसल में ताप तनाव बढ़ सकता है।`
              : `Current temperature at ${locationLabel} is ${tempStr}°C, increasing heat stress risk.`,
        recommendedAction:
          lang === 'te'
            ? 'ఆవిరి నష్టం తగ్గించడానికి ఉదయం లేదా సాయంత్రం చల్లని వేళల్లో నీరు పెట్టండి.'
            : lang === 'hi'
              ? 'वाष्पीकरण हानि कम करने के लिए सुबह जल्दी या शाम को सिंचाई करें।'
              : 'Irrigate during early morning or late evening to reduce evaporation loss.',
        affectedCrop: CROP_TRANSLATIONS.all[lang],
        affectedLocation: locationLabel,
        source: translateSourceLabel('OpenWeatherMap Current Weather', lang),
      };
    }

    case 'weather_wind': {
      const windStr = (params.windMs ?? 10).toFixed(1);
      return {
        title:
          lang === 'te'
            ? `బలమైన గాలుల హెచ్చరిక (${windStr} m/s)`
            : lang === 'hi'
              ? `तेज हवा चेतावनी (${windStr} m/s)`
              : `Strong Wind Warning (${windStr} m/s)`,
        message:
          lang === 'te'
            ? `${locationLabel} వద్ద గాలి వేగం ${windStr} m/s గా ఉంది. పిచికారీ మరియు ఎత్తైన పంటలపై ప్రభావం ఉండవచ్చు.`
            : lang === 'hi'
              ? `${locationLabel} में हवा की गति ${windStr} m/s है। छिड़काव और खड़ी फसल प्रभावित हो सकती है।`
              : `Wind speed at ${locationLabel} is ${windStr} m/s. Spraying and tall crops may be affected.`,
        recommendedAction:
          lang === 'te'
            ? 'గాలి వేగం తగ్గే వరకు ఆకులపై పిచికారీ నిలిపివేసి, ఎత్తైన పంటలకు ఆధారం పరిశీలించండి.'
            : lang === 'hi'
              ? 'हवा शांत होने तक छिड़काव रोकें और लंबी फसलों की जांच करें।'
              : 'Pause foliar spraying until wind subsides and check support for tall crops.',
        affectedCrop: CROP_TRANSLATIONS.all[lang],
        affectedLocation: locationLabel,
        source: translateSourceLabel('OpenWeatherMap Current Weather', lang),
      };
    }

    case 'pest_dd': {
      const pestName =
        (params.pestId && PEST_NAME_TRANSLATIONS[params.pestId]?.[lang]) ||
        params.pestName ||
        'Pest';
      const riskLabel =
        (params.riskLevel && RISK_LEVEL_TRANSLATIONS[params.riskLevel]?.[lang]) ||
        params.riskLevel ||
        RISK_LEVEL_TRANSLATIONS.Moderate[lang];
      const dd = params.degreeDays ?? 0;
      const tb = params.baseTempC ?? 10;
      return {
        title:
          lang === 'te'
            ? `పురుగు ప్రమాద సూచన: ${pestName} (${riskLabel})`
            : lang === 'hi'
              ? `कीट जोखिम अनुमान: ${pestName} (${riskLabel})`
              : `Forecast Pest Risk: ${pestName} (${riskLabel})`,
        message:
          lang === 'te'
            ? `5 రోజుల వాతావరణ అంచనా డిగ్రీ-డే (${dd} °D, Tb=${tb}°C) ప్రకారం ${cropLabel} పంటపై ${pestName} పురుగు అనుకూలత ${riskLabel} స్థాయిలో ఉంది. ఇది ముందస్తు అంచనా మాత్రమే, నిర్ధారిత దాడి కాదు.`
            : lang === 'hi'
              ? `5-दिन के मौसम पूर्वानुमान डिग्री-डे (${dd} °D, Tb=${tb}°C) के अनुसार ${cropLabel} पर ${pestName} के लिए ${riskLabel} अनुकूलता है। यह पूर्वानुमान आधारित जोखिम है, पुष्ट संक्रमण नहीं।`
              : `5-day forecast degree-day estimate (${dd} °D, Tb=${tb}°C) indicates ${riskLabel} thermal suitability for ${pestName} on ${cropLabel}. This is a forecast-based risk estimate, not a confirmed infestation.`,
        recommendedAction:
          lang === 'te'
            ? 'పొలాన్ని పరిశీలించి ఫెరోమోన్ ట్రాప్స్ అమర్చండి; పురుగు ఉనికి నిర్ధారణ అయిన తర్వాతే పిచికారీ చేయండి.'
            : lang === 'hi'
              ? 'खेत की निगरानी करें और फेरोमोन ट्रैप लगाएं; पुष्टि के बाद ही छिड़काव करें।'
              : 'Scout the field and install pheromone traps before spraying.',
        affectedCrop: cropLabel,
        affectedLocation: locationLabel,
        source: translateSourceLabel('Kisan Alert Degree-Day Pest Engine (5-day forecast)', lang),
      };
    }

    case 'disease_rice_blast': {
      const humidity = params.humidity ?? 85;
      return {
        title:
          lang === 'te'
            ? 'వరి అగ్గితెగులు (Blast) తేమ హెచ్చరిక'
            : lang === 'hi'
              ? 'धान झोंका रोग (Blast) आर्द्रता चेतावनी'
              : 'Rice Blast Humidity Watch',
        message:
          lang === 'te'
            ? `${cropLabel} పంట ${stageLabel} లో ఉండగా అధిక తేమ (${humidity}%) ఉండటం వల్ల అగ్గితెగులు (Pyricularia oryzae) ప్రమాదం పెరుగుతుంది.`
            : lang === 'hi'
              ? `${cropLabel} की ${stageLabel} के दौरान अधिक आर्द्रता (${humidity}%) से झोंका रोग (Pyricularia oryzae) का जोखिम बढ़ जाता है।`
              : `High humidity (${humidity}%) during ${stageLabel} increases fungal risk in ${cropLabel}.`,
        recommendedAction:
          lang === 'te'
            ? 'ఆకులు మరియు కంకి మెడపై మచ్చలను గమనించి, అధిక నత్రజని ఎరువులను నివారించండి.'
            : lang === 'hi'
              ? 'पत्तियों और बालियों की गर्दन पर धब्बों की जांच करें और अधिक नाइट्रोजन उर्वरक से बचें।'
              : 'Inspect leaves and panicle necks for spindle-shaped lesions and avoid excess nitrogen.',
        affectedCrop: cropLabel,
        affectedLocation: locationLabel,
        source: translateSourceLabel('Kisan Alert Agronomic Rules', lang),
      };
    }

    case 'irrigation': {
      const mm = params.waterNeededMm ?? 10;
      const moisture = params.moisture ?? 40;
      const recTime = translateRecommendedTime(params.recommendedTime, lang);
      return {
        title:
          lang === 'te'
            ? `నీటిపారుదల సూచన (${mm} మి.మీ అవసరం)`
            : lang === 'hi'
              ? `सिंचाई अनुस्मारक (${mm} मिमी आवश्यक)`
              : `Irrigation Reminder (${mm} mm needed)`,
        message:
          lang === 'te'
            ? `${cropLabel} (${stageLabel}) లో నేల తేమ ${moisture}% ఉంది. పంటకు తేమ లోటు రాకుండా త్వరలో ${mm} మి.మీ నీరు అందించండి.`
            : lang === 'hi'
              ? `${cropLabel} (${stageLabel}) में मिट्टी की नमी ${moisture}% है। नमी की कमी से बचने के लिए शीघ्र ${mm} मिमी सिंचाई करें।`
              : `${cropLabel} in ${stageLabel} has ${moisture}% soil moisture. Apply ${mm} mm irrigation soon to prevent moisture stress.`,
        recommendedAction:
          lang === 'te'
            ? `సుమారు ${mm} మి.మీ నీరు పెట్టండి (${recTime}).`
            : lang === 'hi'
              ? `लगभग ${mm} मिमी सिंचाई करें (${recTime})।`
              : `Apply ~${mm} mm irrigation (${recTime}).`,
        affectedCrop: cropLabel,
        affectedLocation: locationLabel,
        source: translateSourceLabel('Kisan Alert ETc Irrigation Engine', lang),
      };
    }

    case 'crop_activity':
    default: {
      const relevance =
        STAGE_RELEVANCE_TRANSLATIONS[stageId]?.[lang] || STAGE_RELEVANCE_TRANSLATIONS.vegetative[lang];
      const action = STAGE_ACTIONS[stageId]?.[lang] || STAGE_ACTIONS.vegetative[lang];
      return {
        title:
          lang === 'te'
            ? `${cropLabel}: ${stageLabel}`
            : lang === 'hi'
              ? `${cropLabel}: ${stageLabel}`
              : `${cropLabel}: ${stageLabel}`,
        message:
          lang === 'te'
            ? `${cropLabel} ప్రస్తుతం ${stageLabel} లో ఉంది. ${relevance}`
            : lang === 'hi'
              ? `${cropLabel} वर्तमान में ${stageLabel} में है। ${relevance}`
              : relevance,
        recommendedAction: action,
        affectedCrop: cropLabel,
        affectedLocation: locationLabel,
        source: translateSourceLabel(sourceFallback || 'Kisan Alert Crop Stage Calendar', lang),
      };
    }
  }
};

export const buildLocalizedVariants = (
  templateKey: AlertTemplateKey,
  params: AlertTemplateParams,
  sourceFallback?: string
): Record<SupportedAlertLanguage, LocalizedAlertContent> => ({
  en: renderLocalizedAlertTemplate(templateKey, params, 'en', sourceFallback),
  te: renderLocalizedAlertTemplate(templateKey, params, 'te', sourceFallback),
  hi: renderLocalizedAlertTemplate(templateKey, params, 'hi', sourceFallback),
});

/**
 * Resolves any alert (including legacy Firestore alerts stored only in English)
 * into the farmer's requested language without mutating alertId, severity, or timestamps.
 */
export const resolveAlertForLanguage = (
  alert: PersonalizedAlert,
  requestedLang?: string
): PersonalizedAlert => {
  const lang = normalizeAlertLang(requestedLang);

  // 1. Prefer pre-built localized bundle if present on the document
  const bundled = (alert as any).localized?.[lang] as LocalizedAlertContent | undefined;
  if (bundled && bundled.title && bundled.message) {
    return {
      ...alert,
      title: bundled.title,
      message: bundled.message,
      description: bundled.message,
      recommendedAction: bundled.recommendedAction || alert.recommendedAction,
      affectedCrop: bundled.affectedCrop || alert.affectedCrop,
      affectedLocation: bundled.affectedLocation || alert.affectedLocation,
      source: bundled.source || alert.source,
      language: lang,
    };
  }

  // 2. Fallback parser for legacy Firestore alerts using alertId + stored dynamic numbers
  const id = alert.alertId || alert.id || '';
  const text = `${alert.title || ''} ${alert.message || ''} ${alert.description || ''}`;
  let rendered: LocalizedAlertContent | null = null;

  if (id.startsWith('disease-rice-blast-')) {
    const humMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
    const stageMatch = id.match(/^disease-rice-blast-[^-]+-(sowing|vegetative|flowering|grain_filling|maturity)-/);
    rendered = renderLocalizedAlertTemplate(
      'disease_rice_blast',
      {
        cropId: 'rice',
        stageId: stageMatch?.[1] || 'flowering',
        humidity: humMatch ? Number(humMatch[1]) : 85,
        locationLabel: alert.affectedLocation,
      },
      lang,
      alert.source
    );
  } else if (id.startsWith('irrigation-')) {
    const mmMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:mm|మి\.మీ|मिमी)/i);
    const moistMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
    const parts = id.split('-');
    const stageId = ['sowing', 'vegetative', 'flowering', 'grain_filling', 'maturity'].find((s) =>
      id.includes(`-${s}-`)
    );
    rendered = renderLocalizedAlertTemplate(
      'irrigation',
      {
        cropId: parts[2] || alert.affectedCrop || 'rice',
        stageId: stageId || 'flowering',
        waterNeededMm: mmMatch ? Number(mmMatch[1]) : 10,
        moisture: moistMatch ? Number(moistMatch[1]) : 40,
        locationLabel: alert.affectedLocation,
      },
      lang,
      alert.source
    );
  } else if (id.startsWith('activity-')) {
    const parts = id.split('-');
    const stageId = ['sowing', 'vegetative', 'flowering', 'grain_filling', 'maturity'].find((s) =>
      id.endsWith(`-${s}`)
    );
    rendered = renderLocalizedAlertTemplate(
      'crop_activity',
      {
        cropId: parts[2] || alert.affectedCrop || 'rice',
        stageId: stageId || 'flowering',
        locationLabel: alert.affectedLocation,
      },
      lang,
      alert.source
    );
  } else if (id.startsWith('weather-rain-')) {
    const chanceMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
    const dateMatch = text.match(/(\d{4}-\d{2}-\d{2})/);
    rendered = renderLocalizedAlertTemplate(
      'weather_rain',
      {
        rainChance: chanceMatch ? Number(chanceMatch[1]) : 70,
        rainDate: dateMatch?.[1] || '',
        locationLabel: alert.affectedLocation,
      },
      lang,
      alert.source
    );
  } else if (id.startsWith('weather-heat-')) {
    const tempMatch = text.match(/(\d+(?:\.\d+)?)\s*°C/);
    rendered = renderLocalizedAlertTemplate(
      'weather_heat',
      {
        tempC: tempMatch ? Number(tempMatch[1]) : 38,
        locationLabel: alert.affectedLocation,
      },
      lang,
      alert.source
    );
  } else if (id.startsWith('weather-wind-')) {
    const windMatch = text.match(/(\d+(?:\.\d+)?)\s*m\/s/);
    rendered = renderLocalizedAlertTemplate(
      'weather_wind',
      {
        windMs: windMatch ? Number(windMatch[1]) : 10,
        locationLabel: alert.affectedLocation,
      },
      lang,
      alert.source
    );
  } else if (id.startsWith('weather-demo-notice-')) {
    rendered = renderLocalizedAlertTemplate(
      'weather_demo',
      { locationLabel: alert.affectedLocation },
      lang,
      alert.source
    );
  } else if (id.startsWith('pest-dd-')) {
    const ddMatch = text.match(/(\d+(?:\.\d+)?)\s*°D/);
    const tbMatch = text.match(/Tb=(\d+(?:\.\d+)?)\s*°C/);
    const pestId = Object.keys(PEST_NAME_TRANSLATIONS).find((p) => id.includes(`-${p}-`));
    const riskLevel = text.includes('High') || text.includes('అధికం') || text.includes('उच्च') ? 'High' : 'Moderate';
    rendered = renderLocalizedAlertTemplate(
      'pest_dd',
      {
        pestId,
        riskLevel,
        degreeDays: ddMatch ? Number(ddMatch[1]) : 0,
        baseTempC: tbMatch ? Number(tbMatch[1]) : 10,
        cropName: alert.affectedCrop,
        locationLabel: alert.affectedLocation,
      },
      lang,
      alert.source
    );
  }

  if (!rendered) {
    return { ...alert, language: lang };
  }

  return {
    ...alert,
    title: rendered.title,
    message: rendered.message,
    description: rendered.message,
    recommendedAction: rendered.recommendedAction,
    affectedCrop: rendered.affectedCrop,
    affectedLocation: rendered.affectedLocation,
    source: rendered.source,
    language: lang,
  };
};

export const CATEGORY_LABELS_MAP: Record<
  SupportedAlertLanguage,
  Record<AlertCategory, string>
> = {
  en: {
    weather: 'Weather & Rainfall',
    disease_pest: 'Disease & Pest Risk',
    irrigation: 'Irrigation Reminders',
    soil_water: 'Soil & Water',
    market: 'Market Updates',
    crop_activity: 'Crop Activity',
  },
  te: {
    weather: 'వాతావరణం మరియు వర్షపాతం',
    disease_pest: 'తెగుళ్లు మరియు పురుగుల ప్రమాదం',
    irrigation: 'నీటిపారుదల సూచనలు',
    soil_water: 'నేల మరియు నీరు',
    market: 'మార్కెట్ సమాచారం',
    crop_activity: 'పంట కార్యకలాపాలు',
  },
  hi: {
    weather: 'मौसम और वर्षा',
    disease_pest: 'रोग और कीट जोखिम',
    irrigation: 'सिंचाई अनुस्मारक',
    soil_water: 'मिट्टी और पानी',
    market: 'बाज़ार अपडेट',
    crop_activity: 'फसल गतिविधियां',
  },
};

export const SEVERITY_LABELS_MAP: Record<
  SupportedAlertLanguage,
  Record<AlertSeverity, string>
> = {
  en: { critical: 'Critical', warning: 'Warning', info: 'Info' },
  te: { critical: 'తీవ్రమైనది', warning: 'హెచ్చరిక', info: 'సమాచారం' },
  hi: { critical: 'गंभीर', warning: 'चेतावनी', info: 'जानकारी' },
};
