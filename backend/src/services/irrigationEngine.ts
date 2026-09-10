import { getCropStageInfo, StageConfig } from '../config/cropStages';

export interface IrrigationInput {
  temp?: number;
  humidity?: number;
  rainfall?: number;
  soilMoisture?: number;
  cropType?: string;
  growthStage?: string;
  acreage?: number; // default 1 acre
}

export interface IrrigationResult {
  et0: number; // reference evapotranspiration (mm/day)
  cropCoefficientKc: number; // Kc for the crop stage
  etc: number; // crop evapotranspiration (mm/day) = ET0 * Kc
  currentMoisture: number;
  optimalMoisture: number;
  waterNeededMm: number; // mm of water needed
  waterNeededLitersPerM2: number; // 1 mm = 1 L/m2
  totalWaterNeededLiters: number; // for total acreage (1 acre = 4046.86 m2)
  urgency: 'low' | 'medium' | 'high' | 'critical';
  stageInfo: StageConfig;
  recommendation: string;
  irrigationSchedule: {
    recommendedTime: string;
    frequencyDays: number;
    methodRecommended: string;
  };
}

/**
 * 1. Calculate Reference Evapotranspiration (ET0) using Hargreaves formula
 * Preserves the exact calculation formula previously used in Kisan Alert
 */
export const calculateET0 = (temp: number = 30): number => {
  const tMin = temp - 8;
  const et0 = 0.0023 * (temp + 17.8) * Math.sqrt(Math.abs(temp - tMin)) * 0.408;
  return parseFloat(et0.toFixed(3));
};

/**
 * 2. Lookup Crop Coefficient (Kc) based on crop type and growth stage
 */
export const lookupKc = (cropType?: string, growthStage?: string): StageConfig => {
  return getCropStageInfo(cropType, growthStage);
};

/**
 * 3. Calculate Crop Evapotranspiration (ETc) = ET0 * Kc
 */
export const calculateETc = (et0: number, kc: number): number => {
  return parseFloat((et0 * kc).toFixed(3));
};

/**
 * 4. Generate stage-aware irrigation recommendation
 */
export const calculateIrrigation = (input: IrrigationInput): IrrigationResult => {
  const temp = input.temp ?? 30;
  const soilMoisture = input.soilMoisture ?? 40;
  const rainfall = input.rainfall ?? 0;
  const acreage = input.acreage ?? 1;

  // Step 1: ET0
  const et0 = calculateET0(temp);

  // Step 2: Kc lookup
  const stageInfo = lookupKc(input.cropType, input.growthStage);
  const kc = stageInfo.cropCoefficientKc;

  // Step 3: ETc = ET0 * Kc
  const etc = calculateETc(et0, kc);

  // Crop-specific optimal moisture threshold
  const cropLower = (input.cropType || 'rice').toLowerCase();
  let optimalMoisture = 60;
  if (cropLower.includes('rice') || cropLower.includes('paddy')) optimalMoisture = 80;
  else if (cropLower.includes('wheat')) optimalMoisture = 50;
  else if (cropLower.includes('cotton')) optimalMoisture = 55;
  else if (cropLower.includes('groundnut')) optimalMoisture = 45;

  let urgency: 'low' | 'medium' | 'high' | 'critical';
  let baseWaterNeededMm = 0;
  let recommendation = '';

  if (soilMoisture >= optimalMoisture) {
    urgency = 'low';
    baseWaterNeededMm = 0;
    recommendation = `Soil moisture (${soilMoisture}%) is adequate for ${stageInfo.stageName}. No irrigation needed currently.`;
  } else if (soilMoisture >= optimalMoisture * 0.7) {
    urgency = 'medium';
    baseWaterNeededMm = etc * 2;
    recommendation = `Soil moisture is slightly below optimal. Provide light irrigation of ${baseWaterNeededMm.toFixed(1)} mm in the next 24-48 hours. Priority is ${stageInfo.irrigationPriority}.`;
  } else if (soilMoisture >= optimalMoisture * 0.4) {
    urgency = 'high';
    baseWaterNeededMm = etc * 4;
    recommendation = `Soil moisture is low (${soilMoisture}%). Irrigate with ${baseWaterNeededMm.toFixed(1)} mm promptly to prevent crop moisture stress during ${stageInfo.stageName}.`;
  } else {
    urgency = 'critical';
    baseWaterNeededMm = etc * 6;
    recommendation = `Critical: Soil moisture is dangerously low (${soilMoisture}%)! Immediate irrigation of ${baseWaterNeededMm.toFixed(1)} mm required to prevent irreversible crop damage during ${stageInfo.stageName}.`;
  }

  // Adjust for upcoming forecast rainfall
  let waterNeededMm = baseWaterNeededMm;
  if (rainfall > 3) {
    const netNeed = Math.max(0, waterNeededMm - rainfall);
    recommendation += ` (Note: ${rainfall.toFixed(1)} mm rainfall expected. Adjusted net requirement: ${netNeed.toFixed(1)} mm).`;
    waterNeededMm = netNeed;
  }

  // Calculate volume for acreage
  // 1 mm water over 1 m2 = 1 liter
  // 1 acre = 4046.86 m2
  const waterNeededLitersPerM2 = parseFloat(waterNeededMm.toFixed(2));
  const totalWaterNeededLiters = Math.round(waterNeededLitersPerM2 * 4046.86 * acreage);

  // Irrigation schedule & method recommendation
  let methodRecommended = 'Drip Irrigation (saves 40-50% water)';
  if (cropLower.includes('rice')) methodRecommended = 'Alternate Wetting and Drying (AWD)';
  else if (cropLower.includes('cotton') || cropLower.includes('maize')) methodRecommended = 'Furrow / Drip Irrigation';

  return {
    et0,
    cropCoefficientKc: kc,
    etc,
    currentMoisture: soilMoisture,
    optimalMoisture,
    waterNeededMm: parseFloat(waterNeededMm.toFixed(2)),
    waterNeededLitersPerM2,
    totalWaterNeededLiters,
    urgency,
    stageInfo,
    recommendation,
    irrigationSchedule: {
      recommendedTime: 'Early morning (6:00 - 8:30 AM) or late evening to minimize evaporation loss',
      frequencyDays: urgency === 'critical' ? 1 : urgency === 'high' ? 2 : 4,
      methodRecommended,
    },
  };
};
