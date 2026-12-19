export interface GovernmentSchemeInfo {
  id: string;
  name: string;
  authority: string;
  scope: 'central' | 'andhra_pradesh';
  eligibilitySummary: string;
  benefits: string;
  applicationInfo: string;
  officialUrl: string;
  urlVerified: boolean;
  reachabilityNote?: string;
  eligibilityStatus: 'general_information_only';
  eligibilityNote: string;
}

const OFFICIAL_SCHEMES: GovernmentSchemeInfo[] = [
  {
    id: 'pm_kisan',
    name: 'Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)',
    authority: 'Department of Agriculture & Farmers Welfare, Government of India',
    scope: 'central',
    eligibilitySummary:
      'Small and marginal landholding farmer families subject to state land-record verification and exclusion criteria.',
    benefits: 'Direct income support of ₹6,000 per year in three equal ₹2,000 installments.',
    applicationInfo: 'Register or check status online at pmkisan.gov.in, via CSC, or through local revenue/agriculture officers.',
    officialUrl: 'https://pmkisan.gov.in/',
    urlVerified: false,
    reachabilityNote: 'Official domain; automated server HTTP check did not complete (verify directly in browser).',
    eligibilityStatus: 'general_information_only',
    eligibilityNote:
      'General scheme information only — personal eligibility requires official land-record and e-KYC verification.',
  },
  {
    id: 'pmfby',
    name: 'Pradhan Mantri Fasal Bima Yojana (PMFBY)',
    authority: 'Ministry of Agriculture & Farmers Welfare, Government of India',
    scope: 'central',
    eligibilitySummary:
      'Farmers (loanee and non-loanee) cultivating notified crops in notified areas during Kharif or Rabi seasons.',
    benefits:
      'Crop insurance coverage against non-preventable natural risks from pre-sowing to post-harvest losses.',
    applicationInfo: 'Enroll via pmfby.gov.in, participating banks, or CSC before the seasonal cut-off date.',
    officialUrl: 'https://pmfby.gov.in/',
    urlVerified: true,
    eligibilityStatus: 'general_information_only',
    eligibilityNote:
      'General scheme information only — confirm notified crop, area, and cut-off dates on pmfby.gov.in.',
  },
  {
    id: 'soil_health_card',
    name: 'Soil Health Card Scheme',
    authority: 'Ministry of Agriculture & Farmers Welfare, Government of India',
    scope: 'central',
    eligibilitySummary: 'All farmers seeking soil nutrient testing and crop-wise fertilizer recommendations.',
    benefits: 'Provides soil nutrient status (N, P, K, pH, micronutrients) and dosage guidance.',
    applicationInfo: 'Contact your nearest Krishi Vigyan Kendra (KVK) or state agriculture lab via soilhealth.dac.gov.in.',
    officialUrl: 'https://soilhealth.dac.gov.in/',
    urlVerified: true,
    eligibilityStatus: 'general_information_only',
    eligibilityNote: 'General scheme information only — availability depends on local soil testing lab schedules.',
  },
  {
    id: 'agriwelfare_central',
    name: 'Ministry of Agriculture & Farmers Welfare Schemes Portal',
    authority: 'Ministry of Agriculture & Farmers Welfare, Government of India',
    scope: 'central',
    eligibilitySummary: 'Central agricultural subsidies, credit, mechanization, and irrigation support programs.',
    benefits: 'Official repository of central agriculture schemes, circulars, and farmer guidelines.',
    applicationInfo: 'Browse scheme guidelines and state nodal contacts at agriwelfare.gov.in.',
    officialUrl: 'https://agriwelfare.gov.in/',
    urlVerified: true,
    eligibilityStatus: 'general_information_only',
    eligibilityNote: 'General scheme information only — verify specific scheme rules on the official portal.',
  },
  {
    id: 'ap_agriculture',
    name: 'Andhra Pradesh Department of Agriculture Portal',
    authority: 'Department of Agriculture, Government of Andhra Pradesh',
    scope: 'andhra_pradesh',
    eligibilitySummary: 'Farmers cultivating in Andhra Pradesh seeking state-level input, seed, and RBK advisories.',
    benefits: 'State agricultural advisories, input support notices, and local Rythu Bharosa Kendra (RBK) services.',
    applicationInfo: 'Visit apris.ap.gov.in or contact your local Rythu Bharosa Kendra (RBK).',
    officialUrl: 'https://apris.ap.gov.in/',
    urlVerified: false,
    reachabilityNote: 'Official AP domain; automated server HTTP check failed (verify directly in browser or at local RBK).',
    eligibilityStatus: 'general_information_only',
    eligibilityNote:
      'General scheme information only — confirm Andhra Pradesh state scheme eligibility at your local RBK.',
  },
];

const VERIFIED_GOV_DOMAINS = [
  'pmkisan.gov.in',
  'pmfby.gov.in',
  'soilhealth.dac.gov.in',
  'agriwelfare.gov.in',
  'apris.ap.gov.in',
];

export const isVerifiedSchemeSourceUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && VERIFIED_GOV_DOMAINS.includes(parsed.hostname);
  } catch {
    return false;
  }
};

export const getRelevantSchemes = (params: {
  lat?: number | null;
  lon?: number | null;
  locationName?: string;
  activeCrop?: string | null;
  queryText?: string;
}): {
  schemes: GovernmentSchemeInfo[];
  disclaimer: string;
  retrievedAt: string;
} => {
  const retrievedAt = new Date().toISOString();
  const loc = (params.locationName || '').toLowerCase();
  const inAndhraPradesh =
    loc.includes('andhra') ||
    loc.includes('vijayawada') ||
    loc.includes('guntur') ||
    loc.includes('visakhapatnam') ||
    loc.includes('tirupati') ||
    loc.includes('kakinada') ||
    loc.includes('peddapuram') ||
    (typeof params.lat === 'number' &&
      typeof params.lon === 'number' &&
      params.lat >= 12.6 &&
      params.lat <= 19.2 &&
      params.lon >= 76.7 &&
      params.lon <= 84.8);

  const selected = OFFICIAL_SCHEMES.filter((s) => {
    if (!isVerifiedSchemeSourceUrl(s.officialUrl)) return false;
    if (s.scope === 'andhra_pradesh') return inAndhraPradesh || /andhra|ap|rbk/i.test(params.queryText || '');
    return true;
  });

  return {
    schemes: selected,
    disclaimer:
      'General scheme information from official government portals only. Personal eligibility is NOT confirmed without official land, identity, and bank verification.',
    retrievedAt,
  };
};
