import { Request, Response } from 'express';
import { getGeminiModel } from '../config/gemini';
import { storageService } from '../services/storage';
import { assessPestRisks, OfficialReference } from '../services/pestRiskEngine';
import {
  fetchHistoricalGdd,
  persistPestHistorySnapshots,
} from '../services/historicalGddService';
import { validateLeafImageQuality } from '../services/imageQualityService';
import { auth } from '../config/firebase';

const LOW_CONFIDENCE_THRESHOLD = (() => {
  const parsed = Number(process.env.DISEASE_CONFIDENCE_THRESHOLD);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : 85;
})();

const getOfficialDiseaseReferences = (cropName?: string): {
  references: OfficialReference[];
  referenceNote: string;
} => {
  const crop = (cropName || '').toLowerCase();
  const baseRefs: OfficialReference[] = [
    {
      name: 'ICAR-National Research Institute for Integrated Pest Management (NRIIPM)',
      organization: 'ICAR-NRIIPM',
      publicationDate: 'Portal verified 2026-12-19',
      url: 'https://nriipm.res.in/',
      verifiedPortal: true,
      supportsThreshold: false,
      scope: 'Official ICAR IPM & crop disease portal',
    },
    {
      name: 'DPPQ&S – Plant Protection & IPM Guidelines',
      organization: 'Directorate of Plant Protection, Quarantine & Storage (Govt. of India)',
      publicationDate: 'Portal verified 2026-12-19',
      url: 'https://ppqs.gov.in/',
      verifiedPortal: true,
      supportsThreshold: false,
      scope: 'Ministry of Agriculture & Farmers Welfare, Govt. of India',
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
  ];

  if (crop.includes('rice') || crop.includes('paddy')) {
    return {
      references: [
        {
          name: 'ICAR-Indian Institute of Rice Research (IIRR)',
          organization: 'ICAR-IIRR',
          publicationDate: 'Portal verified 2026-12-19',
          url: 'https://icar-iirr.org/index.php/en/',
          verifiedPortal: true,
          supportsThreshold: false,
          scope: 'Official ICAR rice disease & pest portal',
        },
        ...baseRefs,
      ],
      referenceNote:
        'Official institutional portals provided. Specific per-disease bulletin links are not individually verified; verify chemical dosages with your local KVK or State Agriculture Department.',
    };
  }

  return {
    references: [
      {
        name: 'Indian Council of Agricultural Research (ICAR)',
        organization: 'ICAR',
        publicationDate: 'Portal verified 2026-12-19',
        url: 'https://icar.org.in/',
        verifiedPortal: true,
        supportsThreshold: false,
        scope: 'Official national agricultural research portal',
      },
      ...baseRefs,
    ],
    referenceNote:
      'Official institutional portals provided. Specific per-disease bulletin links are not individually verified; verify chemical dosages with your local KVK or State Agriculture Department.',
  };
};

// ────────────────────────────────────────────────────────────────
// Mock responses for when Gemini API key is not configured
// ────────────────────────────────────────────────────────────────
const getMockCropRecommendation = (soil: any) => ({
  recommendations: [
    {
      crop: 'Rice (Paddy)',
      suitability: 92,
      season: 'Kharif (June–October)',
      reasons: [
        'High soil moisture is ideal for paddy',
        'NPK levels support rice growth',
        'Current weather conditions are favorable',
      ],
      tips: [
        'Maintain 5cm standing water during tillering',
        'Apply urea in 3 split doses',
        'Monitor for blast disease during humid periods',
      ],
    },
    {
      crop: 'Cotton',
      suitability: 78,
      season: 'Kharif (June–November)',
      reasons: [
        'Soil pH is within optimal range for cotton',
        'Good potassium levels support fiber development',
      ],
      tips: [
        'Ensure proper drainage to avoid waterlogging',
        'Apply 60kg/ha nitrogen at sowing',
        'Scout for bollworm weekly after flowering',
      ],
    },
    {
      crop: 'Groundnut',
      suitability: 71,
      season: 'Kharif / Rabi',
      reasons: [
        'Moderate nitrogen levels suit legume growth',
        'Well-draining soil conditions are favorable',
      ],
      tips: [
        'Apply gypsum at 500kg/ha during pegging',
        'Avoid excessive nitrogen which delays maturity',
        'Harvest when 70% shells show darkening inside',
      ],
    },
  ],
  fertilizer: {
    nitrogen: `Apply ${Math.max(0, 120 - (soil.nitrogen || 50))} kg/ha additional Nitrogen`,
    phosphorus: `Apply ${Math.max(0, 60 - (soil.phosphorus || 30))} kg/ha additional Phosphorus`,
    potassium: `Apply ${Math.max(0, 40 - (soil.potassium || 20))} kg/ha additional Potassium`,
    organic: 'Apply 5 tonnes/ha of farmyard manure before sowing',
  },
  groundwater: {
    level: 'Moderate (8-12m depth)',
    quality: 'Suitable for irrigation',
    advisory: 'Consider drip irrigation to conserve groundwater',
  },
});

const getMockDiseaseDetection = () => ({
  disease: 'Leaf Blight (Helminthosporium)',
  confidence: 87,
  crop: 'Rice',
  symptoms: [
    'Oval to elongated brown lesions on leaves',
    'Lesions may have yellow halos',
    'Severe infection causes leaf drying from tips',
  ],
  treatment: {
    organic: [
      'Apply Trichoderma viride as seed treatment (4g/kg)',
      'Spray neem oil (5ml/litre) at early infection stage',
      'Remove and destroy severely infected plant debris',
    ],
    chemical: [
      'Spray Mancozeb 75% WP @ 2.5g/litre at 15-day intervals',
      'Propiconazole 25% EC @ 1ml/litre for severe infections',
      'Carbendazim 50% WP @ 1g/litre as preventive spray',
    ],
  },
  prevention: [
    'Use resistant varieties like MTU-1010 or BPT-5204',
    'Maintain proper spacing for air circulation',
    'Avoid excessive nitrogen fertilization',
    'Ensure proper drainage in the field',
  ],
});

// ────────────────────────────────────────────────────────────────
// Crop Recommendation Endpoint
// ────────────────────────────────────────────────────────────────
export const getCropRecommendation = async (req: Request, res: Response) => {
  try {
    const { soil, weather, location, language, waterAvailability } = req.body;

    if (!soil) {
      return res.status(400).json({ error: 'Soil data is required' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn('⚠️  Gemini API key not set. Returning mock crop recommendations.');
      return res.json(getMockCropRecommendation(soil));
    }

    const model = getGeminiModel();

    const langMap: Record<string, string> = { en: 'English', te: 'Telugu', hi: 'Hindi' };
    const responseLang = langMap[language] || 'English';

    const prompt = `You are an expert agricultural scientist in India. Analyze the following pre-planting farm data and provide crop recommendations before the farmer plants a crop.

SOIL DATA:
- Nitrogen (N): ${soil.nitrogen || 'unknown'} kg/ha
- Phosphorus (P): ${soil.phosphorus || 'unknown'} kg/ha
- Potassium (K): ${soil.potassium || 'unknown'} kg/ha
- pH Level: ${soil.pH || 'unknown'}
- Soil Moisture: ${soil.moisture || 'unknown'}%
- Water Availability: ${waterAvailability || 'not specified'}

WEATHER DATA:
- Temperature: ${weather?.temp || 'unknown'}°C
- Humidity: ${weather?.humidity || 'unknown'}%
- Rainfall: ${weather?.rainfall || 'unknown'} mm
- Season: ${weather?.season || 'current'}

LOCATION: Lat ${location?.lat || 'unknown'}, Lon ${location?.lng || 'unknown'} (India)

Provide your response in ${responseLang} language as a JSON object with exactly this structure:
{
  "recommendations": [
    {
      "crop": "crop name",
      "suitability": <percentage 0-100>,
      "season": "recommended season",
      "reasons": ["reason 1", "reason 2"],
      "tips": ["tip 1", "tip 2", "tip 3"]
    }
  ],
  "fertilizer": {
    "nitrogen": "recommendation",
    "phosphorus": "recommendation",
    "potassium": "recommendation",
    "organic": "recommendation"
  },
  "groundwater": {
    "level": "estimated level",
    "quality": "assessment",
    "advisory": "water management advice"
  }
}

Provide exactly 3 crop recommendations sorted by suitability score. Be specific with quantities and timings.`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    // Extract JSON from the response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return res.json(parsed);
    }

    // Fallback to mock if parsing fails
    return res.json(getMockCropRecommendation(soil));
  } catch (error: any) {
    console.error('Crop recommendation error:', error.message);
    res.status(500).json({ error: 'Failed to generate crop recommendations' });
  }
};

const toStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return [value.trim()];
  }
  return [];
};

