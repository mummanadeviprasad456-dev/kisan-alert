import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { buildFarmerVoiceContext, VoiceSourceCitation } from '../services/voiceContextService';

const SARVAM_BASE_URL = 'https://api.sarvam.ai';

type AppLang = 'en' | 'te' | 'hi';

const LANG_TO_BCP47: Record<AppLang, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
};

const BCP47_TO_LANG: Record<string, AppLang> = {
  'en-IN': 'en',
  'te-IN': 'te',
  'hi-IN': 'hi',
  en: 'en',
  te: 'te',
  hi: 'hi',
};

export interface VoiceAction {
  type: 'navigate' | 'set_language' | 'set_crop' | 'locate_farm' | 'none';
  target?: string;
  language?: AppLang;
  crop?: string;
}

const VALID_NAV_TARGETS = new Set([
  'overview',
  'crop',
  'disease',
  'irrigation',
  'market',
  'scenario',
  'advisory',
  'alerts',
]);

const VALID_CROPS = new Set([
  'Rice',
  'Cotton',
  'Groundnut',
  'Maize',
  'Wheat',
  'Tomato',
  'Soybean',
]);

function getSarvamApiKey(): string | null {
  const key = process.env.SARVAM_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

function normalizeAppLang(val?: string): AppLang {
  if (val === 'te' || val === 'hi' || val === 'en') return val;
  if (val && BCP47_TO_LANG[val]) return BCP47_TO_LANG[val];
  return 'en';
}

function sanitizeVoiceAction(raw: any): VoiceAction {
  if (!raw || typeof raw !== 'object') return { type: 'none' };
  const type = raw.type;
  if (type === 'navigate' && typeof raw.target === 'string' && VALID_NAV_TARGETS.has(raw.target)) {
    return { type: 'navigate', target: raw.target };
  }
  if (type === 'set_language' && (raw.language === 'en' || raw.language === 'te' || raw.language === 'hi')) {
    return { type: 'set_language', language: raw.language };
  }
  if (type === 'set_crop' && typeof raw.crop === 'string' && VALID_CROPS.has(raw.crop)) {
    return { type: 'set_crop', crop: raw.crop };
  }
  if (type === 'locate_farm') {
    return { type: 'locate_farm' };
  }
  return { type: 'none' };
}

export const getSarvamStatus = (_req: Request, res: Response) => {
  const configured = Boolean(getSarvamApiKey());
  res.json({
    configured,
    provider: 'Sarvam AI',
    models: {
      stt: 'saaras:v4',
      chat: 'sarvam-105b',
      tts: 'bulbul:v4-flash',
    },
  });
};

export function selectRelevantSources(queryText: string, sources: VoiceSourceCitation[]): VoiceSourceCitation[] {
  const q = queryText.toLowerCase();
  const matched: VoiceSourceCitation[] = [];
  if (/weather|rain|temp|forecast|humidity|wind|వాతావరణ|వర్ష|मौसम|बारिश/.test(q)) {
    matched.push(...sources.filter((s) => s.category === 'weather'));
  }
  if (/pest|borer|armyworm|disease|blast|పురుగు|తెగులు|कीट|रोग/.test(q)) {
    matched.push(...sources.filter((s) => s.category === 'pest'));
  }
  if (/mandi|price|market|rate|apmc|quintal|ధర|మార్కెట్|मंडी|भाव|दाम/.test(q)) {
    matched.push(...sources.filter((s) => s.category === 'market'));
  }
  if (/schemes?|soil health(\s+card)?|kisan|pmfby|pm-kisan|subsidy|insurance|పథక|భీమా|योजना|बीमा/.test(q)) {
    matched.push(...sources.filter((s) => s.category === 'scheme'));
  }
  if (matched.length > 0) return matched;
  return sources.slice(0, 3);
}

export const handleSarvamVoiceTurn = async (req: AuthenticatedRequest, res: Response) => {
  const turnStartMs = Date.now();
  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    return res.status(503).json({
      error: 'Sarvam AI is not configured on the server. Add SARVAM_API_KEY to backend/.env and restart the backend.',
      configured: false,
    });
  }

  try {
    const requestedLang = normalizeAppLang(
      typeof req.body?.language === 'string' ? req.body.language : 'en'
    );
    const currentSection =
      typeof req.body?.currentSection === 'string' ? req.body.currentSection : 'overview';

    let userText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    let detectedLang: AppLang = requestedLang;
    let sttMs = 0;

    // 1. Speech-to-Text via Sarvam Saaras if audio file is uploaded
    if (req.file && req.file.buffer?.length) {
      const sttStart = Date.now();
      const formData = new FormData();
      const mimeType = req.file.mimetype || 'audio/webm';
      const ext = mimeType.includes('wav')
        ? 'wav'
        : mimeType.includes('mp3') || mimeType.includes('mpeg')
          ? 'mp3'
          : mimeType.includes('ogg')
            ? 'ogg'
            : 'webm';
      const audioBlob = new Blob([req.file.buffer], { type: mimeType });
      formData.append('file', audioBlob, `voice-command.${ext}`);
      formData.append('model', 'saaras:v4');
      formData.append('mode', 'transcribe');
      formData.append('language_code', 'unknown');

      const sttRes = await fetch(`${SARVAM_BASE_URL}/speech-to-text`, {
        method: 'POST',
        headers: {
          'api-subscription-key': apiKey,
        },
        body: formData,
      });
      sttMs = Date.now() - sttStart;

      if (!sttRes.ok) {
        const errBody = await sttRes.text().catch(() => '');
        console.error('Sarvam STT error:', sttRes.status, errBody.slice(0, 200));
        return res.status(sttRes.status === 401 || sttRes.status === 403 ? 502 : sttRes.status).json({
          error: 'Sarvam Speech-to-Text failed. Please check SARVAM_API_KEY and try speaking again.',
        });
      }

      const sttJson: any = await sttRes.json();
      userText = (sttJson?.transcript || '').trim();
      if (sttJson?.language_code) {
        detectedLang = normalizeAppLang(sttJson.language_code);
      }
    }

    if (!userText) {
      return res.status(400).json({
        error: 'No speech or text command was detected. Please speak clearly or type a message.',
      });
    }

    // 2. Retrieve authenticated farmer context (never trust client-supplied UID or role)
    const contextStart = Date.now();
    const farmerContext = await buildFarmerVoiceContext(req.user!.uid, userText);
    const contextMs = Date.now() - contextStart;
    const responseSources = selectRelevantSources(userText, farmerContext.sources);

    // 3. Conversational reasoning + UI action extraction via Sarvam Chat
    const contextSummaryForPrompt = JSON.stringify({
      crop: farmerContext.activeCrop || 'Unavailable',
      stage: farmerContext.growthStage?.stageName || 'Unavailable',
      daysAfterSowing: farmerContext.growthStage?.daysAfterSowing ?? null,
      irrigationPriority: farmerContext.growthStage?.irrigationPriority || null,
      location: farmerContext.location?.name || (farmerContext.location ? `${farmerContext.location.lat.toFixed(2)},${farmerContext.location.lon.toFixed(2)}` : 'Unavailable'),
      weather: farmerContext.weather.available
        ? { temp: farmerContext.weather.temp, humidity: farmerContext.weather.humidity, wind: farmerContext.weather.windSpeed, forecast: farmerContext.weather.forecastSummary }
        : { available: false, reason: farmerContext.weather.reason },
      unreadAlerts: farmerContext.unreadAlerts.slice(0, 3).map((a) => `${a.title}: ${a.recommendedAction || a.severity}`),
      pestRisks: farmerContext.pestRisks.filter((p) => p.isHostCropMatch).map((p) => `${p.pestName} (${p.riskLevel})`),
      mandi: farmerContext.mandi.available
        ? { dataLabel: farmerContext.mandi.dataLabel, market: farmerContext.mandi.marketName, pricePerQuintal: farmerContext.mandi.pricePerQuintal, unit: farmerContext.mandi.priceUnit }
        : { available: false, dataLabel: farmerContext.mandi.dataLabel, reason: farmerContext.mandi.reason },
      schemes: farmerContext.schemes.map((s) => `${s.name} (${s.officialUrl}) - ${s.benefits}`),
      missingFields: farmerContext.missingFields,
    });

    const systemPrompt = `You are Kisan Mitra in Kisan Alert. Reply in 1-2 short sentences using ONLY this context:
${contextSummaryForPrompt}
Section: ${currentSection}, UI lang: ${requestedLang}

Rules:
- If weather/mandi/field is Unavailable, say it is unavailable and what is missing (e.g. set farm location).
- If mandi.dataLabel is "DEMO DATA", explicitly include the words "DEMO DATA" (not live).
- For schemes, state it is general info only (eligibility not confirmed).
- Output ONLY raw JSON (no markdown): {"reply":"...","language":"en"|"te"|"hi","action":{"type":"navigate"|"set_language"|"set_crop"|"locate_farm"|"none","target":"overview"|"crop"|"disease"|"irrigation"|"market"|"scenario"|"advisory"|"alerts","language":"en"|"te"|"hi","crop":"Rice"|"Cotton"|"Groundnut"|"Maize"|"Wheat"|"Tomato"|"Soybean"}}
- If asked to open alerts/notifications, action={"type":"navigate","target":"alerts"}. Same for crop/disease/irrigation/market/scenario/advisory/overview.`;

    const llmStart = Date.now();
    const chatRes = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'sarvam-105b',
        reasoning_effort: 'low',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userText },
        ],
        temperature: 0.2,
        max_tokens: 2048,
      }),
    });
    const llmMs = Date.now() - llmStart;

    if (!chatRes.ok) {
      const errBody = await chatRes.text().catch(() => '');
      console.error('Sarvam Chat error:', chatRes.status, errBody.slice(0, 200));
      return res.status(chatRes.status === 401 || chatRes.status === 403 ? 502 : chatRes.status).json({
        error: 'Sarvam AI chat request failed. Please verify your SARVAM_API_KEY and quota.',
      });
    }

    const chatJson: any = await chatRes.json();
    const rawContent: string = chatJson?.choices?.[0]?.message?.content || '';

    let replyText = rawContent.trim();
    let replyLang: AppLang = detectedLang;
    let action: VoiceAction = { type: 'none' };

    try {
      const cleaned = rawContent
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      const parsed = JSON.parse(cleaned);
      if (typeof parsed?.reply === 'string' && parsed.reply.trim()) {
        replyText = parsed.reply.trim();
      }
      if (parsed?.language) {
        replyLang = normalizeAppLang(parsed.language);
      }
      action = sanitizeVoiceAction(parsed?.action);
    } catch {
      // Fallback: treat raw text as spoken reply with no UI action
    }

    if (!replyText) {
      replyText =
        replyLang === 'te'
          ? `మీ ${farmerContext.activeCrop || 'పంట'} సమాచారం సిద్ధంగా ఉంది. దయచేసి మీ ప్రశ్నను మళ్లీ స్పష్టంగా అడగండి.`
          : replyLang === 'hi'
            ? `आपकी ${farmerContext.activeCrop || 'फसल'} की जानकारी तैयार है। कृपया अपना प्रश्न फिर से स्पष्ट रूप से पूछें।`
            : `Your ${farmerContext.activeCrop || 'farm'} context is loaded. Please repeat your question clearly.`;
    }

    // 4. Text-to-Speech via Sarvam Bulbul (best-effort; never fail turn if TTS is unavailable)
    let audioBase64: string | null = null;
    const ttsStart = Date.now();
    try {
      const ttsRes = await fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
        method: 'POST',
        headers: {
          'api-subscription-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: replyText.slice(0, 1200),
          language_code: LANG_TO_BCP47[replyLang] || 'en-IN',
          model: 'bulbul:v4-flash',
          speaker: 'shubh_enhi_ads',
          pace: 1.0,
          speech_sample_rate: 24000,
        }),
      });

      if (ttsRes.ok) {
        const ttsJson: any = await ttsRes.json();
        if (Array.isArray(ttsJson?.audios) && typeof ttsJson.audios[0] === 'string') {
          audioBase64 = ttsJson.audios[0];
        }
      }
    } catch (ttsErr: any) {
      console.warn('Sarvam TTS skipped:', ttsErr?.message || 'Unknown TTS error');
    }
    const ttsMs = Date.now() - ttsStart;
    const totalMs = Date.now() - turnStartMs;

    return res.json({
      transcript: userText,
      reply: replyText,
      language: replyLang,
      action,
      audioBase64,
      provider: 'Sarvam AI',
      sources: responseSources,
      isDemoMarketData: farmerContext.mandi.available ? !farmerContext.mandi.isLiveData : false,
      contextSummary: {
        activeCrop: farmerContext.activeCrop,
        growthStage: farmerContext.growthStage?.stageName || null,
        unreadAlertCount: farmerContext.unreadAlerts.length,
        weatherAvailable: farmerContext.weather.available,
        mandiDataLabel: farmerContext.mandi.dataLabel,
        missingFields: farmerContext.missingFields,
      },
      timingsMs: {
        sttMs,
        contextMs,
        llmMs,
        ttsMs,
        totalMs,
      },
    });
  } catch (error: any) {
    console.error('Sarvam voice turn error:', error?.message || 'Unknown error');
    return res.status(500).json({
      error: 'Failed to process Sarvam voice request. Please try again.',
    });
  }
};
