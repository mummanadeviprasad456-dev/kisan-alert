import React, { useEffect, useRef, useState } from 'react';
import { Sprout, MapPin, Calendar, Bell, CheckCircle2, X, Globe, RotateCcw } from 'lucide-react';
import { useLanguage, type Language } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

export const ONBOARDING_STEPS: Record<
  Language,
  Array<{ title: string; body: string }>
> = {
  en: [
    {
      title: 'Welcome to Kisan Alert',
      body: 'Choose your preferred language below. Your selection is saved automatically across sessions.',
    },
    {
      title: 'Profile & Farm Location',
      body: 'Tap your profile icon in the top bar to view your 4-digit Farmer ID. On the map, tap your field or press Locate Me to anchor weather and market distance.',
    },
    {
      title: 'Crop & Sowing Details',
      body: 'Use Crop Recommendation before planting, then set your planted crop and Sowing Date to track growth stages and stage-aware irrigation.',
    },
    {
      title: 'Alerts, Disease & Voice',
      body: 'Check Alerts & Notifications for weather, pest, and irrigation advisories, scan leaf photos in Disease Detection, or use Kisan Mitra Voice anytime.',
    },
    {
      title: 'All Set — Replay Anytime',
      body: 'You are ready to use Kisan Alert. You can replay this 5-step guide anytime from your Profile Card without changing any saved farm data.',
    },
  ],
  te: [
    {
      title: 'కిసాన్ అలర్ట్‌కు స్వాగతం',
      body: 'క్రింద మీకు నచ్చిన భాషను ఎంచుకోండి. మీ ఎంపిక స్వయంచాలకంగా సేవ్ చేయబడుతుంది.',
    },
    {
      title: 'ప్రొఫైల్ & పొలం స్థానం',
      body: 'మీ 4-అంకెల రైతు ID చూడటానికి పై బార్‌లోని ప్రొఫైల్ చిహ్నాన్ని నొక్కండి. వాతావరణం & మార్కెట్ దూరం కోసం మ్యాప్‌లో మీ పొలాన్ని ఎంచుకోండి.',
    },
    {
      title: 'పంట & విత్తిన వివరాలు',
      body: 'నాటడానికి ముందు పంట సిఫార్సును ఉపయోగించండి, ఆపై వృద్ధి దశలు మరియు నీటిపారుదల సలహా కోసం మీ పంట & విత్తిన తేదీని సెట్ చేయండి.',
    },
    {
      title: 'హెచ్చరికలు, వ్యాధి & వాయిస్',
      body: 'వాతావరణం & పురుగుల హెచ్చరికల కోసం Alerts చూడండి, వ్యాధి గుర్తింపులో ఆకు ఫోటోను స్కాన్ చేయండి లేదా కిసాన్ మిత్ర వాయిస్‌ని ఉపయోగించండి.',
    },
    {
      title: 'అంతా సిద్ధం — ఎప్పుడైనా మళ్లీ చూడండి',
      body: 'మీరు కిసాన్ అలర్ట్‌ను ఉపయోగించడానికి సిద్ధంగా ఉన్నారు. సేవ్ చేసిన పొలం డేటాను మార్చకుండా ప్రొఫైల్ కార్డు నుండి ఈ మార్గదర్శిని మళ్లీ చూడవచ్చు.',
    },
  ],
  hi: [
    {
      title: 'किसान अलर्ट में आपका स्वागत है',
      body: 'नीचे अपनी पसंदीदा भाषा चुनें। आपकी पसंद सभी सत्रों में अपने आप सहेजी जाएगी।',
    },
    {
      title: 'प्रोफ़ाइल और खेत का स्थान',
      body: 'अपनी 4-अंकीय किसान ID देखने के लिए ऊपर प्रोफ़ाइल आइकन टैप करें। मौसम और मंडी दूरी के लिए मानचित्र पर अपना खेत चुनें।',
    },
    {
      title: 'फसल और बुवाई विवरण',
      body: 'बुवाई से पहले फसल सिफारिश का उपयोग करें, फिर विकास चरण और सिंचाई सलाह के लिए अपनी फसल और बुवाई की तारीख दर्ज करें।',
    },
    {
      title: 'अलर्ट, रोग और वॉइस',
      body: 'मौसम व कीट अलर्ट के लिए Alerts देखें, रोग पहचान में पत्ती की फोटो स्कैन करें, या किसी भी समय किसान मित्र वॉइस का उपयोग करें।',
    },
    {
      title: 'सब तैयार — कभी भी फिर से देखें',
      body: 'आप किसान अलर्ट का उपयोग करने के लिए तैयार हैं। सहेजे गए खेत डेटा को बदले बिना आप प्रोफ़ाइल कार्ड से यह गाइड फिर से देख सकते हैं।',
    },
  ],
};

