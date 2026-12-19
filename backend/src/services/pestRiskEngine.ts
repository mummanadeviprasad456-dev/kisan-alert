export interface DailyTempPoint {
  date?: string;
  temp_max: number;
  temp_min: number;
  humidity?: number;
}

export interface OfficialReference {
  name: string;
  organization: string;
  publicationDate: string;
  url: string;
  verifiedPortal: boolean;
  supportsThreshold: boolean;
  scope: string;
}

export interface PestThermalModel {
  pestId: string;
  pestName: string;
  scientificName: string;
  hostCrops: string[];
  vulnerableStages: string[];
  baseTempC: number;
  upperTempC: number;
  generationDegreeDays: number;
  windowModerateDD: number;
  windowHighDD: number;
  thresholdValidationStatus: 'literature_supported' | 'requires_local_calibration';
  thresholdReference: string;
  preventiveRecommendations: string[];
  references: OfficialReference[];
}

export interface PestRiskAssessment {
  pestId: string;
  pestName: string;
  scientificName: string;
  affectedCrop: string;
  isHostCropMatch: boolean;
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Unknown';
  accumulatedDegreeDays: number | null;
  baseTempC: number;
  upperTempC: number;
  generationDegreeDays: number;
  daysEvaluated: number;
  dataWindowType: 'forecast_5day' | 'historical_series' | 'insufficient';
  calculationMethod: string;
  riskExplanation: string;
  dataLimitation: string | null;
  disclaimer: string;
  preventiveRecommendations: string[];
  thresholdReference: string;
  references: OfficialReference[];
}

export const PEST_THERMAL_MODELS: PestThermalModel[] = [
  {
    pestId: 'rice_yellow_stem_borer',
    pestName: 'Rice Yellow Stem Borer',
    scientificName: 'Scirpophaga incertulas',
    hostCrops: ['rice', 'paddy'],
    vulnerableStages: ['sowing', 'vegetative', 'flowering'],
    baseTempC: 10.0,
    upperTempC: 35.0,
    generationDegreeDays: 555,
    windowModerateDD: 75, // ~egg-stage thermal requirement (75-99 DD)
    windowHighDD: 110,
    thresholdValidationStatus: 'requires_local_calibration',
    thresholdReference:
      'Lower developmental threshold Tb = 10.0°C (literature range 10–15°C), upper threshold 35°C, egg stage ~75–99 DD, egg-to-adult ~555–632 DD (regional Kharif degree-day models; requires local KVK calibration).',
    preventiveRecommendations: [
      'Install pheromone traps (@ 5/ha) for monitoring adult moth activity.',
      'Clip leaf tips before transplanting to remove egg masses if present.',
      'Avoid excessive nitrogenous fertilizer application; split N doses per growth stage.',
      'Conserve natural enemies (Trichogramma japonicum) and scout for deadhearts (vegetative) or whiteheads (flowering) before any chemical spray.',
    ],
    references: [
      {
        name: 'ICAR-IIRR Rice Pest Management Portal',
        organization: 'ICAR-Indian Institute of Rice Research (IIRR)',
        publicationDate: 'Portal verified 2026-12-19',
        url: 'https://icar-iirr.org/index.php/en/',
        verifiedPortal: true,
        supportsThreshold: false,
        scope: 'Official rice research & IPM portal',
      },
      {
        name: 'ICAR-NRIIPM Integrated Pest Management Portal',
        organization: 'ICAR-National Research Institute for Integrated Pest Management',
        publicationDate: 'Portal verified 2026-12-19',
        url: 'https://nriipm.res.in/',
        verifiedPortal: true,
        supportsThreshold: false,
        scope: 'Official ICAR IPM portal',
      },
      {
        name: 'DPPQ&S – Integrated Pest Management Packages',
        organization: 'Directorate of Plant Protection, Quarantine & Storage (Govt. of India)',
        publicationDate: 'Portal verified 2026-12-19',
        url: 'https://ppqs.gov.in/',
        verifiedPortal: true,
        supportsThreshold: false,
        scope: 'Ministry of Agriculture IPM guidelines',
      },
    ],
  },
  {
    pestId: 'maize_fall_armyworm',
    pestName: 'Fall Armyworm',
    scientificName: 'Spodoptera frugiperda',
    hostCrops: ['maize', 'corn'],
    vulnerableStages: ['sowing', 'vegetative', 'flowering'],
    baseTempC: 12.57,
    upperTempC: 35.0,
    generationDegreeDays: 391,
    windowModerateDD: 36, // ~egg-stage thermal requirement (~35.7 DD)
    windowHighDD: 85,
    thresholdValidationStatus: 'literature_supported',
    thresholdReference:
      'Lower developmental threshold Tb = 12.57°C (egg stage ~35.7 DD), upper threshold 35°C, egg-to-adult ~391 DD (Du et al., 2020; ICAR-NRIIPM FAW-IPM).',
    preventiveRecommendations: [
      'Scout maize whorls weekly for pinhole/windowpane leaf damage and fresh frass.',
      'Install pheromone traps (@ 5/ha) early to detect moth arrival.',
      'Hand-collect and crush egg masses and young larvae in early whorl stages where feasible.',
      'Follow ICAR-NRIIPM FAW-IPM thresholds and consult local KVK / ANGRAU extension before insecticide intervention.',
    ],
    references: [
      {
        name: 'ICAR-NRIIPM (FAW-IPM & Pest Surveillance)',
        organization: 'ICAR-National Research Institute for Integrated Pest Management',
        publicationDate: 'Portal verified 2026-12-19',
        url: 'https://nriipm.res.in/',
        verifiedPortal: true,
        supportsThreshold: true,
        scope: 'Official ICAR Fall Armyworm IPM portal',
      },
      {
        name: 'Acharya N.G. Ranga Agricultural University (ANGRAU)',
        organization: 'ANGRAU Andhra Pradesh',
        publicationDate: 'Portal verified 2026-12-19',
        url: 'https://angrau.ac.in/',
        verifiedPortal: true,
        supportsThreshold: false,
        scope: 'Andhra Pradesh State Agricultural University',
      },
      {
        name: 'DPPQ&S – Plant Protection Guidelines',
        organization: 'Directorate of Plant Protection, Quarantine & Storage (Govt. of India)',
        publicationDate: 'Portal verified 2026-12-19',
        url: 'https://ppqs.gov.in/',
        verifiedPortal: true,
        supportsThreshold: false,
        scope: 'Government of India IPM portal',
      },
    ],
  },
];

