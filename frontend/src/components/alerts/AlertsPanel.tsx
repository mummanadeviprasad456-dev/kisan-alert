import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell, Check, CheckCheck, Clock, Filter, Info, MapPin, RefreshCw, Sprout, AlertTriangle, Archive,
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  collectFcmDiagnostics,
  disableFcmPush,
  enableFcmPush,
  subscribeForegroundFcm,
  type FcmDiagnostics,
} from '../../services/fcmService';
import {
  ALERT_CATEGORY_LABELS,
  ALERT_SEVERITY_LABELS,
  ALERT_UI_STRINGS,
  formatAlertTimestamp,
  localizeAlertItemForDisplay,
  normalizeUiAlertLang,
  translateUiCrop,
  translateUiStage,
  type SupportedAlertLang,
} from '../../locales/alertTranslations';

const API_URL = import.meta.env.VITE_API_URL || '/api';

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertCategory =
  | 'weather'
  | 'disease_pest'
  | 'irrigation'
  | 'soil_water'
  | 'market'
  | 'crop_activity';

export interface AlertItem {
  id: string;
  alertId?: string;
  userId?: string;
  title: string;
  message?: string;
  description: string;
  recommendedAction?: string;
  language?: string;
  severity: AlertSeverity;
  category: AlertCategory;
  affectedCrop: string;
  affectedLocation: string;
  source: string;
  sourceType: 'verified_external' | 'rule_based' | 'demo';
  isDemo: boolean;
  createdAt: string;
  expiresAt: string;
  read: boolean;
  readStatus?: 'unread' | 'read';
  archived: boolean;
  deliveryStatus?: {
    inApp?: string;
    push?: string;
    sms?: string;
  };
  localized?: Record<
    SupportedAlertLang,
    {
      title: string;
      message: string;
      recommendedAction: string;
      affectedCrop: string;
      affectedLocation: string;
      source: string;
    }
  >;
}

const isValidE164Client = (phone: string): boolean => /^\+[1-9]\d{7,14}$/.test(phone.trim());

