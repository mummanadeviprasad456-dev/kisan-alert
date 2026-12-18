import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '../../context/LanguageContext';

interface VoiceAssistantProps {
  onTranscript: (text: string) => void;
  textToSpeak?: string;
  /** Language code ('en' | 'te' | 'hi' | 'ta') of textToSpeak, overriding UI language */
  speechLanguage?: string;
  /** If true, speak automatically whenever textToSpeak changes to a new non-empty value */
  autoSpeak?: boolean;
  /** Optional callback to surface TTS warnings/errors inline */
  onSpeechError?: (message: string | null) => void;
}

// BCP-47 codes for supported languages
const LANG_CODES: Record<string, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
};

const LANG_DISPLAY_NAMES: Record<string, string> = {
  en: 'English',
  te: 'Telugu',
  hi: 'Hindi',
  ta: 'Tamil',
};

/** Strip common markdown symbols while preserving Telugu, Hindi, Tamil, and English characters */
function stripMarkdown(text: string): string {
  return text
    .replace(/#{1,6}\s*/g, '')            // ## headings
    .replace(/\*\*(.*?)\*\*/gs, '$1')     // **bold**
    .replace(/__(.*?)__/gs, '$1')         // __bold__
    .replace(/\*(.*?)\*/gs, '$1')         // *italic*
    .replace(/_(.*?)_/gs, '$1')           // _italic_
    .replace(/~~(.*?)~~/gs, '$1')         // ~~strikethrough~~
    .replace(/`{1,3}(.*?)`{1,3}/gs, '$1') // `code`
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')   // [links](url)
    .replace(/^>\s+/gm, '')               // blockquotes
    .replace(/^[-*+]\s+/gm, '')           // list bullets
    .replace(/^\d+\.\s+/gm, '')           // numbered lists
    .replace(/^[-*_]{3,}$/gm, '')         // horizontal rules
    .replace(/\|/g, ' ')                  // table pipes
    .replace(/\n{2,}/g, '. ')             // collapse blank lines into pause
    .replace(/\n/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Find a matching voice for the requested BCP-47 language code.
 * Never falls back to English for non-English languages.
 */
function findMatchingVoice(bcp47: string): {
  voice: SpeechSynthesisVoice | null;
  voicesLoaded: boolean;
} {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, voicesLoaded: false };
  }

  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) {
    return { voice: null, voicesLoaded: false };
  }

  const target = bcp47.toLowerCase();
  const prefix = target.split('-')[0];

  // 1. Exact regional match (e.g., te-IN, hi-IN, ta-IN, en-IN)
  let voice = voices.find((v) => v.lang.toLowerCase() === target) || null;

  // 2. Same-language match (e.g., en-US / en-GB for en, te-* for te)
  if (!voice) {
    voice =
      voices.find((v) => {
        const vLang = v.lang.toLowerCase();
        return vLang === prefix || vLang.startsWith(`${prefix}-`);
      }) || null;
  }

  return { voice, voicesLoaded: true };
}