const normalizeConfidence = (value: unknown): number | null => {
  if (typeof value !== 'number' || Number.isNaN(value)) return null;
  if (value > 0 && value <= 1) return Math.round(value * 100);
  if (value >= 0 && value <= 100) return Math.round(value);
  return null;
};

// ────────────────────────────────────────────────────────────────
// Disease Detection Endpoint
// ────────────────────────────────────────────────────────────────
export const detectDisease = async (req: Request, res: Response) => {
  try {
    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({ error: 'A valid crop or leaf image file is required.' });
    }

    if (!file.mimetype.startsWith('image/')) {
      return res.status(400).json({ error: 'Invalid file type. Please upload a JPG, PNG, or WebP image.' });
    }

    // Server-side pixel quality gate (blur, darkness, contrast, resolution, leaf hues)
    const quality = validateLeafImageQuality(file.buffer, file.mimetype);
    if (!quality.passed) {
      return res.json({
        unclear: true,
        lowConfidence: false,
        qualityRejected: true,
        qualityIssue: quality.issue,
        qualityMetrics: quality.metrics,
        predictionSuppressed: true,
        confidenceThreshold: LOW_CONFIDENCE_THRESHOLD,
        message:
          quality.message ||
          'The uploaded image is unclear or blurred. Please capture another clear photograph of the affected leaf.',
        disease: 'Unclear',
        confidence: null,
        crop: null,
        symptoms: [],
        treatment: { organic: [], chemical: [] },
        prevention: [],
        references: [],
        modelType: 'image-quality-gate',
        isTrainedClassifier: false,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn('⚠️  GEMINI_API_KEY is missing. Cannot run disease detection.');
      return res.status(503).json({
        error: 'AI disease detection is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
    }

    // Abstract storage upload (non-blocking if storage fails)
    let imageUrl = '';
    try {
      imageUrl = await storageService.uploadFile(file.buffer, file.originalname, file.mimetype);
    } catch (storageErr: any) {
      console.error('Storage service upload failed:', storageErr.message);
    }

    const model = getGeminiModel();

    const imageData = {
      inlineData: {
        data: file.buffer.toString('base64'),
        mimeType: file.mimetype,
      },
    };

    const prompt = `You are an expert plant pathologist assisting farmers. Analyze the uploaded image carefully.

First, check if the image clearly shows a plant, crop, or leaf.
- If the image is blurry, too dark, or does NOT show a plant/crop/leaf, return:
{
  "unclear": true,
  "message": "Clear explanation of why the image cannot be analyzed (e.g., not a plant/leaf or too blurry).",
  "disease": "Unclear",
  "crop": null,
  "confidence": null,
  "symptoms": [],
  "treatment": { "organic": [], "chemical": [] },
  "prevention": []
}

- Otherwise, provide an AI-assisted suggestion (not a confirmed diagnosis) as a JSON object with this exact structure:
{
  "unclear": false,
  "disease": "suggested disease name or 'Healthy' if no disease is visible",
  "confidence": <integer 0-100 if you can reasonably estimate, or null if uncertain>,
  "crop": "identified crop or plant name",
  "symptoms": ["visible symptom 1", "visible symptom 2"],
  "treatment": {
    "organic": ["organic option 1", "organic option 2"],
    "chemical": ["chemical option 1", "chemical option 2"]
  },
  "prevention": ["recommended next step or prevention 1", "recommended next step or prevention 2"]
}

Return ONLY valid JSON without extra commentary.`;

    const result = await model.generateContent([prompt, imageData]);
    const responseText = result.response.text();

    const cleaned = responseText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error('Disease detection returned non-JSON response.');
      return res.status(502).json({
        error: 'AI returned an unclear response format. Please try again with a clearer crop or leaf image.',
      });
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const isUnclear = Boolean(parsed.unclear);
    const normalizedConfidence = normalizeConfidence(parsed.confidence);
    const detectedCrop = typeof parsed.crop === 'string' && parsed.crop.trim() ? parsed.crop.trim() : 'Unknown';
    const lowConfidence =
      !isUnclear &&
      (normalizedConfidence === null || normalizedConfidence < LOW_CONFIDENCE_THRESHOLD);

    const suppressPrediction = isUnclear || lowConfidence;

    const retryMessage = isUnclear
      ? typeof parsed.message === 'string' && parsed.message.trim()
        ? parsed.message
        : 'The uploaded image is unclear or blurred. Please capture another clear photograph of the affected leaf.'
      : lowConfidence
        ? `Prediction confidence (${normalizedConfidence !== null ? `${normalizedConfidence}%` : 'unavailable'}) is below the ${LOW_CONFIDENCE_THRESHOLD}% minimum threshold. Please upload another clear photograph of the affected leaf.`
        : undefined;

    const { references, referenceNote } = getOfficialDiseaseReferences(detectedCrop);

    return res.json({
      unclear: isUnclear,
      lowConfidence,
      qualityRejected: false,
      qualityIssue: isUnclear ? 'unclear' : null,
      qualityMetrics: quality.metrics,
      predictionSuppressed: suppressPrediction,
      confidenceThreshold: LOW_CONFIDENCE_THRESHOLD,
      message: retryMessage,
      disease: suppressPrediction
        ? 'Unclear'
        : typeof parsed.disease === 'string' && parsed.disease.trim()
          ? parsed.disease.trim()
          : 'Unclear',
      confidence: normalizedConfidence,
      crop: suppressPrediction ? null : detectedCrop,
      symptoms: suppressPrediction ? [] : toStringArray(parsed.symptoms),
      treatment: suppressPrediction
        ? { organic: [], chemical: [] }
        : {
            organic: toStringArray(parsed.treatment?.organic),
            chemical: toStringArray(parsed.treatment?.chemical),
          },
      prevention: suppressPrediction ? [] : toStringArray(parsed.prevention),
      references: suppressPrediction ? [] : references,
      referenceNote: suppressPrediction ? undefined : referenceNote,
      modelType: 'gemini-vision-zero-shot',
      isTrainedClassifier: false,
      imageUrl,
    });
  } catch (error: any) {
    const statusCode =
      typeof error?.status === 'number'
        ? error.status
        : /\[503\b|503 Service Unavailable/i.test(error?.message || '')
          ? 503
          : /\[429\b|429 Too Many Requests/i.test(error?.message || '')
            ? 429
            : null;

    console.error('Disease detection error:', statusCode ? `HTTP ${statusCode}` : 'AI request failed');

    if (statusCode === 503) {
      return res.status(503).json({
        error: 'AI disease detection service is temporarily busy due to high demand. Please try again shortly.',
      });
    }

    if (statusCode === 429) {
      return res.status(429).json({
        error: 'AI service rate limit reached. Please wait a moment and try again.',
      });
    }

    return res.status(502).json({
      error: 'Failed to analyze crop image with AI service. Please try again shortly.',
    });
  }
};

// ────────────────────────────────────────────────────────────────
// Degree-Day Pest Risk Prediction Endpoint (R2 Requirement 1)
// ────────────────────────────────────────────────────────────────
export const getPestRisk = async (req: Request, res: Response) => {
  try {
    const { crop, growthStage, temperatures, dataWindowType, lat, lon, sowingDate, farmId } = req.body || {};

    if (temperatures !== undefined && !Array.isArray(temperatures)) {
      return res.status(400).json({ error: 'temperatures must be an array of { temp_max, temp_min } objects' });
    }

    const parsedLat = typeof lat === 'number' ? lat : typeof lat === 'string' ? parseFloat(lat) : null;
    const parsedLon = typeof lon === 'number' ? lon : typeof lon === 'string' ? parseFloat(lon) : null;
    const hasCoords =
      parsedLat !== null && Number.isFinite(parsedLat) && parsedLon !== null && Number.isFinite(parsedLon);

    const historicalGdd =
      hasCoords && typeof sowingDate === 'string' && sowingDate.trim()
        ? await fetchHistoricalGdd({
            lat: parsedLat,
            lon: parsedLon,
            sowingDate: sowingDate.trim(),
            cropName: typeof crop === 'string' ? crop : undefined,
          })
        : null;

    const useHistorical = Boolean(historicalGdd?.available && historicalGdd.dailyTemperatures.length > 0);
    const assessments = assessPestRisks({
      cropName: typeof crop === 'string' ? crop : undefined,
      growthStage: typeof growthStage === 'string' ? growthStage : undefined,
      temperatures: useHistorical ? historicalGdd!.dailyTemperatures : temperatures,
      dataWindowType: useHistorical
        ? 'historical_series'
        : dataWindowType === 'historical_series'
          ? 'historical_series'
          : 'forecast_5day',
    });

    // Optionally persist daily GDD snapshots in Firestore when authenticated
    let persistedHistoryRecords = 0;
    const authHeader = req.headers.authorization;
    if (useHistorical && authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = await auth.verifyIdToken(authHeader.slice('Bearer '.length).trim());
        if (decoded?.uid) {
          persistedHistoryRecords = await persistPestHistorySnapshots({
            farmerId: decoded.uid,
            farmId: typeof farmId === 'string' && farmId.trim() ? farmId.trim() : 'default',
            cropName: typeof crop === 'string' ? crop : 'Rice',
            seriesByPest: historicalGdd!.seriesByPest,
          });
        }
      } catch {
        // Non-blocking: pest risk assessment still succeeds even if token is invalid or Firestore fails
      }
    }

    return res.json({
      assessments,
      historicalGdd: historicalGdd
        ? {
            available: historicalGdd.available,
            source: historicalGdd.source,
            startDate: historicalGdd.startDate,
            endDate: historicalGdd.endDate,
            daysCount: historicalGdd.dailyTemperatures.length,
            seriesByPest: historicalGdd.seriesByPest,
            reason: historicalGdd.reason,
          }
        : null,
      persistedHistoryRecords,
      evaluatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Pest risk error:', error?.message || 'Unknown error');
    return res.status(500).json({ error: 'Failed to compute pest risk assessment' });
  }
};


type SupportedLangCode = 'en' | 'te' | 'hi' | 'ta';

const LANGUAGE_LABELS: Record<SupportedLangCode, string> = {
  en: 'English',
  te: 'Telugu',
  hi: 'Hindi',
  ta: 'Tamil',
};

const ROMANIZED_TE_STRONG = new Set([
  'pantaku', 'cheyali', 'cheyyali', 'cheppandi', 'aakulu', 'pasupu', 'eppudu', 'enduku', 'unnayi', 'kavali', 'thaggindi', 'panta', 'nela', 'purugu', 'vari', 'naa', 'emi',
]);
const ROMANIZED_TE_COMMON = new Set([
  'em', 'ela', 'undi', 'nenu', 'maa', 'neeru', 'aaku', 'roga', 'ekkuva', 'takkuva', 'mandi', 'roju', 'ante', 'kuda', 'oka',
]);

const ROMANIZED_HI_STRONG = new Set([
  'fasal', 'samasya', 'mein', 'kya', 'kaise', 'kyon', 'patte', 'peele', 'paani', 'mitti', 'khaad', 'batao', 'bataiye', 'chahiye', 'meri', 'mera', 'kheti', 'keeda',
]);
const ROMANIZED_HI_COMMON = new Set([
  'hai', 'hain', 'karu', 'karun', 'karna', 'kuch', 'nahi', 'raha', 'rahi', 'hoga', 'beej', 'rog', 'patti', 'peela', 'mere', 'hum', 'kab',
]);

const ROMANIZED_TA_STRONG = new Set([
  'payir', 'payiril', 'ilaigal', 'manjal', 'thanni', 'eppadi', 'eppo', 'seiyanum', 'seivathu', 'pannanum', 'sollunga', 'irukku', 'irukirathu', 'poochi', 'ennaku', 'enathu',
]);
const ROMANIZED_TA_COMMON = new Set([
  'en', 'enna', 'nel', 'ilai', 'mann', 'uram', 'noai', 'venum', 'aaguthu', 'kooda', 'enna', 'yen', 'romba', 'konjam', 'inga',
]);

const detectLanguageFromText = (text: string, fallback?: string): SupportedLangCode => {
  // 1. Native Unicode script detection (highest confidence)
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te'; // Telugu script
  if (/[\u0900-\u097F]/.test(text)) return 'hi'; // Devanagari (Hindi)
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta'; // Tamil script

  // 2. Romanized Telugu / Hindi / Tamil detection for Latin-script messages
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length > 0) {
    const scoreLang = (strong: Set<string>, common: Set<string>) => {
      let score = 0;
      let strongHits = 0;
      for (const tok of tokens) {
        if (strong.has(tok)) {
          score += 2;
          strongHits += 1;
        } else if (common.has(tok)) {
          score += 1;
        }
      }
      return { score, strongHits };
    };

    const te = scoreLang(ROMANIZED_TE_STRONG, ROMANIZED_TE_COMMON);
    const hi = scoreLang(ROMANIZED_HI_STRONG, ROMANIZED_HI_COMMON);
    const ta = scoreLang(ROMANIZED_TA_STRONG, ROMANIZED_TA_COMMON);

    const candidates: Array<{ code: SupportedLangCode; score: number; strongHits: number }> = [
      { code: 'te' as SupportedLangCode, ...te },
      { code: 'hi' as SupportedLangCode, ...hi },
      { code: 'ta' as SupportedLangCode, ...ta },
    ].sort((a, b) => b.score - a.score);

    const top = candidates[0];
    if (top.score >= 3 || (top.strongHits >= 1 && top.score >= 2)) {
      return top.code;
    }
    return 'en';
  }

  if (fallback === 'te' || fallback === 'hi' || fallback === 'ta' || fallback === 'en') {
    return fallback;
  }
  return 'en';
};

const ADVISORY_ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

// ────────────────────────────────────────────────────────────────
// AI Chat / Expert Advisor Endpoint (Multilingual + Attachments)
// ────────────────────────────────────────────────────────────────
export const getAiAdvisory = async (req: Request, res: Response) => {
  try {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const file = req.file;

    if (!rawQuery && !file) {
      return res.status(400).json({ error: 'Please enter a message or attach an image/document.' });
    }

    if (file) {
      if (!ADVISORY_ALLOWED_MIME_TYPES.has(file.mimetype)) {
        return res.status(400).json({
          error: 'Unsupported file type. Allowed formats: JPG, PNG, WebP, PDF, TXT, and CSV.',
        });
      }
      if (!file.buffer || file.buffer.length === 0) {
        return res.status(400).json({ error: 'Uploaded file is empty.' });
      }
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: 'Expert Advisor AI is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
    }

    let parsedContext: any = undefined;
    if (req.body?.context) {
      if (typeof req.body.context === 'string') {
        try {
          parsedContext = JSON.parse(req.body.context);
        } catch {
          parsedContext = undefined;
        }
      } else if (typeof req.body.context === 'object') {
        parsedContext = req.body.context;
      }
    }

    let parsedHistory: Array<{ role: string; text: string }> = [];
    if (req.body?.history) {
      try {
        const rawHist = typeof req.body.history === 'string' ? JSON.parse(req.body.history) : req.body.history;
        if (Array.isArray(rawHist)) {
          parsedHistory = rawHist
            .filter((m) => m && typeof m.text === 'string' && m.text.trim())
            .slice(-10)
            .map((m) => ({
              role: m.role === 'assistant' ? 'Advisor' : 'Farmer',
              text: m.text.trim(),
            }));
        }
      } catch {
        parsedHistory = [];
      }
    }

    const detectedLangCode = detectLanguageFromText(rawQuery, req.body?.language);
    const targetLanguage = LANGUAGE_LABELS[detectedLangCode];

    const historyBlock =
      parsedHistory.length > 0
        ? `RECENT CONVERSATION HISTORY (for context only; always follow the language of the farmer's LATEST message):\n${parsedHistory
            .map((m) => `${m.role}: ${m.text}`)
            .join('\n')}\n`
        : '';

    const contextBlock = parsedContext
      ? `FARM CONTEXT (use only if relevant): ${JSON.stringify(parsedContext)}\n`
      : '';

    let attachmentGuidance = '';
    const parts: Array<string | { inlineData: { data: string; mimeType: string } }> = [];

    if (file) {
      if (file.mimetype.startsWith('image/')) {
        attachmentGuidance = `ATTACHMENT PROVIDED: Crop/plant image (${file.originalname}).
IMAGE ANALYSIS RULES:
- Describe only what is actually visible in the uploaded image (leaf/stem/fruit condition, spots, discoloration, pests, or nutrient signs).
- Do NOT invent findings or claim a disease is confirmed from an image alone; present possibilities as AI-assisted observations.
- If the image is blurry, too dark, or does not clearly show a plant/crop, clearly state that the image is unclear and ask for a clearer close-up photo.
- Provide possible causes, safe practical next steps, and prevention tips.`;
        parts.push({
          inlineData: {
            data: file.buffer.toString('base64'),
            mimeType: file.mimetype,
          },
        });
      } else if (file.mimetype === 'application/pdf') {
        attachmentGuidance = `ATTACHMENT PROVIDED: PDF agricultural/soil report (${file.originalname}).
DOCUMENT ANALYSIS RULES:
- Extract and analyze the actual contents of the PDF.
- For soil reports, list the reported parameters (e.g., N, P, K, pH, EC, organic carbon, micronutrients) that are actually present, and explain their agricultural significance.
- Do NOT fabricate or guess any missing parameter values.
- Provide crop-specific suggestions only if enough information is available; otherwise ask for missing crop/field details.`;
        parts.push({
          inlineData: {
            data: file.buffer.toString('base64'),
            mimeType: 'application/pdf',
          },
        });
      } else {
        const textContent = file.buffer.toString('utf-8').slice(0, 20000);
        attachmentGuidance = `ATTACHMENT PROVIDED: Text/CSV document (${file.originalname}).
DOCUMENT CONTENT:
"""
${textContent}
"""
DOCUMENT ANALYSIS RULES:
- Extract and analyze the actual parameters present in this document without fabricating missing values.
- Explain the agricultural meaning clearly and provide practical next steps.`;
      }
    }

    const userMessage = rawQuery || (file ? `Please analyze this attached ${file.mimetype.startsWith('image/') ? 'image' : 'document'}.` : '');

    const prompt = `You are Kisan Mitra, an AI-assisted agricultural support advisor for Indian farmers.

CRITICAL LANGUAGE RULE:
- The farmer's latest message is in **${targetLanguage}** (${detectedLangCode}) — it may be written in native script or Romanized (Latin) letters.
- You MUST respond naturally and completely in **${targetLanguage}** (using native ${targetLanguage} script for Telugu, Hindi, or Tamil, and English for English).
- Keep agricultural technical terms (such as NPK, pH, EC, drip irrigation) only where helpful, and explain them clearly in **${targetLanguage}**.
- Do NOT switch to English if the farmer wrote in Telugu, Hindi, or Tamil (including Romanized Telugu/Hindi/Tamil). If the farmer switched to English in this latest message, respond completely in English.

CONVERSATION & SAFETY RULES:
- Maintain context from the conversation history so follow-up questions make sense.
- Give clear, structured, practical advice and explain the reason behind each recommendation.
- Ask concise follow-up questions when key details are missing (such as crop name, growth stage, soil condition, or location).
- Never present uncertain AI observations as a confirmed diagnosis; clearly frame observations as AI-assisted guidance and recommend consulting a local agricultural expert for confirmation when needed.

${historyBlock}${contextBlock}${attachmentGuidance}

FARMER'S LATEST MESSAGE:
"${userMessage}"`;

    const model = getGeminiModel();
    const result = await model.generateContent([prompt, ...parts]);
    const responseText = result.response.text();

    return res.json({
      response: responseText,
      detectedLanguage: detectedLangCode,
      isAiSuggestion: true,
      attachmentAnalyzed: Boolean(file),
    });
  } catch (error: any) {
    console.error('AI advisory error:', error?.message || 'Unknown error');
    return res.status(502).json({
      error: 'Failed to generate Expert Advisor response. Please try again shortly.',
    });
  }
};