export const getSmsFooterStatusText = (params: {
  smsConfigured: boolean;
  isSignedIn: boolean;
  smsOptIn: boolean;
  alerts: AlertItem[];
  lang?: SupportedAlertLang;
}): string => {
  const { smsConfigured, isSignedIn, smsOptIn, alerts } = params;
  const lang = normalizeUiAlertLang(params.lang);

  if (!smsConfigured) {
    return lang === 'te'
      ? 'అందుబాటులో లేదు (Twilio సెట్టింగ్‌లు లేవు)'
      : lang === 'hi'
        ? 'उपलब्ध नहीं (Twilio क्रेडेंशियल सेट नहीं हैं)'
        : 'Unavailable (Twilio credentials not set)';
  }
  if (!isSignedIn) {
    return lang === 'te'
      ? 'SMS పొందడానికి సైన్ ఇన్ చేసి అనుమతి ఇవ్వండి'
      : lang === 'hi'
        ? 'SMS प्राप्त करने के लिए साइन इन करें और सहमति दें'
        : 'Sign in and opt in to receive SMS';
  }
  if (!smsOptIn) {
    return lang === 'te'
      ? 'సర్వర్‌లో సిద్ధంగా ఉంది (అనుమతి ఆఫ్‌లో ఉంది)'
      : lang === 'hi'
        ? 'सर्वर पर कॉन्फ़िगर है (सहमति बंद है)'
        : 'Configured on server (opt-in disabled)';
  }

  const eligible = alerts.filter((a) => a.severity === 'critical' || a.severity === 'warning');
  if (eligible.length === 0) {
    return lang === 'te'
      ? 'సిద్ధంగా ఉంది & అనుమతి ఇచ్చారు (ఇంకా Warning/Critical హెచ్చరికలు లేవు)'
      : lang === 'hi'
        ? 'कॉन्फ़िगर और सहमत (अभी कोई Warning/Critical अलर्ट नहीं)'
        : 'Configured & opted in (no Warning/Critical alerts yet)';
  }

  const statuses = eligible.map((a) => a.deliveryStatus?.sms).filter(Boolean) as string[];
  const sentCount = statuses.filter((s) => s === 'sent').length;
  const failedCount = statuses.filter((s) => s === 'failed').length;
  const unavailableCount = statuses.filter((s) => s === 'unavailable').length;
  const pendingCount = statuses.filter((s) => s === 'pending').length;

  if (sentCount > 0 && failedCount > 0) {
    return lang === 'te'
      ? `${sentCount} హెచ్చరికలకు SMS పంపబడింది, ${failedCount} విఫలమైంది`
      : lang === 'hi'
        ? `${sentCount} अलर्ट के लिए SMS भेजा गया, ${failedCount} विफल`
        : `SMS sent (${sentCount}), failed (${failedCount}) for eligible alerts`;
  }
  if (sentCount > 0) {
    return lang === 'te'
      ? `${sentCount} అర్హత గల హెచ్చరిక(ల)కు SMS పంపబడింది`
      : lang === 'hi'
        ? `${sentCount} योग्य अलर्ट के लिए SMS भेजा गया`
        : `SMS sent for ${sentCount} eligible alert(s)`;
  }
  if (failedCount > 0) {
    return lang === 'te'
      ? `${failedCount} అర్హత గల హెచ్చరిక(ల)కు SMS పంపడం విఫలమైంది`
      : lang === 'hi'
        ? `${failedCount} योग्य अलर्ट के लिए SMS डिलीवरी विफल`
        : `SMS delivery failed for ${failedCount} eligible alert(s)`;
  }
  if (unavailableCount > 0 && pendingCount === 0) {
    return lang === 'te'
      ? 'అర్హత గల హెచ్చరిక(ల)కు SMS అందుబాటులో లేదు'
      : lang === 'hi'
        ? 'योग्य अलर्ट के लिए SMS उपलब्ध नहीं है'
        : 'SMS unavailable for eligible alert(s)';
  }
  if (pendingCount > 0) {
    return lang === 'te'
      ? `ఇప్పటికే ఉన్న ${pendingCount} అర్హత గల హెచ్చరిక(ల)కు పెండింగ్ / ప్రయత్నించలేదు`
      : lang === 'hi'
        ? `मौजूदा ${pendingCount} योग्य अलर्ट के लिए लंबित / प्रयास नहीं किया गया`
        : `Pending / not attempted for ${pendingCount} existing eligible alert(s)`;
  }
  return lang === 'te'
    ? 'సిద్ధంగా ఉంది & అనుమతి ఇచ్చారు (ఇంకా Warning/Critical హెచ్చరికలు లేవు)'
    : lang === 'hi'
      ? 'कॉन्फ़िगर और सहमत (अभी कोई Warning/Critical अलर्ट नहीं)'
      : 'Configured & opted in (no Warning/Critical alerts yet)';
};

interface AlertsPanelProps {
  lat: number | null;
  lon: number | null;
  locationName?: string;
  crop: string;
  sowingDate?: string;
  growthStage: string;
  acreage: number;
  soil: {
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    pH: number;
    moisture: number;
  };
  weather?: unknown;
}

