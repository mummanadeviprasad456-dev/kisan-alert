import React, { useState, useEffect } from 'react';
import {
  Sliders, RotateCcw, ShieldCheck, Zap,
  Droplets, TrendingUp, Activity, CheckCircle2, RefreshCw,
} from 'lucide-react';
import axios from 'axios';
import { useLanguage } from '../../context/LanguageContext';

const API_URL = import.meta.env.VITE_API_URL || '/api';

interface ScenarioPlannerProps {
  crop: string;
  growthStage: string;
  acreage: number;
  totalInputCost: number;
  initialRainfallDeficit?: number;
  initialCostChange?: number;
  initialPriceChange?: number;
}

interface RiskBand {
  label: 'Baseline' | 'Pessimistic' | 'Expected' | 'Optimistic';
  expectedPricePerQuintal: number;
  expectedYieldQuintals: number;
  grossRevenue: number;
  totalCost: number;
  netProfit: number;
  profitPerAcre: number;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Severe';
  confidencePct: number;
  assumptions: string[];
}

interface ScenarioSimulationResponse {
  crop: string;
  growthStage: string;
  acreage: number;
  sliderInputs: {
    rainfallDeficitPct: number;
    inputCostChangePct: number;
    marketPriceChangePct: number;
  };
  bands: {
    baseline: RiskBand;
    pessimistic: RiskBand;
    expected: RiskBand;
    optimistic: RiskBand;
  };
  impactSummary: {
    netProfitDeltaVsBaseline: number;
    irrigationAdjustmentMm: number;
    irrigationAdvice: string;
    keyTakeaway: string;
  };
}

interface StrategyAlternative {
  category: 'MAX YIELD' | 'RESOURCE SAVER' | 'EARLY MARKET RUSH';
  title: string;
  tagline: string;
  recommendedActions: string[];
  expectedBenefit: string;
  resourceRequirement: {
    waterUsage: 'High' | 'Moderate' | 'Low';
    inputInvestment: 'High' | 'Medium' | 'Low';
    laborIntensity: 'High' | 'Medium' | 'Low';
  };
  financialProjection: {
    projectedYieldQuintals: number;
    projectedNetProfit: number;
    roiPercentage: number;
  };
  mainRisk: string;
  tradeOff: string;
  confidence: number;
  isRecommended: boolean;
}

interface ActionAlternativesResponse {
  crop: string;
  growthStage: string;
  acreage: number;
  strategies: StrategyAlternative[];
  decisionSummary: string;
}

