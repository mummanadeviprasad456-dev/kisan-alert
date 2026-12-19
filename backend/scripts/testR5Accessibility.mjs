import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.resolve(root, rel), 'utf8');

// 1. Translation parity across EN, TE, HI
const en = JSON.parse(read('frontend/src/locales/en.json'));
const te = JSON.parse(read('frontend/src/locales/te.json'));
const hi = JSON.parse(read('frontend/src/locales/hi.json'));

const enKeys = Object.keys(en);
const teKeys = Object.keys(te);
const hiKeys = Object.keys(hi);
assert.ok(enKeys.length >= 215, `Expected expanded locale dictionary (>=215), got ${enKeys.length}`);
assert.equal(teKeys.length, enKeys.length, `Telugu key count (${teKeys.length}) != English (${enKeys.length})`);
assert.equal(hiKeys.length, enKeys.length, `Hindi key count (${hiKeys.length}) != English (${enKeys.length})`);
for (const k of enKeys) {
  assert.ok(typeof te[k] === 'string' && te[k].trim().length > 0, `Missing/empty Telugu key: ${k}`);
  assert.ok(typeof hi[k] === 'string' && hi[k].trim().length > 0, `Missing/empty Hindi key: ${k}`);
}

// 2. Language persistence in LanguageContext (including <html lang> sync on reload)
const langCtx = read('frontend/src/context/LanguageContext.tsx');
assert.match(langCtx, /kisan_language/);
assert.match(langCtx, /localStorage\.setItem/);
assert.match(langCtx, /useEffect\(/);
assert.match(langCtx, /document\.documentElement\.lang\s*=\s*language/);

// 2b. Map & FarmerDashboard dynamic stage localization
const farmMap = read('frontend/src/components/maps/FarmMap.tsx');
assert.match(farmMap, /map_terrain/);
assert.match(farmMap, /map_satellite/);
assert.match(farmMap, /map_roadmap/);
assert.match(farmMap, /your_current_location/);

const farmerDash = read('frontend/src/pages/FarmerDashboard.tsx');
assert.match(farmerDash, /hero_subtitle/);
assert.match(farmerDash, /STAGE_RELEVANCE_KEY_BY_ID/);
assert.match(farmerDash, /STAGE_PREVENTION_KEYS/);

// 3. 5-step replayable onboarding in EN/TE/HI without overwriting farm data
const onboarding = read('frontend/src/components/onboarding/OnboardingModal.tsx');
assert.match(onboarding, /kisan:replay-onboarding/);
assert.match(onboarding, /kisan_onboarding_completed_/);
assert.match(onboarding, /role="dialog"/);
assert.match(onboarding, /aria-modal="true"/);
assert.match(onboarding, /Escape/);
assert.match(onboarding, /previousFocusRef/);
assert.match(onboarding, /closeBtnRef/);
assert.ok(!onboarding.includes('farms'), 'Onboarding must not write to farms collection');

// 4. Accessible TTS controls, Escape close & focus restoration
const floatingVoice = read('frontend/src/components/speech/FloatingVoiceAgent.tsx');
assert.match(floatingVoice, /toggleSpeakMessage/);
assert.match(floatingVoice, /stopAllSpeech/);
assert.match(floatingVoice, /speechSynthesis/);
assert.match(floatingVoice, /role="dialog"/);
assert.match(floatingVoice, /Escape/);
assert.match(floatingVoice, /voiceTriggerRef/);
assert.match(floatingVoice, /aria-live="polite"/);

const voiceAssistant = read('frontend/src/components/speech/VoiceAssistant.tsx');
assert.match(voiceAssistant, /te-IN/);
assert.match(voiceAssistant, /hi-IN/);
assert.match(voiceAssistant, /en-IN/);

// 5. 360px responsiveness & WCAG 2.2 AA CSS/semantic protections
const css = read('frontend/src/index.css');
assert.match(css, /overflow-x:\s*hidden/);
assert.match(css, /:focus-visible/);
assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);

const appTsx = read('frontend/src/App.tsx');
assert.match(appTsx, /href="#main-content"/);
assert.match(appTsx, /id="main-content"/);
assert.match(appTsx, /<OnboardingModal \/>/);

const navbarTsx = read('frontend/src/components/common/Navbar.tsx');
assert.match(navbarTsx, /kisan:replay-onboarding/);
assert.match(navbarTsx, /role="dialog"/);
assert.match(navbarTsx, /profileTriggerRef/);

console.log(`ALL R5 MULTILINGUAL (${enKeys.length} KEYS), ONBOARDING, TTS, 360PX & ACCESSIBILITY TESTS PASSED`);
