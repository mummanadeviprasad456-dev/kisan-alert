import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface VoiceAssistantProps {
  onTranscript: (text: string) => void;
  textToSpeak?: string;
  /** If true, speak automatically whenever textToSpeak changes to a new non-empty value */
  autoSpeak?: boolean;
}

// BCP-47 codes for supported languages
const LANG_CODES: Record<string, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
};

/** Strip common markdown symbols so TTS reads cleanly */
function stripMarkdown(text: string): string {
  return text
    .replace(/#{1,6}\s*/g, '')           // ## headings
    .replace(/\*\*(.*?)\*\*/g, '$1')     // **bold**
    .replace(/\*(.*?)\*/g, '$1')         // *italic*
    .replace(/`{1,3}(.*?)`{1,3}/gs, '$1') // `code`
    .replace(/\[(.*?)\]\(.*?\)/g, '$1') // [links](url)
    .replace(/^[-*+]\s+/gm, '')         // list bullets
    .replace(/^\d+\.\s+/gm, '')         // numbered lists
    .replace(/\n{2,}/g, '. ')           // collapse blank lines into pause
    .replace(/\n/g, ' ')
    .trim();
}

/**
 * Reliably pick a voice for the requested BCP-47 lang.
 * Falls back to en-IN, then to any available voice.
 */
function pickVoice(bcp47: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  // Exact language match first
  let voice = voices.find((v) => v.lang === bcp47);
  // Prefix match (e.g. "te" matches "te-IN", "te-LK" …)
  if (!voice) voice = voices.find((v) => v.lang.startsWith(bcp47.split('-')[0]));
  // Fallback: en-IN
  if (!voice) voice = voices.find((v) => v.lang === 'en-IN');
  // Fallback: first English voice
  if (!voice) voice = voices.find((v) => v.lang.startsWith('en'));
  // Last resort: first available voice
  return voice ?? voices[0] ?? null;
}

const VoiceAssistant: React.FC<VoiceAssistantProps> = ({
  onTranscript,
  textToSpeak,
  autoSpeak = false,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voicesReady, setVoicesReady] = useState(false);
  const { language, t } = useLanguage();

  // Track the last text we auto-spoke to avoid duplicate speech
  const lastAutoSpokenRef = useRef<string>('');

  // ── Voice initialisation ──────────────────────────────────────────────────
  useEffect(() => {
    const handleVoicesChanged = () => {
      if (window.speechSynthesis.getVoices().length > 0) {
        setVoicesReady(true);
      }
    };

    // Chrome loads voices asynchronously; other browsers return them immediately
    if (window.speechSynthesis.getVoices().length > 0) {
      setVoicesReady(true);
    } else {
      window.speechSynthesis.onvoiceschanged = handleVoicesChanged;
    }

    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // ── Core speak function ───────────────────────────────────────────────────
  const speak = useCallback(
    (text: string) => {
      if (!text?.trim()) return;

      const clean = stripMarkdown(text);
      if (!clean) return;

      const bcp47 = LANG_CODES[language] ?? 'en-IN';

      // Cancel anything currently playing
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = bcp47;
      utterance.rate = 0.9;
      utterance.pitch = 1;
      utterance.volume = 1;

      // Assign a voice if available
      const voice = pickVoice(bcp47);
      if (voice) utterance.voice = voice;

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = (e) => {
        // 'interrupted' is expected when cancel() is called — not a real error
        if (e.error !== 'interrupted') {
          console.warn('[VoiceAssistant] TTS error:', e.error);
        }
        setIsSpeaking(false);
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        console.warn('[VoiceAssistant] speechSynthesis.speak() threw:', err);
        setIsSpeaking(false);
      }
    },
    [language]
  );

  // ── Auto-speak when a new AI response arrives ─────────────────────────────
  useEffect(() => {
    if (!autoSpeak) return;
    if (!textToSpeak?.trim()) return;
    // Only speak if this is genuinely a new response
    if (textToSpeak === lastAutoSpokenRef.current) return;

    lastAutoSpokenRef.current = textToSpeak;

    // Delay slightly to ensure browser has received a user-gesture context
    // and voices are potentially loaded. If voices aren't ready yet we still
    // attempt — the utterance will queue and play once voices load in most browsers.
    const timer = setTimeout(() => speak(textToSpeak), 200);
    return () => clearTimeout(timer);
  }, [textToSpeak, autoSpeak, speak]);

  // ── Speaker button handler ────────────────────────────────────────────────
  const handleSpeakButton = useCallback(() => {
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    if (textToSpeak) {
      // Reset lastAutoSpoken so the button always works even after auto-speak
      lastAutoSpokenRef.current = '';
      speak(textToSpeak);
    }
  }, [isSpeaking, textToSpeak, speak]);

  // ── STT ──────────────────────────────────────────────────────────────────
  const startListening = useCallback(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser.');
      return;
    }

    // Stop TTS if speaking so microphone can pick up cleanly
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }

    const recognition = new SpeechRecognition();
    recognition.lang = LANG_CODES[language] ?? 'en-IN';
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
  }, [language, onTranscript, isSpeaking]);

  // ── Cleanup on unmount ────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
    };
  }, []);

  return (
    <div className="flex items-center gap-2">
      {/* Microphone / STT button */}
      <button
        onClick={startListening}
        className={`p-3 rounded-xl transition-all duration-300 ${
          isListening
            ? 'bg-red-500/20 text-red-400 animate-pulse ring-2 ring-red-500/50'
            : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 hover:scale-105'
        }`}
        title={t('voice_input')}
        aria-label={isListening ? 'Stop listening' : 'Start listening'}
      >
        {isListening ? <MicOff size={20} /> : <Mic size={20} />}
      </button>

      {/* Speaker / TTS button — always show when textToSpeak is provided */}
      {textToSpeak && (
        <button
          onClick={handleSpeakButton}
          className={`p-3 rounded-xl transition-all duration-300 ${
            isSpeaking
              ? 'bg-amber-500/20 text-amber-400 animate-pulse ring-2 ring-amber-500/50'
              : voicesReady
              ? 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 hover:scale-105'
              : 'bg-white/5 text-gray-500 hover:bg-white/10'
          }`}
          title={isSpeaking ? 'Stop speaking' : t('speak_answer')}
          aria-label={isSpeaking ? 'Stop speaking' : 'Speak answer'}
        >
          {isSpeaking ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
      )}
    </div>
  );
};

export default VoiceAssistant;
