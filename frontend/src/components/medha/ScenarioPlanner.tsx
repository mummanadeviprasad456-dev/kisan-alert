import React, { useState, useEffect } from 'react';
import {
  Sliders, RotateCcw, ShieldCheck, Zap,
  Droplets, TrendingUp, Activity, CheckCircle2, RefreshCw,
} from 'lucide-react';
import axios from 'axios';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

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
  const { user } = useAuth();
  const [alternatives, setAlternatives] = useState<ActionAlternativesResponse | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [altLoading, setAltLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSimulation = async () => {
    if (!user) {
      setSimLoading(false);
      setError(t('demo_mode_banner'));
      return;
    }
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
    if (!user) return;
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
    Low: 'text-[#245C45] bg-[#EDF3F0] border-[#245C45]/20',
    Moderate: 'text-[#252B27] bg-[#F7F8F6] border-[#E5E9E5]',
    High: 'text-amber-800 bg-amber-50 border-amber-200',
    Severe: 'text-red-800 bg-red-50 border-red-200',
  };

  return (
    <div className="space-y-6">
      {/* SECTION 1 — INTERACTIVE WHAT-IF SLIDERS */}
      <div className="liquid-glass rounded-[28px] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-black/[0.06]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/12 border border-emerald-500/20 text-[#245C45] flex items-center justify-center">
              <Sliders size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-[#1A201C]">{t('what_if_simulator')}</h3>
                {simLoading && <RefreshCw size={14} className="text-[#245C45] animate-spin" />}
              </div>
              <p className="text-xs text-[#5C665E]">
                {t('scenario_subtitle_prefix')} {crop} ({acreage} ac)
              </p>
            </div>
          </div>
          <button
            onClick={handleReset}
            className="ios-pressable flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/75 hover:bg-white text-[#1A201C] transition-all border border-black/[0.08]"
          >
            <RotateCcw size={13} /> {t('reset_scenario')}
          </button>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-2xl bg-red-500/10 border border-red-300/60 text-red-800 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button onClick={runSimulation} className="underline font-semibold">{t('retry')}</button>
          </div>
        )}

        {/* Quick Demo Preset Scenarios */}
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#5C665E] font-medium mr-1">{t('quick_demo_scenarios')}</span>
          {[
            { label: t('preset_normal_season'), rain: 0, cost: 0, price: 0 },
            { label: t('preset_drought'), rain: -25, cost: 0, price: 0 },
            { label: t('preset_price_boom'), rain: 0, cost: 0, price: 20 },
            { label: t('preset_input_surge'), rain: 0, cost: 25, price: 0 },
            { label: t('preset_compound_stress'), rain: -25, cost: 15, price: -10 },
          ].map((preset, idx) => (
            <button
              key={idx}
              onClick={() => {
                setRainfallDeficit(preset.rain);
                setCostChange(preset.cost);
                setPriceChange(preset.price);
              }}
              className={`ios-pressable px-3.5 py-1.5 rounded-full text-xs font-medium transition-all border ${
                rainfallDeficit === preset.rain && costChange === preset.cost && priceChange === preset.price
                  ? 'bg-[#245C45] text-white border-[#245C45] shadow-xs'
                  : 'bg-white/70 text-[#5C665E] border-black/[0.08] hover:text-[#1A201C] hover:bg-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* 3 Interactive Sliders */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Slider 1: Rainfall Deficit */}
          <div className="bg-[#F7F8F6] rounded-xl p-4 border border-[#E5E9E5] space-y-2.5">
            <div className="flex justify-between items-center text-xs">
              <span className="text-[#252B27] font-medium flex items-center gap-1.5">
                <Droplets size={14} className="text-[#245C45]" /> Rainfall Variance
              </span>
              <span className={`font-semibold px-2 py-0.5 rounded text-xs ${
                rainfallDeficit < 0 ? 'bg-amber-50 text-amber-700 border border-amber-200' : rainfallDeficit > 0 ? 'bg-[#EDF3F0] text-[#245C45]' : 'bg-white text-[#788078] border border-[#E5E9E5]'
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
              className="w-full"
            />
            <div className="flex justify-between text-[10px] text-[#788078] font-mono">
              <span>-50% Drought</span>
              <span>Normal (0%)</span>
              <span>+50% Flood</span>
            </div>
          </div>

          {/* Slider 2: Input / Fuel Cost Shift */}
          <div className="bg-[#F7F8F6] rounded-xl p-4 border border-[#E5E9E5] space-y-2.5">
            <div className="flex justify-between items-center text-xs">
              <span className="text-[#252B27] font-medium flex items-center gap-1.5">
                <Zap size={14} className="text-amber-700" /> Input / Diesel Cost
              </span>
              <span className={`font-semibold px-2 py-0.5 rounded text-xs ${
                costChange > 0 ? 'bg-red-50 text-red-700 border border-red-200' : costChange < 0 ? 'bg-[#EDF3F0] text-[#245C45]' : 'bg-white text-[#788078] border border-[#E5E9E5]'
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
              className="w-full"
            />
            <div className="flex justify-between text-[10px] text-[#788078] font-mono">
              <span>-30% Subsidy</span>
              <span>Baseline (0%)</span>
              <span>+50% Surge</span>
            </div>
          </div>

          {/* Slider 3: Market Price Shift */}
          <div className="bg-[#F7F8F6] rounded-xl p-4 border border-[#E5E9E5] space-y-2.5">
            <div className="flex justify-between items-center text-xs">
              <span className="text-[#252B27] font-medium flex items-center gap-1.5">
                <TrendingUp size={14} className="text-[#245C45]" /> Mandi Price Shift
              </span>
              <span className={`font-semibold px-2 py-0.5 rounded text-xs ${
                priceChange > 0 ? 'bg-[#EDF3F0] text-[#245C45]' : priceChange < 0 ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-white text-[#788078] border border-[#E5E9E5]'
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
              className="w-full"
            />
            <div className="flex justify-between text-[10px] text-[#788078] font-mono">
              <span>-40% Glut</span>
              <span>Benchmark (0%)</span>
              <span>+40% Boom</span>
            </div>
          </div>
        </div>

        {/* Dynamic Takeaway Banner */}
        {simulation && (
          <div className="mt-5 p-4 rounded-xl bg-[#F7F8F6] border border-[#E5E9E5] flex items-start gap-3 text-xs">
            <Activity className="text-[#245C45] mt-0.5 shrink-0" size={16} />
            <div className="space-y-1">
              <p className="font-medium text-[#252B27]">
                Farmer Takeaway:{' '}
                <span className={simulation.impactSummary.netProfitDeltaVsBaseline >= 0 ? 'text-[#245C45]' : 'text-amber-800'}>
                  {simulation.impactSummary.keyTakeaway}
                </span>
              </p>
              <p className="text-[#788078]">
                {simulation.impactSummary.irrigationAdvice}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2 — 4 RISK BANDS COMPARISON */}
      {simulation && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-base font-semibold text-[#252B27] flex items-center gap-2">
              <ShieldCheck className="text-[#245C45]" size={18} /> {t('risk_bands')} &amp; Financial Projections
            </h4>
            <span className="text-xs text-[#788078]">Comparing Base, Pessimistic, Scenario Expected, and Optimistic bounds</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { key: 'baseline', data: simulation.bands.baseline, border: 'border-white/70' },
              { key: 'pessimistic', data: simulation.bands.pessimistic, border: 'border-red-300/60' },
              { key: 'expected', data: simulation.bands.expected, border: 'border-[#245C45]/50 ring-1 ring-[#245C45]/20' },
              { key: 'optimistic', data: simulation.bands.optimistic, border: 'border-emerald-400/50' },
            ].map(({ key, data, border }) => (
              <div
                key={key}
                className={`liquid-glass ios-parallax-card rounded-3xl p-5 border ${border} flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className={`text-xs font-semibold uppercase tracking-wider ${
                      key === 'expected' || key === 'optimistic' ? 'text-[#245C45]' : key === 'pessimistic' ? 'text-red-700' : 'text-[#788078]'
                    }`}>
                      {data.label}
                    </span>
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-md border ${riskColors[data.riskLevel] || ''}`}>
                      {data.riskLevel} Risk
                    </span>
                  </div>

                  <div className="mb-4">
                    <span className="text-[10px] text-[#788078] uppercase tracking-wider block">Net Profit</span>
                    <p className={`text-2xl font-semibold ${
                      data.netProfit >= 0 ? 'text-[#252B27]' : 'text-red-700'
                    }`}>
                      ₹{data.netProfit.toLocaleString()}
                    </p>
                    <span className="text-[11px] text-[#788078] font-mono">
                      ≈ ₹{data.profitPerAcre.toLocaleString()} / acre
                    </span>
                  </div>

                  <div className="space-y-2 text-xs border-t border-[#E5E9E5] pt-3 mb-4">
                    <div className="flex justify-between">
                      <span className="text-[#788078]">Yield:</span>
                      <span className="text-[#252B27] font-medium">{data.expectedYieldQuintals} q</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#788078]">Mandi Price:</span>
                      <span className="text-[#252B27] font-medium">₹{data.expectedPricePerQuintal}/q</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#788078]">Gross Rev:</span>
                      <span className="text-[#252B27]">₹{data.grossRevenue.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#788078]">Total Costs:</span>
                      <span className="text-[#252B27]">₹{data.totalCost.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#E5E9E5] pt-2.5">
                  <p className="text-[10px] text-[#788078] italic line-clamp-2">
                    {data.assumptions[0]}
                  </p>
                  <div className="flex justify-between text-[10px] text-[#788078] mt-2 font-mono">
                    <span>Confidence:</span>
                    <span className="text-[#245C45] font-medium">{data.confidencePct}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3 — ACTION ALTERNATIVES STRATEGIES */}
      {alternatives && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-base font-semibold text-[#252B27] flex items-center gap-2">
                  <Zap className="text-[#245C45]" size={17} /> {t('action_alternatives')} (Strategy Packages)
                </h4>
                {altLoading && <RefreshCw size={14} className="text-[#245C45] animate-spin" />}
              </div>
              <p className="text-xs text-[#788078] mt-0.5">{alternatives.decisionSummary}</p>
            </div>
            <span className="text-xs text-[#788078] bg-white border border-[#E5E9E5] px-3 py-1 rounded-lg">
              3 Distinct Strategies with Explicit Trade-offs
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {alternatives.strategies.map((strat) => (
              <div
                key={strat.category}
                className={`bg-white rounded-xl p-5 border flex flex-col justify-between shadow-xs ${
                  strat.isRecommended
                    ? 'border-[#245C45] ring-1 ring-[#245C45]/20'
                    : 'border-[#E5E9E5]'
                }`}
              >
                <div>
                  {/* Category Header */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase px-2.5 py-0.5 rounded-md bg-[#F7F8F6] border border-[#E5E9E5] text-[#252B27]">
                      {strat.category}
                    </span>
                    {strat.isRecommended && (
                      <span className="text-[10px] font-semibold text-[#245C45] bg-[#EDF3F0] px-2 py-0.5 rounded-md border border-[#245C45]/20 flex items-center gap-1">
                        <CheckCircle2 size={11} /> Recommended
                      </span>
                    )}
                  </div>

                  <h5 className="text-base font-semibold text-[#252B27] mt-2">{strat.title}</h5>
                  <p className="text-xs text-[#788078] mt-1 mb-4 leading-relaxed">{strat.tagline}</p>

                  {/* Financial projections */}
                  <div className="bg-[#F7F8F6] rounded-lg p-3.5 mb-4 border border-[#E5E9E5]">
                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div>
                        <span className="text-[10px] text-[#788078] uppercase block">Est. Net Profit</span>
                        <span className="text-lg font-semibold text-[#245C45]">
                          ₹{strat.financialProjection.projectedNetProfit.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#788078] uppercase block">Expected Yield</span>
                        <span className="text-lg font-semibold text-[#252B27]">
                          {strat.financialProjection.projectedYieldQuintals} q
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t border-[#E5E9E5] flex justify-between text-[11px] text-[#788078] font-mono">
                      <span>Projected ROI:</span>
                      <span className="text-[#245C45] font-semibold">{strat.financialProjection.roiPercentage}%</span>
                    </div>
                  </div>

                  {/* Recommended Action Steps */}
                  <div className="space-y-1.5 mb-4">
                    <span className="text-[11px] font-semibold text-[#252B27] uppercase tracking-wider block">
                      Key Actions:
                    </span>
                    <ul className="space-y-1.5">
                      {strat.recommendedActions.map((act, i) => (
                        <li key={i} className="text-xs text-[#252B27] flex items-start gap-1.5">
                          <span className="text-[#245C45] mt-0.5 font-bold">•</span>
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Resource Intensity */}
                  <div className="bg-[#F7F8F6] rounded-lg p-3 border border-[#E5E9E5] text-[11px] space-y-1.5 mb-4">
                    <div className="flex justify-between text-[#788078]">
                      <span>Water Usage:</span>
                      <span className={`font-medium ${strat.resourceRequirement.waterUsage === 'Low' ? 'text-[#245C45]' : 'text-amber-700'}`}>
                        {strat.resourceRequirement.waterUsage}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#788078]">
                      <span>Input Investment:</span>
                      <span className={`font-medium ${strat.resourceRequirement.inputInvestment === 'Low' ? 'text-[#245C45]' : 'text-amber-700'}`}>
                        {strat.resourceRequirement.inputInvestment}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#788078]">
                      <span>Labor Need:</span>
                      <span className="text-[#252B27] font-medium">{strat.resourceRequirement.laborIntensity}</span>
                    </div>
                  </div>
                </div>

                {/* Trade-off and Risk */}
                <div className="border-t border-[#E5E9E5] pt-3 space-y-2 text-xs">
                  <div className="bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                    <span className="text-[10px] text-amber-800 font-semibold block mb-0.5">Primary Risk:</span>
                    <p className="text-[11px] text-amber-900/90 leading-snug">{strat.mainRisk}</p>
                  </div>
                  <div className="text-[11px] text-[#788078]">
                    <strong className="text-[#252B27]">Trade-Off:</strong> {strat.tradeOff}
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
