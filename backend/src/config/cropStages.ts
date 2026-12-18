export interface StageConfig {
  stageId: 'sowing' | 'vegetative' | 'flowering' | 'grain_filling' | 'maturity';
  stageName: string;
  typicalDurationDays: number;
  cropCoefficientKc: number;
  waterRequirementFactor: number; // multiplier on baseline ET0
  irrigationPriority: 'low' | 'medium' | 'high' | 'critical';
  harvestRelevance: string;
}

export interface CropConfig {
  cropId: string;
  cropName: string;
  stages: Record<StageConfig['stageId'], StageConfig>;
  typicalYieldPerAcreTonnes: number;
}

export const CROP_STAGE_REGISTRY: Record<string, CropConfig> = {
  rice: {
    cropId: 'rice',
    cropName: 'Rice (Paddy)',
    typicalYieldPerAcreTonnes: 2.2, // ~22 quintals/acre
    stages: {
      sowing: {
        stageId: 'sowing',
        stageName: 'Sowing / Nursery & Transplanting',
        typicalDurationDays: 20,
        cropCoefficientKc: 1.05,
        waterRequirementFactor: 1.1,
        irrigationPriority: 'high',
        harvestRelevance: 'Initial growth phase - harvest is 100+ days away.',
      },
      vegetative: {
        stageId: 'vegetative',
        stageName: 'Vegetative & Tillering',
        typicalDurationDays: 35,
        cropCoefficientKc: 1.15,
        waterRequirementFactor: 1.2,
        irrigationPriority: 'high',
        harvestRelevance: 'Active foliage development - focus on nitrogen & water depth.',
      },
      flowering: {
        stageId: 'flowering',
        stageName: 'Flowering & Panicle Initiation',
        typicalDurationDays: 25,
        cropCoefficientKc: 1.30,
        waterRequirementFactor: 1.35,
        irrigationPriority: 'critical',
        harvestRelevance: 'Critical moisture window - moisture stress reduces yield drastically.',
      },
      grain_filling: {
        stageId: 'grain_filling',
        stageName: 'Grain Filling & Milk / Dough Stage',
        typicalDurationDays: 25,
        cropCoefficientKc: 1.10,
        waterRequirementFactor: 1.15,
        irrigationPriority: 'high',
        harvestRelevance: 'Grains firming up - prepare for field drainage in 10-14 days.',
      },
      maturity: {
        stageId: 'maturity',
        stageName: 'Maturity & Ripening',
        typicalDurationDays: 15,
        cropCoefficientKc: 0.70,
        waterRequirementFactor: 0.5,
        irrigationPriority: 'low',
        harvestRelevance: 'Peak Harvest Window! Drain water and schedule harvesting before rain.',
      },
    },
  },
  cotton: {
    cropId: 'cotton',
    cropName: 'Cotton',
    typicalYieldPerAcreTonnes: 1.2, // ~12 quintals/acre
    stages: {
      sowing: {
        stageId: 'sowing',
        stageName: 'Sowing & Germination',
        typicalDurationDays: 20,
        cropCoefficientKc: 0.45,
        waterRequirementFactor: 0.5,
        irrigationPriority: 'medium',
        harvestRelevance: 'Germination phase - ensure moist seedbed without waterlogging.',
      },
      vegetative: {
        stageId: 'vegetative',
        stageName: 'Vegetative & Main Stem Elongation',
        typicalDurationDays: 45,
        cropCoefficientKc: 0.75,
        waterRequirementFactor: 0.8,
        irrigationPriority: 'medium',
        harvestRelevance: 'Foliage building stage - scout for early sap-sucking pests.',
      },
      flowering: {
        stageId: 'flowering',
        stageName: 'Flowering & Square Formation',
        typicalDurationDays: 40,
        cropCoefficientKc: 1.15,
        waterRequirementFactor: 1.2,
        irrigationPriority: 'high',
        harvestRelevance: 'Boll formation active - avoid water stress to prevent flower drop.',
      },
      grain_filling: {
        stageId: 'grain_filling',
        stageName: 'Boll Development & Maturation',
        typicalDurationDays: 35,
        cropCoefficientKc: 0.95,
        waterRequirementFactor: 1.0,
        irrigationPriority: 'high',
        harvestRelevance: 'Bolls enlarging - maintain consistent moisture for fiber length.',
      },
      maturity: {
        stageId: 'maturity',
        stageName: 'Boll Bursting & Maturity',
        typicalDurationDays: 20,
        cropCoefficientKc: 0.55,
        waterRequirementFactor: 0.4,
        irrigationPriority: 'low',
        harvestRelevance: 'Ready for picking! Stop irrigation to allow clean boll picking.',
      },
    },
  },
  groundnut: {
    cropId: 'groundnut',
    cropName: 'Groundnut (Peanut)',
    typicalYieldPerAcreTonnes: 1.0, // ~10 quintals/acre
    stages: {
      sowing: {
        stageId: 'sowing',
        stageName: 'Sowing & Seedling Emergence',
        typicalDurationDays: 15,
        cropCoefficientKc: 0.40,
        waterRequirementFactor: 0.45,
        irrigationPriority: 'medium',
        harvestRelevance: 'Sowing phase - light moisture needed.',
      },
      vegetative: {
        stageId: 'vegetative',
        stageName: 'Vegetative Growth & Branching',
        typicalDurationDays: 30,
        cropCoefficientKc: 0.70,
        waterRequirementFactor: 0.75,
        irrigationPriority: 'medium',
        harvestRelevance: 'Branching phase - moderate water needed.',
      },
      flowering: {
        stageId: 'flowering',
        stageName: 'Flowering & Pegging',
        typicalDurationDays: 30,
        cropCoefficientKc: 1.05,
        waterRequirementFactor: 1.1,
        irrigationPriority: 'critical',
        harvestRelevance: 'Pegging into soil - adequate soil moisture essential for peg entry.',
      },
      grain_filling: {
        stageId: 'grain_filling',
        stageName: 'Pod Formation & Filling',
        typicalDurationDays: 30,
        cropCoefficientKc: 0.90,
        waterRequirementFactor: 0.95,
        irrigationPriority: 'high',
        harvestRelevance: 'Pod development - maintain moist topsoil.',
      },
      maturity: {
        stageId: 'maturity',
        stageName: 'Pod Maturity & Harvesting',
        typicalDurationDays: 15,
        cropCoefficientKc: 0.50,
        waterRequirementFactor: 0.4,
        irrigationPriority: 'low',
        harvestRelevance: 'Optimal Harvest Window when 70% shell interiors show dark color.',
      },
    },
  },
  maize: {
    cropId: 'maize',
    cropName: 'Maize (Corn)',
    typicalYieldPerAcreTonnes: 2.5, // ~25 quintals/acre
    stages: {
      sowing: {
        stageId: 'sowing',
        stageName: 'Sowing & Emergence',
        typicalDurationDays: 15,
        cropCoefficientKc: 0.40,
        waterRequirementFactor: 0.45,
        irrigationPriority: 'medium',
        harvestRelevance: 'Sowing phase.',
      },
      vegetative: {
        stageId: 'vegetative',
        stageName: 'Vegetative Growth (V6-V12)',
        typicalDurationDays: 35,
        cropCoefficientKc: 0.80,
        waterRequirementFactor: 0.85,
        irrigationPriority: 'medium',
        harvestRelevance: 'Rapid leaf canopy growth.',
      },
      flowering: {
        stageId: 'flowering',
        stageName: 'Tasseling & Silking',
        typicalDurationDays: 20,
        cropCoefficientKc: 1.20,
        waterRequirementFactor: 1.25,
        irrigationPriority: 'critical',
        harvestRelevance: 'Silking stage - water stress here causes severe cob kernel loss.',
      },
      grain_filling: {
        stageId: 'grain_filling',
        stageName: 'Grain Milk & Dough Stage',
        typicalDurationDays: 30,
        cropCoefficientKc: 1.00,
        waterRequirementFactor: 1.05,
        irrigationPriority: 'high',
        harvestRelevance: 'Kernel filling in progress.',
      },
      maturity: {
        stageId: 'maturity',
        stageName: 'Black Layer & Maturity',
        typicalDurationDays: 15,
        cropCoefficientKc: 0.60,
        waterRequirementFactor: 0.45,
        irrigationPriority: 'low',
        harvestRelevance: 'Ready for harvesting when moisture content drops to ~20%.',
      },
    },
  },
  wheat: {
    cropId: 'wheat',
    cropName: 'Wheat',
    typicalYieldPerAcreTonnes: 1.8, // ~18 quintals/acre
    stages: {
      sowing: {
        stageId: 'sowing',
        stageName: 'Crown Root Initiation & Sowing',
        typicalDurationDays: 20,
        cropCoefficientKc: 0.40,
        waterRequirementFactor: 0.45,
        irrigationPriority: 'high',
        harvestRelevance: 'Critical CRI stage - first irrigation needed at 21 days.',
      },
      vegetative: {
        stageId: 'vegetative',
        stageName: 'Tillering & Jointing',
        typicalDurationDays: 35,
        cropCoefficientKc: 0.85,
        waterRequirementFactor: 0.9,
        irrigationPriority: 'medium',
        harvestRelevance: 'Stem elongation and tillering.',
      },
      flowering: {
        stageId: 'flowering',
        stageName: 'Booting & Heading / Flowering',
        typicalDurationDays: 20,
        cropCoefficientKc: 1.15,
        waterRequirementFactor: 1.2,
        irrigationPriority: 'critical',
        harvestRelevance: 'Flowering phase - protect from water stress.',
      },
      grain_filling: {
        stageId: 'grain_filling',
        stageName: 'Milk & Dough Stage',
        typicalDurationDays: 25,
        cropCoefficientKc: 0.95,
        waterRequirementFactor: 1.0,
        irrigationPriority: 'high',
        harvestRelevance: 'Grains solidifying.',
      },
      maturity: {
        stageId: 'maturity',
        stageName: 'Golden Maturity & Ripening',
        typicalDurationDays: 15,
        cropCoefficientKc: 0.45,
        waterRequirementFactor: 0.35,
        irrigationPriority: 'low',
        harvestRelevance: 'Golden grains ready for harvest combining.',
      },
    },
  },
};

