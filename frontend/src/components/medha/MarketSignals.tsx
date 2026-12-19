import React, { useState, useEffect } from 'react';
import {
  TrendingUp, TrendingDown, Minus, Truck, DollarSign, Calendar,
  AlertTriangle, CheckCircle, ShieldAlert, Sparkles, RefreshCw, Info, MapPin, Navigation,
} from 'lucide-react';
import axios from 'axios';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || '/api';

const calculateHaversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return parseFloat((R * c).toFixed(1));
};

interface MarketSignalsProps {
  lat: number | null;
  lng: number | null;
  locationSource?: 'gps' | 'profile' | null;
  gpsLoading?: boolean;
  gpsError?: string | null;
  onRequestLocation?: () => void;
  onSelectOnMap?: () => void;
  crop: string;
  growthStage: string;
  acreage: number;
  inputCosts: {
    seedCost: number;
    fertilizerCost: number;
    pesticideCost: number;
    otherCost: number;
    totalInputCost: number;
  };
  weatherForecast?: Array<{
    date: string;
    temp_max: number;
    temp_min: number;
    humidity: number;
    description: string;
    rain_chance: number;
  }>;
}

interface MandiMarketInfo {
  mandiId: string;
  name: string;
  town?: string;
  district: string;
  state: string;
  lat?: number;
  lng?: number;
  verificationStatus?: 'verified_location' | 'demo_benchmark';
  marketCategory?: 'local_apmc' | 'regional_benchmark';
  commodity: string;
  variety: string;
  currentPricePerQuintal: number;
  previousPricePerQuintal: number;
  priceChange7d: number;
  trend: 'up' | 'down' | 'stable';
  trendPercentage: number;
  isLivePrice?: boolean;
  distanceKm: number;
  distanceType?: 'approx_straight_line';
  estimatedTransportCost: number;
  transportCostAssumptions?: string;
  expectedYieldQuintals: number;
  grossRevenue: number;
  totalInputCost: number;
  netProfit: number;
  profitPerAcre: number;
  dataSource: string;
  isBestMarket: boolean;
}

interface MarketDataResponse {
  crop: string;
  acreage: number;
  expectedYieldQuintals: number;
  totalInputCost: number;
  isLiveData?: boolean;
  dataSourceSummary?: string;
  requiredAdditionalSources?: string[];
  nearbyMarkets?: MandiMarketInfo[];
  regionalMarkets?: MandiMarketInfo[];
  markets: MandiMarketInfo[];
  recommendedMarket: MandiMarketInfo;
  marketInsights: {
    highestPriceMarket: string;
    lowestTransportCostMarket: string;
    optimalHarvestPriceTiming: string;
    summary: string;
  };
}

interface HarvestTimingResponse {
  crop: string;
  growthStage: string;
  isReadyForHarvest?: boolean;
  maturityStatus: string;
  recommendedHarvestWindow: string;
  harvestUrgency: 'low' | 'medium' | 'high' | 'immediate';
  weatherRisk: {
    level: 'low' | 'moderate' | 'high' | 'critical';
    rainRiskDetails: string;
    safeWindowDates: string[];
  };
  marketOpportunity: {
    status: 'Favorable' | 'Neutral' | 'Declining';
    readinessNote?: string;
    priceWindowAdvice: string;
    currentPriceEstimate: string;
  };
  reason: string;
  importantWarnings: string[];
  confidence: number;
  aiEnrichment?: {
    expertTakeaway?: string;
    storageAndPostHarvestTip?: string;
  };
}

