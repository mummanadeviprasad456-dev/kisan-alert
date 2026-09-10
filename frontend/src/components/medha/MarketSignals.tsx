import React, { useState, useEffect } from 'react';
import {
  TrendingUp, TrendingDown, Minus, Truck, DollarSign, Calendar,
  AlertTriangle, CheckCircle, ShieldAlert, Sparkles, RefreshCw, Info,
} from 'lucide-react';
import axios from 'axios';
import { useLanguage } from '../../context/LanguageContext';

const API_URL = import.meta.env.VITE_API_URL || '/api';

interface MarketSignalsProps {
  lat: number;
  lng: number;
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
  district: string;
  state: string;
  commodity: string;
  variety: string;
  currentPricePerQuintal: number;
  previousPricePerQuintal: number;
  priceChange7d: number;
  trend: 'up' | 'down' | 'stable';
  trendPercentage: number;
  distanceKm: number;
  estimatedTransportCost: number;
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
  crop,
  growthStage,
  acreage,
  inputCosts,
  weatherForecast,
}) => {
  const { t } = useLanguage();

  const [marketData, setMarketData] = useState<MarketDataResponse | null>(null);
  const [harvestData, setHarvestData] = useState<HarvestTimingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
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

      setMarketData(marketRes.data);
      setHarvestData(harvestRes.data);
    } catch (err: any) {
      console.error('Market signals fetch error:', err);
      setError('Unable to load market and harvest data. Please verify network connectivity.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [lat, lng, crop, growthStage, acreage, inputCosts.totalInputCost]);

  const urgencyBadgeColors: Record<string, string> = {
    low: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20',
    medium: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
    high: 'bg-orange-500/10 text-orange-300 border-orange-500/20',
    immediate: 'bg-red-500/15 text-red-300 border-red-500/30 animate-pulse',
  };

  const riskBadgeColors: Record<string, string> = {
    low: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20',
    moderate: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
    high: 'bg-orange-500/10 text-orange-300 border-orange-500/20',
    critical: 'bg-red-500/20 text-red-300 border-red-500/30',
  };

  if (loading) {
    return (
      <div className="bg-gray-900/50 backdrop-blur-xl border border-white/5 rounded-3xl p-12 flex flex-col items-center justify-center min-h-[350px]">
        <div className="animate-spin h-10 w-10 border-4 border-emerald-400/20 border-t-emerald-400 rounded-full mb-4" />
        <p className="text-white font-medium">Analyzing Regional Mandis & Harvest Timing...</p>
        <p className="text-xs text-gray-500 mt-1">Comparing prices across Telangana & AP wholesale APMCs</p>
      </div>
    );
  }

  if (error || !marketData) {
    return (
      <div className="bg-gray-900/50 backdrop-blur-xl border border-white/5 rounded-3xl p-8 text-center">
        <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto mb-3 opacity-80" />
        <h3 className="text-lg font-semibold text-white mb-1">Market Data Unavailable</h3>
        <p className="text-sm text-gray-400 max-w-md mx-auto mb-5">{error}</p>
        <button
          onClick={fetchData}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-semibold transition-all"
        >
          <RefreshCw size={16} /> Retry Analysis
        </button>
      </div>
    );
  }

  const bestMarket = marketData.recommendedMarket;

  return (
    <div className="space-y-6">
      {/* Disclaimer Banner */}
      <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-amber-300">
          <Info size={16} className="shrink-0" />
          <span>
            <strong>DEMO DATA — Simulated Agmarknet Feed:</strong> Mandi prices reflect realistic regional benchmark APMC modal rates for planning purposes.
          </span>
        </div>
        <button
          onClick={fetchData}
          className="shrink-0 flex items-center gap-1 text-gray-400 hover:text-white px-2 py-1 rounded bg-white/5"
        >
          <RefreshCw size={12} /> Refresh
        </button>
      </div>

      {/* SECTION 1 — HARVEST TIMING CARD */}
      {harvestData && (
        <div className="bg-gradient-to-br from-gray-900/80 via-gray-900/40 to-emerald-950/20 backdrop-blur-xl border border-emerald-500/20 rounded-3xl p-6 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-4 border-b border-white/5">
            <div>
              <div className="flex items-center gap-2">
                <Calendar className="text-emerald-400" size={20} />
                <h3 className="text-lg font-bold text-white">{t('harvest_timing')} & Weather Safety</h3>
              </div>
              <p className="text-xs text-gray-400 mt-0.5">
                Crop: <strong className="text-emerald-300">{harvestData.crop}</strong> • Stage:{' '}
                <span className="text-gray-300 capitalize">{harvestData.growthStage}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs uppercase font-bold px-3 py-1 rounded-xl border ${urgencyBadgeColors[harvestData.harvestUrgency] || ''}`}>
                Urgency: {harvestData.harvestUrgency}
              </span>
              <span className={`text-xs font-semibold px-3 py-1 rounded-xl border ${riskBadgeColors[harvestData.weatherRisk.level] || ''}`}>
                Weather Risk: {harvestData.weatherRisk.level.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            {/* Recommended Harvest Window */}
            <div className="md:col-span-2 bg-white/5 rounded-2xl p-4 border border-white/5">
              <span className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider block mb-1">
                Recommended Harvest Window
              </span>
              <p className="text-base font-bold text-white leading-snug">{harvestData.recommendedHarvestWindow}</p>
              <p className="text-xs text-gray-400 mt-2 leading-relaxed">{harvestData.reason}</p>
            </div>

            {/* Market Opportunity */}
            <div className="bg-white/5 rounded-2xl p-4 border border-white/5 flex flex-col justify-between">
              <div>
                <span className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider block mb-1">
                  Market Timing Opportunity
                </span>
                <span className="text-sm font-bold text-white">{harvestData.marketOpportunity.status}</span>
                <p className="text-xs text-gray-400 mt-1">{harvestData.marketOpportunity.priceWindowAdvice}</p>
              </div>
              <div className="mt-3 pt-2 border-t border-white/5 text-[11px] text-gray-500">
                Current Benchmark: {harvestData.marketOpportunity.currentPriceEstimate}
              </div>
            </div>
          </div>

          {/* Warnings and Safe Dates */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-black/20 rounded-xl p-3 border border-white/5">
            <div className="flex items-center gap-2 text-gray-300">
              <CheckCircle size={14} className="text-emerald-400 shrink-0" />
              <span>
                <strong>Safe Window:</strong> {harvestData.weatherRisk.safeWindowDates.join(', ') || 'Upcoming 3 Days'}
              </span>
            </div>
            {harvestData.importantWarnings && harvestData.importantWarnings.length > 0 && (
              <div className="flex items-center gap-2 text-amber-300">
                <ShieldAlert size={14} className="shrink-0 text-amber-400" />
                <span className="truncate max-w-xl">{harvestData.importantWarnings[0]}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2 — BEST MANDI HIGHLIGHT CARD */}
      {bestMarket && (
        <div className="relative overflow-hidden bg-gradient-to-r from-emerald-950/40 via-gray-900/60 to-emerald-900/30 backdrop-blur-xl border-2 border-emerald-500/30 rounded-3xl p-6 shadow-2xl">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-extrabold uppercase rounded-full shadow-md flex items-center gap-1">
                <Sparkles size={12} /> Recommended Mandi for Maximum Net Profit
              </span>
            </div>
            <span className="text-xs text-gray-400 font-mono">
              Expected Output: <strong className="text-white">{bestMarket.expectedYieldQuintals} quintals</strong> ({acreage} acres)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
            {/* Market name & location */}
            <div className="md:col-span-2">
              <h4 className="text-xl font-extrabold text-white">{bestMarket.name}</h4>
              <p className="text-xs text-gray-400 mt-0.5">
                {bestMarket.district}, {bestMarket.state} • <span className="text-emerald-400 font-semibold">{bestMarket.distanceKm} km from farm</span>
              </p>
              <div className="flex items-center gap-3 mt-3 text-xs">
                <span className="bg-white/5 px-2.5 py-1 rounded-lg text-gray-300">
                  Rate: <strong className="text-white">₹{bestMarket.currentPricePerQuintal.toLocaleString()}</strong> / quintal
                </span>
                <span className={`inline-flex items-center gap-1 font-semibold ${
                  bestMarket.trend === 'up' ? 'text-emerald-400' : bestMarket.trend === 'down' ? 'text-red-400' : 'text-gray-400'
                }`}>
                  {bestMarket.trend === 'up' ? <TrendingUp size={14} /> : bestMarket.trend === 'down' ? <TrendingDown size={14} /> : <Minus size={14} />}
                  {bestMarket.trendPercentage > 0 ? `+${bestMarket.trendPercentage}%` : `${bestMarket.trendPercentage}%`} 7d trend
                </span>
              </div>
            </div>

            {/* Transport Cost */}
            <div className="bg-white/5 rounded-2xl p-3.5 border border-white/5 text-center">
              <div className="flex items-center justify-center gap-1 text-xs text-gray-400 mb-1">
                <Truck size={14} className="text-blue-400" />
                <span>Transport Cost</span>
              </div>
              <p className="text-lg font-bold text-white">₹{bestMarket.estimatedTransportCost.toLocaleString()}</p>
              <span className="text-[10px] text-gray-500 block mt-0.5">₹14/km per tonne</span>
            </div>

            {/* Net Profit */}
            <div className="bg-emerald-500/15 rounded-2xl p-3.5 border border-emerald-500/30 text-center">
              <div className="flex items-center justify-center gap-1 text-xs text-emerald-300 font-semibold mb-1">
                <DollarSign size={14} />
                <span>Estimated Net Profit</span>
              </div>
              <p className="text-2xl font-black text-emerald-300">₹{bestMarket.netProfit.toLocaleString()}</p>
              <span className="text-[10px] text-emerald-400/80 block mt-0.5">
                ≈ ₹{bestMarket.profitPerAcre.toLocaleString()} / acre
              </span>
            </div>
          </div>

          {/* Formula explanation banner */}
          <div className="mt-4 pt-3 border-t border-white/5 flex flex-wrap items-center justify-between text-xs text-gray-400">
            <span className="font-mono text-[11px] text-gray-400">
              Formula: Net Profit = Gross Revenue (₹{bestMarket.grossRevenue.toLocaleString()}) - Transport (₹{bestMarket.estimatedTransportCost.toLocaleString()}) - Total Input Cost (₹{bestMarket.totalInputCost.toLocaleString()})
            </span>
            <span className="text-emerald-400 text-[11px] font-medium">{marketData.marketInsights.summary}</span>
          </div>
        </div>
      )}

      {/* SECTION 3 — FULL MARKET COMPARISON TABLE / CARDS */}
      <div className="bg-gray-900/50 backdrop-blur-xl border border-white/5 rounded-3xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-base font-bold text-white flex items-center gap-2">
              <TrendingUp className="text-emerald-400" size={18} /> Regional Mandi Net Profit Comparison
            </h4>
            <p className="text-xs text-gray-500">Sorted by highest net profit realized after transport & input deductions</p>
          </div>
          <span className="text-xs text-gray-400 bg-white/5 px-3 py-1 rounded-lg">
            {marketData.markets.length} Mandis Evaluated
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-gray-400 uppercase tracking-wider">
                <th className="py-3 px-3">Mandi / Market</th>
                <th className="py-3 px-3">Distance</th>
                <th className="py-3 px-3">Modal Price</th>
                <th className="py-3 px-3">7-Day Trend</th>
                <th className="py-3 px-3">Transport Cost</th>
                <th className="py-3 px-3">Gross Revenue</th>
                <th className="py-3 px-3 text-right">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {marketData.markets.map((m) => (
                <tr
                  key={m.mandiId}
                  className={`hover:bg-white/5 transition-colors ${
                    m.isBestMarket ? 'bg-emerald-500/10 font-medium' : ''
                  }`}
                >
                  <td className="py-3.5 px-3">
                    <div className="flex items-center gap-2">
                      {m.isBestMarket && <span className="text-emerald-400 font-bold">★</span>}
                      <div>
                        <p className="text-white font-semibold text-xs">{m.name}</p>
                        <p className="text-[10px] text-gray-500">{m.district}, {m.state}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-gray-300 whitespace-nowrap">{m.distanceKm} km</td>
                  <td className="py-3.5 px-3 font-semibold text-white whitespace-nowrap">
                    ₹{m.currentPricePerQuintal.toLocaleString()}<span className="text-[10px] text-gray-500">/q</span>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        m.trend === 'up'
                          ? 'text-emerald-400'
                          : m.trend === 'down'
                          ? 'text-red-400'
                          : 'text-gray-400'
                      }`}
                    >
                      {m.trend === 'up' ? <TrendingUp size={12} /> : m.trend === 'down' ? <TrendingDown size={12} /> : <Minus size={12} />}
                      {m.trendPercentage > 0 ? `+${m.trendPercentage}%` : `${m.trendPercentage}%`}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-gray-400 whitespace-nowrap">₹{m.estimatedTransportCost.toLocaleString()}</td>
                  <td className="py-3.5 px-3 text-gray-300 whitespace-nowrap">₹{m.grossRevenue.toLocaleString()}</td>
                  <td className="py-3.5 px-3 text-right whitespace-nowrap">
                    <span className={`text-sm font-bold ${m.isBestMarket ? 'text-emerald-300' : 'text-gray-200'}`}>
                      ₹{m.netProfit.toLocaleString()}
                    </span>
                    <span className="block text-[10px] text-gray-500">
                      ₹{m.profitPerAcre.toLocaleString()}/ac
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default MarketSignals;
