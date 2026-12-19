import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Cloud, Droplets, Wind, Thermometer, Upload, Send,
  Sprout, Bug, Zap, MapPin, Leaf, AlertTriangle, Navigation,
  TrendingUp, Sliders, Layers, ShieldCheck, ArrowRight,
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import StatsCard from '../components/common/StatsCard';
import FarmMap from '../components/maps/FarmMap';
import useGeolocation from '../hooks/useGeolocation';
import MarketSignals from '../components/medha/MarketSignals';
import ScenarioPlanner from '../components/medha/ScenarioPlanner';
import ExpertAdvisorChat from '../components/advisory/ExpertAdvisorChat';
import AlertsPanel from '../components/alerts/AlertsPanel';

const API_URL = import.meta.env.VITE_API_URL || '/api';

interface WeatherData {
  isDemo?: boolean;
  source?: string;
  current: {
    temp: number;
    feels_like: number;
    humidity: number;
    pressure: number;
    wind_speed: number;
    description: string;
    icon: string;
    rainfall: number;
    uv_index: number;
  };
  forecast: Array<{
    date: string;
    temp_max: number;
    temp_min: number;
    humidity: number;
    description: string;
    icon: string;
    rain_chance: number;
  }>;
  location: { lat: number; lon: number; name: string };
}

const MAX_INPUT_IMAGE_BYTES = 10 * 1024 * 1024;
const SERVERLESS_TARGET_IMAGE_BYTES = 3.5 * 1024 * 1024;
const SERVERLESS_HARD_IMAGE_BYTES = 4.2 * 1024 * 1024;

