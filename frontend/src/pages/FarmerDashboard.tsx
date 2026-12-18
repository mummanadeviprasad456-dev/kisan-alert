import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Cloud, Droplets, Wind, Thermometer, Sun, Upload, Send,
  Sprout, Bug, Zap, MapPin, BarChart3, Leaf, AlertTriangle, Navigation,
  TrendingUp, Sliders, Layers,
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

const FarmerDashboard: React.FC = () => {
  const { t } = useLanguage();
  const { language } = useLanguage();
  const { profile } = useAuth();

  // State
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname.split('/').pop() || 'overview';
  const activeSection = (path === 'dashboard' || path === 'weather') ? 'overview' : path;
  const [weather, setWeather] = useState<WeatherData | null>(null);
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

  // MEDHA Farm Profile & Financial Extensions
  const [cropName, setCropName] = useState('Rice');
  const [growthStage, setGrowthStage] = useState('flowering');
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

  // Disease detection
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [diseaseResult, setDiseaseResult] = useState<any>(null);
  const [diseaseError, setDiseaseError] = useState<string | null>(null);
  const [diseaseLoading, setDiseaseLoading] = useState(false);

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
    try {
      const res = await axios.get(`${API_URL}/weather`, { params: { lat, lon: lng } });
      setWeather(res.data);
    } catch (error) {
      // Use mock weather data if API is down
      setWeather({
        current: {
          temp: 32, feels_like: 35, humidity: 68, pressure: 1012,
          wind_speed: 5.2, description: 'Partly Cloudy', icon: '02d',
          rainfall: 2.5, uv_index: 7,
        },
        forecast: [
          { date: '2026-07-05', temp_max: 35, temp_min: 24, humidity: 72, description: 'Sunny', icon: '01d', rain_chance: 10 },
          { date: '2026-07-06', temp_max: 33, temp_min: 23, humidity: 78, description: 'Cloudy', icon: '04d', rain_chance: 45 },
          { date: '2026-07-07', temp_max: 29, temp_min: 22, humidity: 85, description: 'Light Rain', icon: '10d', rain_chance: 80 },
          { date: '2026-07-08', temp_max: 31, temp_min: 23, humidity: 70, description: 'Sunny', icon: '01d', rain_chance: 15 },
          { date: '2026-07-09', temp_max: 34, temp_min: 25, humidity: 65, description: 'Clear', icon: '01d', rain_chance: 5 },
        ],
        location: { lat, lon: lng, name: 'Hyderabad' },
      });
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

  const getCropRecommendation = async () => {
    setCropLoading(true);
    try {
      const res = await axios.post(`${API_URL}/ai/crop-recommendation`, {
        soil: soilData,
        weather: weather?.current,
        location: activeLocation,
        language,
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

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      const msg = 'Please select a valid image file (JPG, PNG, or WebP).';
      setDiseaseError(msg);
      toast.error(msg);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      const msg = 'Image size must be 10MB or less.';
      setDiseaseError(msg);
      toast.error(msg);
      return;
    }

    setDiseaseError(null);
    setDiseaseResult(null);
    setSelectedImage(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const detectDisease = async () => {
    if (!selectedImage) {
      toast.error('Please upload an image first');
      return;
    }
    setDiseaseLoading(true);
    setDiseaseError(null);
    try {
      const formData = new FormData();
      formData.append('image', selectedImage);
      const res = await axios.post(`${API_URL}/ai/disease-detection`, formData);
      setDiseaseResult(res.data);
      if (res.data?.unclear) {
        toast.error(res.data.message || 'Image is unclear. Please upload a clearer crop or leaf photo.');
      } else {
        toast.success('AI analysis complete');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Failed to analyze crop image. Please check your connection and try again.';
      setDiseaseResult(null);
      setDiseaseError(msg);
      toast.error(msg);
    } finally {
      setDiseaseLoading(false);
    }
  };

  const getIrrigation = async () => {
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

  return (
    <div className="space-y-6 pt-2">
      {/* Welcome Header */}
      <div className="bg-white rounded-xl border border-[#E5E9E5] p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#252B27] tracking-tight">
            {t('welcome_farmer')}, {profile?.name || 'Farmer'}
          </h2>
          <p className="text-[#788078] text-sm mt-0.5">
            AI-powered insights for your farm • {new Date().toLocaleDateString()}
          </p>
        </div>
        <span className="text-xs font-medium px-3 py-1 rounded-md bg-[#EDF3F0] text-[#245C45] border border-[#245C45]/20">
          Active Crop: {cropName} ({acreage} ac)
        </span>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title={t('temperature')} value={`${weather?.current.temp?.toFixed(1) || '--'}°C`} icon={<Thermometer size={18} />} color="amber" trend="up" trendValue="+2°" />
        <StatsCard title={t('humidity')} value={`${weather?.current.humidity || '--'}%`} icon={<Droplets size={18} />} color="blue" />
        <StatsCard title={t('wind_speed')} value={`${weather?.current.wind_speed?.toFixed(1) || '--'} m/s`} icon={<Wind size={18} />} color="purple" />
        <StatsCard title={t('rainfall')} value={`${weather?.current.rainfall?.toFixed(1) || '0'} mm`} icon={<Cloud size={18} />} color="emerald" />
      </div>

      {/* Section Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {[
          { id: 'overview', icon: BarChart3, label: t('weather') },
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
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors border focus:outline-none focus:ring-2 focus:ring-[#245C45]/30 ${
              activeSection === tab.id
                ? 'bg-[#245C45] text-white border-[#245C45]'
                : 'bg-white text-[#788078] border-[#E5E9E5] hover:text-[#252B27]'
            }`}
          >
            <tab.icon size={15} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* ─── WEATHER / OVERVIEW SECTION ──────────────────────── */}
      {activeSection === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Map */}
          <div className="bg-white border border-[#E5E9E5] rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#252B27] flex items-center gap-2">
                <MapPin size={17} className="text-[#245C45]" /> {t('select_location')}
              </h3>
              <button
                onClick={handleLocateMe}
                disabled={gpsLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EDF3F0] text-[#245C45] border border-[#245C45]/20 hover:bg-[#245C45] hover:text-white transition-colors disabled:opacity-50"
              >
                <Navigation size={13} className={gpsLoading ? 'animate-pulse' : ''} />
                {gpsLoading ? 'Locating…' : 'Locate Me'}
              </button>
            </div>
            {gpsError && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{gpsError}</span>
              </div>
            )}
            <FarmMap
              onLocationSelect={handleLocationSelect}
              initialLat={activeLocation?.lat}
              initialLng={activeLocation?.lng}
              currentLocation={gpsPosition}
              onLocateMe={handleLocateMe}
              locating={gpsLoading}
              height="350px"
            />
          </div>

          {/* 5-Day Forecast */}
          <div className="bg-white border border-[#E5E9E5] rounded-xl p-5 shadow-xs">
            <h3 className="text-base font-semibold text-[#252B27] mb-4 flex items-center gap-2">
              <Sun size={17} className="text-amber-600" /> {t('forecast')}
            </h3>
            <div className="space-y-2.5">
              {weather?.forecast.map((day, i) => (
                <div key={i} className="flex items-center justify-between bg-[#F7F8F6] border border-[#E5E9E5] rounded-lg p-3 hover:bg-[#EDF3F0]/50 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="text-xl">
                      {day.description.includes('rain') ? '🌧️' : day.description.includes('cloud') ? '⛅' : '☀️'}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#252B27]">{new Date(day.date).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })}</p>
                      <p className="text-xs text-[#788078] capitalize">{day.description}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-[#252B27]">{day.temp_max.toFixed(0)}° / {day.temp_min.toFixed(0)}°</p>
                    <p className="text-xs text-[#245C45] font-medium">Rain {day.rain_chance}%</p>
                  </div>
                </div>
              )) || <p className="text-[#788078] text-sm">Loading forecast...</p>}
            </div>
          </div>
        </div>
      )}

      {/* ─── CROP RECOMMENDATION & FARM PROFILE SECTION ────── */}
      {activeSection === 'crop' && (
        <div className="space-y-6">
          {/* Farm Profile Configuration Card */}
          <div className="bg-white border border-[#E5E9E5] rounded-xl p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-[#E5E9E5]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#EDF3F0] text-[#245C45] flex items-center justify-center">
                  <Layers size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#252B27]">Farm Profile &amp; Economic Parameters</h3>
                  <p className="text-xs text-[#788078]">Configure your active crop, phenological growth stage, and seasonal input costs</p>
                </div>
              </div>
              <span className="text-xs font-mono bg-[#EDF3F0] text-[#245C45] px-3 py-1 rounded-md border border-[#245C45]/20 font-medium">
                Total Working Capital: ₹{inputCosts.totalInputCost.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
              {/* Crop Selector */}
              <div>
                <label className="block text-xs font-medium text-[#252B27] mb-1.5">
                  {t('crop_name')}
                </label>
                <select
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  className="w-full bg-white border border-[#E5E9E5] rounded-lg px-3.5 py-2.5 text-[#252B27] text-sm focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45]"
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

              {/* Growth Stage Selector */}
              <div>
                <label className="block text-xs font-medium text-[#252B27] mb-1.5">
                  {t('growth_stage')}
                </label>
                <select
                  value={growthStage}
                  onChange={(e) => setGrowthStage(e.target.value)}
                  className="w-full bg-white border border-[#E5E9E5] rounded-lg px-3.5 py-2.5 text-[#252B27] text-sm focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45]"
                >
                  <option value="sowing">Sowing &amp; Nursery (Kc 0.40 - 1.05)</option>
                  <option value="vegetative">Vegetative &amp; Canopy Growth (Kc 0.70 - 1.15)</option>
                  <option value="flowering">Flowering &amp; Reproductive (Kc 1.05 - 1.30)</option>
                  <option value="grain_filling">Pod / Grain Filling (Kc 0.90 - 1.10)</option>
                  <option value="maturity">Maturity &amp; Harvest Ready (Kc 0.50 - 0.70)</option>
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Soil Input Form */}
            <div className="bg-white border border-[#E5E9E5] rounded-xl p-5 shadow-xs">
              <h3 className="text-base font-semibold text-[#252B27] mb-4 flex items-center gap-2">
                <Leaf size={17} className="text-[#245C45]" /> {t('soil_data')}
              </h3>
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
                      <span className="text-[#788078] font-medium">{field.label}</span>
                      <span className="text-[#245C45] font-semibold font-mono">{(soilData as any)[field.key]}</span>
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
                <button
                  onClick={getCropRecommendation}
                  disabled={cropLoading}
                  className="w-full mt-2 bg-[#245C45] hover:bg-[#1D4B38] text-white font-medium text-sm py-2.5 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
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

            {/* Results */}
            <div className="bg-white border border-[#E5E9E5] rounded-xl p-5 shadow-xs">
              <h3 className="text-base font-semibold text-[#252B27] mb-4">AI {t('crop_recommendation')}</h3>
              {cropResults ? (
                <div className="space-y-3.5">
                  {cropResults.recommendations?.map((rec: any, i: number) => (
                    <div key={i} className="bg-[#F7F8F6] rounded-xl p-4 border border-[#E5E9E5]">
                      <div className="flex items-center justify-between mb-1.5">
                        <h4 className="font-semibold text-sm text-[#252B27]">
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
                          toast.success(`Active crop set to ${rec.crop}`);
                        }}
                        className="mt-2.5 text-xs font-medium text-[#245C45] hover:underline flex items-center gap-1"
                      >
                        <span>Set as Active Farm Crop</span> →
                      </button>
                    </div>
                  ))}

                  {/* Fertilizer Plan */}
                  {cropResults.fertilizer && (
                    <div className="bg-[#EDF3F0] rounded-xl p-4 border border-[#245C45]/20">
                      <h4 className="font-semibold text-xs uppercase tracking-wider text-[#245C45] mb-2 flex items-center gap-1.5">
                        <Zap size={14} /> {t('fertilizer_plan')}
                      </h4>
                      {Object.entries(cropResults.fertilizer).map(([key, val]) => (
                        <p key={key} className="text-xs text-[#252B27] mb-1">• {val as string}</p>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-64 text-[#788078]">
                  <Sprout size={40} className="mb-3 opacity-40 text-[#245C45]" />
                  <p className="text-sm">Enter soil data and click to get AI recommendations</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── DISEASE DETECTION SECTION ────────────────────────── */}
      {activeSection === 'disease' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upload */}
          <div className="bg-white border border-[#E5E9E5] rounded-xl p-5 shadow-xs">
            <h3 className="text-base font-semibold text-[#252B27] mb-4 flex items-center gap-2">
              <Bug size={17} className="text-[#245C45]" /> {t('upload_image')}
            </h3>
            <label className="block w-full cursor-pointer">
              <div className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors bg-[#F7F8F6] ${
                imagePreview ? 'border-[#245C45]/40' : 'border-[#E5E9E5] hover:border-[#245C45]/40'
              }`}>
                {imagePreview ? (
                  <img src={imagePreview} alt="Preview" className="w-full h-64 object-cover rounded-lg" />
                ) : (
                  <div className="flex flex-col items-center text-[#788078]">
                    <Upload size={36} className="mb-3 opacity-60 text-[#245C45]" />
                    <p className="text-sm font-medium text-[#252B27]">Click or drag an image here</p>
                    <p className="text-xs mt-1">JPG, PNG, WebP up to 10MB</p>
                  </div>
                )}
              </div>
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
            <button
              onClick={detectDisease}
              disabled={diseaseLoading || !selectedImage}
              className="w-full mt-4 bg-[#245C45] hover:bg-[#1D4B38] text-white font-medium text-sm py-2.5 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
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

          {/* Results */}
          <div className="bg-white border border-[#E5E9E5] rounded-xl p-5 shadow-xs">
            <h3 className="text-base font-semibold text-[#252B27] mb-4">AI-Assisted Disease Suggestion</h3>
            {diseaseError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{diseaseError}</span>
              </div>
            )}
            {diseaseResult ? (
              diseaseResult.unclear ? (
                <div className="rounded-xl p-4 border border-amber-200 bg-amber-50 space-y-2">
                  <h4 className="font-semibold text-sm text-amber-800 flex items-center gap-2">
                    <AlertTriangle size={15} /> Image Unclear
                  </h4>
                  <p className="text-xs text-amber-900">
                    {diseaseResult.message || 'Could not clearly identify a crop or leaf in this image. Please upload a well-lit, close-up photo of the affected leaf.'}
                  </p>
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
                      {typeof diseaseResult.confidence === 'number' && (
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border ${
                          diseaseResult.confidence >= 80
                            ? 'bg-white text-[#245C45] border-[#245C45]/20'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}>
                          {diseaseResult.confidence}% {t('confidence')}
                        </span>
                      )}
                    </div>
                    {diseaseResult.crop && (
                      <p className="text-xs text-[#788078]">Crop: <strong className="text-[#252B27]">{diseaseResult.crop}</strong></p>
                    )}
                    <p className="text-[11px] text-[#788078] mt-2">
                      AI-assisted suggestion only — not a confirmed diagnosis. Consult an agricultural expert before applying treatments.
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
                </div>
              )
            ) : (
              <div className="flex flex-col items-center justify-center h-64 text-[#788078]">
                <Bug size={40} className="mb-3 opacity-40 text-[#245C45]" />
                <p className="text-sm">Upload a crop image for AI disease analysis</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── IRRIGATION SECTION ───────────────────────────────── */}
      {activeSection === 'irrigation' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E5E9E5] rounded-xl p-5 shadow-xs">
            <h3 className="text-base font-semibold text-[#252B27] mb-4 flex items-center gap-2">
              <Droplets size={17} className="text-[#245C45]" /> {t('irrigation')}
            </h3>
            <div className="space-y-4 mb-5">
              <div>
                <label className="text-xs font-medium text-[#788078]">{t('soil_moisture')}</label>
                <div className="mt-2 relative h-3 bg-[#E5E9E5] rounded-full overflow-hidden">
                  <div
                    className={`absolute inset-y-0 left-0 rounded-full transition-all duration-300 ${
                      soilData.moisture > 60 ? 'bg-[#245C45]' : soilData.moisture > 30 ? 'bg-amber-600' : 'bg-red-600'
                    }`}
                    style={{ width: `${soilData.moisture}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-[#788078] mt-1.5">
                  <span>0%</span>
                  <span className="text-[#252B27] font-semibold">{soilData.moisture}%</span>
                  <span>100%</span>
                </div>
              </div>
            </div>
            <button
              onClick={getIrrigation}
              className="w-full bg-[#245C45] hover:bg-[#1D4B38] text-white font-medium text-sm py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <Droplets size={16} />
              Get Irrigation Advice
            </button>
          </div>

          <div className="bg-white border border-[#E5E9E5] rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#252B27]">Stage-Aware Irrigation Advisory</h3>
              <span className="text-xs bg-[#F7F8F6] text-[#245C45] px-2.5 py-1 rounded-md border border-[#E5E9E5] font-mono">
                ETc = ET₀ × Kc
              </span>
            </div>
            {irrigationResult ? (
              <div className="space-y-4">
                <div className="bg-[#F7F8F6] rounded-lg p-3 border border-[#E5E9E5] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#788078]">
                    Active Crop: <strong className="text-[#252B27]">{cropName}</strong> • Stage:{' '}
                    <strong className="text-[#245C45] capitalize">{irrigationResult.stageInfo?.stageName || growthStage}</strong>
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
                <p className="text-sm">Click "Get Irrigation Advice" to calculate stage-aware water needs</p>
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
