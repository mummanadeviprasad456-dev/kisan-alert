import React, { useRef, useState } from 'react';
import {
  Send, Paperclip, X, FileText, AlertTriangle, Trash2, Bot, User,
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import VoiceAssistant from '../speech/VoiceAssistant';
import { useAuth } from '../../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || '/api';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10MB

const LANG_LABELS: Record<string, string> = {
  auto: 'Auto-detect',
  en: 'English',
  te: 'తెలుగు (Telugu)',
  hi: 'हिन्दी (Hindi)',
  ta: 'தமிழ் (Tamil)',
};

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  detectedLanguage?: string;
  attachmentName?: string;
  attachmentPreviewUrl?: string;
  attachmentIsImage?: boolean;
  isAiSuggestion?: boolean;
}

interface ExpertAdvisorChatProps {
  title: string;
  farmContext?: Record<string, unknown>;
  onVoiceNavigationCheck?: (transcript: string) => boolean;
}

const ExpertAdvisorChat: React.FC<ExpertAdvisorChatProps> = ({
  title,
  farmContext,
  onVoiceNavigationCheck,
}) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [detectedLang, setDetectedLang] = useState<string>('auto');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearAttachment = () => {
    setSelectedFile(null);
    setFilePreviewUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      const msg = 'Unsupported file type. Please select a JPG, PNG, WebP image or a PDF, TXT, or CSV document.';
      setError(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size === 0) {
      const msg = 'The selected file is empty.';
      setError(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      const msg = 'File size exceeds the 10MB limit. Please choose a smaller file.';
      setError(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setError(null);
    setSelectedFile(file);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => setFilePreviewUrl(reader.result as string);
      reader.readAsDataURL(file);
    } else {
      setFilePreviewUrl('');
    }
  };

  const sendMessage = async (overrideText?: string) => {
    const textToSend = (overrideText ?? input).trim();
    if (!textToSend && !selectedFile) return;

    const currentFile = selectedFile;
    const currentPreview = filePreviewUrl;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: textToSend || (currentFile ? `Uploaded ${currentFile.name} for analysis` : ''),
      attachmentName: currentFile?.name,
      attachmentPreviewUrl: currentPreview || undefined,
      attachmentIsImage: currentFile?.type.startsWith('image/'),
    };

    if (!user) {
      const msg = 'Demo Mode — Sign in for live AI & farm data';
      setError(msg);
      toast.error(msg);
      return;
    }

    const historyPayload = messages.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    if (overrideText === undefined) setInput('');
    clearAttachment();
    setError(null);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('query', textToSend);
      formData.append('history', JSON.stringify(historyPayload));
      if (farmContext) {
        formData.append('context', JSON.stringify(farmContext));
      }
      if (currentFile) {
        formData.append('attachment', currentFile);
      }

      const res = await axios.post(`${API_URL}/ai/advisory`, formData);
      const replyText: string = res.data?.response || '';
      const replyLang: string = res.data?.detectedLanguage || 'en';

      setDetectedLang(replyLang);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          detectedLanguage: replyLang,
          isAiSuggestion: true,
        },
      ]);
    } catch (err: any) {
      const status: number | undefined = err?.response?.status;
      const serverMsg: string | undefined = err?.response?.data?.error;
      let msg: string;

      if (!err?.response) {
        msg =
          'Cannot connect to the Kisan Alert backend server. Please ensure the backend is running on port 5000 (npm run dev:backend) and try again.';
      } else if (status === 400) {
        msg = serverMsg || 'Invalid request or unsupported attachment.';
      } else if (status === 401 || status === 403) {
        msg = serverMsg || 'Authentication failed. Please sign in again.';
      } else if (status === 503) {
        msg = serverMsg || 'Expert Advisor AI is not configured on the server (missing API key).';
      } else {
        msg = serverMsg || 'Expert Advisor AI encountered a server error. Please try again shortly.';
      }

      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceInput = (transcript: string) => {
    if (onVoiceNavigationCheck && onVoiceNavigationCheck(transcript)) {
      return;
    }
    setInput(transcript);
    void sendMessage(transcript);
  };

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const lastAssistantMessage = lastAssistantMsg?.text || '';
  const lastAssistantLanguage = lastAssistantMsg?.detectedLanguage || (detectedLang !== 'auto' ? detectedLang : 'en');

  return (
    <div className="liquid-glass rounded-[28px] p-4 sm:p-6 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-black/[0.06]">
        <div>
          <h3 className="text-base font-semibold text-[#1A201C] flex items-center gap-2">
            <Send size={17} className="text-[#245C45]" /> {title} (AI-Powered)
          </h3>
          <p className="text-xs text-[#5C665E] mt-0.5">
            Ask in Telugu, English, Hindi, or Tamil — auto-detected per message. Attach crop images or soil PDFs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/20 text-[#1D4B38]">
            Language: {LANG_LABELS[detectedLang] || 'Auto'}
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className="ios-pressable text-xs px-3 py-1 rounded-full bg-white/70 hover:bg-white border border-black/[0.08] text-[#5C665E] hover:text-[#1A201C] flex items-center gap-1 transition-all"
            >
              <Trash2 size={12} /> Clear
            </button>
          )}
        </div>
      </div>

      {/* AI Disclaimer */}
      <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 px-3.5 py-2.5 text-xs text-amber-900">
        <strong>AI-Assisted Support:</strong> Responses are AI-generated agricultural guidance, not confirmed diagnoses from a verified human agronomist.
      </div>

      {/* Chat Messages (iOS Messages frosted canvas) */}
      <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1 liquid-glass-subtle rounded-2xl p-3.5">
        {messages.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#5C665E] space-y-2">
            <Bot className="w-8 h-8 text-[#245C45] mx-auto opacity-80" />
            <p className="text-sm text-[#1A201C] font-semibold">Ask Kisan Mitra anything about your crops, soil, or weather</p>
            <p>
              Example: <span className="text-[#245C45] font-medium">"నా వరి పంటలో ఆకులు పసుపు రంగులోకి మారుతున్నాయి. ఏం చేయాలి?"</span> or upload a leaf photo / soil test PDF.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-full bg-emerald-500/12 border border-emerald-500/20 flex items-center justify-center text-[#245C45] shrink-0 mt-0.5">
                  <Bot size={16} />
                </div>
              )}
              <div
                className={`max-w-[85%] sm:max-w-[78%] rounded-2xl p-3.5 text-sm shadow-xs ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-br from-[#245C45] to-[#1D4B38] text-white'
                    : 'bg-white/85 backdrop-blur-md border border-white/80 text-[#1A201C]'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-[#E5E9E5] text-[10px]">
                    <span className="font-semibold text-[#245C45]">Kisan Mitra (AI-Assisted)</span>
                    {msg.detectedLanguage && (
                      <span className="text-[#788078]">{LANG_LABELS[msg.detectedLanguage] || msg.detectedLanguage}</span>
                    )}
                  </div>
                )}
                {msg.attachmentName && (
                  <div className="mb-2">
                    {msg.attachmentIsImage && msg.attachmentPreviewUrl ? (
                      <img
                        src={msg.attachmentPreviewUrl}
                        alt={msg.attachmentName}
                        className="max-h-40 rounded-lg border border-black/10 object-cover mb-1"
                      />
                    ) : (
                      <div
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs ${
                          msg.role === 'user'
                            ? 'bg-white/15 border-white/25 text-white'
                            : 'bg-[#F7F8F6] border-[#E5E9E5] text-[#245C45]'
                        }`}
                      >
                        <FileText size={13} />
                        <span className="truncate max-w-[200px]">{msg.attachmentName}</span>
                      </div>
                    )}
                  </div>
                )}
                <p className="text-xs sm:text-sm whitespace-pre-line leading-relaxed">{msg.text}</p>
              </div>
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-full bg-white border border-[#E5E9E5] flex items-center justify-center text-[#788078] shrink-0 mt-0.5">
                  <User size={16} />
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#245C45] pl-2">
            <div className="animate-spin h-4 w-4 border-2 border-[#E5E9E5] border-t-[#245C45] rounded-full" />
            <span>Analyzing message and any attached file…</span>
          </div>
        )}
      </div>

      {/* Error Banner */}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Selected Attachment Preview Before Sending */}
      {selectedFile && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#245C45]/25 bg-[#EDF3F0] p-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {filePreviewUrl ? (
              <img src={filePreviewUrl} alt="Attachment preview" className="w-10 h-10 rounded-md object-cover border border-[#E5E9E5] shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-md bg-white border border-[#E5E9E5] flex items-center justify-center text-[#245C45] shrink-0">
                <FileText size={18} />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#252B27] truncate">{selectedFile.name}</p>
              <p className="text-[10px] text-[#788078]">
                {(selectedFile.size / 1024).toFixed(1)} KB • Ready to analyze
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={clearAttachment}
            aria-label="Remove attachment"
            className="p-1.5 rounded-md bg-white hover:bg-[#F7F8F6] border border-[#E5E9E5] text-[#788078] hover:text-[#252B27] transition-colors shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Input Bar (iOS Messages Floating Capsule) */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 liquid-glass-subtle rounded-full p-1.5 pl-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf,text/plain,text/csv,.jpg,.jpeg,.png,.webp,.pdf,.txt,.csv"
          onChange={handleFileSelect}
          className="hidden"
          aria-label="Attach image or document"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
          title="Attach crop image or soil report (JPG, PNG, WebP, PDF, TXT, CSV up to 10MB)"
          aria-label="Attach file"
          className="ios-pressable bg-white/75 hover:bg-white border border-black/[0.08] text-[#5C665E] hover:text-[#245C45] p-2 rounded-full transition-all disabled:opacity-50 shrink-0 focus:outline-none"
        >
          <Paperclip size={18} />
        </button>

        <div className="flex-1 min-w-[180px]">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !loading) {
                void sendMessage();
              }
            }}
            placeholder="Ask in Telugu, Hindi, Tamil, or English..."
            className="w-full bg-transparent px-2.5 py-2 text-sm text-[#1A201C] placeholder-[#5C665E]/70 focus:outline-none"
          />
        </div>

        <VoiceAssistant
          onTranscript={handleVoiceInput}
          textToSpeak={lastAssistantMessage}
          speechLanguage={lastAssistantLanguage}
          autoSpeak={true}
          onSpeechError={(msg) => {
            if (msg) setError(msg);
          }}
        />

        <button
          type="button"
          onClick={() => void sendMessage()}
          disabled={loading || (!input.trim() && !selectedFile)}
          aria-label="Send message"
          className="ios-pressable bg-[#245C45] hover:bg-[#1D4B38] text-white p-2.5 rounded-full shadow-xs transition-all disabled:opacity-50 shrink-0 focus:outline-none"
        >
          {loading ? (
            <div className="animate-spin h-5 w-5 border-2 border-white/30 border-t-white rounded-full" />
          ) : (
            <Send size={18} />
          )}
        </button>
      </div>
    </div>
  );
};

export default ExpertAdvisorChat;