// Generic fallback for unlisted crops
const GENERIC_CROP_CONFIG: CropConfig = {
  cropId: 'generic',
  cropName: 'General Crop',
  typicalYieldPerAcreTonnes: 1.5,
  stages: {
    sowing: {
      stageId: 'sowing',
      stageName: 'Sowing & Germination',
      typicalDurationDays: 20,
      cropCoefficientKc: 0.45,
      waterRequirementFactor: 0.5,
      irrigationPriority: 'medium',
      harvestRelevance: 'Initial growth phase.',
    },
    vegetative: {
      stageId: 'vegetative',
      stageName: 'Vegetative Growth',
      typicalDurationDays: 35,
      cropCoefficientKc: 0.80,
      waterRequirementFactor: 0.85,
      irrigationPriority: 'medium',
      harvestRelevance: 'Foliage and canopy development.',
    },
    flowering: {
      stageId: 'flowering',
      stageName: 'Flowering & Reproductive',
      typicalDurationDays: 25,
      cropCoefficientKc: 1.15,
      waterRequirementFactor: 1.2,
      irrigationPriority: 'critical',
      harvestRelevance: 'Peak moisture sensitivity stage.',
    },
    grain_filling: {
      stageId: 'grain_filling',
      stageName: 'Fruit / Grain Development',
      typicalDurationDays: 30,
      cropCoefficientKc: 0.95,
      waterRequirementFactor: 1.0,
      irrigationPriority: 'high',
      harvestRelevance: 'Yield formation in progress.',
    },
    maturity: {
      stageId: 'maturity',
      stageName: 'Maturity & Ripening',
      typicalDurationDays: 15,
      cropCoefficientKc: 0.55,
      waterRequirementFactor: 0.4,
      irrigationPriority: 'low',
      harvestRelevance: 'Harvest ripening phase.',
    },
  },
};

