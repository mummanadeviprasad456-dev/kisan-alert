import type { AlertCategory, AlertItem, AlertSeverity } from '../components/alerts/AlertsPanel';

export type SupportedAlertLang = 'en' | 'te' | 'hi';

export const normalizeUiAlertLang = (lang?: string): SupportedAlertLang => {
  if (lang === 'te' || lang === 'hi') return lang;
  return 'en';
};

export const ALERT_CATEGORY_LABELS: Record<SupportedAlertLang, Record<AlertCategory, string>> = {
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

export const ALERT_SEVERITY_LABELS: Record<SupportedAlertLang, Record<AlertSeverity, string>> = {
  en: { critical: 'Critical', warning: 'Warning', info: 'Info' },
  te: { critical: 'తీవ్రమైనది', warning: 'హెచ్చరిక', info: 'సమాచారం' },
  hi: { critical: 'गंभीर', warning: 'चेतावनी', info: 'जानकारी' },
};

const CROP_LABELS: Record<string, Record<SupportedAlertLang, string>> = {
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

const STAGE_LABELS: Record<string, Record<SupportedAlertLang, string>> = {
  sowing: { en: 'Sowing & Germination', te: 'విత్తడం మరియు మొలకెత్తే దశ', hi: 'बुवाई और अंकुरण अवस्था' },
  vegetative: { en: 'Vegetative Growth', te: 'పెరుగుదల దశ', hi: 'वानस्पतिक वृद्धि अवस्था' },
  flowering: { en: 'Flowering & Panicle Initiation', te: 'పూత మరియు కంకి దశ', hi: 'फूल आने की अवस्था' },
  grain_filling: { en: 'Grain Filling Stage', te: 'గింజ నిండే దశ', hi: 'दाने भरने की अवस्था' },
  maturity: { en: 'Maturity & Ripening', te: 'పక్వత మరియు కోత దశ', hi: 'पकने और कटाई की अवस्था' },
};

export const translateUiCrop = (crop: string, lang: SupportedAlertLang): string => {
  const key = (crop || 'rice').trim().toLowerCase();
  if (key === 'all crops' || key === 'all') return CROP_LABELS.all[lang];
  if (CROP_LABELS[key]) return CROP_LABELS[key][lang];
  if (key.includes('rice') || key.includes('paddy')) return CROP_LABELS.rice[lang];
  if (key.includes('cotton')) return CROP_LABELS.cotton[lang];
  if (key.includes('maize') || key.includes('corn')) return CROP_LABELS.maize[lang];
  if (key.includes('wheat')) return CROP_LABELS.wheat[lang];
  if (key.includes('groundnut')) return CROP_LABELS.groundnut[lang];
  return crop;
};

export const translateUiStage = (stage: string, lang: SupportedAlertLang): string => {
  const key = (stage || '').trim().toLowerCase();
  if (STAGE_LABELS[key]) return STAGE_LABELS[key][lang];
  if (key.includes('flower')) return STAGE_LABELS.flowering[lang];
  if (key.includes('sow') || key.includes('nursery')) return STAGE_LABELS.sowing[lang];
  if (key.includes('vegetative') || key.includes('tiller')) return STAGE_LABELS.vegetative[lang];
  if (key.includes('grain') || key.includes('milk') || key.includes('dough')) return STAGE_LABELS.grain_filling[lang];
  if (key.includes('matur') || key.includes('ripen')) return STAGE_LABELS.maturity[lang];
  return stage;
};

export const ALERT_UI_STRINGS: Record<
  SupportedAlertLang,
  {
    heading: string;
    unread: string;
    personalizedFor: string;
    locationLabel: string;
    locationNotSet: string;
    enablePush: string;
    disablePush: string;
    pushEnabled: string;
    refresh: string;
    markAllRead: string;
    markAsRead: string;
    receiveSms: string;
    saveSms: string;
    saving: string;
    activeAlerts: string;
    history30d: string;
    allCategories: string;
    allSeverities: string;
    evaluating: string;
    noActiveTitle: string;
    noArchivedTitle: string;
    noActiveDesc: string;
    noArchivedDesc: string;
    recommendedAction: string;
    sourceLabel: string;
    createdLabel: string;
    expiresLabel: string;
    pushPrefix: string;
    smsPrefix: string;
    pushFcmRegistered: string;
    pushGrantedOnly: string;
    pushDenied: string;
    pushNotEnabled: string;
  }
> = {
  en: {
    heading: 'Alerts & Notifications',
    unread: 'Unread',
    personalizedFor: 'Personalized for',
    locationLabel: 'Location',
    locationNotSet: 'Location not set',
    enablePush: 'Enable Push',
    disablePush: 'Disable Push',
    pushEnabled: 'Push Enabled',
    refresh: 'Refresh',
    markAllRead: 'Mark All as Read',
    markAsRead: 'Mark as Read',
    receiveSms: 'Receive SMS alerts (Critical & Warning)',
    saveSms: 'Save SMS Settings',
    saving: 'Saving…',
    activeAlerts: 'Active Alerts',
    history30d: '30-Day History',
    allCategories: 'All Categories',
    allSeverities: 'All Severities',
    evaluating: 'Evaluating personalized alerts…',
    noActiveTitle: 'No Active Alerts',
    noArchivedTitle: 'No Archived Alerts',
    noActiveDesc: 'No verified weather warnings or rule-based alerts match your current filters.',
    noArchivedDesc: 'Expired or archived alerts will appear here.',
    recommendedAction: 'Recommended Action',
    sourceLabel: 'Source',
    createdLabel: 'Created',
    expiresLabel: 'Expires',
    pushPrefix: 'Push',
    smsPrefix: 'SMS (Twilio)',
    pushFcmRegistered: 'FCM token registered (Service Worker /sw.js)',
    pushGrantedOnly: 'Browser permission granted only (remote FCM not configured)',
    pushDenied: 'Blocked by browser',
    pushNotEnabled: 'Not enabled (click Enable Push)',
  },
  te: {
    heading: 'హెచ్చరికలు మరియు సూచనలు',
    unread: 'చదవనివి',
    personalizedFor: 'వ్యక్తిగత సూచనలు:',
    locationLabel: 'ప్రాంతం',
    locationNotSet: 'ప్రాంతం నమోదు చేయబడలేదు',
    enablePush: 'పుష్ నోటిఫికేషన్లు ఆన్ చేయండి',
    disablePush: 'పుష్ ఆఫ్ చేయండి',
    pushEnabled: 'పుష్ ఆన్‌లో ఉంది',
    refresh: 'రిఫ్రెష్',
    markAllRead: 'అన్నీ చదివినట్లు గుర్తించండి',
    markAsRead: 'చదివినట్లు గుర్తించండి',
    receiveSms: 'SMS హెచ్చరికలు పొందండి (తీవ్రమైనవి & హెచ్చరికలు)',
    saveSms: 'SMS సెట్టింగ్‌లు సేవ్ చేయండి',
    saving: 'సేవ్ అవుతోంది…',
    activeAlerts: 'ప్రస్తుత హెచ్చరికలు',
    history30d: '30-రోజుల చరిత్ర',
    allCategories: 'అన్ని విభాగాలు',
    allSeverities: 'అన్ని తీవ్రతలు',
    evaluating: 'వ్యక్తిగత హెచ్చరికలను పరిశీలిస్తోంది…',
    noActiveTitle: 'ప్రస్తుత హెచ్చరికలు లేవు',
    noArchivedTitle: 'పాత హెచ్చరికలు లేవు',
    noActiveDesc: 'మీ ప్రస్తుత ఫిల్టర్లకు సరిపోయే వాతావరణ లేదా పంట హెచ్చరికలు లేవు.',
    noArchivedDesc: 'గడువు ముగిసిన లేదా ఆర్కైవ్ చేసిన హెచ్చరికలు ఇక్కడ కనిపిస్తాయి.',
    recommendedAction: 'సూచించిన చర్య',
    sourceLabel: 'మూలం',
    createdLabel: 'సృష్టించిన సమయం',
    expiresLabel: 'గడువు',
    pushPrefix: 'పుష్',
    smsPrefix: 'SMS (Twilio)',
    pushFcmRegistered: 'FCM టోకెన్ నమోదు చేయబడింది (Service Worker /sw.js)',
    pushGrantedOnly: 'బ్రౌజర్ అనుమతి మాత్రమే ఉంది (రిమోట్ FCM కాన్ఫిగర్ చేయలేదు)',
    pushDenied: 'బ్రౌజర్ ద్వారా నిరోధించబడింది',
    pushNotEnabled: 'ఆన్ చేయలేదు (పుష్ ఆన్ చేయండి నొక్కండి)',
  },
  hi: {
    heading: 'अलर्ट और सूचनाएं',
    unread: 'अपठित',
    personalizedFor: 'व्यक्तिगत सुझाव:',
    locationLabel: 'स्थान',
    locationNotSet: 'स्थान सेट नहीं है',
    enablePush: 'पुश चालू करें',
    disablePush: 'पुश बंद करें',
    pushEnabled: 'पुश चालू है',
    refresh: 'रीफ्रेश',
    markAllRead: 'सभी को पढ़ा हुआ चिह्नित करें',
    markAsRead: 'पढ़ा हुआ चिह्नित करें',
    receiveSms: 'SMS अलर्ट प्राप्त करें (गंभीर और चेतावनी)',
    saveSms: 'SMS सेटिंग्स सहेजें',
    saving: 'सहेजा जा रहा है…',
    activeAlerts: 'सक्रिय अलर्ट',
    history30d: '30-दिन का इतिहास',
    allCategories: 'सभी श्रेणियां',
    allSeverities: 'सभी गंभीरता स्तर',
    evaluating: 'व्यक्तिगत अलर्ट की जांच हो रही है…',
    noActiveTitle: 'कोई सक्रिय अलर्ट नहीं',
    noArchivedTitle: 'कोई पुराना अलर्ट नहीं',
    noActiveDesc: 'आपके वर्तमान फ़िल्टर से मेल खाने वाली कोई मौसम या फसल चेतावनी नहीं है।',
    noArchivedDesc: 'समाप्त या संग्रहीत अलर्ट यहां दिखाई देंगे।',
    recommendedAction: 'सुझाया गया कदम',
    sourceLabel: 'स्रोत',
    createdLabel: 'बनाया गया',
    expiresLabel: 'समाप्ति',
    pushPrefix: 'पुश',
    smsPrefix: 'SMS (Twilio)',
    pushFcmRegistered: 'FCM टोकन पंजीकृत (Service Worker /sw.js)',
    pushGrantedOnly: 'केवल ब्राउज़र अनुमति दी गई (रिमोट FCM कॉन्फ़िगर नहीं)',
    pushDenied: 'ब्राउज़र द्वारा अवरुद्ध',
    pushNotEnabled: 'सक्षम नहीं है (पुश चालू करें पर क्लिक करें)',
  },
};

export const formatAlertTimestamp = (iso: string, lang: SupportedAlertLang): string => {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const locale = lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
  try {
    return new Date(ts).toLocaleString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(ts).toLocaleString();
  }
};

export const localizeAlertItemForDisplay = (
  alert: AlertItem,
  lang: SupportedAlertLang
): AlertItem => {
  const bundled = alert.localized?.[lang];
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
  return {
    ...alert,
    affectedCrop: translateUiCrop(alert.affectedCrop, lang),
    affectedLocation:
      !alert.affectedLocation || alert.affectedLocation.toLowerCase() === 'location not set'
        ? ALERT_UI_STRINGS[lang].locationNotSet
        : alert.affectedLocation,
    language: lang,
  };
};
