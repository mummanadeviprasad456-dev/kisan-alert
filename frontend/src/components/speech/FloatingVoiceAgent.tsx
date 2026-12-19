import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Mic, MicOff, Send, Volume2, X, Sparkles, Loader2, AlertTriangle } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useLanguage, type Language } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || '/api';

interface VoiceSourceCitation {
  title: string;
  url: string;
  retrievedAt: string;
  category: string;
  isDemo?: boolean;
}

interface VoiceMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language?: Language;
  audioBase64?: string | null;
  actionLabel?: string;
  sources?: VoiceSourceCitation[];
  totalMs?: number;
}

interface VoiceAction {
  type: 'navigate' | 'set_language' | 'set_crop' | 'locate_farm' | 'none';
  target?: string;
  language?: Language;
  crop?: string;
}

const SECTION_ROUTES: Record<string, string> = {
  overview: '/dashboard',
  crop: '/dashboard/crop',
  disease: '/dashboard/disease',
  irrigation: '/dashboard/irrigation',
  market: '/dashboard/market',
  scenario: '/dashboard/scenario',
  advisory: '/dashboard/advisory',
  alerts: '/dashboard/alerts',
};

const FloatingVoiceAgent: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { language, setLanguage, t } = useLanguage();
  const { user } = useAuth();

  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<VoiceMessage[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const voiceTriggerRef = useRef<HTMLButtonElement>(null);
  const voiceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    voiceInputRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        voiceTriggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const currentSection = location.pathname.split('/').pop() || 'overview';

  useEffect(() => {
    let active = true;
    axios
      .get(`${API_URL}/ai/sarvam/status`)
      .then((res) => {
        if (active) setConfigured(Boolean(res.data?.configured));
      })
      .catch(() => {
        if (active) setConfigured(null);
      });
    return () => {
      active = false;
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current = null;
      }
    };
  }, []);

  const stopAllSpeech = () => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  };

  const playBase64Audio = (base64: string, msgId?: string) => {
    try {
      stopAllSpeech();
      const audio = new Audio(`data:audio/wav;base64,${base64}`);
      audioElRef.current = audio;
      if (msgId) setSpeakingId(msgId);
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => setSpeakingId(null);
      void audio.play().catch(() => {
        setSpeakingId(null);
      });
    } catch {
      setSpeakingId(null);
    }
  };

  const toggleSpeakMessage = (msg: VoiceMessage) => {
    if (speakingId === msg.id) {
      stopAllSpeech();
      return;
    }
    if (msg.audioBase64) {
      playBase64Audio(msg.audioBase64, msg.id);
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      stopAllSpeech();
      const utter = new SpeechSynthesisUtterance(msg.text);
      const bcpMap: Record<Language, string> = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };
      utter.lang = bcpMap[msg.language || language] || 'en-IN';
      utter.onend = () => setSpeakingId(null);
      utter.onerror = () => setSpeakingId(null);
      setSpeakingId(msg.id);
      window.speechSynthesis.speak(utter);
    }
  };

  const executeVoiceAction = (action?: VoiceAction): string | undefined => {
    if (!action || action.type === 'none') return undefined;

    if (action.type === 'navigate' && action.target && SECTION_ROUTES[action.target]) {
      navigate(SECTION_ROUTES[action.target]);
      return `Opened ${action.target}`;
    }

    if (action.type === 'set_language' && action.language) {
      setLanguage(action.language);
      return `Switched language to ${action.language.toUpperCase()}`;
    }

    if (action.type === 'set_crop' && action.crop) {
      window.dispatchEvent(new CustomEvent('kisan:voice-action', { detail: action }));
      return `Selected crop: ${action.crop}`;
    }

    if (action.type === 'locate_farm') {
      window.dispatchEvent(new CustomEvent('kisan:voice-action', { detail: action }));
      return 'Detecting farm location';
    }

    return undefined;
  };

  const submitVoiceTurn = async (payload: { audioBlob?: Blob; text?: string }) => {
    if (loading) return;
    if (!user) {
      const msg = t('demo_mode_banner');
      setError(msg);
      toast.error(msg);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let res;
      if (payload.audioBlob) {
        const formData = new FormData();
        formData.append('audio', payload.audioBlob, 'voice-command.webm');
        formData.append('language', language);
        formData.append('currentSection', currentSection);
        res = await axios.post(`${API_URL}/ai/sarvam/voice-turn`, formData);
      } else {
        res = await axios.post(`${API_URL}/ai/sarvam/voice-turn`, {
          text: payload.text,
          language,
          currentSection,
        });
      }

      const { transcript, reply, language: replyLang, action, audioBase64, sources, timingsMs } = res.data;
      const actionLabel = executeVoiceAction(action);
      const assistantMsgId = `a-${Date.now() + 1}`;

      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', text: transcript || payload.text || 'Voice command' },
        {
          id: assistantMsgId,
          role: 'assistant',
          text: reply,
          language: replyLang || language,
          audioBase64: audioBase64 || null,
          actionLabel,
          sources: Array.isArray(sources) ? sources : undefined,
          totalMs: typeof timingsMs?.totalMs === 'number' ? timingsMs.totalMs : undefined,
        },
      ]);

      if (actionLabel) {
        toast.success(actionLabel);
      }
      if (audioBase64) {
        playBase64Audio(audioBase64, assistantMsgId);
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        'Could not reach Sarvam AI voice service. Please check SARVAM_API_KEY in backend/.env.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const toggleRecording = async () => {
    if (loading) return;
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser. Type your command below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0) {
          void submitVoiceTurn({ audioBlob: blob });
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied. Please allow mic access or type your command.');
    }
  };

  const handleSendText = () => {
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setInput('');
    void submitVoiceTurn({ text: trimmed });
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('voice_assistant_title')}
          className="w-[calc(100vw-24px)] sm:w-96 liquid-glass-elevated rounded-[28px] p-4 space-y-3 ios-page-enter"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-black/[0.06]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#245C45] to-[#1D4B38] text-white flex items-center justify-center shadow-xs">
                <Sparkles size={16} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#1A201C] leading-tight">
                  {t('voice_assistant_title')}
                </h4>
                <p className="text-[10px] text-[#5C665E]">
                  {t('voice_powered_by')} • {configured === false ? t('voice_api_key_needed') : t('voice_ready')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                voiceTriggerRef.current?.focus();
              }}
              aria-label={t('close_voice_assistant')}
              className="ios-pressable p-1.5 rounded-full hover:bg-black/[0.05] text-[#5C665E] hover:text-[#1A201C]"
            >
              <X size={16} />
            </button>
          </div>

          {configured === false && (
            <div className="rounded-2xl border border-amber-300/60 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>
                Add <code>SARVAM_API_KEY</code> to <code>backend/.env</code> and restart the backend to enable Sarvam voice.
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-red-300/60 bg-red-500/10 px-3 py-2 text-[11px] text-red-800">
              {error}
            </div>
          )}

          <div aria-live="polite" className="max-h-56 overflow-y-auto space-y-2 pr-1">
            {messages.length === 0 ? (
              <div className="liquid-glass-subtle rounded-2xl p-3 text-xs text-[#5C665E] space-y-1">
                <p className="font-semibold text-[#1A201C]">{t('voice_try_saying')}</p>
                <p>{t('voice_ex_1')}</p>
                <p>{t('voice_ex_2')}</p>
                <p>{t('voice_ex_3')}</p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#245C45] text-white'
                        : 'bg-white/80 border border-white/90 text-[#1A201C]'
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.actionLabel && (
                    <span className="mt-1 text-[10px] font-semibold text-[#245C45] px-2">
                      ✓ {m.actionLabel}
                    </span>
                  )}
                  {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                    <div className="mt-1.5 max-w-[85%] space-y-1 px-1">
                      {m.sources.map((src, idx) => (
                        <div key={idx} className="text-[10px] text-[#5C665E] flex items-center gap-1.5 flex-wrap">
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#245C45] font-medium hover:underline truncate max-w-[200px]"
                          >
                            {src.title}
                          </a>
                          {src.isDemo && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 font-semibold text-[9px]">
                              DEMO
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {m.role === 'assistant' && (
                    <div className="mt-1 flex items-center gap-2 px-1">
                      <button
                        type="button"
                        onClick={() => toggleSpeakMessage(m)}
                        aria-label={speakingId === m.id ? t('stop_speaking') : t('listen_reply')}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#245C45] hover:underline focus:outline-none"
                      >
                        <Volume2 size={11} />
                        {speakingId === m.id ? t('stop_speaking') : t('listen_reply')}
                      </button>
                      {typeof m.totalMs === 'number' && (
                        <span className="text-[9px] text-[#5C665E]/80 tabular-nums">
                          {(m.totalMs / 1000).toFixed(2)}s
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="flex items-center gap-2 liquid-glass-subtle rounded-full p-1.5">
            <button
              type="button"
              onClick={() => void toggleRecording()}
              disabled={loading}
              aria-label={recording ? t('stop_recording') : t('start_voice_command')}
              className={`ios-pressable p-2.5 rounded-full transition-all shrink-0 ${
                recording
                  ? 'bg-red-600 text-white animate-pulse shadow-sm'
                  : 'bg-[#245C45] text-white hover:bg-[#1D4B38]'
              } disabled:opacity-50`}
            >
              {recording ? <MicOff size={16} /> : <Mic size={16} />}
            </button>

            <input
              ref={voiceInputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSendText();
              }}
              placeholder={recording ? t('voice_listening_placeholder') : t('voice_ask_placeholder')}
              aria-label={t('voice_ask_placeholder')}
              className="flex-1 bg-transparent px-2 text-xs text-[#1A201C] placeholder-[#5C665E]/70 focus:outline-none min-w-0"
            />

            <button
              type="button"
              onClick={handleSendText}
              disabled={loading || !input.trim()}
              aria-label={t('send_command')}
              className="ios-pressable p-2 rounded-full bg-white/80 hover:bg-white text-[#245C45] border border-black/[0.06] disabled:opacity-40 shrink-0"
            >
              {loading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            </button>
          </div>
        </div>
      )}

      {/* Hovering Floating Pill Button */}
      <button
        ref={voiceTriggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={t('voice_assistant_title')}
        className="ios-pressable liquid-glass-elevated rounded-full px-4 py-3 flex items-center gap-2.5 shadow-lg border border-white/90 hover:scale-[1.03] transition-all"
      >
        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white ${
          recording ? 'bg-red-600 animate-pulse' : 'bg-gradient-to-br from-[#245C45] to-[#1D4B38]'
        }`}>
          {recording ? <Volume2 size={16} /> : <Mic size={16} />}
        </div>
        <span className="text-xs font-semibold text-[#1A201C] pr-1 hidden sm:inline">
          {t('voice_pill_label')}
        </span>
      </button>
    </div>
  );
};

export default FloatingVoiceAgent;