const SEVERITY_STYLES: Record<AlertSeverity, string> = {
  critical: 'bg-red-50 text-red-800 border-red-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  info: 'bg-[#F7F8F6] text-[#252B27] border-[#E5E9E5]',
};

const SEVERITY_BADGES: Record<AlertSeverity, string> = {
  critical: 'bg-red-100 text-red-800 border-red-200',
  warning: 'bg-amber-100 text-amber-800 border-amber-200',
  info: 'bg-white text-[#245C45] border-[#245C45]/20',
};

const isExpired = (expiresAt: string, nowMs: number): boolean => {
  const ts = Date.parse(expiresAt);
  return Number.isFinite(ts) && ts <= nowMs;
};

const THIRTY_DAYS_MS = 30 * 24 * 3600 * 1000;

const isWithin30Days = (createdAt: string, nowMs: number): boolean => {
  const ts = Date.parse(createdAt);
  return !Number.isFinite(ts) || nowMs - ts <= THIRTY_DAYS_MS;
};

const AlertsPanel: React.FC<AlertsPanelProps> = ({
  lat,
  lon,
  locationName,
  crop,
  sowingDate,
  growthStage,
  acreage,
  soil,
  weather,
}) => {
  const { user, profile } = useAuth();
  const { language, setLanguage } = useLanguage();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [smsConfigured, setSmsConfigured] = useState<boolean>(false);
  const [smsPhone, setSmsPhone] = useState<string>('');
  const [smsOptIn, setSmsOptIn] = useState<boolean>(false);
  const [profileLoaded, setProfileLoaded] = useState<boolean>(false);
  const [savingSmsPrefs, setSavingSmsPrefs] = useState<boolean>(false);
  const smsPrefsRef = useRef<{ smsOptIn: boolean; smsPhone: string }>({ smsOptIn: false, smsPhone: '' });
  smsPrefsRef.current = { smsOptIn, smsPhone };
  const [fcmRegistered, setFcmRegistered] = useState<boolean>(false);
  const [fcmSubscriptionId, setFcmSubscriptionId] = useState<string | null>(null);
  const [fcmDeviceLabel, setFcmDeviceLabel] = useState<string | null>(null);
  const [fcmDiagnostics, setFcmDiagnostics] = useState<FcmDiagnostics | null>(null);
  const [pushBusy, setPushBusy] = useState<boolean>(false);
  const [pushStatus, setPushStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const [viewTab, setViewTab] = useState<'active' | 'history'>('active');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');

  useEffect(() => {
    if (!user) {
      setSmsPhone('');
      setSmsOptIn(false);
      setFcmRegistered(false);
      setFcmSubscriptionId(null);
      setProfileLoaded(true);
      return;
    }
    let cancelled = false;
    setProfileLoaded(false);
    user
      .getIdToken()
      .then(async (token) => {
        const headers = { Authorization: `Bearer ${token}` };
        const [profileRes, subsRes] = await Promise.all([
          axios.get(`${API_URL}/farmer/profile`, { headers }).catch(() => null),
          axios.get(`${API_URL}/farmer/push-subscriptions`, { headers }).catch(() => null),
        ]);
        if (cancelled) return;
        if (profileRes?.data) {
          const loadedPhone = typeof profileRes.data?.phone === 'string' ? profileRes.data.phone : '';
          const loadedOptIn = Boolean(profileRes.data?.smsOptIn);
          setSmsPhone(loadedPhone);
          setSmsOptIn(loadedOptIn);
          smsPrefsRef.current = { smsOptIn: loadedOptIn, smsPhone: loadedPhone };
        }
        if (subsRes?.data) {
          const hasActiveSub = Boolean(subsRes.data?.registered && subsRes.data?.pushOptIn);
          setFcmRegistered(hasActiveSub);
          setFcmSubscriptionId(subsRes.data?.subscriptions?.[0]?.id || null);
          setFcmDeviceLabel(subsRes.data?.subscriptions?.[0]?.deviceLabel || null);
        }
      })
      .catch(() => {
        // ignore if profile hasn't been saved yet
      })
      .finally(() => {
        if (!cancelled) setProfileLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const saveSmsPreferences = async () => {
    if (!user) {
      toast.error('Please sign in to save SMS preferences.');
      return;
    }
    const trimmed = smsPhone.trim();
    if (trimmed && !isValidE164Client(trimmed)) {
      toast.error('Enter phone number in E.164 format (e.g., +919876543210).');
      return;
    }
    if (smsOptIn && !trimmed) {
      toast.error('A valid E.164 phone number is required to enable SMS alerts.');
      return;
    }
    setSavingSmsPrefs(true);
    try {
      const token = await user.getIdToken();
      await axios.put(
        `${API_URL}/farmer/profile`,
        {
          name: profile?.name || user.displayName || 'Farmer',
          preferredLanguage: language === 'te' || language === 'hi' ? language : 'en',
          activeCrop: crop,
          sowingDate: sowingDate || '',
          ...(lat !== null && lon !== null ? { location: { lat, lon, name: locationName } } : {}),
          phone: trimmed,
          smsOptIn,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(smsOptIn ? 'SMS opt-in preferences saved' : 'SMS alerts disabled');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Could not save SMS preferences.');
    } finally {
      setSavingSmsPrefs(false);
    }
  };

  const enableBrowserPush = async () => {
    setPushBusy(true);
    try {
      const result = await enableFcmPush(user, API_URL);
      setPushStatus(result.permission);
      if (result.registered) {
        setFcmRegistered(true);
        setFcmSubscriptionId(result.subscriptionId || null);
        setFcmDeviceLabel(result.deviceLabel || null);
        toast.success('FCM push notifications enabled');
      } else {
        setFcmRegistered(false);
        toast.error(result.reason || 'Remote FCM push is not configured.');
      }
    } catch (err: any) {
      setFcmRegistered(false);
      toast.error(err?.response?.data?.error || err?.message || 'Failed to enable push notifications.');
    } finally {
      setPushBusy(false);
    }
  };

  const disableBrowserPush = async () => {
    setPushBusy(true);
    try {
      await disableFcmPush(user, API_URL, fcmSubscriptionId);
      setFcmRegistered(false);
      setFcmSubscriptionId(null);
      setFcmDeviceLabel(null);
      toast.success('Push notifications disabled');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || 'Failed to disable push notifications.');
    } finally {
      setPushBusy(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void collectFcmDiagnostics({
      permission:
        pushStatus === 'granted' || pushStatus === 'denied' || pushStatus === 'default'
          ? pushStatus
          : 'unsupported',
      tokenRegistered: fcmRegistered,
      deviceLabel: fcmDeviceLabel,
    }).then((diag) => {
      if (!cancelled) setFcmDiagnostics(diag);
    });
    return () => {
      cancelled = true;
    };
  }, [pushStatus, fcmRegistered, fcmDeviceLabel]);

  useEffect(() => {
    if (!fcmRegistered || !user) return;
    let unsub: (() => void) | null = null;
    let cancelled = false;
    void subscribeForegroundFcm((msg) => {
      toast(`${msg.title}${msg.body ? `: ${msg.body}` : ''}`);
    }).then((fn) => {
      if (cancelled) {
        fn?.();
      } else {
        unsub = fn;
      }
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [fcmRegistered, user]);

  const syncAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    setStorageNotice(null);

    try {
      if (import.meta.env.PROD && import.meta.env.VITE_ENABLE_LOCAL_ALERTS !== 'true') {
        setAlerts([]);
        setStorageNotice('Personalized alerts are enabled only in the local development environment.');
        return;
      }

      const nowMs = Date.now();

      if (user) {
        const token = await user.getIdToken();
        if (!token) {
          throw new Error('Authentication token unavailable. Please sign in again.');
        }
        const authHeaders = { headers: { Authorization: `Bearer ${token}` } };

        // Sync farmer profile preferences first (non-blocking if optional fields are incomplete)
        await axios
          .put(
            `${API_URL}/farmer/profile`,
            {
              name: profile?.name || user.displayName || 'Farmer',
              preferredLanguage: language === 'te' || language === 'hi' ? language : 'en',
              activeCrop: crop,
              sowingDate: sowingDate || '',
              ...(lat !== null && lon !== null ? { location: { lat, lon, name: locationName } } : {}),
            },
            authHeaders
          )
          .catch(() => {
            // Profile sync is best-effort; alert evaluation/persistence below is authoritative
          });

        // Evaluate & persist website-only alerts through the authenticated backend API
        const evalRes = await axios.post(
          `${API_URL}/farmer/alerts/evaluate`,
          {
            lat,
            lon,
            locationName,
            crop,
            sowingDate,
            growthStage,
            acreage,
            soil,
            weather,
            language,
            deliverExternal: false,
          },
          authHeaders
        );
        setSmsConfigured(Boolean(evalRes.data?.smsConfigured));

        // Retrieve persisted 30-day alerts from backend Firestore API in the selected language
        const activeLang = normalizeUiAlertLang(language);
        const persistedRes = await axios.get(`${API_URL}/farmer/alerts?lang=${activeLang}`, authHeaders);
        const persistedRaw: AlertItem[] = Array.isArray(persistedRes.data?.alerts)
          ? persistedRes.data.alerts
          : [];
        const persisted: AlertItem[] = persistedRaw
          .map((item) => ({
            ...item,
            id: item.id || item.alertId || '',
            description: item.description || item.message || '',
            read: typeof item.read === 'boolean' ? item.read : item.readStatus === 'read',
          }))
          .filter((item) => Boolean(item.id))
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

        setAlerts(persisted);
      } else {
        // Unauthenticated demo session: no protected API calls, deterministic local demo state only
        setSmsConfigured(false);
        const evaluated: AlertItem[] = [];
        setStorageNotice('Demo Mode — Sign in for live AI & farm data');
        let existingMap = new Map<string, AlertItem>();
        try {
          const raw = sessionStorage.getItem('kisan_demo_alerts');
          if (raw) {
            const parsed: AlertItem[] = JSON.parse(raw);
            for (const p of parsed) {
              existingMap.set(p.id, {
                ...p,
                archived: p.archived || isExpired(p.expiresAt, nowMs),
              });
            }
          }
        } catch {
          existingMap = new Map();
        }

        for (const item of evaluated) {
          if (!existingMap.has(item.id)) {
            existingMap.set(item.id, item);
          }
        }

        const merged = Array.from(existingMap.values()).sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
        );
        try {
          sessionStorage.setItem('kisan_demo_alerts', JSON.stringify(merged));
        } catch {
          // ignore storage quota
        }
        setAlerts(merged);
      }
    } catch (err: any) {
      if (err?.response?.data?.alertsDisabledInProduction) {
        setAlerts([]);
        setStorageNotice('Personalized alerts are enabled only in the local development environment.');
        return;
      }
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        'Unable to sync personalized alerts with Firestore.';
      setError(msg);
      if (user) {
        setStorageNotice('Firestore persistence error: alerts could not be synced from the backend.');
        setAlerts([]);
      }
    } finally {
      setLoading(false);
    }
  }, [user, profile?.name, lat, lon, locationName, crop, sowingDate, growthStage, acreage, soil, weather, language]);

  useEffect(() => {
    if (!profileLoaded) return;
    void syncAlerts();
  }, [profileLoaded, syncAlerts]);

  const markAsRead = async (alertId: string) => {
    if (user) {
      try {
        const token = await user.getIdToken();
        if (!token) {
          toast.error('Authentication token unavailable. Please sign in again.');
          return;
        }
        await axios.patch(
          `${API_URL}/farmer/alerts/${encodeURIComponent(alertId)}/read`,
          { read: true },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setAlerts((prev) =>
          prev.map((a) => (a.id === alertId ? { ...a, read: true, readStatus: 'read' } : a))
        );
      } catch (err: any) {
        toast.error(err?.response?.data?.error || 'Could not save read status.');
      }
    } else {
      const updated = alerts.map((a) => (a.id === alertId ? { ...a, read: true, readStatus: 'read' as const } : a));
      setAlerts(updated);
      try {
        sessionStorage.setItem('kisan_demo_alerts', JSON.stringify(updated));
      } catch {
        // ignore
      }
    }
  };

  const markAllAsRead = async () => {
    const unreadActive = activeAlerts.filter((a) => !a.read);
    if (unreadActive.length === 0) return;

    if (user) {
      try {
        const token = await user.getIdToken();
        if (!token) {
          toast.error('Authentication token unavailable. Please sign in again.');
          return;
        }
        const results = await Promise.allSettled(
          unreadActive.map((item) =>
            axios
              .patch(
                `${API_URL}/farmer/alerts/${encodeURIComponent(item.id)}/read`,
                { read: true },
                { headers: { Authorization: `Bearer ${token}` } }
              )
              .then(() => item.id)
          )
        );

        const succeededIds = new Set<string>();
        let failedCount = 0;
        for (const r of results) {
          if (r.status === 'fulfilled') {
            succeededIds.add(r.value);
          } else {
            failedCount += 1;
          }
        }

        if (succeededIds.size > 0) {
          setAlerts((prev) =>
            prev.map((a) =>
              succeededIds.has(a.id) ? { ...a, read: true, readStatus: 'read' } : a
            )
          );
        }

        if (failedCount > 0) {
          toast.error(`Failed to mark ${failedCount} alert(s) as read.`);
        } else {
          toast.success('All active alerts marked as read');
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.error || 'Could not update all alerts.');
      }
    } else {
      const unreadIds = new Set(unreadActive.map((a) => a.id));
      const nextAlerts = alerts.map((a) =>
        unreadIds.has(a.id) ? { ...a, read: true, readStatus: 'read' as const } : a
      );
      setAlerts(nextAlerts);
      try {
        sessionStorage.setItem('kisan_demo_alerts', JSON.stringify(nextAlerts));
      } catch {
        // ignore
      }
      toast.success('All active alerts marked as read');
    }
  };

  const nowMs = Date.now();
  const within30DaysAlerts = useMemo(
    () => alerts.filter((a) => isWithin30Days(a.createdAt, nowMs)),
    [alerts, nowMs]
  );
  const activeAlerts = useMemo(
    () => within30DaysAlerts.filter((a) => !a.archived && !isExpired(a.expiresAt, nowMs)),
    [within30DaysAlerts, nowMs]
  );
  const historyAlerts = useMemo(
    () => within30DaysAlerts,
    [within30DaysAlerts]
  );

  const unreadCount = useMemo(
    () => activeAlerts.filter((a) => !a.read).length,
    [activeAlerts]
  );

  const uiLang = normalizeUiAlertLang(language);
  const ui = ALERT_UI_STRINGS[uiLang];
  const categoryLabels = ALERT_CATEGORY_LABELS[uiLang];
  const severityLabels = ALERT_SEVERITY_LABELS[uiLang];

  const displayedAlerts = useMemo(() => {
    const base = viewTab === 'active' ? activeAlerts : historyAlerts;
    return base
      .filter((a) => {
        if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
        if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
        return true;
      })
      .map((a) => localizeAlertItemForDisplay(a, uiLang));
  }, [viewTab, activeAlerts, historyAlerts, categoryFilter, severityFilter, uiLang]);

  return (
    <div className="liquid-glass rounded-[28px] p-5 sm:p-6 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-black/[0.06]">
        <div>
          <h3 className="text-base font-semibold text-[#1A201C] flex items-center gap-2">
            <Bell size={17} className="text-[#245C45]" />
            {ui.heading}
            {unreadCount > 0 && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#245C45] text-white shadow-xs">
                {unreadCount} {ui.unread}
              </span>
            )}
          </h3>
          <p className="text-xs text-[#5C665E] mt-0.5">
            {ui.personalizedFor} <strong>{translateUiCrop(crop, uiLang)}</strong> ({translateUiStage(growthStage, uiLang)})
            {lat !== null && lon !== null ? ` • ${ui.locationLabel}: ${locationName || `${lat.toFixed(3)}, ${lon.toFixed(3)}`}` : ` • ${ui.locationNotSet}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Alert language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'te' | 'hi')}
            className="bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-full px-3 py-1.5 text-xs text-[#1A201C] focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
          >
            <option value="en">English</option>
            <option value="te">తెలుగు (Telugu)</option>
            <option value="hi">हिन्दी (Hindi)</option>
          </select>
          <button
            type="button"
            disabled={pushBusy}
            onClick={() => void (fcmRegistered ? disableBrowserPush() : enableBrowserPush())}
            className="ios-pressable inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-emerald-500/12 hover:bg-[#245C45] hover:text-white border border-emerald-500/20 text-[#1D4B38] transition-all disabled:opacity-50"
          >
            <Bell size={13} />
            {fcmRegistered ? ui.disablePush : ui.enablePush}
          </button>
          <button
            type="button"
            onClick={() => void syncAlerts()}
            disabled={loading}
            className="ios-pressable inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/70 hover:bg-white border border-black/[0.08] text-[#1A201C] transition-all disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            {ui.refresh}
          </button>
          {unreadCount > 0 && viewTab === 'active' && (
            <button
              type="button"
              onClick={() => void markAllAsRead()}
              className="ios-pressable inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#245C45] hover:bg-[#1D4B38] text-white shadow-xs transition-all"
            >
              <CheckCheck size={13} />
              {ui.markAllRead}
            </button>
          )}
        </div>
      </div>

      {/* SMS Preferences (signed-in farmers) */}
      {user && (
        <div className="liquid-glass-subtle rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#1A201C] font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={smsOptIn}
                onChange={(e) => setSmsOptIn(e.target.checked)}
                className="rounded border-black/15 text-[#245C45] focus:ring-[#245C45]"
              />
              {ui.receiveSms}
            </label>
            <input
              type="tel"
              value={smsPhone}
              onChange={(e) => setSmsPhone(e.target.value)}
              placeholder="+919876543210"
              aria-label="Farmer E.164 phone number"
              className="bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-full px-3.5 py-1.5 text-xs text-[#1A201C] w-44 focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
            />
          </div>
          <button
            type="button"
            onClick={() => void saveSmsPreferences()}
            disabled={savingSmsPrefs}
            className="ios-pressable px-4 py-1.5 rounded-full text-xs font-semibold bg-[#245C45] hover:bg-[#1D4B38] text-white transition-all disabled:opacity-50"
          >
            {savingSmsPrefs ? ui.saving : ui.saveSms}
          </button>
        </div>
      )}

      {/* Storage / Session Notice */}
      {storageNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex items-center gap-2">
          <Info size={14} className="shrink-0" />
          <span>{storageNotice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 bg-black/[0.04] rounded-full p-1">
          <button
            type="button"
            onClick={() => setViewTab('active')}
            className={`ios-pressable px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              viewTab === 'active'
                ? 'bg-white text-[#1D4B38] shadow-xs'
                : 'text-[#5C665E] hover:text-[#1A201C]'
            }`}
          >
            {ui.activeAlerts} ({activeAlerts.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('history')}
            className={`ios-pressable px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1 ${
              viewTab === 'history'
                ? 'bg-white text-[#1D4B38] shadow-xs'
                : 'text-[#5C665E] hover:text-[#1A201C]'
            }`}
          >
            <Archive size={12} />
            {ui.history30d} ({historyAlerts.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter size={13} className="text-[#5C665E]" />
          <select
            aria-label="Category filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-full px-3 py-1.5 text-xs text-[#1A201C] focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
          >
            <option value="all">{ui.allCategories}</option>
            {Object.entries(categoryLabels).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>

          <select
            aria-label="Severity filter"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-full px-3 py-1.5 text-xs text-[#1A201C] focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
          >
            <option value="all">{ui.allSeverities}</option>
            <option value="critical">{severityLabels.critical}</option>
            <option value="warning">{severityLabels.warning}</option>
            <option value="info">{severityLabels.info}</option>
          </select>
        </div>
      </div>

      {/* Alert List (iOS Notification Center Stacked Glass Cards) */}
      {loading && alerts.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center text-[#5C665E] text-xs">
          <div className="animate-spin h-7 w-7 border-3 border-black/10 border-t-[#245C45] rounded-full mb-2" />
          {ui.evaluating}
        </div>
      ) : displayedAlerts.length === 0 ? (
        <div className="liquid-glass-subtle rounded-2xl p-8 text-center space-y-1.5">
          <Bell className="w-8 h-8 text-[#5C665E] mx-auto opacity-50" />
          <p className="text-sm font-semibold text-[#1A201C]">
            {viewTab === 'active' ? ui.noActiveTitle : ui.noArchivedTitle}
          </p>
          <p className="text-xs text-[#5C665E]">
            {viewTab === 'active' ? ui.noActiveDesc : ui.noArchivedDesc}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayedAlerts.map((alert) => (
            <div
              key={alert.id}
              className={`ios-parallax-card p-4 rounded-2xl border backdrop-blur-md transition-all ${SEVERITY_STYLES[alert.severity]} ${
                !alert.read && viewTab === 'active' ? 'ring-1 ring-[#245C45]/30 shadow-sm' : 'opacity-90'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 mb-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  {!alert.read && viewTab === 'active' && (
                    <span className="w-2 h-2 rounded-full bg-[#245C45]" title={ui.unread} />
                  )}
                  <h4 className="font-semibold text-sm text-[#252B27]">{alert.title}</h4>
                  <span className={`text-[10px] uppercase font-semibold px-2 py-0.5 rounded border ${SEVERITY_BADGES[alert.severity]}`}>
                    {severityLabels[alert.severity] || alert.severity}
                  </span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-white border border-[#E5E9E5] text-[#788078]">
                    {categoryLabels[alert.category] || alert.category}
                  </span>
                  {alert.isDemo && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 border border-amber-200 text-amber-800">
                      DEMO
                    </span>
                  )}
                </div>

                {!alert.read && viewTab === 'active' && (
                  <button
                    type="button"
                    onClick={() => void markAsRead(alert.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-[#EDF3F0] border border-[#E5E9E5] text-[11px] font-medium text-[#245C45] transition-colors"
                  >
                    <Check size={12} />
                    {ui.markAsRead}
                  </button>
                )}
              </div>

              <p className="text-xs text-[#252B27]/90 leading-relaxed">{alert.message || alert.description}</p>
              {alert.recommendedAction && (
                <p className="text-xs text-[#245C45] font-medium mt-1.5">
                  {ui.recommendedAction}: {alert.recommendedAction}
                </p>
              )}

              <div className="mt-2.5 pt-2 border-t border-black/5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#788078]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Sprout size={11} className="text-[#245C45]" /> {alert.affectedCrop}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={11} className="text-[#245C45]" /> {alert.affectedLocation}
                  </span>
                  <span>{ui.sourceLabel}: <strong className="text-[#252B27]">{alert.source}</strong></span>
                </div>
                <div className="flex items-center gap-2 text-[10px]">
                  <span className="inline-flex items-center gap-1">
                    <Clock size={10} /> {ui.createdLabel}: {formatAlertTimestamp(alert.createdAt, uiLang)}
                  </span>
                  <span>•</span>
                  <span>{ui.expiresLabel}: {formatAlertTimestamp(alert.expiresAt, uiLang)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Notification Delivery Status */}
      <div className="pt-2 border-t border-[#E5E9E5] text-[11px] text-[#788078] flex flex-wrap items-center justify-between gap-2">
        <span>
          {ui.pushPrefix}:{' '}
          {fcmRegistered
            ? `${ui.pushFcmRegistered}${fcmDeviceLabel ? ` (${fcmDeviceLabel})` : ''}`
            : pushStatus === 'granted'
              ? ui.pushGrantedOnly
              : pushStatus === 'denied'
                ? ui.pushDenied
                : ui.pushNotEnabled}
          {fcmDiagnostics && (
            <span className="ml-2 text-[10px] text-[#788078]/90">
              • HTTPS: {fcmDiagnostics.isSecureContext ? 'OK' : 'No'} • SW:{' '}
              {fcmDiagnostics.serviceWorkerActive ? 'Active' : 'Inactive'} • VAPID:{' '}
              {fcmDiagnostics.vapidConfigured ? 'Set' : 'Missing'}
            </span>
          )}
        </span>
        <span>
          {ui.smsPrefix}:{' '}
          {getSmsFooterStatusText({
            smsConfigured,
            isSignedIn: Boolean(user),
            smsOptIn,
            alerts,
            lang: uiLang,
          })}
        </span>
      </div>
    </div>
  );
};

export default AlertsPanel;