export const getCropConfig = (cropName?: string): CropConfig => {
  if (!cropName) return GENERIC_CROP_CONFIG;
  const key = cropName.toLowerCase().replace(/[^a-z]/g, '');
  for (const registryKey of Object.keys(CROP_STAGE_REGISTRY)) {
    if (key.includes(registryKey) || registryKey.includes(key)) {
      return CROP_STAGE_REGISTRY[registryKey];
    }
  }
  return { ...GENERIC_CROP_CONFIG, cropName };
};

export const getCropStageInfo = (cropName?: string, stageId?: string): StageConfig => {
  const cropConfig = getCropConfig(cropName);
  const normalizedStage = (stageId?.toLowerCase().replace(/[^a-z_]/g, '') || 'vegetative') as StageConfig['stageId'];
  
  if (cropConfig.stages[normalizedStage]) {
    return cropConfig.stages[normalizedStage];
  }

  // Fallback matching
  if (normalizedStage.includes('sow') || normalizedStage.includes('nurse')) return cropConfig.stages.sowing;
  if (normalizedStage.includes('flow') || normalizedStage.includes('tassel')) return cropConfig.stages.flowering;
  if (normalizedStage.includes('fill') || normalizedStage.includes('boll') || normalizedStage.includes('pod')) return cropConfig.stages.grain_filling;
  if (normalizedStage.includes('matur') || normalizedStage.includes('ripen') || normalizedStage.includes('harvest')) return cropConfig.stages.maturity;
  
  return cropConfig.stages.vegetative;
};