const ScenarioPlanner: React.FC<ScenarioPlannerProps> = ({
  crop,
  growthStage,
  acreage,
  totalInputCost,
  initialRainfallDeficit,
  initialCostChange,
  initialPriceChange,
}) => {
  const { t } = useLanguage();

  // Scenario Slider States
  const [rainfallDeficit, setRainfallDeficit] = useState<number>(initialRainfallDeficit ?? 0);
  const [costChange, setCostChange] = useState<number>(initialCostChange ?? 0);
  const [priceChange, setPriceChange] = useState<number>(initialPriceChange ?? 0);

  useEffect(() => {
    if (initialRainfallDeficit !== undefined) setRainfallDeficit(initialRainfallDeficit);
    if (initialCostChange !== undefined) setCostChange(initialCostChange);
    if (initialPriceChange !== undefined) setPriceChange(initialPriceChange);
  }, [initialRainfallDeficit, initialCostChange, initialPriceChange]);

  const [simulation, setSimulation] = useState<ScenarioSimulationResponse | null>(null);
  const [alternatives, setAlternatives] = useState<ActionAlternativesResponse | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [altLoading, setAltLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSimulation = async () => {
    setSimLoading(true);
    setError(null);
    try {
      const res = await axios.post(`${API_URL}/ai/scenario-simulate`, {
        crop,
        growthStage,
        acreage,
        rainfallDeficitPct: rainfallDeficit,
        inputCostChangePct: costChange,
        marketPriceChangePct: priceChange,
        baselineInputCost: totalInputCost,
      });
      setSimulation(res.data);
    } catch (err: any) {
      console.error('Scenario simulation failed:', err);
      setError('Simulation failed to calculate. Please check connection.');
    } finally {
      setSimLoading(false);
    }
  };

  const runAlternatives = async () => {
    setAltLoading(true);
    try {
      const res = await axios.post(`${API_URL}/ai/action-alternatives`, {
        crop,
        growthStage,
        acreage,
        totalInputCost,
        rainfallDeficit,
      });
      setAlternatives(res.data);
    } catch (err: any) {
      console.error('Action alternatives fetch failed:', err);
    } finally {
      setAltLoading(false);
    }
  };

  // Run simulation whenever sliders change or farm inputs change
  useEffect(() => {
    const handler = setTimeout(() => {
      runSimulation();
    }, 200); // 200ms debounce for sliders
    return () => clearTimeout(handler);
  }, [rainfallDeficit, costChange, priceChange, crop, growthStage, acreage, totalInputCost]);

  // Run action alternatives on mount and when crop/stage/cost changes
  useEffect(() => {
    runAlternatives();
  }, [crop, growthStage, acreage, totalInputCost, rainfallDeficit]);

  const handleReset = () => {
    setRainfallDeficit(0);
    setCostChange(0);
    setPriceChange(0);
  };

  const riskColors: Record<string, string> = {
    Low: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    Moderate: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    High: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    Severe: 'text-red-400 bg-red-500/10 border-red-500/20',
  };

  return (
    <div className="space-y-8">
      {/* SECTION 1 — INTERACTIVE WHAT-IF SLIDERS */}
      <div className="bg-gray-900/50 backdrop-blur-xl border border-white/5 rounded-3xl p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-white/5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
              <Sliders size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white">{t('what_if_simulator')}</h3>
                {simLoading && <RefreshCw size={14} className="text-purple-400 animate-spin" />}
              </div>
              <p className="text-xs text-gray-400">
                Stress-test climate & financial shocks on your {crop} field ({acreage} acres)
              </p>
            </div>
          </div>
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-gray-300 transition-all border border-white/5"
          >
            <RotateCcw size={14} /> Reset Scenario
          </button>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button onClick={runSimulation} className="underline text-white font-semibold">Retry</button>
          </div>
        )}

        {/* Quick Demo Preset Scenarios */}
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-400 font-medium mr-1">Quick Demo Scenarios:</span>
          {[
            { label: 'Normal Season', rain: 0, cost: 0, price: 0 },
            { label: '⚠️ Drought (-25% Rain)', rain: -25, cost: 0, price: 0 },
            { label: '📈 Price Boom (+20% Price)', rain: 0, cost: 0, price: 20 },
            { label: '⛽ Input Surge (+25% Cost)', rain: 0, cost: 25, price: 0 },
            { label: '⚡ Compound Stress (-25% Rain, +15% Cost, -10% Price)', rain: -25, cost: 15, price: -10 },
          ].map((preset, idx) => (
            <button
              key={idx}
              onClick={() => {
                setRainfallDeficit(preset.rain);
                setCostChange(preset.cost);
                setPriceChange(preset.price);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                rainfallDeficit === preset.rain && costChange === preset.cost && priceChange === preset.price
                  ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                  : 'bg-white/5 text-gray-400 border-white/5 hover:text-white hover:bg-white/10'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* 3 Interactive Sliders */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Slider 1: Rainfall Deficit */}
          <div className="bg-white/5 rounded-2xl p-4 border border-white/5 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-300 font-medium flex items-center gap-1.5">
                <Droplets size={14} className="text-blue-400" /> Rainfall Variance
              </span>
              <span className={`font-bold px-2 py-0.5 rounded text-xs ${
                rainfallDeficit < 0 ? 'bg-amber-500/20 text-amber-300' : rainfallDeficit > 0 ? 'bg-blue-500/20 text-blue-300' : 'bg-white/10 text-gray-300'
              }`}>
                {rainfallDeficit > 0 ? `+${rainfallDeficit}%` : `${rainfallDeficit}%`}
              </span>
            </div>
            <input
              type="range"
              min="-50"
              max="50"
              step="5"
              value={rainfallDeficit}
              onChange={(e) => setRainfallDeficit(parseInt(e.target.value))}
              className="w-full h-2 bg-white/10 rounded-full appearance-none cursor-pointer accent-blue-500"
            />
            <div className="flex justify-between text-[10px] text-gray-500 font-mono">
              <span>-50% Drought</span>
              <span>Normal (0%)</span>
              <span>+50% Flood</span>
            </div>
          </div>

          {/* Slider 2: Input / Fuel Cost Shift */}
          <div className="bg-white/5 rounded-2xl p-4 border border-white/5 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-300 font-medium flex items-center gap-1.5">
                <Zap size={14} className="text-amber-400" /> Input / Diesel Cost
              </span>
              <span className={`font-bold px-2 py-0.5 rounded text-xs ${
                costChange > 0 ? 'bg-red-500/20 text-red-300' : costChange < 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-gray-300'
              }`}>
                {costChange > 0 ? `+${costChange}%` : `${costChange}%`}
              </span>
            </div>
            <input
              type="range"
              min="-30"
              max="50"
              step="5"
              value={costChange}
              onChange={(e) => setCostChange(parseInt(e.target.value))}
              className="w-full h-2 bg-white/10 rounded-full appearance-none cursor-pointer accent-amber-500"
            />
            <div className="flex justify-between text-[10px] text-gray-500 font-mono">
              <span>-30% Subsidy</span>
              <span>Baseline (0%)</span>
              <span>+50% Surge</span>
            </div>
          </div>

          {/* Slider 3: Market Price Shift */}
          <div className="bg-white/5 rounded-2xl p-4 border border-white/5 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-300 font-medium flex items-center gap-1.5">
                <TrendingUp size={14} className="text-emerald-400" /> Mandi Price Shift
              </span>
              <span className={`font-bold px-2 py-0.5 rounded text-xs ${
                priceChange > 0 ? 'bg-emerald-500/20 text-emerald-300' : priceChange < 0 ? 'bg-red-500/20 text-red-300' : 'bg-white/10 text-gray-300'
              }`}>
                {priceChange > 0 ? `+${priceChange}%` : `${priceChange}%`}
              </span>
            </div>
            <input
              type="range"
              min="-40"
              max="40"
              step="5"
              value={priceChange}
              onChange={(e) => setPriceChange(parseInt(e.target.value))}
              className="w-full h-2 bg-white/10 rounded-full appearance-none cursor-pointer accent-emerald-500"
            />
            <div className="flex justify-between text-[10px] text-gray-500 font-mono">
              <span>-40% Glut</span>
              <span>Benchmark (0%)</span>
              <span>+40% Boom</span>
            </div>
          </div>
        </div>

        {/* Dynamic Takeaway Banner */}
        {simulation && (
          <div className="mt-5 p-4 rounded-2xl bg-black/30 border border-white/10 flex items-start gap-3 text-xs">
            <Activity className="text-purple-400 mt-0.5 shrink-0" size={16} />
            <div className="space-y-1">
              <p className="font-semibold text-white">
                Farmer Takeaway:{' '}
                <span className={simulation.impactSummary.netProfitDeltaVsBaseline >= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                  {simulation.impactSummary.keyTakeaway}
                </span>
              </p>
              <p className="text-gray-400">
                {simulation.impactSummary.irrigationAdvice}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2 — 4 RISK BANDS COMPARISON */}
      {simulation && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="text-emerald-400" size={18} /> {t('risk_bands')} & Financial Projections
            </h4>
            <span className="text-xs text-gray-500">Comparing Base, Pessimistic, Scenario Expected, and Optimistic bounds</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              { key: 'baseline', data: simulation.bands.baseline, border: 'border-white/10', glow: '' },
              { key: 'pessimistic', data: simulation.bands.pessimistic, border: 'border-red-500/20', glow: 'bg-red-950/10' },
              { key: 'expected', data: simulation.bands.expected, border: 'border-purple-500/40', glow: 'bg-purple-950/20 ring-1 ring-purple-500/30' },
              { key: 'optimistic', data: simulation.bands.optimistic, border: 'border-emerald-500/30', glow: 'bg-emerald-950/15' },
            ].map(({ key, data, border, glow }) => (
              <div
                key={key}
                className={`bg-gray-900/60 backdrop-blur-xl rounded-2xl p-5 border ${border} ${glow} flex flex-col justify-between transition-all`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className={`text-xs font-bold uppercase tracking-wider ${
                      key === 'expected' ? 'text-purple-300' : key === 'optimistic' ? 'text-emerald-300' : key === 'pessimistic' ? 'text-red-300' : 'text-gray-300'
                    }`}>
                      {data.label}
                    </span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${riskColors[data.riskLevel] || ''}`}>
                      {data.riskLevel} Risk
                    </span>
                  </div>

                  <div className="mb-4">
                    <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Net Profit</span>
                    <p className={`text-2xl font-black ${
                      data.netProfit >= 0 ? 'text-emerald-300' : 'text-red-300'
                    }`}>
                      ₹{data.netProfit.toLocaleString()}
                    </p>
                    <span className="text-[11px] text-gray-500 font-mono">
                      ≈ ₹{data.profitPerAcre.toLocaleString()} / acre
                    </span>
                  </div>

                  <div className="space-y-2 text-xs border-t border-white/5 pt-3 mb-4">
                    <div className="flex justify-between">
                      <span className="text-gray-400">Yield:</span>
                      <span className="text-white font-medium">{data.expectedYieldQuintals} q</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Mandi Price:</span>
                      <span className="text-white font-medium">₹{data.expectedPricePerQuintal}/q</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Gross Rev:</span>
                      <span className="text-gray-300">₹{data.grossRevenue.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Total Costs:</span>
                      <span className="text-gray-300">₹{data.totalCost.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-white/5 pt-2.5">
                  <p className="text-[10px] text-gray-500 italic line-clamp-2">
                    {data.assumptions[0]}
                  </p>
                  <div className="flex justify-between text-[10px] text-gray-500 mt-2 font-mono">
                    <span>Confidence:</span>
                    <span className="text-emerald-400">{data.confidencePct}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3 — ACTION ALTERNATIVES STRATEGIES */}
      {alternatives && (
        <div className="space-y-4 pt-4 border-t border-white/5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-base font-bold text-white flex items-center gap-2">
                  <Zap className="text-amber-400" size={18} /> {t('action_alternatives')} (Strategy Packages)
                </h4>
                {altLoading && <RefreshCw size={14} className="text-amber-400 animate-spin" />}
              </div>
              <p className="text-xs text-gray-400">{alternatives.decisionSummary}</p>
            </div>
            <span className="text-xs text-gray-500 bg-white/5 px-3 py-1 rounded-lg">
              3 Distinct Strategies with Explicit Trade-offs
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {alternatives.strategies.map((strat) => (
              <div
                key={strat.category}
                className={`bg-gray-900/60 backdrop-blur-xl rounded-3xl p-6 border flex flex-col justify-between transition-all ${
                  strat.isRecommended
                    ? 'border-emerald-500/40 bg-emerald-950/20 ring-2 ring-emerald-500/20 shadow-xl'
                    : 'border-white/10 hover:border-white/20'
                }`}
              >
                <div>
                  {/* Category Header */}
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[11px] font-extrabold uppercase px-2.5 py-1 rounded-lg ${
                      strat.category === 'MAX YIELD'
                        ? 'bg-blue-500/20 text-blue-300'
                        : strat.category === 'RESOURCE SAVER'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}>
                      {strat.category}
                    </span>
                    {strat.isRecommended && (
                      <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                        <CheckCircle2 size={11} /> Recommended
                      </span>
                    )}
                  </div>

                  <h5 className="text-base font-bold text-white mt-2">{strat.title}</h5>
                  <p className="text-xs text-gray-400 mt-1 mb-4 leading-relaxed">{strat.tagline}</p>

                  {/* Financial projections */}
                  <div className="bg-white/5 rounded-2xl p-4 mb-4 border border-white/5">
                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div>
                        <span className="text-[10px] text-gray-500 uppercase block">Est. Net Profit</span>
                        <span className="text-lg font-extrabold text-emerald-300">
                          ₹{strat.financialProjection.projectedNetProfit.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-500 uppercase block">Expected Yield</span>
                        <span className="text-lg font-extrabold text-white">
                          {strat.financialProjection.projectedYieldQuintals} q
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t border-white/5 flex justify-between text-[11px] text-gray-400 font-mono">
                      <span>Projected ROI:</span>
                      <span className="text-emerald-400 font-semibold">{strat.financialProjection.roiPercentage}%</span>
                    </div>
                  </div>

                  {/* Recommended Action Steps */}
                  <div className="space-y-2 mb-4">
                    <span className="text-[11px] font-semibold text-gray-300 uppercase tracking-wider block">
                      Key Actions:
                    </span>
                    <ul className="space-y-1.5">
                      {strat.recommendedActions.map((act, i) => (
                        <li key={i} className="text-xs text-gray-300 flex items-start gap-1.5">
                          <span className="text-emerald-400 mt-0.5 font-bold">•</span>
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Resource Intensity */}
                  <div className="bg-black/20 rounded-xl p-3 border border-white/5 text-[11px] space-y-1.5 mb-4">
                    <div className="flex justify-between text-gray-400">
                      <span>Water Usage:</span>
                      <span className={`font-semibold ${strat.resourceRequirement.waterUsage === 'Low' ? 'text-emerald-300' : 'text-amber-300'}`}>
                        {strat.resourceRequirement.waterUsage}
                      </span>
                    </div>
                    <div className="flex justify-between text-gray-400">
                      <span>Input Investment:</span>
                      <span className={`font-semibold ${strat.resourceRequirement.inputInvestment === 'Low' ? 'text-emerald-300' : 'text-amber-300'}`}>
                        {strat.resourceRequirement.inputInvestment}
                      </span>
                    </div>
                    <div className="flex justify-between text-gray-400">
                      <span>Labor Need:</span>
                      <span className="text-gray-200 font-semibold">{strat.resourceRequirement.laborIntensity}</span>
                    </div>
                  </div>
                </div>

                {/* Trade-off and Risk */}
                <div className="border-t border-white/5 pt-3 space-y-2 text-xs">
                  <div className="bg-amber-500/5 p-2.5 rounded-xl border border-amber-500/10">
                    <span className="text-[10px] text-amber-400 font-semibold block mb-0.5">⚠️ Primary Risk:</span>
                    <p className="text-[11px] text-gray-400 leading-snug">{strat.mainRisk}</p>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    <strong className="text-gray-300">Trade-Off:</strong> {strat.tradeOff}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ScenarioPlanner;