const VoiceAssistant: React.FC<VoiceAssistantProps> = ({
  onTranscript,
  textToSpeak,
  speechLanguage,
  autoSpeak = false,
  onSpeechError,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voicesReady, setVoicesReady] = useState(false);
  const [hasMatchingVoice, setHasMatchingVoice] = useState(false);
  const { language, t } = useLanguage();

  // Track the last text+lang we auto-spoke to avoid duplicate speech
  const lastAutoSpokenRef = useRef<string>('');
  const activeSpeechLang = speechLanguage && LANG_CODES[speechLanguage] ? speechLanguage : language;

  // ── Voice initialisation & runtime availability check ─────────────────────
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const refreshVoices = () => {
      const targetBcp47 = LANG_CODES[activeSpeechLang] || 'en-IN';
      const { voice, voicesLoaded } = findMatchingVoice(targetBcp47);
      if (voicesLoaded) {
        setVoicesReady(true);
        setHasMatchingVoice(Boolean(voice));
      }
    };

    refreshVoices();

    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, [activeSpeechLang]);

  // ── Core speak function ───────────────────────────────────────────────────
  const speak = useCallback(
    (text: string, langCode: string) => {
      if (!text?.trim()) return;

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        const msg = 'Text-to-speech is not supported in this browser.';
        onSpeechError?.(msg);
        toast.error(msg);
        return;
      }

      const clean = stripMarkdown(text);
      if (!clean) return;

      const resolvedLang = LANG_CODES[langCode] ? langCode : 'en';
      const bcp47 = LANG_CODES[resolvedLang];
      const langLabel = LANG_DISPLAY_NAMES[resolvedLang] || resolvedLang;

      // Cancel anything currently playing
      window.speechSynthesis.cancel();

      const startUtterance = () => {
        const { voice, voicesLoaded } = findMatchingVoice(bcp47);

        if (voicesLoaded && !voice) {
          const msg = `No ${langLabel} (${bcp47}) speech voice is available in this browser. Try Microsoft Edge or install the ${langLabel} speech language pack in Windows Settings.`;
          setIsSpeaking(false);
          onSpeechError?.(msg);
          toast.error(msg);
          return;
        }

        onSpeechError?.(null);
        const utterance = new SpeechSynthesisUtterance(clean);
        utterance.lang = voice ? voice.lang : bcp47;
        if (voice) utterance.voice = voice;
        utterance.rate = 0.95;
        utterance.pitch = 1;
        utterance.volume = 1;

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = (e) => {
          if (e.error !== 'interrupted' && e.error !== 'canceled') {
            console.warn('[VoiceAssistant] TTS error:', e.error);
            const msg = `Unable to play ${langLabel} speech (${e.error}).`;
            onSpeechError?.(msg);
            toast.error(msg);
          }
          setIsSpeaking(false);
        };

        try {
          window.speechSynthesis.speak(utterance);
        } catch (err) {
          console.warn('[VoiceAssistant] speechSynthesis.speak() threw:', err);
          setIsSpeaking(false);
        }
      };

      // If voices haven't loaded yet, wait briefly for voiceschanged before checking
      if (window.speechSynthesis.getVoices().length === 0) {
        let settled = false;
        const onLoaded = () => {
          if (settled) return;
          settled = true;
          window.speechSynthesis.removeEventListener?.('voiceschanged', onLoaded);
          startUtterance();
        };
        window.speechSynthesis.addEventListener?.('voiceschanged', onLoaded);
        setTimeout(() => {
          if (!settled) {
            settled = true;
            window.speechSynthesis.removeEventListener?.('voiceschanged', onLoaded);
            startUtterance();
          }
        }, 400);
        return;
      }

      startUtterance();
    },
    [onSpeechError]
  );

  // ── Auto-speak when a new AI response arrives ─────────────────────────────
  useEffect(() => {
    if (!autoSpeak) return;
    if (!textToSpeak?.trim()) return;

    const key = `${activeSpeechLang}:${textToSpeak}`;
    if (key === lastAutoSpokenRef.current) return;

    lastAutoSpokenRef.current = key;
    const timer = setTimeout(() => speak(textToSpeak, activeSpeechLang), 200);
    return () => clearTimeout(timer);
  }, [textToSpeak, activeSpeechLang, autoSpeak, speak]);

  // ── Speaker button handler ────────────────────────────────────────────────
  const handleSpeakButton = useCallback(() => {
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    if (textToSpeak) {
      lastAutoSpokenRef.current = `${activeSpeechLang}:${textToSpeak}`;
      speak(textToSpeak, activeSpeechLang);
    }
  }, [isSpeaking, textToSpeak, activeSpeechLang, speak]);

  // ── STT ──────────────────────────────────────────────────────────────────
  const startListening = useCallback(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser.');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }

    const recognition = new SpeechRecognition();
    recognition.lang = LANG_CODES[activeSpeechLang] ?? 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      onTranscript(transcript);
      setIsListening(false);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognition.start();
  }, [activeSpeechLang, onTranscript, isSpeaking]);

  // ── Cleanup on unmount ────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return (
    <div className="flex items-center gap-2">
      {/* Microphone / STT button */}
      <button
        type="button"
        onClick={startListening}
        className={`p-2.5 rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-[#245C45]/30 ${
          isListening
            ? 'bg-red-50 border-red-200 text-red-700'
            : 'bg-[#F7F8F6] border-[#E5E9E5] text-[#245C45] hover:bg-[#EDF3F0]'
        }`}
        title={t('voice_input')}
        aria-label={isListening ? 'Stop listening' : 'Start listening'}
      >
        {isListening ? <MicOff size={18} /> : <Mic size={18} />}
      </button>

      {/* Speaker / TTS button — always show when textToSpeak is provided */}
      {textToSpeak && (
        <button
          type="button"
          onClick={handleSpeakButton}
          className={`p-2.5 rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-[#245C45]/30 ${
            isSpeaking
              ? 'bg-amber-50 border-amber-200 text-amber-700'
              : voicesReady && hasMatchingVoice
              ? 'bg-[#F7F8F6] border-[#E5E9E5] text-[#245C45] hover:bg-[#EDF3F0]'
              : 'bg-[#F7F8F6] border-[#E5E9E5] text-[#788078] hover:text-[#252B27]'
          }`}
          title={
            isSpeaking
              ? 'Stop speaking'
              : voicesReady && !hasMatchingVoice
              ? `${LANG_DISPLAY_NAMES[activeSpeechLang] || activeSpeechLang} voice unavailable in this browser`
              : `${t('speak_answer')} (${LANG_DISPLAY_NAMES[activeSpeechLang] || 'Auto'})`
          }
          aria-label={isSpeaking ? 'Stop speaking' : 'Speak answer'}
        >
          {isSpeaking ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      )}
    </div>
  );
};

export default VoiceAssistant;