export const getAvailableStages = () => [
  { id: 'sowing', name: 'Sowing & Germination' },
  { id: 'vegetative', name: 'Vegetative Growth' },
  { id: 'flowering', name: 'Flowering & Reproductive' },
  { id: 'grain_filling', name: 'Pod / Grain Filling' },
  { id: 'maturity', name: 'Maturity & Harvest Ready' },
];

export interface StageTimelineEntry extends StageConfig {
  startDay: number;
  endDay: number;
}

export interface SowingStageEstimate {
  cropId: string;
  cropName: string;
  isCropSpecific: boolean;
  limitationNote: string | null;
  sowingDate: string | null;
  status: 'estimated' | 'planned' | 'not_planted';
  daysAfterSowing: number | null;
  totalCycleDays: number;
  isPostMaturity: boolean;
  estimatedStage: StageConfig | null;
  stages: StageTimelineEntry[];
}

const STAGE_ORDER: StageConfig['stageId'][] = [
  'sowing',
  'vegetative',
  'flowering',
  'grain_filling',
  'maturity',
];

/**
 * Estimates current growth stage from a planted crop and sowing date (YYYY-MM-DD)
 * using verified crop-stage durations in CROP_STAGE_REGISTRY.
 * Explicitly flags when crop-specific stage durations are unavailable.
 */
export const estimateGrowthStageFromSowingDate = (
  cropName?: string,
  sowingDate?: string,
  referenceDate: Date = new Date()
): SowingStageEstimate => {
  const cropConfig = getCropConfig(cropName);
  const isCropSpecific = cropConfig.cropId !== 'generic';
  const limitationNote = isCropSpecific
    ? null
    : `Crop-specific growth-stage durations are not yet configured for ${cropConfig.cropName}; showing generic stage durations.`;

  let cursorDay = 0;
  const stages: StageTimelineEntry[] = STAGE_ORDER.map((id) => {
    const cfg = cropConfig.stages[id];
    const entry: StageTimelineEntry = {
      ...cfg,
      startDay: cursorDay,
      endDay: cursorDay + cfg.typicalDurationDays,
    };
    cursorDay = entry.endDay;
    return entry;
  });

  const totalCycleDays = cursorDay;

  if (!sowingDate || !/^\d{4}-\d{2}-\d{2}$/.test(sowingDate.trim())) {
    return {
      cropId: cropConfig.cropId,
      cropName: cropConfig.cropName,
      isCropSpecific,
      limitationNote,
      sowingDate: null,
      status: 'not_planted',
      daysAfterSowing: null,
      totalCycleDays,
      isPostMaturity: false,
      estimatedStage: null,
      stages,
    };
  }

  const [y, m, d] = sowingDate.trim().split('-').map(Number);
  const sowUtc = Date.UTC(y, m - 1, d);
  const refUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const daysAfterSowing = Math.floor((refUtc - sowUtc) / 86400000);

  if (daysAfterSowing < 0) {
    return {
      cropId: cropConfig.cropId,
      cropName: cropConfig.cropName,
      isCropSpecific,
      limitationNote,
      sowingDate: sowingDate.trim(),
      status: 'planned',
      daysAfterSowing,
      totalCycleDays,
      isPostMaturity: false,
      estimatedStage: null,
      stages,
    };
  }

  const matched =
    stages.find((s) => daysAfterSowing >= s.startDay && daysAfterSowing < s.endDay) ||
    stages[stages.length - 1];

  return {
    cropId: cropConfig.cropId,
    cropName: cropConfig.cropName,
    isCropSpecific,
    limitationNote,
    sowingDate: sowingDate.trim(),
    status: 'estimated',
    daysAfterSowing,
    totalCycleDays,
    isPostMaturity: daysAfterSowing >= totalCycleDays,
    estimatedStage: matched,
    stages,
  };
};