const MarketSignals: React.FC<MarketSignalsProps> = ({
  lat,
  lng,
  locationSource = null,
  gpsLoading = false,
  gpsError = null,
  onRequestLocation,
  onSelectOnMap,
  crop,
  growthStage,
  acreage,
  inputCosts,
  weatherForecast,
}) => {
  const { t } = useLanguage();

  const [marketData, setMarketData] = useState<MarketDataResponse | null>(null);
  const { user } = useAuth();
  const [harvestData, setHarvestData] = useState<HarvestTimingResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [radiusFilterKm, setRadiusFilterKm] = useState<number>(0); // 0 = All Distances

  const fetchData = async () => {
    if (!user) {
      setLoading(false);
      setError(t('demo_mode_banner'));
      return;
    }
    if (lat === null || lng === null) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [marketRes, harvestRes] = await Promise.all([
        axios.get(`${API_URL}/market/prices`, {
          params: {
            lat,
            lon: lng,
            crop,
            acreage,
            seedCost: inputCosts.seedCost,
            fertilizerCost: inputCosts.fertilizerCost,
            pesticideCost: inputCosts.pesticideCost,
            otherCost: inputCosts.otherCost,
            totalInputCost: inputCosts.totalInputCost,
          },
        }),
        axios.post(`${API_URL}/ai/harvest-timing`, {
          crop,
          growthStage,
          weatherForecast,
          currentMandiPrice: 2400,
          priceTrend: 'up',
          location: { lat, lng },
        }),
      ]);

      const rawMarket: MarketDataResponse = marketRes.data;
      const normalizeAndSort = (list: MandiMarketInfo[] = []) =>
        list
          .map((m) => ({
            ...m,
            distanceKm:
              typeof m.lat === 'number' && typeof m.lng === 'number'
                ? calculateHaversineKm(lat, lng, m.lat, m.lng)
                : m.distanceKm,
          }))
          .sort((a, b) => a.distanceKm - b.distanceKm);

      const sortedNearby = normalizeAndSort(rawMarket.nearbyMarkets || []);
      const sortedRegional = normalizeAndSort(rawMarket.regionalMarkets || []);
      const sortedAll =
        sortedNearby.length > 0 || sortedRegional.length > 0
          ? [...sortedNearby, ...sortedRegional]
          : normalizeAndSort(rawMarket.markets || []);

      setMarketData({
        ...rawMarket,
        nearbyMarkets: sortedNearby,
        regionalMarkets: sortedRegional,
        markets: sortedAll,
      });
      setHarvestData(harvestRes.data);
    } catch (err: any) {
      console.error('Market signals fetch error:', err);
      setError(
        err?.response?.data?.error ||
          'Unable to load market and harvest data. Please verify network connectivity.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (lat !== null && lng !== null) {
      fetchData();
    }
  }, [lat, lng, crop, growthStage, acreage, inputCosts.totalInputCost]);

  const urgencyBadgeColors: Record<string, string> = {
    low: 'bg-[#EDF3F0] text-[#245C45] border-[#245C45]/20',
    medium: 'bg-amber-50 text-amber-800 border-amber-200',
    high: 'bg-amber-100 text-amber-900 border-amber-300',
    immediate: 'bg-red-50 text-red-700 border-red-200',
  };

  const riskBadgeColors: Record<string, string> = {
    low: 'bg-[#EDF3F0] text-[#245C45] border-[#245C45]/20',
    moderate: 'bg-amber-50 text-amber-800 border-amber-200',
    high: 'bg-amber-100 text-amber-900 border-amber-300',
    critical: 'bg-red-50 text-red-700 border-red-200',
  };

  if (lat === null || lng === null) {
    return (
      <div className="liquid-glass rounded-[28px] p-8 text-center space-y-4">
        <MapPin className="w-10 h-10 text-[#245C45] mx-auto opacity-85" />
        <div>
          <h3 className="text-base font-semibold text-[#1A201C] mb-1">{t('location_required_markets')}</h3>
          <p className="text-sm text-[#5C665E] max-w-md mx-auto">
            {t('market_location_helper')}
          </p>
        </div>
        {gpsError && (
          <div className="max-w-md mx-auto flex items-center gap-2 rounded-2xl border border-amber-300/60 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 text-left">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{gpsError}</span>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {onRequestLocation && (
            <button
              onClick={onRequestLocation}
              disabled={gpsLoading}
              className="ios-pressable inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#245C45] hover:bg-[#1D4B38] text-white text-sm font-semibold shadow-sm transition-all disabled:opacity-50"
            >
              <Navigation size={15} className={gpsLoading ? 'animate-pulse' : ''} />
              {gpsLoading ? t('locating') : t('locate_me')}
            </button>
          )}
          {onSelectOnMap && (
            <button
              onClick={onSelectOnMap}
              className="ios-pressable inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/75 hover:bg-white border border-black/[0.08] text-[#1A201C] text-sm font-medium transition-all"
            >
              <MapPin size={15} className="text-[#245C45]" /> {t('select_location_on_map')}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="liquid-glass rounded-[28px] p-12 flex flex-col items-center justify-center min-h-[320px]">
        <div className="animate-spin h-9 w-9 border-4 border-black/10 border-t-[#245C45] rounded-full mb-3" />
        <p className="text-[#1A201C] text-sm font-semibold">{t('market_analyzing')}</p>
        <p className="text-xs text-[#5C665E] mt-1">{t('market_analyzing_sub')}</p>
      </div>
    );
  }

  if (error || !marketData) {
    return (
      <div className="liquid-glass rounded-[28px] p-8 text-center">
        <AlertTriangle className="w-10 h-10 text-amber-700 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-[#1A201C] mb-1">{t('market_data_unavailable')}</h3>
        <p className="text-sm text-[#5C665E] max-w-md mx-auto mb-5">{error}</p>
        <button
          onClick={fetchData}
          className="ios-pressable inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#245C45] hover:bg-[#1D4B38] text-white text-sm font-semibold shadow-sm transition-all"
        >
          <RefreshCw size={15} /> {t('retry_analysis')}
        </button>
      </div>
    );
  }

  const bestMarket = marketData.recommendedMarket;
  const nearbyList = marketData.nearbyMarkets || [];
  const regionalList = marketData.regionalMarkets || [];
  const filteredNearby =
    radiusFilterKm > 0
      ? nearbyList.filter((m) => m.distanceKm <= radiusFilterKm)
      : nearbyList;
  const filteredRegional =
    radiusFilterKm > 0
      ? regionalList.filter((m) => m.distanceKm <= radiusFilterKm)
      : regionalList;

  return (
    <div className="space-y-6">
      {/* Disclaimer & Active Location Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2 text-amber-900">
          <Info size={16} className="shrink-0 mt-0.5 text-amber-700" />
          <div>
            <span>
              <strong>{marketData.isLiveData ? 'LIVE DATA:' : 'DEMO DATA — Simulated Agmarknet Feed:'}</strong>{' '}
              {marketData.dataSourceSummary ||
                'Mandi prices reflect regional benchmark APMC modal rates for planning purposes.'}
            </span>
            {!marketData.isLiveData && marketData.requiredAdditionalSources?.length ? (
              <p className="text-[11px] text-amber-800 mt-0.5">
                For live nationwide market discovery &amp; prices: {marketData.requiredAdditionalSources.join(' + ')}.
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[#245C45] bg-white border border-[#E5E9E5] px-2.5 py-1 rounded-md flex items-center gap-1 font-medium">
            <MapPin size={12} />
            {locationSource === 'gps' ? 'Live GPS' : 'Saved Farm Profile'}: {lat.toFixed(3)}, {lng.toFixed(3)}
          </span>
          <button
            onClick={fetchData}
            className="shrink-0 flex items-center gap-1 text-[#252B27] hover:text-[#245C45] px-2.5 py-1 rounded-md bg-white border border-[#E5E9E5] font-medium transition-colors"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {/* SECTION 1 — HARVEST TIMING CARD */}
      {harvestData && (
        <div className="liquid-glass rounded-[28px] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-4 border-b border-black/[0.06]">
            <div>
              <div className="flex items-center gap-2">
                <Calendar className="text-[#245C45]" size={18} />
                <h3 className="text-base font-semibold text-[#252B27]">{t('harvest_timing')} &amp; Weather Safety</h3>
              </div>
              <p className="text-xs text-[#788078] mt-0.5">
                Crop: <strong className="text-[#245C45]">{harvestData.crop}</strong> • Stage:{' '}
                <span className="text-[#252B27] capitalize">{harvestData.growthStage}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {harvestData.isReadyForHarvest === false && (
                <span className="text-xs uppercase font-semibold px-2.5 py-1 rounded-md border bg-amber-50 text-amber-800 border-amber-200">
                  Not Ready for Harvest
                </span>
              )}
              <span className={`text-xs uppercase font-semibold px-2.5 py-1 rounded-md border ${urgencyBadgeColors[harvestData.harvestUrgency] || ''}`}>
                Harvest Urgency: {harvestData.harvestUrgency}
              </span>
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${riskBadgeColors[harvestData.weatherRisk.level] || ''}`}>
                Weather Risk: {harvestData.weatherRisk.level.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            {/* Recommended Harvest Window */}
            <div className="md:col-span-2 bg-[#F7F8F6] rounded-xl p-4 border border-[#E5E9E5]">
              <span className="text-[11px] font-semibold text-[#245C45] uppercase tracking-wider block mb-1">
                Recommended Harvest Window
              </span>
              <p className="text-base font-semibold text-[#252B27] leading-snug">{harvestData.recommendedHarvestWindow}</p>
              <p className="text-xs text-[#788078] mt-2 leading-relaxed">{harvestData.reason}</p>
            </div>

            {/* Market Opportunity */}
            <div className="bg-[#F7F8F6] rounded-xl p-4 border border-[#E5E9E5] flex flex-col justify-between">
              <div>
                <span className="text-[11px] font-semibold text-[#245C45] uppercase tracking-wider block mb-1">
                  {harvestData.isReadyForHarvest === false ? 'Pre-Harvest Market Watchlist (No Immediate Sale)' : 'Market Timing Opportunity'}
                </span>
                <span className="text-sm font-semibold text-[#252B27]">
                  {harvestData.isReadyForHarvest === false
                    ? 'Not Ready for Harvest or Sale'
                    : harvestData.marketOpportunity.status}
                </span>
                {harvestData.marketOpportunity.readinessNote && (
                  <p className="text-[11px] text-amber-800 mt-1 font-medium">
                    {harvestData.marketOpportunity.readinessNote}
                  </p>
                )}
                <p className="text-xs text-[#788078] mt-1">{harvestData.marketOpportunity.priceWindowAdvice}</p>
              </div>
              <div className="mt-3 pt-2 border-t border-[#E5E9E5] text-[11px] text-[#788078]">
                Benchmark Reference: {harvestData.marketOpportunity.currentPriceEstimate}
              </div>
            </div>
          </div>

          {/* Weather-Safe Fieldwork Window (strictly separate from harvest readiness) */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-[#F7F8F6] rounded-lg p-3 border border-[#E5E9E5]">
            <div className="flex items-center gap-2 text-[#252B27]">
              <CheckCircle size={14} className="text-[#245C45] shrink-0" />
              <span>
                <strong>Weather-Safe Fieldwork Window (Not Harvest Readiness):</strong>{' '}
                {harvestData.weatherRisk.safeWindowDates.join(', ') || 'Upcoming 3 Days'}
                {harvestData.isReadyForHarvest === false && (
                  <span className="text-[#788078]"> — suitable for field inspection/spraying only; crop is not ready to harvest</span>
                )}
              </span>
            </div>
            {harvestData.importantWarnings && harvestData.importantWarnings.length > 0 && (
              <div className="flex items-center gap-2 text-amber-800">
                <ShieldAlert size={14} className="shrink-0 text-amber-700" />
                <span className="truncate max-w-xl">{harvestData.importantWarnings[0]}</span>
              </div>
            )}
          </div>

          {/* Nearest Verified Markets for Harvest Planning */}
          {nearbyList.length > 0 ? (
            <div className="mt-4 pt-4 border-t border-[#E5E9E5]">
              <p className="text-[11px] font-semibold text-[#245C45] uppercase tracking-wider mb-2.5">
                {harvestData.isReadyForHarvest === false
                  ? 'Nearest Verified Local APMCs (For Future Harvest Planning)'
                  : 'Nearest Verified Local APMCs for Harvest Delivery'}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {nearbyList.slice(0, 3).map((m) => (
                  <div key={m.mandiId} className="bg-[#F7F8F6] rounded-lg p-3 border border-[#E5E9E5] text-xs">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-[#252B27] truncate">{m.name}</span>
                      <span className="text-[#245C45] font-semibold whitespace-nowrap" title="Approx. straight-line Haversine distance">
                        ~{m.distanceKm} km
                      </span>
                    </div>
                    <p className="text-[11px] text-[#788078]">
                      {m.town ? `Town: ${m.town} • ` : ''}{m.district}, {m.state}
                    </p>
                    <p className="text-[10px] text-[#788078]">Approx. straight-line distance</p>
                    <p className="text-[11px] text-[#252B27] mt-1">
                      {m.commodity} ({m.variety}) • <strong>₹{m.currentPricePerQuintal.toLocaleString()}/q</strong>{' '}
                      <span className="text-[10px] text-amber-700 font-medium">(DEMO)</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-4 pt-4 border-t border-[#E5E9E5] text-xs text-[#788078]">
              No verified local APMC records within 100 km of your coordinates. See regional benchmark markets below.
            </div>
          )}
        </div>
      )}

      {/* SECTION 2 — SIMULATED MANDI PROFIT COMPARISON (DEMO ONLY) */}
      {bestMarket && (
        <div className="bg-white border border-amber-200 rounded-xl p-6 shadow-xs">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <span className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold uppercase rounded-md flex items-center gap-1.5">
              <Sparkles size={12} /> Simulated Mandi Profit Comparison (DEMO ONLY)
            </span>
            <span className="text-xs text-[#788078] font-mono">
              Expected Output: <strong className="text-[#252B27]">{bestMarket.expectedYieldQuintals} quintals</strong> ({acreage} acres)
            </span>
          </div>
          <p className="text-xs text-amber-800 mb-4">
            Illustrative calculation only — not actual expected earnings or an actionable selling recommendation. Prices are simulated DEMO rates and transport uses approx. straight-line distance.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
            <div className="md:col-span-2">
              <h4 className="text-lg font-semibold text-[#252B27]">{bestMarket.name}</h4>
              <p className="text-xs text-[#788078] mt-0.5">
                {bestMarket.town ? `Town: ${bestMarket.town} • ` : ''}{bestMarket.district}, {bestMarket.state} •{' '}
                <span className="text-[#245C45] font-medium">~{bestMarket.distanceKm} km (approx. straight-line)</span>
              </p>
              <div className="flex items-center gap-3 mt-3 text-xs">
                <span className="bg-[#F7F8F6] border border-[#E5E9E5] px-2.5 py-1 rounded-md text-[#252B27]">
                  Demo Rate: <strong>₹{bestMarket.currentPricePerQuintal.toLocaleString()}</strong> / quintal{' '}
                  <span className="text-amber-700 text-[10px] font-medium">(DEMO)</span>
                </span>
                <span className={`inline-flex items-center gap-1 font-medium ${
                  bestMarket.trend === 'up' ? 'text-[#245C45]' : bestMarket.trend === 'down' ? 'text-red-700' : 'text-[#788078]'
                }`}>
                  {bestMarket.trend === 'up' ? <TrendingUp size={14} /> : bestMarket.trend === 'down' ? <TrendingDown size={14} /> : <Minus size={14} />}
                  {bestMarket.trendPercentage > 0 ? `+${bestMarket.trendPercentage}%` : `${bestMarket.trendPercentage}%`} 7d trend
                </span>
              </div>
            </div>

            <div className="bg-[#F7F8F6] rounded-lg p-3.5 border border-[#E5E9E5] text-center">
              <div className="flex items-center justify-center gap-1 text-xs text-[#788078] mb-1">
                <Truck size={14} className="text-[#245C45]" />
                <span>Est. Transport (Illustrative)</span>
              </div>
              <p className="text-lg font-semibold text-[#252B27]">₹{bestMarket.estimatedTransportCost.toLocaleString()}</p>
              <span className="text-[10px] text-[#788078] block mt-0.5">
                Assumes ₹350 + ₹14/km/t × straight-line km
              </span>
            </div>

            <div className="bg-amber-50 rounded-lg p-3.5 border border-amber-200 text-center">
              <div className="flex items-center justify-center gap-1 text-xs text-amber-800 font-medium mb-1">
                <DollarSign size={14} />
                <span>Simulated Net (DEMO)</span>
              </div>
              <p className="text-2xl font-semibold text-amber-900">₹{bestMarket.netProfit.toLocaleString()}</p>
              <span className="text-[10px] text-amber-800 block mt-0.5">
                Illustrative: ≈ ₹{bestMarket.profitPerAcre.toLocaleString()} / acre
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E5E9E5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#788078]">
            <span className="font-mono text-[11px]">
              Illustrative Formula: Demo Gross (₹{bestMarket.grossRevenue.toLocaleString()}) - Est. Transport (₹{bestMarket.estimatedTransportCost.toLocaleString()}) - Input Cost (₹{bestMarket.totalInputCost.toLocaleString()})
            </span>
            <span className="text-amber-800 text-[11px] font-medium">{marketData.marketInsights.summary}</span>
          </div>
        </div>
      )}

      {/* SECTION 3 — VERIFIED NEARBY & REGIONAL BENCHMARK MARKETS */}
      <div className="bg-white border border-[#E5E9E5] rounded-xl p-6 shadow-xs space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-semibold text-[#252B27] flex items-center gap-2">
              <TrendingUp className="text-[#245C45]" size={17} /> Nearby &amp; Regional Agricultural Markets
            </h4>
            <p className="text-xs text-[#788078]">
              Sorted by approx. straight-line Haversine distance (routing API required for road travel distance). Prices &amp; profit columns are illustrative DEMO figures.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Distance filter"
              value={radiusFilterKm}
              onChange={(e) => setRadiusFilterKm(Number(e.target.value))}
              className="bg-white border border-[#E5E9E5] rounded-lg px-2.5 py-1.5 text-xs text-[#252B27] focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45]"
            >
              <option value={0}>All Distances</option>
              <option value={50}>Within 50 km</option>
              <option value={100}>Within 100 km</option>
              <option value={250}>Within 250 km</option>
            </select>
            <span className="text-xs text-[#788078] bg-[#F7F8F6] border border-[#E5E9E5] px-2.5 py-1 rounded-md">
              {filteredNearby.length + filteredRegional.length} of {marketData.markets.length} Mandis
            </span>
          </div>
        </div>

        {/* 3A: Verified Nearby Local Markets */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h5 className="text-xs font-semibold uppercase tracking-wider text-[#245C45]">
              Verified Nearby Local Markets (Andhra Pradesh APMC Directory)
            </h5>
            <span className="text-[11px] text-[#788078]">{filteredNearby.length} within range</span>
          </div>
          {filteredNearby.length === 0 ? (
            <div className="rounded-xl border border-[#E5E9E5] bg-[#F7F8F6] p-5 text-center space-y-2">
              <p className="text-sm font-medium text-[#252B27]">
                {radiusFilterKm > 0
                  ? `No verified local markets found within ${radiusFilterKm} km`
                  : 'No verified local APMC records within 100 km of your coordinates'}
              </p>
              <p className="text-xs text-[#788078]">
                {radiusFilterKm > 0
                  ? 'Try expanding your distance filter to view nearby or regional markets.'
                  : 'Verified local directory currently covers Kakinada, East Godavari, and Konaseema regions in Andhra Pradesh.'}
              </p>
              {radiusFilterKm > 0 && (
                <button
                  onClick={() => setRadiusFilterKm(0)}
                  className="mt-1 px-4 py-1.5 rounded-lg bg-[#245C45] text-white text-xs font-medium hover:bg-[#1D4B38] transition-colors"
                >
                  Show All Distances
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E9E5] text-xs text-[#788078] uppercase tracking-wider">
                    <th className="py-2.5 px-3 font-medium">Verified APMC Market</th>
                    <th className="py-2.5 px-3 font-medium">Approx. Straight-Line</th>
                    <th className="py-2.5 px-3 font-medium">Commodity</th>
                    <th className="py-2.5 px-3 font-medium">Demo Price</th>
                    <th className="py-2.5 px-3 font-medium">7-Day Trend</th>
                    <th className="py-2.5 px-3 font-medium">Est. Transport</th>
                    <th className="py-2.5 px-3 font-medium">Demo Gross</th>
                    <th className="py-2.5 px-3 font-medium text-right">Simulated Net (DEMO)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E9E5] text-xs">
                  {filteredNearby.map((m) => (
                    <tr
                      key={m.mandiId}
                      className={`hover:bg-[#F7F8F6] transition-colors ${
                        m.isBestMarket ? 'bg-[#EDF3F0]/60' : ''
                      }`}
                    >
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <p className="text-[#252B27] font-medium text-xs">{m.name}</p>
                          <span className="px-1.5 py-0.5 rounded bg-[#EDF3F0] border border-[#245C45]/20 text-[#245C45] text-[9px] font-semibold">
                            VERIFIED LOC
                          </span>
                        </div>
                        <p className="text-[11px] text-[#788078]">
                          {m.town ? `Town: ${m.town} • ` : ''}{m.district}, {m.state}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-[#245C45] font-semibold whitespace-nowrap">
                        ~{m.distanceKm} km
                        <span className="block text-[9px] text-[#788078] font-normal">straight-line</span>
                      </td>
                      <td className="py-3 px-3 text-[#252B27] whitespace-nowrap">
                        <span>{m.commodity}</span>
                        <span className="block text-[10px] text-[#788078]">{m.variety}</span>
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#252B27] whitespace-nowrap">
                        ₹{m.currentPricePerQuintal.toLocaleString()}<span className="text-[10px] text-[#788078]">/q</span>
                        <span className="block text-[9px] text-amber-700 font-medium">DEMO</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            m.trend === 'up'
                              ? 'text-[#245C45]'
                              : m.trend === 'down'
                              ? 'text-red-700'
                              : 'text-[#788078]'
                          }`}
                        >
                          {m.trend === 'up' ? <TrendingUp size={12} /> : m.trend === 'down' ? <TrendingDown size={12} /> : <Minus size={12} />}
                          {m.trendPercentage > 0 ? `+${m.trendPercentage}%` : `${m.trendPercentage}%`}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#788078] whitespace-nowrap">₹{m.estimatedTransportCost.toLocaleString()}</td>
                      <td className="py-3 px-3 text-[#252B27] whitespace-nowrap">₹{m.grossRevenue.toLocaleString()}</td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span className="text-sm font-semibold text-[#252B27]">
                          ₹{m.netProfit.toLocaleString()}
                        </span>
                        <span className="block text-[10px] text-[#788078]">
                          ₹{m.profitPerAcre.toLocaleString()}/ac
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 3B: Regional & Distant Benchmark Markets */}
        {filteredRegional.length > 0 && (
          <div className="pt-4 border-t border-[#E5E9E5]">
            <div className="flex items-center justify-between mb-2">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-[#788078]">
                Regional &amp; Distant Benchmark Markets (DEMO Reference)
              </h5>
              <span className="text-[11px] text-[#788078]">{filteredRegional.length} markets</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E9E5] text-xs text-[#788078] uppercase tracking-wider">
                    <th className="py-2.5 px-3 font-medium">Benchmark Mandi</th>
                    <th className="py-2.5 px-3 font-medium">Approx. Straight-Line</th>
                    <th className="py-2.5 px-3 font-medium">Commodity</th>
                    <th className="py-2.5 px-3 font-medium">Demo Price</th>
                    <th className="py-2.5 px-3 font-medium">7-Day Trend</th>
                    <th className="py-2.5 px-3 font-medium">Est. Transport</th>
                    <th className="py-2.5 px-3 font-medium">Demo Gross</th>
                    <th className="py-2.5 px-3 font-medium text-right">Simulated Net (DEMO)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E9E5] text-xs">
                  {filteredRegional.map((m) => (
                    <tr key={m.mandiId} className="hover:bg-[#F7F8F6] transition-colors">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <p className="text-[#252B27] font-medium text-xs">{m.name}</p>
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-semibold">
                            DEMO BENCHMARK
                          </span>
                        </div>
                        <p className="text-[11px] text-[#788078]">
                          {m.town ? `Town: ${m.town} • ` : ''}{m.district}, {m.state}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-[#252B27] font-medium whitespace-nowrap">
                        ~{m.distanceKm} km
                        <span className="block text-[9px] text-[#788078] font-normal">straight-line</span>
                      </td>
                      <td className="py-3 px-3 text-[#252B27] whitespace-nowrap">
                        <span>{m.commodity}</span>
                        <span className="block text-[10px] text-[#788078]">{m.variety}</span>
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#252B27] whitespace-nowrap">
                        ₹{m.currentPricePerQuintal.toLocaleString()}<span className="text-[10px] text-[#788078]">/q</span>
                        <span className="block text-[9px] text-amber-700 font-medium">DEMO</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            m.trend === 'up'
                              ? 'text-[#245C45]'
                              : m.trend === 'down'
                              ? 'text-red-700'
                              : 'text-[#788078]'
                          }`}
                        >
                          {m.trend === 'up' ? <TrendingUp size={12} /> : m.trend === 'down' ? <TrendingDown size={12} /> : <Minus size={12} />}
                          {m.trendPercentage > 0 ? `+${m.trendPercentage}%` : `${m.trendPercentage}%`}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#788078] whitespace-nowrap">₹{m.estimatedTransportCost.toLocaleString()}</td>
                      <td className="py-3 px-3 text-[#252B27] whitespace-nowrap">₹{m.grossRevenue.toLocaleString()}</td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span className="text-sm font-semibold text-[#252B27]">
                          ₹{m.netProfit.toLocaleString()}
                        </span>
                        <span className="block text-[10px] text-[#788078]">
                          ₹{m.profitPerAcre.toLocaleString()}/ac
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MarketSignals;
