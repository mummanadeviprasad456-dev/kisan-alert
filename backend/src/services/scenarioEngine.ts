import { getCropConfig, getCropStageInfo } from '../config/cropStages';
import { calculateTransportCost, calculateGrossRevenue, calculateNetProfit } from './marketService';

// ─── Scenario Simulation Types ────────────────────────────────────
export interface ScenarioInput {
  cropName?: string;
  growthStage?: string;
  acreage?: number;
  rainfallDeficitPct?: number; // e.g. -25 for 25% deficit, +15 for 15% surplus
  inputCostChangePct?: number; // e.g. +10 for 10% fertilizer/diesel cost increase
  marketPriceChangePct?: number; // e.g. -15 for 15% mandi price drop
  baselineYieldQuintals?: number;
  baselinePricePerQuintal?: number;
  baselineInputCost?: number;
  distanceToMandiKm?: number;
}

export interface RiskBand {
  label: 'Baseline' | 'Pessimistic' | 'Expected' | 'Optimistic';
  expectedPricePerQuintal: number;
  expectedYieldQuintals: number;
  grossRevenue: number;
  totalCost: number; // input cost + transport cost
  netProfit: number;
  profitPerAcre: number;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Severe';
  confidencePct: number;
  assumptions: string[];
}

export interface ScenarioSimulationResult {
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

// ─── Action Alternatives Types ────────────────────────────────────
export interface StrategyAlternative {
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
  confidence: number; // 0-100%
  isRecommended: boolean;
}

export interface ActionAlternativesResponse {
  crop: string;
  growthStage: string;
  acreage: number;
  strategies: StrategyAlternative[];
  decisionSummary: string;
}

// ─── Harvest Timing Types ─────────────────────────────────────────
export interface HarvestTimingInput {
  cropName?: string;
  growthStage?: string;
  weatherForecast?: Array<{
    date: string;
    temp_max: number;
    temp_min: number;
    humidity: number;
    description: string;
    rain_chance: number;
  }>;
  currentMandiPrice?: number;
  priceTrend?: 'up' | 'down' | 'stable';
  farmLocation?: { lat: number; lng: number };
}

export interface HarvestTimingResult {
  crop: string;
  growthStage: string;
  isReadyForHarvest: boolean;
  maturityStatus: 'Early Stage' | 'Approaching Maturity' | 'Optimal Harvest Window' | 'Overripe Risk';
  recommendedHarvestWindow: string; // e.g. "Next 48 to 72 hours"
  harvestUrgency: 'low' | 'medium' | 'high' | 'immediate';
  weatherRisk: {
    level: 'low' | 'moderate' | 'high' | 'critical';
    rainRiskDetails: string;
    safeWindowDates: string[];
  };
  marketOpportunity: {
    status: 'Favorable' | 'Neutral' | 'Declining';
    readinessNote: string;
    priceWindowAdvice: string;
    currentPriceEstimate: string;
  };
  reason: string;
  importantWarnings: string[];
  confidence: number;
}

// ─── Mathematical Engines ────────────────────────────────────────

/**
 * Deterministic Scenario Simulator Engine
 */
export const simulateScenario = (input: ScenarioInput): ScenarioSimulationResult => {
  const cropConfig = getCropConfig(input.cropName);
  const stageInfo = getCropStageInfo(input.cropName, input.growthStage);
  const acreage = Math.max(0.5, input.acreage || 2.0);

  const rainDeficit = input.rainfallDeficitPct ?? 0; // -30% means 30% below normal
  const costChange = input.inputCostChangePct ?? 0;
  const priceChange = input.marketPriceChangePct ?? 0;

  // Baseline figures
  const baselineYieldQuintals = input.baselineYieldQuintals ?? Math.round(cropConfig.typicalYieldPerAcreTonnes * acreage * 10);
  const baselinePrice = input.baselinePricePerQuintal ?? (cropConfig.cropId === 'cotton' ? 7150 : cropConfig.cropId === 'groundnut' ? 6550 : 2350);
  const baselineInputCost = input.baselineInputCost ?? Math.round(14000 * acreage);
  const distanceKm = input.distanceToMandiKm ?? 35;
  const baselineTransport = calculateTransportCost(distanceKm, baselineYieldQuintals / 10);

  const baselineRev = calculateGrossRevenue(baselineYieldQuintals, baselinePrice);
  const baselineTotalCost = baselineInputCost + baselineTransport;
  const baselineProfit = calculateNetProfit(baselineRev, baselineTransport, baselineInputCost);

  // 1. Baseline Band
  const baselineBand: RiskBand = {
    label: 'Baseline',
    expectedPricePerQuintal: baselinePrice,
    expectedYieldQuintals: baselineYieldQuintals,
    grossRevenue: baselineRev,
    totalCost: baselineTotalCost,
    netProfit: baselineProfit,
    profitPerAcre: Math.round(baselineProfit / acreage),
    riskLevel: 'Low',
    confidencePct: 90,
    assumptions: [
      'Normal seasonal rainfall and historical average temperatures',
      'Stable baseline agricultural input prices',
      'Modal Mandi benchmark market prices',
    ],
  };

  // 2. Expected Band (Applies the specific user slider inputs)
  // Yield impact from rainfall deficit: e.g. -20% rain causes ~10% yield reduction without irrigation
  const rainYieldImpactFactor = rainDeficit < 0 ? (rainDeficit * 0.45) / 100 : (rainDeficit * 0.2) / 100;
  const expectedYield = Math.max(1, Math.round(baselineYieldQuintals * (1 + rainYieldImpactFactor)));
  const expectedPrice = Math.max(500, Math.round(baselinePrice * (1 + priceChange / 100)));
  const expectedInputCost = Math.round(baselineInputCost * (1 + costChange / 100));
  const expectedTransport = calculateTransportCost(distanceKm, expectedYield / 10);
  const expectedTotalCost = expectedInputCost + expectedTransport;
  const expectedRev = calculateGrossRevenue(expectedYield, expectedPrice);
  const expectedProfit = calculateNetProfit(expectedRev, expectedTransport, expectedInputCost);

  const profitDelta = expectedProfit - baselineProfit;
  const riskLevel = profitDelta < -15000 ? 'Severe' : profitDelta < -5000 ? 'High' : profitDelta < 5000 ? 'Moderate' : 'Low';

  const expectedBand: RiskBand = {
    label: 'Expected',
    expectedPricePerQuintal: expectedPrice,
    expectedYieldQuintals: expectedYield,
    grossRevenue: expectedRev,
    totalCost: expectedTotalCost,
    netProfit: expectedProfit,
    profitPerAcre: Math.round(expectedProfit / acreage),
    riskLevel,
    confidencePct: 85,
    assumptions: [
      `Rainfall adjustment applied: ${rainDeficit >= 0 ? '+' : ''}${rainDeficit}%`,
      `Input/fuel cost factor: ${costChange >= 0 ? '+' : ''}${costChange}%`,
      `Market price adjustment: ${priceChange >= 0 ? '+' : ''}${priceChange}%`,
    ],
  };

  // 3. Pessimistic Band (Simulates compound adverse conditions: -15% price, +20% cost, -25% yield)
  const pessYield = Math.max(1, Math.round(expectedYield * 0.78));
  const pessPrice = Math.round(expectedPrice * 0.86);
  const pessCost = Math.round(expectedInputCost * 1.18);
  const pessTransport = calculateTransportCost(distanceKm, pessYield / 10);
  const pessRev = calculateGrossRevenue(pessYield, pessPrice);
  const pessProfit = calculateNetProfit(pessRev, pessTransport, pessCost);

  const pessimisticBand: RiskBand = {
    label: 'Pessimistic',
    expectedPricePerQuintal: pessPrice,
    expectedYieldQuintals: pessYield,
    grossRevenue: pessRev,
    totalCost: pessCost + pessTransport,
    netProfit: pessProfit,
    profitPerAcre: Math.round(pessProfit / acreage),
    riskLevel: 'Severe',
    confidencePct: 75,
    assumptions: [
      'Extended dry spell during critical growth stage reduces grain weight',
      'Diesel and fertilizer price surge in local supply chain',
      'Mandi price dip caused by glut arrival from adjacent districts',
    ],
  };

  // 4. Optimistic Band (+15% price, -5% cost, +12% yield)
  const optYield = Math.round(expectedYield * 1.15);
  const optPrice = Math.round(expectedPrice * 1.14);
  const optCost = Math.round(expectedInputCost * 0.95);
  const optTransport = calculateTransportCost(distanceKm, optYield / 10);
  const optRev = calculateGrossRevenue(optYield, optPrice);
  const optProfit = calculateNetProfit(optRev, optTransport, optCost);

  const optimisticBand: RiskBand = {
    label: 'Optimistic',
    expectedPricePerQuintal: optPrice,
    expectedYieldQuintals: optYield,
    grossRevenue: optRev,
    totalCost: optCost + optTransport,
    netProfit: optProfit,
    profitPerAcre: Math.round(optProfit / acreage),
    riskLevel: 'Low',
    confidencePct: 80,
    assumptions: [
      'Timely supplemental micro-irrigation maximizes test weight',
      'Bulk purchase discounts on agricultural inputs',
      'Tight market supply triggers lucrative early-season wholesale pricing',
    ],
  };

  // Calculate irrigation adjustment (mm) due to rainfall deficit
  const irrigationAdjustmentMm = rainDeficit < 0 ? Math.round(Math.abs(rainDeficit) * 0.8) : 0;
  const irrigationAdvice =
    rainDeficit < -15
      ? `Rainfall deficit of ${Math.abs(rainDeficit)}% detected. Schedule additional ${irrigationAdjustmentMm} mm irrigation during ${stageInfo.stageName} to prevent yield penalty.`
      : rainDeficit > 15
      ? `Expected rainfall surplus of +${rainDeficit}%. Withhold surface irrigation to prevent root hypoxia and fungal disease.`
      : 'Rainfall conditions remain within normal parameters. Follow regular stage-adjusted schedule.';

  return {
    crop: cropConfig.cropName,
    growthStage: stageInfo.stageName,
    acreage,
    sliderInputs: {
      rainfallDeficitPct: rainDeficit,
      inputCostChangePct: costChange,
      marketPriceChangePct: priceChange,
    },
    bands: {
      baseline: baselineBand,
      pessimistic: pessimisticBand,
      expected: expectedBand,
      optimistic: optimisticBand,
    },
    impactSummary: {
      netProfitDeltaVsBaseline: profitDelta,
      irrigationAdjustmentMm,
      irrigationAdvice,
      keyTakeaway:
        profitDelta >= 0
          ? `Scenario projects a net gain of +₹${profitDelta.toLocaleString()} vs baseline due to favorable price and volume realization.`
          : `Scenario indicates potential downside of -₹${Math.abs(profitDelta).toLocaleString()} vs baseline. Deploying Resource Saver strategy can recover ~60% of this gap.`,
    },
  };
};

/**
 * Action Alternatives Generator Engine
 * Creates exactly 3 strategies: MAX YIELD, RESOURCE SAVER, EARLY MARKET RUSH
 */
export const generateActionAlternatives = (params: {
  cropName?: string;
  growthStage?: string;
  acreage?: number;
  totalInputCost?: number;
  currentMandiPrice?: number;
  rainfallDeficit?: number;
}): ActionAlternativesResponse => {
  const cropConfig = getCropConfig(params.cropName);
  const stageInfo = getCropStageInfo(params.cropName, params.growthStage);
  const acreage = Math.max(0.5, params.acreage || 2.0);
  const baseYield = Math.round(cropConfig.typicalYieldPerAcreTonnes * acreage * 10);
  const basePrice = params.currentMandiPrice || (cropConfig.cropId === 'cotton' ? 7150 : 2350);
  const baseCost = params.totalInputCost || Math.round(14000 * acreage);

  // Strategy 1: MAX YIELD
  const maxYieldQty = Math.round(baseYield * 1.22);
  const maxYieldCost = Math.round(baseCost * 1.25);
  const maxYieldTransport = calculateTransportCost(35, maxYieldQty / 10);
  const maxYieldRev = calculateGrossRevenue(maxYieldQty, basePrice);
  const maxYieldProfit = calculateNetProfit(maxYieldRev, maxYieldTransport, maxYieldCost);

  // Strategy 2: RESOURCE SAVER (Deficit Irrigation + Organic inputs)
  const resSaverQty = Math.round(baseYield * 0.94); // only 6% yield dip
  const resSaverCost = Math.round(baseCost * 0.72); // 28% cost savings!
  const resSaverTransport = calculateTransportCost(35, resSaverQty / 10);
  const resSaverRev = calculateGrossRevenue(resSaverQty, basePrice);
  const resSaverProfit = calculateNetProfit(resSaverRev, resSaverTransport, resSaverCost);

  // Strategy 3: EARLY MARKET RUSH (Harvest 5-7 days early to capture peak price before market arrival surge)
  const earlyPrice = Math.round(basePrice * 1.12); // 12% premium for early arrival
  const earlyQty = Math.round(baseYield * 0.92); // 8% lower moisture weight
  const earlyCost = baseCost;
  const earlyTransport = calculateTransportCost(35, earlyQty / 10);
  const earlyRev = calculateGrossRevenue(earlyQty, earlyPrice);
  const earlyProfit = calculateNetProfit(earlyRev, earlyTransport, earlyCost);

  const strategies: StrategyAlternative[] = [
    {
      category: 'MAX YIELD',
      title: 'High-Input High-Return Protocol',
      tagline: 'Maximize per-acre harvest output with intensive micro-fertigation',
      recommendedActions: [
        `Apply 100% full irrigation (${stageInfo.cropCoefficientKc} Kc multiplier) at 3-day intervals`,
        'Administer 2 split booster doses of water-soluble NPK (19:19:19) via drip line',
        'Deploy prophylactic biopesticide spray (Azadirachtin 10,000 ppm) against leaf borers',
        'Maintain weed-free perimeter to avoid nutrient competition during ' + stageInfo.stageName,
      ],
      expectedBenefit: `Boosts total production to ${maxYieldQty} quintals (+22% volume expansion)`,
      resourceRequirement: {
        waterUsage: 'High',
        inputInvestment: 'High',
        laborIntensity: 'High',
      },
      financialProjection: {
        projectedYieldQuintals: maxYieldQty,
        projectedNetProfit: maxYieldProfit,
        roiPercentage: Math.round(((maxYieldProfit) / maxYieldCost) * 100),
      },
      mainRisk: 'Higher financial exposure if sudden unseasonal rainfall damages mature crop',
      tradeOff: 'Maximum gross revenue but requires 25% higher working capital and dedicated water reserves',
      confidence: 88,
      isRecommended: maxYieldProfit > resSaverProfit && maxYieldProfit > earlyProfit,
    },
    {
      category: 'RESOURCE SAVER',
      title: 'Precision Deficit & Low-Cost Stewardship',
      tagline: 'Slash input expenses by 28% while sustaining 94% of baseline yield',
      recommendedActions: [
        'Adopt Regulated Deficit Irrigation (RDI) - 30% reduction in water volume during non-critical days',
        'Switch from chemical top-dressing to fermented Jeevamrutha foliar spray',
        'Apply straw / biomass mulching around crop base to retain 40% soil moisture',
        'Use solar light traps for pest control instead of recurring chemical spray costs',
      ],
      expectedBenefit: `Safeguards net margins at ₹${resSaverProfit.toLocaleString()} with minimal cash outlay`,
      resourceRequirement: {
        waterUsage: 'Low',
        inputInvestment: 'Low',
        laborIntensity: 'Medium',
      },
      financialProjection: {
        projectedYieldQuintals: resSaverQty,
        projectedNetProfit: resSaverProfit,
        roiPercentage: Math.round(((resSaverProfit) / resSaverCost) * 100),
      },
      mainRisk: 'Slightly reduced grain weight (approx 6%) if dry spell extends past 14 days',
      tradeOff: 'Sacrifices 6% potential top-line yield to achieve 28% input cost savings and zero debt stress',
      confidence: 91,
      isRecommended: resSaverProfit >= maxYieldProfit || (params.rainfallDeficit ?? 0) < -15,
    },
    {
      category: 'EARLY MARKET RUSH',
      title: 'Early Mover Market Arbitrage',
      tagline: 'Harvest at initial maturity to capture early mandi price premium before the glut',
      recommendedActions: [
        'Accelerate crop drying by withholding final irrigation 5 days ahead of schedule',
        'Mobilize early harvest labor or combine harvesters before regional peak demand',
        'Pre-book transport slot to Gaddiannaram/Enumamula mandi to lock in early morning auction',
        'Sort produce into Grade-A lots to command top-tier mandi bidding',
      ],
      expectedBenefit: `Captures premium price of ₹${earlyPrice}/quintal (+12%) before arrivals surge`,
      resourceRequirement: {
        waterUsage: 'Low',
        inputInvestment: 'Medium',
        laborIntensity: 'High',
      },
      financialProjection: {
        projectedYieldQuintals: earlyQty,
        projectedNetProfit: earlyProfit,
        roiPercentage: Math.round(((earlyProfit) / earlyCost) * 100),
      },
      mainRisk: 'Slightly elevated grain moisture content if drying window is shortened',
      tradeOff: 'Locks in high unit price and eliminates weather exposure risk at the expense of minor moisture shrinkage',
      confidence: 85,
      isRecommended: earlyProfit > maxYieldProfit && earlyProfit > resSaverProfit,
    },
  ];

  return {
    crop: cropConfig.cropName,
    growthStage: stageInfo.stageName,
    acreage,
    strategies,
    decisionSummary: `For ${cropConfig.cropName} in ${stageInfo.stageName} stage across ${acreage} acres: ` +
      (strategies.find((s) => s.isRecommended)?.title || strategies[0].title) +
      ' offers the highest risk-adjusted net profit.',
  };
};

/**
 * Harvest Timing Engine
 */
export const calculateHarvestTiming = (input: HarvestTimingInput): HarvestTimingResult => {
  const cropConfig = getCropConfig(input.cropName);
  const stageInfo = getCropStageInfo(input.cropName, input.growthStage);
  const forecast = input.weatherForecast || [];

  // Check upcoming rainfall in forecast
  const rainDays = forecast.filter((d) => (d.rain_chance > 45 || d.description.toLowerCase().includes('rain')));
  const hasHighRainRisk = rainDays.length >= 2;
  const rainDates = rainDays.map((d) => d.date);

  // Safe window dates: forecast days with low rain chance
  const safeDates = forecast.filter((d) => d.rain_chance <= 30).map((d) => d.date);

  const stageId = stageInfo.stageId;
  const cropId = cropConfig.cropId;
  const isReadyForHarvest = stageId === 'maturity';

  const getFloweringTerm = (id: string): string => {
    switch (id) {
      case 'rice':
      case 'wheat':
        return 'panicle initiation, pollination, and grain set';
      case 'maize':
        return 'tasseling, silking, and kernel set';
      case 'cotton':
        return 'flowering and boll set';
      case 'groundnut':
      case 'soybean':
        return 'flowering, pegging, and pod set';
      case 'tomato':
        return 'flowering and fruit set';
      default:
        return 'flowering and grain/fruit set';
    }
  };

  let maturityStatus: HarvestTimingResult['maturityStatus'] = 'Early Stage';
  let recommendedHarvestWindow = 'Not ready for harvest. Focus on crop management until maturity.';
  let urgency: HarvestTimingResult['harvestUrgency'] = 'low';
  let reason = '';
  const warnings: string[] = [];

  if (stageId === 'sowing' || stageId === 'vegetative') {
    const daysToHarvest =
      cropConfig.stages.flowering.typicalDurationDays +
      cropConfig.stages.grain_filling.typicalDurationDays +
      cropConfig.stages.maturity.typicalDurationDays;
    maturityStatus = 'Early Stage';
    urgency = 'low';
    recommendedHarvestWindow = `Not ready for harvest (~${daysToHarvest} days remaining).`;
    reason = `Crop is currently in ${stageInfo.stageName}. Focus on vegetative growth and irrigation rather than harvest or selling.`;
  } else if (stageId === 'flowering') {
    const daysToHarvest =
      stageInfo.typicalDurationDays +
      cropConfig.stages.grain_filling.typicalDurationDays +
      cropConfig.stages.maturity.typicalDurationDays;
    maturityStatus = 'Early Stage';
    urgency = 'low';
    recommendedHarvestWindow = `Not ready for harvest (~${daysToHarvest} days remaining).`;
    reason = `${stageInfo.stageName} is active. This stage requires ~${stageInfo.typicalDurationDays} days followed by grain filling and ripening. Avoid water stress to safeguard ${getFloweringTerm(cropId)}.`;
  } else if (stageId === 'grain_filling') {
    maturityStatus = 'Approaching Maturity';
    urgency = 'medium';
    recommendedHarvestWindow = 'Not yet ready — harvest window expected in 10 to 14 days.';
    reason =
      cropId === 'cotton'
        ? 'Bolls are developing and maturing. Maintain consistent moisture and monitor boll opening.'
        : 'Grains are filling and firming up. Monitor grain moisture drop and prepare harvest logistics in advance.';
    if (hasHighRainRisk) {
      warnings.push(`Rain forecast (${rainDates.join(', ')}) during ${stageInfo.stageName}. Ensure perimeter field drains are clear.`);
    }
  } else {
    // Maturity stage!
    maturityStatus = 'Optimal Harvest Window';
    if (hasHighRainRisk) {
      urgency = 'immediate';
      recommendedHarvestWindow = `CRITICAL: Harvest within the next 24 to 48 hours before rainfall on ${rainDates[0] || 'Day 3'}.`;
      reason = `Imminent rainfall risk can cause grain shattering, lodging, and quality loss. Harvesting immediately preserves Grade-A quality.`;
      warnings.push('Rainfall during harvesting can reduce mandi price due to high moisture dockage.');
      warnings.push('Arrange tarpaulin sheets and covered threshing/drying space.');
    } else {
      urgency = 'high';
      recommendedHarvestWindow = 'Optimal 72-hour window: Clear sunny weather forecasted.';
      reason = 'Crop has reached physiological maturity. Dry weather supports clean harvesting and lower moisture dockage at the market.';
    }
  }

  // Market opportunity evaluation — strictly separated from harvest readiness
  const trend = input.priceTrend || 'up';
  const readinessNote = isReadyForHarvest
    ? 'Crop is at maturity and ready for harvest & sale.'
    : `Crop is in ${stageInfo.stageName} and NOT ready for immediate sale.`;

  let marketAdvice = '';
  if (!isReadyForHarvest) {
    if (trend === 'up') {
      marketAdvice = `Pre-harvest watchlist: Benchmark prices are trending upward, but your crop is not ready to harvest yet. Monitor nearby APMC rates for future harvest planning.`;
    } else if (trend === 'down') {
      marketAdvice = `Pre-harvest watchlist: Benchmark prices are softening. Since your crop is still in ${stageInfo.stageName}, plan post-harvest storage options ahead of maturity.`;
    } else {
      marketAdvice = `Pre-harvest watchlist: Prices are stable. Focus on crop health now and revisit mandi rates closer to maturity.`;
    }
  } else {
    if (trend === 'up') {
      marketAdvice = 'Benchmark mandi prices have risen over the past 7 days. Favorable window to harvest and sell.';
    } else if (trend === 'down') {
      marketAdvice = 'Prices are softening due to incoming arrivals. Prioritize timely sale or dry storage after harvest.';
    } else {
      marketAdvice = 'Market prices are stable. Proceed with planned harvest and transport to your preferred nearby mandi.';
    }
  }

  return {
    crop: cropConfig.cropName,
    growthStage: stageInfo.stageName,
    isReadyForHarvest,
    maturityStatus,
    recommendedHarvestWindow,
    harvestUrgency: urgency,
    weatherRisk: {
      level: hasHighRainRisk ? 'high' : rainDays.length > 0 ? 'moderate' : 'low',
      rainRiskDetails: hasHighRainRisk
        ? `Adverse weather alert: ${rainDays.length} days with high rain probability detected (${rainDates.join(', ')})`
        : 'Weather outlook is largely clear with low moisture disruption risk',
      safeWindowDates: safeDates.length > 0 ? safeDates : ['Next 3 Days'],
    },
    marketOpportunity: {
      status: trend === 'up' ? 'Favorable' : trend === 'down' ? 'Declining' : 'Neutral',
      readinessNote,
      priceWindowAdvice: marketAdvice,
      currentPriceEstimate: `₹${(input.currentMandiPrice || 2350).toLocaleString()} / quintal (DEMO)`,
    },
    reason,
    importantWarnings: warnings,
    confidence: 92,
  };
};