const STEP_ICONS = [Globe, MapPin, Calendar, Bell, CheckCircle2];

const OnboardingModal: React.FC = () => {
  const { language, setLanguage, t, languageNames } = useLanguage();
  const { user } = useAuth();
  const storageKey = `kisan_onboarding_completed_${user?.uid || 'demo'}`;

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try {
      const completed = localStorage.getItem(storageKey);
      if (!completed) {
        previousFocusRef.current = document.activeElement as HTMLElement | null;
        setOpen(true);
        setStep(0);
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  useEffect(() => {
    const handleReplay = () => {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setStep(0);
      setOpen(true);
    };
    window.addEventListener('kisan:replay-onboarding', handleReplay);
    return () => window.removeEventListener('kisan:replay-onboarding', handleReplay);
  }, []);

  const completeOnboarding = () => {
    try {
      localStorage.setItem(storageKey, new Date().toISOString());
    } catch {
      // ignore storage errors
    }
    setOpen(false);
    setTimeout(() => {
      previousFocusRef.current?.focus();
    }, 0);
  };

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        completeOnboarding();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, storageKey]);

  if (!open) return null;

  const steps = ONBOARDING_STEPS[language] || ONBOARDING_STEPS.en;
  const current = steps[step] || steps[0];
  const StepIcon = STEP_ICONS[step] || Sprout;
  const isLast = step === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 bg-black/25 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        className="w-[calc(100vw-24px)] max-w-md liquid-glass-elevated rounded-[28px] p-5 sm:p-6 space-y-5 ios-page-enter"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#245C45] to-[#1D4B38] text-white flex items-center justify-center shadow-sm shrink-0">
              <StepIcon size={20} />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#245C45]/80">
                {t('onboarding_step_of')} {step + 1} / {steps.length}
              </p>
              <h2 id="onboarding-title" className="text-base font-bold text-[#1A201C] leading-snug">
                {current.title}
              </h2>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={completeOnboarding}
            aria-label={t('onboarding_skip')}
            className="ios-pressable p-1.5 rounded-full hover:bg-black/[0.05] text-[#5C665E] hover:text-[#1A201C]"
          >
            <X size={17} />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-[#3F4A42] leading-relaxed">{current.body}</p>

        {step === 0 && (
          <div className="flex flex-wrap gap-2">
            {(Object.keys(languageNames) as Language[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`ios-pressable px-4 py-2 rounded-full text-xs font-semibold border transition-all ${
                  language === lang
                    ? 'bg-[#245C45] text-white border-[#245C45] shadow-xs'
                    : 'bg-white/75 text-[#1A201C] border-black/[0.08] hover:bg-white'
                }`}
              >
                {languageNames[lang]} ({lang.toUpperCase()})
              </button>
            ))}
          </div>
        )}

        {/* Progress Dots */}
        <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
          {steps.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === step ? 'w-6 bg-[#245C45]' : 'w-1.5 bg-black/15'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={completeOnboarding}
            className="ios-pressable px-3.5 py-2 rounded-full text-xs font-semibold text-[#5C665E] hover:text-[#1A201C] hover:bg-black/[0.04]"
          >
            {t('onboarding_skip')}
          </button>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="ios-pressable px-4 py-2 rounded-full text-xs font-semibold bg-white/80 hover:bg-white text-[#1A201C] border border-black/[0.08]"
              >
                {t('onboarding_back')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) completeOnboarding();
                else setStep((s) => Math.min(steps.length - 1, s + 1));
              }}
              className="ios-pressable inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-semibold bg-[#245C45] hover:bg-[#1D4B38] text-white shadow-xs"
            >
              {isLast ? (
                <>
                  <RotateCcw size={13} />
                  {t('onboarding_finish')}
                </>
              ) : (
                t('onboarding_next')
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingModal;