const compressImageForUpload = async (
  file: File,
  targetBytes: number = SERVERLESS_TARGET_IMAGE_BYTES,
  hardLimitBytes: number = SERVERLESS_HARD_IMAGE_BYTES
): Promise<File> => {
  if (file.size <= targetBytes) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image for compression.'));
      el.src = objectUrl;
    });

    const encodeAt = (maxDim: number, quality: number): Promise<Blob> => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return Promise.reject(new Error('Canvas 2D context is unavailable for image compression.'));
      }
      ctx.drawImage(img, 0, 0, width, height);
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('Image compression failed.'))),
          'image/jpeg',
          quality
        );
      });
    };

    const attempts: Array<[number, number]> = [
      [1600, 0.85],
      [1600, 0.72],
      [1280, 0.65],
      [1024, 0.55],
    ];

    let bestBlob: Blob | null = null;
    for (const [maxDim, quality] of attempts) {
      const blob = await encodeAt(maxDim, quality);
      bestBlob = blob;
      if (blob.size <= targetBytes) {
        break;
      }
    }

    if (!bestBlob || bestBlob.size > hardLimitBytes) {
      throw new Error('Image is too large even after compression. Please upload a photo under 4 MB.');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'crop-image';
    return new File([bestBlob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

const STAGE_PREVENTION_KEYS: Record<string, string[]> = {
  sowing: ['prevention_sowing_1', 'prevention_sowing_2'],
  vegetative: ['prevention_veg_1', 'prevention_veg_2'],
  flowering: ['prevention_flow_1', 'prevention_flow_2'],
  grain_filling: ['prevention_grain_1', 'prevention_grain_2'],
  maturity: ['prevention_mat_1', 'prevention_mat_2'],
};

const DEFAULT_STAGE_SEQUENCE = [
  { stageId: 'sowing', stageNameKey: 'stage_sowing' },
  { stageId: 'vegetative', stageNameKey: 'stage_vegetative' },
  { stageId: 'flowering', stageNameKey: 'stage_flowering' },
  { stageId: 'grain_filling', stageNameKey: 'stage_grain_filling' },
  { stageId: 'maturity', stageNameKey: 'stage_maturity' },
];

const STAGE_KEY_BY_ID: Record<string, string> = {
  sowing: 'stage_sowing',
  vegetative: 'stage_vegetative',
  flowering: 'stage_flowering',
  grain_filling: 'stage_grain_filling',
  maturity: 'stage_maturity',
};

const STAGE_RELEVANCE_KEY_BY_ID: Record<string, string> = {
  sowing: 'stage_relevance_sowing',
  vegetative: 'stage_relevance_vegetative',
  flowering: 'stage_relevance_flowering',
  grain_filling: 'stage_relevance_grain_filling',
  maturity: 'stage_relevance_maturity',
};

const FarmerDashboard: React.FC = () => {
  const { t } = useLanguage();
  const { language } = useLanguage();
  const { user, profile } = useAuth();

  // State
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname.split('/').pop() || 'overview';
  const activeSection = (path === 'dashboard' || path === 'weather') ? 'overview' : path;
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [savedFarmLocation, setSavedFarmLocation] = useState<{ lat: number; lng: number } | null>(() => {
    try {
      const raw = localStorage.getItem('kisan_saved_farm_location');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
        return { lat: parsed.lat, lng: parsed.lng };
      }
    } catch {
      // ignore malformed storage
    }
    return null;
  });
  const { position: gpsPosition, loading: gpsLoading, error: gpsError, requestLocation } = useGeolocation();
  const activeLocation = gpsPosition
    ? { lat: gpsPosition.lat, lng: gpsPosition.lng }
    : savedFarmLocation;
  const locationSource: 'gps' | 'profile' | null = gpsPosition ? 'gps' : savedFarmLocation ? 'profile' : null;

  // Soil form
  const [soilData, setSoilData] = useState({
    nitrogen: 80, phosphorus: 45, potassium: 50, pH: 6.5, moisture: 42,
  });

  // Pre-planting & Post-planting Farm State
  const [waterAvailability, setWaterAvailability] = useState<string>('not_specified');
  const [cropName, setCropName] = useState('Rice');
  const [sowingDate, setSowingDate] = useState<string>('');
  const [growthStage, setGrowthStage] = useState('flowering');
  const [stageEstimate, setStageEstimate] = useState<any>(null);
  const [stageLoading, setStageLoading] = useState(false);
  const [acreage, setAcreage] = useState(2.0);
  const [inputCosts, setInputCosts] = useState({
    seedCost: 5000,
    fertilizerCost: 9000,
    pesticideCost: 6000,
    otherCost: 8000,
    totalInputCost: 28000,
  });
  const [scenarioRainfall] = useState<number>(0);

  // Crop recommendation results
  const [cropResults, setCropResults] = useState<any>(null);
  const [cropLoading, setCropLoading] = useState(false);

  // Disease detection & Pest Risk
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [diseaseResult, setDiseaseResult] = useState<any>(null);
  const [diseaseError, setDiseaseError] = useState<string | null>(null);
  const [diseaseLoading, setDiseaseLoading] = useState(false);
  const uploadImageInputRef = useRef<HTMLInputElement | null>(null);
  const retakePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [pestRisks, setPestRisks] = useState<any[]>([]);
  const [historicalGdd, setHistoricalGdd] = useState<any | null>(null);
  const [pestLoading, setPestLoading] = useState(false);

  // Irrigation
  const [irrigationResult, setIrrigationResult] = useState<any>(null);

  // On mount: only auto-request GPS if permission is already granted; otherwise wait for user action
  useEffect(() => {
    let cancelled = false;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((status) => {
          if (!cancelled && status.state === 'granted') {
            requestLocation();
          }
        })
        .catch(() => {
          // Permissions API unsupported; wait for user to click "Locate Me"
        });
    }
    if (savedFarmLocation) {
      fetchWeather(savedFarmLocation.lat, savedFarmLocation.lng);
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLocateMe = () => {
    requestLocation();
  };

  useEffect(() => {
    const handleVoiceAction = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail) return;
      if (detail.type === 'set_crop' && typeof detail.crop === 'string') {
        setCropName(detail.crop);
      } else if (detail.type === 'locate_farm') {
        requestLocation();
      }
    };
    window.addEventListener('kisan:voice-action', handleVoiceAction);
    return () => window.removeEventListener('kisan:voice-action', handleVoiceAction);
  }, []);

  useEffect(() => {
    if (gpsLoading) {
      toast.loading('Getting your location…', { id: 'gps' });
    } else {
      toast.dismiss('gps');
    }
  }, [gpsLoading]);

  // When GPS resolves, update weather
  useEffect(() => {
    if (gpsPosition) {
      fetchWeather(gpsPosition.lat, gpsPosition.lng);
      toast.success('Current location detected');
    }
  }, [gpsPosition]);

  // Surface clear error toast if GPS fails
  useEffect(() => {
    if (gpsError) {
      toast.error(gpsError);
    }
  }, [gpsError]);

  const fetchWeather = async (lat: number, lng: number) => {
    setWeatherError(null);
    if (!user) {
      setWeather({
        isDemo: true,
        source: 'demo',
        current: {
          temp: 28.5,
          feels_like: 30.2,
          humidity: 64,
          pressure: 1012,
          wind_speed: 2.4,
          rainfall: 0,
          uv_index: 5,
          description: 'partly cloudy',
          icon: '02d',
        },
        forecast: [],
        location: { name: 'Demo Farm', lat, lon: lng },
      });
      return;
    }
    try {
      const res = await axios.get(`${API_URL}/weather`, { params: { lat, lon: lng } });
      setWeather(res.data);
    } catch (error: any) {
      setWeather(null);
      const msg = error?.response?.data?.error || 'Live weather forecast is currently unavailable. Please try again later.';
      setWeatherError(msg);
    }
  };

  const handleLocationSelect = (lat: number, lng: number) => {
    const selected = { lat, lng };
    setSavedFarmLocation(selected);
    try {
      localStorage.setItem('kisan_saved_farm_location', JSON.stringify(selected));
    } catch {
      // ignore storage errors
    }
    fetchWeather(lat, lng);
  };

  useEffect(() => {
    let cancelled = false;
    setStageLoading(true);
    axios
      .get(`${API_URL}/crop-stages`, {
        params: {
          crop: cropName,
          ...(sowingDate ? { sowingDate } : {}),
        },
      })
      .then((res) => {
        if (cancelled) return;
        const est = res.data?.estimate || null;
        setStageEstimate(est);
        if (est?.status === 'estimated' && est?.estimatedStage?.stageId) {
          setGrowthStage(est.estimatedStage.stageId);
        }
      })
      .catch(() => {
        if (!cancelled) setStageEstimate(null);
      })
      .finally(() => {
        if (!cancelled) setStageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cropName, sowingDate]);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setPestRisks([]);
      setHistoricalGdd(null);
      setPestLoading(false);
      return;
    }
    setPestLoading(true);
    const temperatures = weather?.forecast?.map((d) => ({
      date: d.date,
      temp_max: d.temp_max,
      temp_min: d.temp_min,
      humidity: d.humidity,
    }));
    const runPestRisk = async () => {
      try {
        const headers: Record<string, string> = {};
        if (user) {
          const token = await user.getIdToken().catch(() => null);
          if (token) headers.Authorization = `Bearer ${token}`;
        }
        const res = await axios.post(
          `${API_URL}/pest-risk`,
          {
            crop: cropName,
            growthStage,
            temperatures: temperatures || [],
            dataWindowType: 'forecast_5day',
            lat: activeLocation?.lat ?? null,
            lon: activeLocation?.lng ?? null,
            sowingDate: sowingDate || undefined,
          },
          { headers }
        );
        if (!cancelled) {
          setPestRisks(res.data?.assessments || []);
          setHistoricalGdd(res.data?.historicalGdd || null);
        }
      } catch {
        if (!cancelled) {
          setPestRisks([]);
          setHistoricalGdd(null);
        }
      } finally {
        if (!cancelled) setPestLoading(false);
      }
    };
    void runPestRisk();
    return () => {
      cancelled = true;
    };
  }, [cropName, growthStage, weather, activeLocation?.lat, activeLocation?.lng, sowingDate, user]);

  const getCropRecommendation = async () => {
    setCropLoading(true);
    if (!user) {
      setCropResults({
        isDemo: true,
        recommendations: [
          { crop: 'Rice (Paddy)', suitability: 92, season: 'Kharif', reasons: ['Demo fixture: High moisture', 'Good NPK'], tips: ['Maintain standing water', 'Split urea doses'] },
          { crop: 'Cotton', suitability: 78, season: 'Kharif', reasons: ['Demo fixture: Good pH', 'K levels OK'], tips: ['Ensure drainage', 'Scout for bollworm'] },
          { crop: 'Groundnut', suitability: 71, season: 'Rabi', reasons: ['Demo fixture: Moderate N', 'Well-draining'], tips: ['Apply gypsum', 'Avoid excess N'] },
        ],
        fertilizer: {
          nitrogen: 'Apply 40 kg/ha additional Nitrogen',
          phosphorus: 'Apply 15 kg/ha additional Phosphorus',
        },
      });
      setCropLoading(false);
      return;
    }
    try {
      const res = await axios.post(`${API_URL}/ai/crop-recommendation`, {
        soil: soilData,
        weather: weather?.current,
        location: activeLocation,
        language,
        waterAvailability: waterAvailability === 'not_specified' ? undefined : waterAvailability,
      });
      setCropResults(res.data);
      toast.success(t('success'));
    } catch (error) {
      // Fallback mock data
      setCropResults({
        recommendations: [
          { crop: 'Rice (Paddy)', suitability: 92, season: 'Kharif', reasons: ['High moisture', 'Good NPK'], tips: ['Maintain standing water', 'Split urea doses'] },
          { crop: 'Cotton', suitability: 78, season: 'Kharif', reasons: ['Good pH', 'K levels OK'], tips: ['Ensure drainage', 'Scout for bollworm'] },
          { crop: 'Groundnut', suitability: 71, season: 'Rabi', reasons: ['Moderate N', 'Well-draining'], tips: ['Apply gypsum', 'Avoid excess N'] },
        ],
        fertilizer: {
          nitrogen: 'Apply 40 kg/ha additional Nitrogen',
          phosphorus: 'Apply 15 kg/ha additional Phosphorus',
          potassium: 'Potassium levels are adequate',
          organic: 'Apply 5 tonnes/ha farmyard manure',
        },
        groundwater: { level: 'Moderate (8-12m)', quality: 'Good', advisory: 'Use drip irrigation' },
      });
      toast.success('Using demo recommendations');
    } finally {
      setCropLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      const msg = 'Please select a valid image file (JPG, PNG, or WebP).';
      setDiseaseError(msg);
      toast.error(msg);
      return;
    }

    if (file.size > MAX_INPUT_IMAGE_BYTES) {
      const msg = 'Image size must be 10MB or less.';
      setDiseaseError(msg);
      toast.error(msg);
      return;
    }

    setDiseaseError(null);
    setDiseaseResult(null);

    let uploadFile = file;
    if (file.size > SERVERLESS_TARGET_IMAGE_BYTES) {
      try {
        uploadFile = await compressImageForUpload(file);
        toast.success('Large image optimized for upload');
      } catch (err: any) {
        const msg = err?.message || 'Could not compress image for upload. Please choose a smaller photo (under 4 MB).';
        setSelectedImage(null);
        setImagePreview('');
        setDiseaseError(msg);
        toast.error(msg);
        return;
      }
    }

    setSelectedImage(uploadFile);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(uploadFile);
  };

  const detectDisease = async () => {
    if (!user) {
      const msg = t('demo_mode_banner');
      setDiseaseError(msg);
      toast.error(msg);
      return;
    }
    if (!selectedImage) {
      toast.error('Please upload an image first');
      return;
    }
    setDiseaseLoading(true);
    setDiseaseError(null);
    try {
      const fileToSend =
        selectedImage.size > SERVERLESS_TARGET_IMAGE_BYTES
          ? await compressImageForUpload(selectedImage)
          : selectedImage;
      const formData = new FormData();
      formData.append('image', fileToSend);
      const res = await axios.post(`${API_URL}/ai/disease-detection`, formData);
      setDiseaseResult(res.data);
      if (res.data?.unclear || res.data?.lowConfidence || res.data?.predictionSuppressed) {
        toast.error(
          res.data.message ||
            'The uploaded image is unclear or blurred. Please capture another clear photograph of the affected leaf.'
        );
      } else {
        toast.success('AI analysis complete');
      }
    } catch (err: any) {
      const msg =
        err?.response?.status === 413
          ? 'Image file is too large for the server upload limit. Please use a smaller image (under 4 MB).'
          : err?.response?.data?.error || err?.message || 'Failed to analyze crop image. Please check your connection and try again.';
      setDiseaseResult(null);
      setDiseaseError(msg);
      toast.error(msg);
    } finally {
      setDiseaseLoading(false);
    }
  };

  const getIrrigation = async () => {
    if (!user) {
      setIrrigationResult({
        isDemo: true,
        recommendation: 'Demo fixture: Soil moisture is below optimal. Irrigate with 4.2mm within 24 hours.',
        waterNeeded: 4.2, urgency: 'medium', et0: 0.52,
        cropCoefficientKc: 1.15, etc: 0.60, waterNeededMm: 4.2,
        totalWaterNeededLiters: Math.round(4.2 * 4046.86 * acreage),
        currentMoisture: soilData.moisture, optimalMoisture: 60,
        irrigationSchedule: {
          recommendedTime: 'Early morning (6:00 AM - 8:00 AM)',
          methodRecommended: 'Drip or controlled furrow irrigation',
        },
      });
      return;
    }
    try {
      const res = await axios.post(`${API_URL}/weather/irrigation`, {
        soilMoisture: soilData.moisture,
        temp: weather?.current.temp,
        humidity: weather?.current.humidity,
        cropType: cropName.toLowerCase(),
        growthStage,
        acreage,
        rainfall: weather?.current.rainfall,
      });
      setIrrigationResult(res.data);
    } catch {
      setIrrigationResult({
        recommendation: 'Soil moisture is below optimal. Irrigate with 4.2mm within 24 hours.',
        waterNeeded: 4.2, urgency: 'medium', et0: 0.52,
        cropCoefficientKc: 1.15, etc: 0.60, waterNeededMm: 4.2,
        totalWaterNeededLiters: Math.round(4.2 * 4046.86 * acreage),
        currentMoisture: soilData.moisture, optimalMoisture: 60,
        irrigationSchedule: {
          recommendedTime: 'Early morning (6:00 - 8:30 AM)',
          frequencyDays: 3,
          methodRecommended: 'Alternate Wetting and Drying (AWD)',
        },
      });
    }
  };

  const urgencyColors: Record<string, string> = {
    low: 'text-[#245C45] bg-[#EDF3F0] border-[#245C45]/20',
    medium: 'text-amber-800 bg-amber-50 border-amber-200',
    high: 'text-amber-900 bg-amber-100 border-amber-300',
    critical: 'text-red-700 bg-red-50 border-red-200',
  };

  const isDashboardHome = path === 'dashboard' || path === 'overview';

  return (
    <div className="space-y-6 pt-2">
      {!user && (
        <div className="rounded-2xl border border-amber-300/60 bg-amber-500/10 backdrop-blur-md px-4 py-3 text-xs font-medium text-amber-900 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0 text-amber-700" />
          <span>{t('demo_mode_banner')}</span>
        </div>
      )}
      {isDashboardHome && (
        <>
          {/* Asymmetric iOS Liquid Glass Hero Banner */}
          <div className="liquid-glass-elevated rounded-[28px] p-6 sm:p-7 relative overflow-hidden">
            <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-emerald-400/15 blur-2xl pointer-events-none" />
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#245C45]/80 mb-1">
                  Kisan Alert • {new Date().toLocaleDateString()}
                </p>
                <h2 className="text-2xl font-bold text-[#1A201C] tracking-tight">
                  {t('welcome_farmer')}, {profile?.name || 'Farmer'}
                </h2>
                <p className="text-[#5C665E] text-sm mt-1">
                  {t('hero_subtitle')}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-semibold px-3.5 py-2 rounded-full bg-emerald-500/12 text-[#1D4B38] border border-emerald-500/25 shadow-xs backdrop-blur-md">
                  {t('active_crop')}: {cropName} ({acreage} ac)
                </span>
              </div>
            </div>
          </div>

          {weatherError && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-red-300/60 bg-red-500/10 backdrop-blur-md p-3.5 text-xs text-red-800">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{weatherError}</span>
            </div>
          )}

          {/* Quick Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatsCard title={t('temperature')} value={`${weather?.current.temp?.toFixed(1) || '--'}°C`} icon={<Thermometer size={18} />} color="amber" trend="up" trendValue="+2°" />
            <StatsCard title={t('humidity')} value={`${weather?.current.humidity || '--'}%`} icon={<Droplets size={18} />} color="blue" />
            <StatsCard title={t('wind_speed')} value={`${weather?.current.wind_speed?.toFixed(1) || '--'} m/s`} icon={<Wind size={18} />} color="purple" />
            <StatsCard title={t('rainfall')} value={`${weather?.current.rainfall?.toFixed(1) || '0'} mm`} icon={<Cloud size={18} />} color="emerald" />
          </div>

          {/* Floating Segmented Capsule Tabs */}
          <div className="liquid-glass-subtle rounded-full p-1.5 flex gap-1.5 overflow-x-auto scrollbar-hide">
            {[
              { id: 'crop', icon: Sprout, label: t('crop_recommendation') },
              { id: 'disease', icon: Bug, label: t('disease_detection') },
              { id: 'irrigation', icon: Droplets, label: t('irrigation') },
              { id: 'market', icon: TrendingUp, label: t('market_harvest') || 'Market & Harvest' },
              { id: 'scenario', icon: Sliders, label: t('scenario_planner') || 'Scenario Planner' },
              { id: 'advisory', icon: Send, label: t('advisories') },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => navigate(tab.id === 'overview' ? '/dashboard' : `/dashboard/${tab.id}`)}
                className={`ios-pressable flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-all focus:outline-none ${
                  activeSection === tab.id
                    ? 'bg-[#245C45] text-white shadow-sm'
                    : 'text-[#5C665E] hover:text-[#1A201C] hover:bg-white/60'
                }`}
              >
                <tab.icon size={15} />
                {tab.label}
              </button>
            ))}
          </div>
        </>
      )}

      {/* ─── CROP STAGE CARE & FARM MAP OVERVIEW SECTION ─────── */}
      {activeSection === 'overview' && (() => {
        const stagesList = stageEstimate?.stages?.length ? stageEstimate.stages : DEFAULT_STAGE_SEQUENCE;
        const currentIdx = stagesList.findIndex((s: any) => s.stageId === growthStage);
        const currentStageObj = currentIdx >= 0 ? stagesList[currentIdx] : stageEstimate?.estimatedStage;
        const upcomingStageObj =
          currentIdx >= 0 && currentIdx < stagesList.length - 1 ? stagesList[currentIdx + 1] : null;
        const hostPestMeasures = pestRisks
          .filter((p) => p.isHostCropMatch && Array.isArray(p.preventiveRecommendations))
          .flatMap((p) => p.preventiveRecommendations)
          .slice(0, 2);
        const stageMeasureKeys = STAGE_PREVENTION_KEYS[growthStage] || STAGE_PREVENTION_KEYS.vegetative;
        const stageMeasures = stageMeasureKeys.map((k) => t(k));
        const preventionList = (language === 'en' ? [...hostPestMeasures, ...stageMeasures] : stageMeasures).slice(0, 3);
        const currentStageId = currentStageObj?.stageId || growthStage;
        const upcomingStageId = upcomingStageObj?.stageId;
        const localizedCurrentStageName =
          (STAGE_KEY_BY_ID[currentStageId] ? t(STAGE_KEY_BY_ID[currentStageId]) : null) ||
          currentStageObj?.stageName ||
          growthStage;
        const localizedCurrentRelevance =
          STAGE_RELEVANCE_KEY_BY_ID[currentStageId]
            ? t(STAGE_RELEVANCE_KEY_BY_ID[currentStageId])
            : currentStageObj?.harvestRelevance;
        const localizedUpcomingStageName = upcomingStageObj
          ? (upcomingStageId && STAGE_KEY_BY_ID[upcomingStageId]
              ? t(STAGE_KEY_BY_ID[upcomingStageId])
              : upcomingStageObj.stageName)
          : t('harvest_cycle_complete');

        return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Active Crop & Stage Care Card */}
          <div className="lg:col-span-4 liquid-glass-elevated rounded-[28px] p-5 sm:p-6 space-y-4 relative overflow-hidden">
            <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-emerald-400/15 blur-2xl pointer-events-none" />
            <div className="relative flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#245C45] to-[#1D4B38] text-white flex items-center justify-center shadow-sm shrink-0">
                  <Sprout size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#245C45]/80">
                    {t('present_crop')}
                  </p>
                  <h3 className="text-lg font-bold text-[#1A201C] truncate">
                    {cropName} <span className="text-xs font-medium text-[#5C665E]">({acreage} ac)</span>
                  </h3>
                </div>
              </div>
              {typeof stageEstimate?.daysAfterSowing === 'number' && (
                <span className="shrink-0 px-3 py-1 rounded-full bg-emerald-500/12 text-[#1D4B38] border border-emerald-500/20 text-xs font-bold tabular-nums">
                  {t('day_label')} {stageEstimate.daysAfterSowing}
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {/* Present Stage */}
              <div className="liquid-glass-subtle rounded-2xl p-3.5">
                <p className="text-[10px] uppercase tracking-wider text-[#5C665E] font-semibold mb-0.5">
                  {t('present_crop_stage')}
                </p>
                <p className="text-sm font-bold text-[#245C45]">
                  {localizedCurrentStageName}
                </p>
                {localizedCurrentRelevance && (
                  <p className="text-[11px] text-[#5C665E] mt-1 leading-relaxed">
                    {localizedCurrentRelevance}
                  </p>
                )}
              </div>

              {/* Upcoming Stage */}
              <div className="liquid-glass-subtle rounded-2xl p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-[#5C665E] font-semibold mb-0.5">
                    {t('upcoming_stage')}
                  </p>
                  <p className="text-xs font-semibold text-[#1A201C] truncate">
                    {localizedUpcomingStageName}
                  </p>
                  {upcomingStageObj?.startDay !== undefined && (
                    <p className="text-[10px] text-[#5C665E] mt-0.5 font-mono">
                      {t('starts_around_day')} {upcomingStageObj.startDay}
                    </p>
                  )}
                </div>
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-[#245C45] flex items-center justify-center shrink-0">
                  <ArrowRight size={15} />
                </div>
              </div>

              {/* Prevention Measures */}
              <div className="liquid-glass-subtle rounded-2xl p-3.5 space-y-2">
                <p className="text-[10px] uppercase tracking-wider text-[#245C45] font-semibold flex items-center gap-1.5">
                  <ShieldCheck size={13} /> {t('prevention_this_stage')}
                </p>
                <ul className="space-y-1.5">
                  {preventionList.map((measure, idx) => (
                    <li key={idx} className="text-xs text-[#1A201C] leading-relaxed flex items-start gap-1.5">
                      <span className="text-[#245C45] font-bold mt-0.5">•</span>
                      <span>{measure}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* iOS Maps-style Glass Frame */}
          <div className="lg:col-span-8 liquid-glass rounded-[28px] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#1A201C] flex items-center gap-2">
                  <MapPin size={17} className="text-[#245C45]" /> {t('select_location')}
                </h3>
                <p className="text-xs text-[#5C665E] mt-0.5">
                  {t('map_helper_desc')}
                </p>
              </div>
              <button
                onClick={handleLocateMe}
                disabled={gpsLoading}
                className="ios-pressable flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#245C45]/10 text-[#1D4B38] border border-[#245C45]/20 hover:bg-[#245C45] hover:text-white transition-all disabled:opacity-50"
              >
                <Navigation size={13} className={gpsLoading ? 'animate-pulse' : ''} />
                {gpsLoading ? t('locating') : t('locate_me')}
              </button>
            </div>
            {gpsError && (
              <div className="mb-3 flex items-center gap-2 rounded-2xl border border-amber-300/60 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{gpsError}</span>
              </div>
            )}
            <div className="rounded-2xl overflow-hidden border border-white/60 shadow-inner">
              <FarmMap
                onLocationSelect={handleLocationSelect}
                initialLat={activeLocation?.lat}
                initialLng={activeLocation?.lng}
                currentLocation={gpsPosition}
                onLocateMe={handleLocateMe}
                locating={gpsLoading}
                height="360px"
              />
            </div>
          </div>
        </div>
        );
      })()}

      {/* ─── CROP RECOMMENDATION (BEFORE PLANTING) & GROWTH STAGE (AFTER PLANTING) ────── */}
      {activeSection === 'crop' && (
        <div className="space-y-6">
          {/* 1. BEFORE PLANTING: 5/7 Asymmetric Inspector + Spotlight */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Soil & Pre-Planting Inspector */}
            <div className="lg:col-span-5 liquid-glass rounded-[26px] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-black/[0.06]">
                <div>
                  <h3 className="text-base font-semibold text-[#1A201C] flex items-center gap-2">
                    <Leaf size={17} className="text-[#245C45]" /> {t('crop_rec_before_planting')}
                  </h3>
                  <p className="text-xs text-[#5C665E] mt-0.5">
                    {t('crop_rec_helper_desc')}
                  </p>
                </div>
              </div>
              <div className="space-y-4">
                {[
                  { key: 'nitrogen', label: t('nitrogen'), max: 200 },
                  { key: 'phosphorus', label: t('phosphorus'), max: 150 },
                  { key: 'potassium', label: t('potassium'), max: 150 },
                  { key: 'pH', label: t('ph_level'), max: 14 },
                  { key: 'moisture', label: t('soil_moisture'), max: 100 },
                ].map((field) => (
                  <div key={field.key}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#5C665E] font-medium">{field.label}</span>
                      <span className="text-[#245C45] font-semibold font-mono tabular-nums">{(soilData as any)[field.key]}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max={field.max}
                      step={field.key === 'pH' ? 0.1 : 1}
                      value={(soilData as any)[field.key]}
                      onChange={(e) => setSoilData({ ...soilData, [field.key]: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                ))}

                <div>
                  <label className="block text-xs font-medium text-[#1A201C] mb-1.5">
                    Water Availability (Optional)
                  </label>
                  <select
                    value={waterAvailability}
                    onChange={(e) => setWaterAvailability(e.target.value)}
                    className="w-full bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-2xl px-3.5 py-2.5 text-[#1A201C] text-sm focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
                  >
                    <option value="not_specified">Not specified</option>
                    <option value="Abundant (Canal / Borewell)">Abundant (Canal / Borewell)</option>
                    <option value="Moderate (Seasonal)">Moderate (Seasonal)</option>
                    <option value="Limited (Rainfed)">Limited (Rainfed)</option>
                  </select>
                </div>

                <div className="liquid-glass-subtle rounded-2xl p-3.5 text-xs text-[#5C665E] space-y-1">
                  <p>
                    <strong className="text-[#1A201C]">Location:</strong>{' '}
                    {activeLocation
                      ? `${activeLocation.lat.toFixed(3)}, ${activeLocation.lng.toFixed(3)}${weather?.location?.name ? ` (${weather.location.name})` : ''}`
                      : 'Not set (select on Weather & Map tab)'}
                  </p>
                  <p>
                    <strong className="text-[#1A201C]">Weather:</strong>{' '}
                    {weather?.current
                      ? `${weather.current.temp.toFixed(1)}°C, ${weather.current.humidity}% humidity, ${weather.current.rainfall.toFixed(1)} mm rain`
                      : 'Unavailable'}
                  </p>
                </div>

                <button
                  onClick={getCropRecommendation}
                  disabled={cropLoading}
                  className="ios-pressable w-full mt-2 bg-[#245C45] hover:bg-[#1D4B38] text-white font-semibold text-sm py-3 rounded-full shadow-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {cropLoading ? (
                    <div className="animate-spin h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />
                  ) : (
                    <>
                      <Sprout size={16} />
                      {t('get_recommendations')}
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Results Spotlight */}
            <div className="lg:col-span-7 liquid-glass rounded-[26px] p-5 sm:p-6">
              <h3 className="text-base font-semibold text-[#1A201C] mb-4">AI {t('crop_recommendation')}</h3>
              {cropResults ? (
                <div className="space-y-3.5">
                  {cropResults.recommendations?.map((rec: any, i: number) => (
                    <div key={i} className="liquid-glass-subtle ios-parallax-card rounded-2xl p-4">
                      <div className="flex items-center justify-between mb-1.5">
                        <h4 className="font-semibold text-sm text-[#1A201C]">
                          #{i + 1} {rec.crop}
                        </h4>
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                          rec.suitability >= 80 ? 'bg-[#EDF3F0] text-[#245C45] border-[#245C45]/20' :
                          rec.suitability >= 60 ? 'bg-amber-50 text-amber-800 border-amber-200' :
                          'bg-red-50 text-red-700 border-red-200'
                        }`}>
                          {rec.suitability}% {t('suitability')}
                        </span>
                      </div>
                      <p className="text-xs text-[#788078] mb-2">{t('season')}: {rec.season}</p>
                      <ul className="space-y-1">
                        {rec.tips?.map((tip: string, j: number) => (
                          <li key={j} className="text-xs text-[#252B27] flex items-start gap-2">
                            <span className="text-[#245C45] mt-0.5">•</span> {tip}
                          </li>
                        ))}
                      </ul>
                      <button
                        onClick={() => {
                          const baseName = rec.crop.split(' ')[0].replace(/[^a-zA-Z]/g, '');
                          setCropName(baseName);
                          if (!sowingDate) {
                            setSowingDate(new Date().toISOString().split('T')[0]);
                          }
                          toast.success(`Planted crop set to ${rec.crop}`);
                        }}
                        className="mt-2.5 text-xs font-medium text-[#245C45] hover:underline flex items-center gap-1"
                      >
                        <span>Select &amp; Plant This Crop</span> →
                      </button>
                    </div>
                  ))}

                  {/* Fertilizer Plan */}
                  {cropResults.fertilizer && (
                    <div className="bg-emerald-500/10 backdrop-blur-md rounded-2xl p-4 border border-emerald-500/20">
                      <h4 className="font-semibold text-xs uppercase tracking-wider text-[#1D4B38] mb-2 flex items-center gap-1.5">
                        <Zap size={14} /> {t('fertilizer_plan')}
                      </h4>
                      {Object.entries(cropResults.fertilizer).map(([key, val]) => (
                        <p key={key} className="text-xs text-[#1A201C] mb-1">• {val as string}</p>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-64 text-[#5C665E]">
                  <Sprout size={40} className="mb-3 opacity-40 text-[#245C45]" />
                  <p className="text-sm">{t('crop_rec_empty_prompt')}</p>
                </div>
              )}
            </div>
          </div>

          {/* 2. AFTER PLANTING: Active Crop & Growth Stage Tracker */}
          <div className="liquid-glass rounded-[28px] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-black/[0.06]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/12 text-[#245C45] flex items-center justify-center border border-emerald-500/20">
                  <Layers size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#1A201C]">{t('active_crop_after_planting')}</h3>
                  <p className="text-xs text-[#5C665E]">
                    {t('active_crop_helper_desc')}
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono bg-emerald-500/10 text-[#1D4B38] px-3.5 py-1.5 rounded-full border border-emerald-500/20 font-semibold tabular-nums">
                {t('total_working_capital')}: ₹{inputCosts.totalInputCost.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-5">
              {/* Planted Crop Selector */}
              <div>
                <label className="block text-xs font-medium text-[#1A201C] mb-1.5">
                  Planted {t('crop_name')}
                </label>
                <select
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  className="w-full bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-2xl px-3.5 py-2.5 text-[#1A201C] text-sm focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
                >
                  <option value="Rice">Rice (Paddy)</option>
                  <option value="Cotton">Cotton</option>
                  <option value="Groundnut">Groundnut (Peanut)</option>
                  <option value="Maize">Maize (Corn)</option>
                  <option value="Wheat">Wheat</option>
                  <option value="Tomato">Tomato</option>
                  <option value="Soybean">Soybean</option>
                </select>
              </div>

              {/* Sowing Date */}
              <div>
                <label className="block text-xs font-medium text-[#1A201C] mb-1.5">
                  Sowing Date
                </label>
                <input
                  type="date"
                  value={sowingDate}
                  onChange={(e) => setSowingDate(e.target.value)}
                  className="w-full bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-2xl px-3.5 py-2.5 text-[#1A201C] text-sm focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
                />
              </div>

              {/* Growth Stage (Estimated or Manual) */}
              <div>
                <label className="block text-xs font-medium text-[#1A201C] mb-1.5">
                  {t('growth_stage')} {stageEstimate?.status === 'estimated' ? '(Auto-Estimated)' : '(Manual)'}
                </label>
                <select
                  value={growthStage}
                  onChange={(e) => setGrowthStage(e.target.value)}
                  className="w-full bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-2xl px-3.5 py-2.5 text-[#1A201C] text-sm focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
                >
                  {(stageEstimate?.stages || [
                    { stageId: 'sowing', stageName: 'Sowing & Germination', cropCoefficientKc: 0.45 },
                    { stageId: 'vegetative', stageName: 'Vegetative Growth', cropCoefficientKc: 0.8 },
                    { stageId: 'flowering', stageName: 'Flowering & Reproductive', cropCoefficientKc: 1.15 },
                    { stageId: 'grain_filling', stageName: 'Pod / Grain Filling', cropCoefficientKc: 0.95 },
                    { stageId: 'maturity', stageName: 'Maturity & Harvest Ready', cropCoefficientKc: 0.55 },
                  ]).map((st: any) => (
                    <option key={st.stageId} value={st.stageId}>
                      {st.stageName} (Kc {Number(st.cropCoefficientKc).toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Acreage Field */}
              <div>
                <label className="block text-xs font-medium text-[#252B27] mb-1.5">
                  {t('acreage')}
                </label>
                <input
                  type="number"
                  min="0.25"
                  max="100"
                  step="0.25"
                  value={acreage}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 1;
                    setAcreage(val);
                  }}
                  className="w-full bg-white border border-[#E5E9E5] rounded-lg px-3.5 py-2.5 text-[#252B27] text-sm focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45]"
                  placeholder="e.g. 2.0"
                />
              </div>
            </div>

            {/* Stage Estimation Summary & Limitation Notice */}
            {stageEstimate?.limitationNote && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{stageEstimate.limitationNote}</span>
              </div>
            )}

            {!stageLoading && stageEstimate && (
              <div className="mb-5 bg-[#F7F8F6] rounded-xl p-4 border border-[#E5E9E5] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#252B27]">
                    {stageEstimate.status === 'estimated' && stageEstimate.estimatedStage
                      ? `Day ${stageEstimate.daysAfterSowing} after sowing • Estimated Stage: ${stageEstimate.estimatedStage.stageName}`
                      : stageEstimate.status === 'planned'
                        ? `Planned sowing date (${stageEstimate.sowingDate}) is in the future — not planted yet.`
                        : 'Enter a sowing date above to automatically estimate the current growth stage.'}
                  </span>
                  <span className="text-[#788078]">
                    Typical cycle: {stageEstimate.totalCycleDays} days
                  </span>
                </div>

                {stageEstimate.estimatedStage && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="bg-white rounded-lg p-3 border border-[#E5E9E5]">
                      <span className="text-[#788078] block mb-0.5">Irrigation Guidance</span>
                      <strong className="text-[#245C45] uppercase">
                        Priority: {stageEstimate.estimatedStage.irrigationPriority}
                      </strong>
                      <span className="text-[#788078] ml-2">
                        (Kc {stageEstimate.estimatedStage.cropCoefficientKc.toFixed(2)})
                      </span>
                    </div>
                    <div className="bg-white rounded-lg p-3 border border-[#E5E9E5] md:col-span-2">
                      <span className="text-[#788078] block mb-0.5">Stage &amp; Harvest Relevance</span>
                      <span className="text-[#252B27]">{stageEstimate.estimatedStage.harvestRelevance}</span>
                    </div>
                  </div>
                )}

                {/* Stage Timeline */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {stageEstimate.stages?.map((st: any) => {
                    const isCurrent = st.stageId === growthStage;
                    return (
                      <div
                        key={st.stageId}
                        className={`rounded-lg p-2.5 border text-[11px] ${
                          isCurrent
                            ? 'bg-[#EDF3F0] border-[#245C45]/40 text-[#245C45]'
                            : 'bg-white border-[#E5E9E5] text-[#788078]'
                        }`}
                      >
                        <div className="font-semibold truncate">{st.stageName}</div>
                        <div className="mt-0.5 font-mono">Days {st.startDay}–{st.endDay}</div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-3 pt-1 text-xs">
                  <button
                    onClick={() => navigate('/dashboard/irrigation')}
                    className="text-[#245C45] font-medium hover:underline"
                  >
                    View Stage Irrigation Plan →
                  </button>
                  <button
                    onClick={() => navigate('/dashboard/market')}
                    className="text-[#245C45] font-medium hover:underline"
                  >
                    View Harvest Timing &amp; Markets →
                  </button>
                  <button
                    onClick={() => navigate('/dashboard/disease')}
                    className="text-[#245C45] font-medium hover:underline"
                  >
                    Scan Crop for Disease →
                  </button>
                </div>
              </div>
            )}

            {/* Input Costs Grid */}
            <div className="bg-[#F7F8F6] rounded-xl p-4 border border-[#E5E9E5]">
              <span className="text-xs font-semibold text-[#788078] uppercase tracking-wider block mb-3">
                {t('input_costs')} Breakdown (₹)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { key: 'seedCost', label: t('seed_cost') },
                  { key: 'fertilizerCost', label: t('fertilizer_cost') },
                  { key: 'pesticideCost', label: t('pesticide_cost') },
                  { key: 'otherCost', label: t('other_cost') },
                ].map((item) => (
                  <div key={item.key} className="bg-white rounded-lg p-2.5 border border-[#E5E9E5]">
                    <label className="text-[11px] text-[#788078] block mb-1">{item.label}</label>
                    <input
                      type="number"
                      min="0"
                      step="500"
                      value={(inputCosts as any)[item.key]}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        const updated = { ...inputCosts, [item.key]: val };
                        const total = updated.seedCost + updated.fertilizerCost + updated.pesticideCost + updated.otherCost;
                        setInputCosts({ ...updated, totalInputCost: total });
                      }}
                      className="w-full bg-[#F7F8F6] border border-[#E5E9E5] rounded-md px-2.5 py-1.5 text-[#252B27] text-xs font-mono focus:outline-none focus:ring-1 focus:ring-[#245C45]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── DISEASE DETECTION & PEST RISK SECTION ────────────────────── */}
      {activeSection === 'disease' && (
        <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* iOS Camera Viewfinder Upload */}
          <div className="liquid-glass rounded-[28px] p-5 sm:p-6">
            <h3 className="text-base font-semibold text-[#1A201C] mb-4 flex items-center gap-2">
              <Bug size={17} className="text-[#245C45]" /> {t('upload_image')}
            </h3>
            <label className="block w-full cursor-pointer group">
              <div className={`relative border-2 border-dashed rounded-3xl p-6 sm:p-8 text-center transition-all bg-white/45 backdrop-blur-md ${
                imagePreview ? 'border-[#245C45]/45' : 'border-black/15 group-hover:border-[#245C45]/50'
              }`}>
                <span className="pointer-events-none absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[#245C45]/50 rounded-tl-md" />
                <span className="pointer-events-none absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[#245C45]/50 rounded-tr-md" />
                <span className="pointer-events-none absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[#245C45]/50 rounded-bl-md" />
                <span className="pointer-events-none absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[#245C45]/50 rounded-br-md" />
                {imagePreview ? (
                  <img src={imagePreview} alt="Preview" className="w-full h-64 object-cover rounded-2xl shadow-sm" />
                ) : (
                  <div className="flex flex-col items-center text-[#5C665E] py-6">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/12 text-[#245C45] flex items-center justify-center mb-3">
                      <Upload size={26} />
                    </div>
                    <p className="text-sm font-semibold text-[#1A201C]">Click or drag a leaf photo</p>
                    <p className="text-xs mt-1">JPG, PNG, WebP up to 10MB • Clear, well-lit focus</p>
                  </div>
                )}
              </div>
              <input
                ref={uploadImageInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <input
                ref={retakePhotoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>
            <button
              onClick={detectDisease}
              disabled={diseaseLoading || !selectedImage || !user}
              className="ios-pressable w-full mt-4 bg-[#245C45] hover:bg-[#1D4B38] text-white font-semibold text-sm py-3 rounded-full shadow-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {diseaseLoading ? (
                <div className="animate-spin h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />
              ) : (
                <>
                  <Bug size={16} />
                  {t('detect_disease')}
                </>
              )}
            </button>
          </div>

          {/* Results Diagnostic Sheet */}
          <div className="liquid-glass rounded-[28px] p-5 sm:p-6">
            <h3 className="text-base font-semibold text-[#1A201C] mb-4">{t('disease_suggestion_heading')}</h3>
            {diseaseError && (
              <div className="mb-4 flex items-start gap-2 rounded-2xl border border-red-300/60 bg-red-500/10 backdrop-blur-md p-3.5 text-xs text-red-800">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{diseaseError}</span>
              </div>
            )}
            {diseaseResult ? (
              diseaseResult.unclear || diseaseResult.lowConfidence || diseaseResult.predictionSuppressed ? (
                <div className="rounded-2xl p-4 border border-amber-300/60 bg-amber-500/10 backdrop-blur-md space-y-3">
                  <h4 className="font-semibold text-sm text-amber-900 flex items-center gap-2">
                    <AlertTriangle size={15} className="shrink-0" />
                    {diseaseResult.lowConfidence && !diseaseResult.unclear
                      ? `Low Confidence (${diseaseResult.confidence ?? '--'}% < ${diseaseResult.confidenceThreshold ?? 85}%)`
                      : 'Image Unclear or Blurred'}
                  </h4>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    {diseaseResult.message ||
                      'The uploaded image is unclear or blurred. Please capture another clear photograph of the affected leaf.'}
                  </p>
                  <div className="rounded-lg bg-white/80 border border-amber-200/80 p-3">
                    <p className="text-[11px] font-semibold text-[#252B27] mb-1.5">
                      Photo Capture Instructions:
                    </p>
                    <ul className="space-y-1 text-[11px] text-[#252B27]">
                      <li>• Capture the complete leaf.</li>
                      <li>• Use sufficient natural lighting.</li>
                      <li>• Keep the camera focused on the leaf.</li>
                      <li>• Avoid shadows and blurry photographs.</li>
                      <li>• Keep the affected portion clearly visible.</li>
                    </ul>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => retakePhotoInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#245C45] hover:bg-[#1D4B38] text-white transition-colors"
                    >
                      Retake Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => uploadImageInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-[#EDF3F0] border border-[#E5E9E5] text-[#252B27] transition-colors"
                    >
                      Upload Another Image
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className={`rounded-xl p-4 border ${
                    diseaseResult.disease === 'Healthy'
                      ? 'bg-[#EDF3F0] border-[#245C45]/20'
                      : 'bg-red-50 border-red-200'
                  }`}>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <h4 className="font-semibold text-base text-[#252B27]">{diseaseResult.disease}</h4>
                      <div className="flex items-center gap-1.5">
                        {typeof diseaseResult.confidence === 'number' && (
                          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border ${
                            diseaseResult.confidence >= 80
                              ? 'bg-white text-[#245C45] border-[#245C45]/20'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {diseaseResult.confidence}% {t('confidence')}
                          </span>
                        )}
                        {diseaseResult.isTrainedClassifier === false && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-white text-[#788078] border border-[#E5E9E5]">
                            Zero-Shot AI Vision
                          </span>
                        )}
                      </div>
                    </div>
                    {diseaseResult.crop && (
                      <p className="text-xs text-[#788078]">Crop: <strong className="text-[#252B27]">{diseaseResult.crop}</strong></p>
                    )}
                    <p className="text-[11px] text-[#788078] mt-2">
                      AI-assisted suggestion only (model confidence is not test-set accuracy) — not a confirmed diagnosis. Consult an agricultural expert before applying treatments.
                    </p>
                  </div>

                  {/* Symptoms */}
                  {diseaseResult.symptoms?.length > 0 && (
                    <div className="bg-[#F7F8F6] border border-[#E5E9E5] rounded-xl p-4">
                      <h5 className="text-xs font-semibold uppercase tracking-wider text-amber-800 mb-2 flex items-center gap-1.5">
                        <AlertTriangle size={13} /> {t('symptoms')}
                      </h5>
                      <ul className="space-y-1">
                        {diseaseResult.symptoms.map((s: string, i: number) => (
                          <li key={i} className="text-xs text-[#252B27]">• {s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Treatment */}
                  {(diseaseResult.treatment?.organic?.length > 0 || diseaseResult.treatment?.chemical?.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {diseaseResult.treatment?.organic?.length > 0 && (
                        <div className="bg-[#EDF3F0] rounded-xl p-4 border border-[#245C45]/20">
                          <h5 className="text-xs font-semibold text-[#245C45] mb-2">{t('organic')}</h5>
                          {diseaseResult.treatment.organic.map((t2: string, i: number) => (
                            <p key={i} className="text-xs text-[#252B27] mb-1">• {t2}</p>
                          ))}
                        </div>
                      )}
                      {diseaseResult.treatment?.chemical?.length > 0 && (
                        <div className="bg-[#F7F8F6] rounded-xl p-4 border border-[#E5E9E5]">
                          <h5 className="text-xs font-semibold text-[#252B27] mb-2">{t('chemical')}</h5>
                          {diseaseResult.treatment.chemical.map((t2: string, i: number) => (
                            <p key={i} className="text-xs text-[#252B27] mb-1">• {t2}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Low Confidence Prompt */}
                  {diseaseResult.lowConfidence && (
                    <div className="rounded-xl p-3.5 border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-700" />
                      <span>
                        {diseaseResult.message ||
                          'Confidence is low. Please upload a clearer, close-up, well-lit photo or an additional angle of the affected leaf.'}
                      </span>
                    </div>
                  )}

                  {/* Recommended Next Steps */}
                  {diseaseResult.prevention?.length > 0 && (
                    <div className="bg-[#F7F8F6] border border-[#E5E9E5] rounded-xl p-4">
                      <h5 className="text-xs font-semibold uppercase tracking-wider text-[#245C45] mb-2">Recommended Next Steps</h5>
                      <ul className="space-y-1">
                        {diseaseResult.prevention.map((step: string, i: number) => (
                          <li key={i} className="text-xs text-[#252B27]">• {step}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Official Agricultural References */}
                  {diseaseResult.references?.length > 0 && (
                    <div className="bg-[#F7F8F6] border border-[#E5E9E5] rounded-xl p-4">
                      <h5 className="text-xs font-semibold uppercase tracking-wider text-[#245C45] mb-2">
                        Official Agricultural References
                      </h5>
                      <ul className="space-y-1.5">
                        {diseaseResult.references.map((ref: any, idx: number) => (
                          <li key={idx} className="text-xs text-[#252B27]">
                            <a
                              href={ref.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#245C45] font-medium hover:underline"
                            >
                              {ref.name}
                            </a>
                            {ref.scope && <span className="text-[#788078]"> — {ref.scope}</span>}
                          </li>
                        ))}
                      </ul>
                      {diseaseResult.referenceNote && (
                        <p className="text-[11px] text-[#788078] mt-2">{diseaseResult.referenceNote}</p>
                      )}
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="flex flex-col items-center justify-center h-64 text-[#788078]">
                <Bug size={40} className="mb-3 opacity-40 text-[#245C45]" />
                <p className="text-sm">{t('disease_empty_prompt')}</p>
              </div>
            )}
          </div>
        </div>

        {/* Degree-Day Based Pest Risk Prediction */}
        <div className="liquid-glass rounded-[28px] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-black/[0.06]">
            <div>
              <h3 className="text-base font-semibold text-[#1A201C] flex items-center gap-2">
                <AlertTriangle size={17} className="text-[#245C45]" /> {t('pest_risk_heading')}
              </h3>
              <p className="text-xs text-[#5C665E] mt-0.5">
                Rule-based thermal accumulation for {cropName} ({growthStage}) using available weather temperatures — not a confirmed infestation.
              </p>
            </div>
            <span className="text-[11px] font-mono bg-emerald-500/10 text-[#1D4B38] px-3 py-1 rounded-full border border-emerald-500/20">
              DD = max(0, (Tmax + Tmin)/2 − Tbase)
            </span>
          </div>

          {pestLoading ? (
            <p className="text-xs text-[#5C665E]">Calculating degree-day pest risk...</p>
          ) : pestRisks.length === 0 ? (
            <p className="text-xs text-[#5C665E]">Pest risk assessment is currently unavailable.</p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {pestRisks.map((pest) => {
                const badgeClass =
                  pest.riskLevel === 'High'
                    ? 'bg-red-500/10 text-red-700 border-red-400/30'
                    : pest.riskLevel === 'Moderate'
                      ? 'bg-amber-500/10 text-amber-800 border-amber-400/30'
                      : pest.riskLevel === 'Low'
                        ? 'bg-emerald-500/10 text-[#1D4B38] border-emerald-500/25'
                        : 'bg-white/60 text-[#5C665E] border-black/10';
                return (
                  <div key={pest.pestId} className="liquid-glass-subtle ios-parallax-card rounded-2xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-sm text-[#252B27]">
                          {pest.pestName}{' '}
                          <span className="text-xs font-normal italic text-[#788078]">({pest.scientificName})</span>
                        </h4>
                        <p className="text-xs text-[#788078] mt-0.5">
                          Affected Crop: <strong className="text-[#252B27]">{pest.affectedCrop}</strong>
                          {pest.isHostCropMatch && (
                            <span className="ml-2 text-[11px] text-[#245C45] font-medium">• {t('matches_active_crop')}</span>
                          )}
                        </p>
                      </div>
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border shrink-0 ${badgeClass}`}>
                        {pest.riskLevel} Risk
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white rounded-lg p-2.5 border border-[#E5E9E5]">
                        <span className="text-[#788078] block">Degree-Days Accumulated</span>
                        <strong className="text-[#252B27] font-mono">
                          {pest.accumulatedDegreeDays !== null ? `${pest.accumulatedDegreeDays} °D (${pest.daysEvaluated}d)` : 'Unavailable'}
                        </strong>
                      </div>
                      <div className="bg-white rounded-lg p-2.5 border border-[#E5E9E5]">
                        <span className="text-[#788078] block">Base / Generation Target</span>
                        <strong className="text-[#252B27] font-mono">
                          Tb {pest.baseTempC}°C / {pest.generationDegreeDays} °D
                        </strong>
                      </div>
                    </div>

                    <p className="text-xs text-[#252B27]">{pest.riskExplanation}</p>

                    {pest.dataLimitation && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                        {pest.dataLimitation}
                      </div>
                    )}

                    <div>
                      <h5 className="text-[11px] font-semibold uppercase tracking-wider text-[#245C45] mb-1">
                        Preventive Recommendations
                      </h5>
                      <ul className="space-y-1">
                        {pest.preventiveRecommendations?.map((rec: string, i: number) => (
                          <li key={i} className="text-xs text-[#252B27]">• {rec}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-[#E5E9E5] space-y-1">
                      {historicalGdd?.available && historicalGdd?.seriesByPest?.[pest.pestId]?.series?.length > 0 && (
                        <div className="mb-2 rounded-lg bg-white border border-[#E5E9E5] p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-[#245C45]">
                              Sowing-to-Date GDD Trend ({historicalGdd.startDate} → {historicalGdd.endDate})
                            </span>
                            <span className="font-mono text-[#252B27]">
                              {historicalGdd.seriesByPest[pest.pestId].totalCumulativeDD} °D ({historicalGdd.seriesByPest[pest.pestId].daysEvaluated}d)
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {historicalGdd.seriesByPest[pest.pestId].series.slice(-5).map((pt: any) => (
                              <span
                                key={pt.date}
                                className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#F7F8F6] border border-[#E5E9E5] text-[#252B27]"
                              >
                                {pt.date.slice(5)}: {pt.cumulativeDD}°D ({pt.riskLevel})
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      <p className="text-[11px] text-[#788078]">
                        <strong className="text-[#252B27]">Threshold Reference:</strong> {pest.thresholdReference}
                      </p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                        {pest.references?.map((ref: any, idx: number) => (
                          <a
                            key={idx}
                            href={ref.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#245C45] hover:underline font-medium"
                          >
                            {ref.name}
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </div>
      )}

      {/* ─── IRRIGATION SECTION ───────────────────────────────── */}
      {activeSection === 'irrigation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 liquid-glass rounded-[28px] p-5 sm:p-6">
            <h3 className="text-base font-semibold text-[#1A201C] mb-4 flex items-center gap-2">
              <Droplets size={17} className="text-[#245C45]" /> {t('irrigation')}
            </h3>
            <div className="space-y-4 mb-5">
              {/* Planted Crop & Sowing Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1A201C] mb-1.5">
                    Planted {t('crop_name')}
                  </label>
                  <select
                    value={cropName}
                    onChange={(e) => setCropName(e.target.value)}
                    className="w-full bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-2xl px-3.5 py-2 text-[#1A201C] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
                  >
                    <option value="Rice">Rice (Paddy)</option>
                    <option value="Cotton">Cotton</option>
                    <option value="Groundnut">Groundnut (Peanut)</option>
                    <option value="Maize">Maize (Corn)</option>
                    <option value="Wheat">Wheat</option>
                    <option value="Tomato">Tomato</option>
                    <option value="Soybean">Soybean</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A201C] mb-1.5">
                    Sowing Date
                  </label>
                  <input
                    type="date"
                    value={sowingDate}
                    onChange={(e) => setSowingDate(e.target.value)}
                    aria-label="Irrigation sowing date"
                    className="w-full bg-white/75 backdrop-blur-md border border-black/[0.08] rounded-2xl px-3.5 py-2 text-[#1A201C] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#245C45]/25"
                  />
                </div>
              </div>

              {/* Auto-Estimated Stage Summary */}
              <div className="liquid-glass-subtle rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#5C665E]">
                  Stage:{' '}
                  <strong className="text-[#245C45]">
                    {stageEstimate?.estimatedStage?.stageName || growthStage}
                  </strong>
                </span>
                {typeof stageEstimate?.daysAfterSowing === 'number' && (
                  <span className="text-[11px] font-mono bg-emerald-500/10 text-[#1D4B38] px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                    Day {stageEstimate.daysAfterSowing}
                  </span>
                )}
              </div>

              <div className="liquid-glass-subtle rounded-2xl p-4">
                <div className="flex items-center justify-between text-xs mb-2">
                  <label className="font-medium text-[#5C665E]">{t('soil_moisture')}</label>
                  <span className="text-[#1A201C] font-bold tabular-nums text-sm">{soilData.moisture}%</span>
                </div>
                <div className="relative h-3.5 bg-black/[0.06] rounded-full overflow-hidden">
                  <div
                    className={`absolute inset-y-0 left-0 rounded-full transition-all duration-500 ${
                      soilData.moisture > 60 ? 'bg-gradient-to-r from-[#245C45] to-emerald-500' : soilData.moisture > 30 ? 'bg-amber-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${soilData.moisture}%` }}
                  />
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={soilData.moisture}
                  onChange={(e) => setSoilData({ ...soilData, moisture: parseFloat(e.target.value) })}
                  aria-label="Soil moisture percentage"
                  className="w-full mt-2.5"
                />
                <div className="flex justify-between text-[11px] text-[#5C665E] mt-1">
                  <span>Dry (0%)</span>
                  <span>Optimal (60%+)</span>
                  <span>100%</span>
                </div>
              </div>
            </div>
            <button
              onClick={getIrrigation}
              className="ios-pressable w-full bg-[#245C45] hover:bg-[#1D4B38] text-white font-semibold text-sm py-3 rounded-full shadow-sm transition-all flex items-center justify-center gap-2"
            >
              <Droplets size={16} />
              {t('get_irrigation_advice')}
            </button>
          </div>

          <div className="lg:col-span-7 liquid-glass rounded-[28px] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#1A201C]">{t('stage_aware_irrigation')}</h3>
              <span className="text-xs bg-emerald-500/10 text-[#1D4B38] px-3 py-1 rounded-full border border-emerald-500/20 font-mono">
                ETc = ET₀ × Kc
              </span>
            </div>
            {irrigationResult ? (
              <div className="space-y-4">
                <div className="liquid-glass-subtle rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#5C665E]">
                    {t('active_crop')}: <strong className="text-[#1A201C]">{cropName}</strong> • {t('stage_label')}:{' '}
                    <strong className="text-[#245C45] capitalize">{irrigationResult.stageInfo?.stageName || growthStage}</strong>
                    {sowingDate && (
                      <>
                        {' '}• Sown: <strong className="text-[#1A201C]">{sowingDate}</strong>
                      </>
                    )}
                  </span>
                  <span className={`px-2 py-0.5 rounded-md uppercase font-semibold text-[10px] border ${urgencyColors[irrigationResult.urgency] || ''}`}>
                    {t('urgency')}: {t(irrigationResult.urgency)}
                  </span>
                </div>

                <p className="text-sm text-[#252B27]">{irrigationResult.recommendation}</p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="bg-[#F7F8F6] rounded-lg p-2.5 border border-[#E5E9E5]">
                    <p className="text-lg font-semibold text-[#252B27]">{irrigationResult.et0}</p>
                    <p className="text-[10px] text-[#788078]">ET₀ (mm/day)</p>
                  </div>
                  <div className="bg-[#F7F8F6] rounded-lg p-2.5 border border-[#E5E9E5]">
                    <p className="text-lg font-semibold text-[#252B27]">{irrigationResult.cropCoefficientKc || 1.15}</p>
                    <p className="text-[10px] text-[#788078]">Crop Kc Factor</p>
                  </div>
                  <div className="bg-[#F7F8F6] rounded-lg p-2.5 border border-[#E5E9E5]">
                    <p className="text-lg font-semibold text-[#252B27]">{irrigationResult.etc || (irrigationResult.et0 * 1.15).toFixed(2)}</p>
                    <p className="text-[10px] text-[#788078]">ETc (mm/day)</p>
                  </div>
                  <div className="bg-[#EDF3F0] rounded-lg p-2.5 border border-[#245C45]/20">
                    <p className="text-lg font-semibold text-[#245C45]">{irrigationResult.waterNeeded}</p>
                    <p className="text-[10px] text-[#245C45]">Net Need (mm)</p>
                  </div>
                </div>

                <div className="bg-[#EDF3F0] rounded-lg p-3 border border-[#245C45]/20 flex items-center justify-between text-xs">
                  <span className="text-[#252B27]">Total Farm Water Required ({acreage} acres):</span>
                  <span className="font-semibold text-[#245C45] text-sm">
                    {(irrigationResult.totalWaterNeededLiters || Math.round(irrigationResult.waterNeeded * 4046.86 * acreage)).toLocaleString()} Liters
                  </span>
                </div>

                {irrigationResult.irrigationSchedule && (
                  <div className="bg-[#F7F8F6] rounded-lg p-3 border border-[#E5E9E5] text-xs space-y-1">
                    <p className="text-[#788078]">
                      <strong className="text-[#252B27]">Timing:</strong> {irrigationResult.irrigationSchedule.recommendedTime}
                    </p>
                    <p className="text-[#788078]">
                      <strong className="text-[#252B27]">Method:</strong> {irrigationResult.irrigationSchedule.methodRecommended}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-48 text-[#788078]">
                <Droplets size={40} className="mb-3 opacity-40 text-[#245C45]" />
                <p className="text-sm">{t('irrigation_empty_prompt')}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── MARKET SIGNALS & HARVEST TIMING SECTION ─────────── */}
      {activeSection === 'market' && (
        <MarketSignals
          lat={activeLocation?.lat ?? null}
          lng={activeLocation?.lng ?? null}
          locationSource={locationSource}
          gpsLoading={gpsLoading}
          gpsError={gpsError}
          onRequestLocation={() => {
            if (!gpsPosition) handleLocateMe();
          }}
          onSelectOnMap={() => navigate('/dashboard')}
          crop={cropName}
          growthStage={growthStage}
          acreage={acreage}
          inputCosts={inputCosts}
          weatherForecast={weather?.forecast}
        />
      )}

      {/* ─── SCENARIO PLANNER & ACTION ALTERNATIVES SECTION ───── */}
      {activeSection === 'scenario' && (
        <ScenarioPlanner
          crop={cropName}
          growthStage={growthStage}
          acreage={acreage}
          totalInputCost={inputCosts.totalInputCost}
          initialRainfallDeficit={scenarioRainfall}
        />
      )}

      {/* ─── ADVISORY SECTION ─────────────────────────────────── */}
      {activeSection === 'advisory' && (
        <ExpertAdvisorChat
          title={t('ask_expert')}
          farmContext={{
            crop: cropName,
            growthStage,
            acreage,
            soil: soilData,
            weather: weather?.current,
            location: activeLocation,
          }}
        />
      )}

      {/* ─── ALERTS / BROADCASTS SECTION ───────────────────────── */}
      {activeSection === 'alerts' && (
        <AlertsPanel
          lat={activeLocation?.lat ?? null}
          lon={activeLocation?.lng ?? null}
          locationName={weather?.location?.name}
          crop={cropName}
          sowingDate={sowingDate}
          growthStage={growthStage}
          acreage={acreage}
          soil={soilData}
          weather={weather}
        />
      )}
    </div>
  );
};

export default FarmerDashboard;