/**
 * Standard daily average degree-day calculation with lower & upper cutoffs:
 *   T_mean = (T_max + T_min) / 2
 *   DD = max(0, min(T_mean, T_upper) - T_base)
 */
export const calculateDegreeDays = (
  temps: DailyTempPoint[],
  baseTempC: number,
  upperTempC: number
): { totalDD: number; validDays: number } => {
  let totalDD = 0;
  let validDays = 0;

  for (const day of temps) {
    if (
      typeof day?.temp_max !== 'number' ||
      typeof day?.temp_min !== 'number' ||
      Number.isNaN(day.temp_max) ||
      Number.isNaN(day.temp_min)
    ) {
      continue;
    }
    const tMean = (day.temp_max + day.temp_min) / 2;
    const boundedMean = Math.min(tMean, upperTempC);
    const dailyDD = Math.max(0, boundedMean - baseTempC);
    totalDD += dailyDD;
    validDays += 1;
  }

  return {
    totalDD: Math.round(totalDD * 10) / 10,
    validDays,
  };
};

export const assessPestRisks = (params: {
  cropName?: string;
  growthStage?: string;
  temperatures?: DailyTempPoint[];
  dataWindowType?: 'forecast_5day' | 'historical_series';
}): PestRiskAssessment[] => {
  const normalizedCrop = (params.cropName || '').toLowerCase().trim();
  const normalizedStage = (params.growthStage || '').toLowerCase().trim();
  const temps = Array.isArray(params.temperatures) ? params.temperatures : [];
  const windowType = params.dataWindowType || 'forecast_5day';

  return PEST_THERMAL_MODELS.map((model) => {
    const isHostCropMatch =
      normalizedCrop.length > 0 &&
      model.hostCrops.some((h) => normalizedCrop.includes(h) || h.includes(normalizedCrop));

    const { totalDD, validDays } = calculateDegreeDays(temps, model.baseTempC, model.upperTempC);

    if (validDays === 0) {
      return {
        pestId: model.pestId,
        pestName: model.pestName,
        scientificName: model.scientificName,
        affectedCrop: model.hostCrops[0] === 'rice' ? 'Rice (Paddy)' : 'Maize (Corn)',
        isHostCropMatch,
        riskLevel: 'Unknown',
        accumulatedDegreeDays: null,
        baseTempC: model.baseTempC,
        upperTempC: model.upperTempC,
        generationDegreeDays: model.generationDegreeDays,
        daysEvaluated: 0,
        dataWindowType: 'insufficient',
        calculationMethod:
          'Daily average method with horizontal upper cutoff: DD = max(0, min((Tmax + Tmin)/2, Tupper) - Tbase)',
        riskExplanation:
          'Daily maximum and minimum temperatures are unavailable, so accumulated degree-days cannot be calculated.',
        dataLimitation:
          'Temperature series unavailable. Enable live weather for your farm location to compute degree-day accumulation.',
        disclaimer:
          'Rule-based thermal risk estimate only — not a confirmed infestation. Inspect crops physically before treatment.',
        preventiveRecommendations: model.preventiveRecommendations,
        thresholdReference: model.thresholdReference,
        references: model.references,
      };
    }

    const isVulnerableStage =
      !normalizedStage || model.vulnerableStages.includes(normalizedStage);

    let riskLevel: 'Low' | 'Moderate' | 'High' = 'Low';
    if (windowType === 'historical_series') {
      if (totalDD >= model.generationDegreeDays && isHostCropMatch && isVulnerableStage) {
        riskLevel = 'High';
      } else if (totalDD >= model.windowModerateDD && (isHostCropMatch || isVulnerableStage)) {
        riskLevel = 'Moderate';
      }
    } else {
      // 5-day forecast thermal accumulation window
      if (totalDD >= model.windowHighDD && isHostCropMatch && isVulnerableStage) {
        riskLevel = 'High';
      } else if (totalDD >= model.windowModerateDD && isHostCropMatch) {
        riskLevel = 'Moderate';
      } else if (totalDD >= model.windowHighDD && !isHostCropMatch) {
        riskLevel = 'Low';
      }
    }

    const dataLimitation =
      windowType === 'forecast_5day'
        ? `Accumulated degree-days (${totalDD} °D) reflect the available ${validDays}-day forecast window only; historical daily temperatures since sowing are not available from the current weather API, so full-season generation totals (${model.generationDegreeDays} °D) cannot be confirmed.`
        : null;

    const hostNote = isHostCropMatch
      ? `Your active crop (${params.cropName}) is a primary host${normalizedStage ? ` (stage: ${normalizedStage})` : ''}.`
      : `Your active crop (${params.cropName || 'unspecified'}) is not the primary host for ${model.pestName}.`;

    const riskExplanation = `${totalDD} °D accumulated over ${validDays} days above Tb = ${model.baseTempC}°C. ${hostNote}`;

    return {
      pestId: model.pestId,
      pestName: model.pestName,
      scientificName: model.scientificName,
      affectedCrop: model.hostCrops[0] === 'rice' ? 'Rice (Paddy)' : 'Maize (Corn)',
      isHostCropMatch,
      riskLevel,
      accumulatedDegreeDays: totalDD,
      baseTempC: model.baseTempC,
      upperTempC: model.upperTempC,
      generationDegreeDays: model.generationDegreeDays,
      daysEvaluated: validDays,
      dataWindowType: windowType,
      calculationMethod:
        'Daily average method with horizontal upper cutoff: DD = max(0, min((Tmax + Tmin)/2, Tupper) - Tbase)',
      riskExplanation,
      dataLimitation,
      disclaimer:
        'Rule-based thermal risk estimate only — not a confirmed infestation. Confirm with field scouting before applying pesticides.',
      preventiveRecommendations: model.preventiveRecommendations,
      thresholdReference: model.thresholdReference,
      references: model.references,
    };
  });
};
