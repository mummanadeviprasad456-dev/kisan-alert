import React, { useState, useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Sprout, Bug, Droplets, MessageCircle,
  Bell, Settings, LogOut, Menu, X, Globe, TrendingUp, Sliders,
  User, Phone, Mail, MapPin, KeyRound, RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import type { Language } from '../../context/LanguageContext';

interface NavbarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
}

const getUniqueCode = (seed: string): string => {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return String(1000 + (Math.abs(hash) % 9000));
};

const Navbar: React.FC<NavbarProps> = ({ sidebarOpen, onToggleSidebar }) => {
  const { user, profile, logout } = useAuth();
  const { language, setLanguage, t, languageNames } = useLanguage();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        profileTriggerRef.current?.focus();
      }
    };
    if (profileOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen]);

  let savedLocationText = t('not_set_on_map');
  try {
    const raw = localStorage.getItem('kisan_saved_farm_location');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
        savedLocationText = `${parsed.lat.toFixed(3)}, ${parsed.lng.toFixed(3)}`;
      }
    }
  } catch {
    // ignore storage parse errors
  }

  const uniqueCode = getUniqueCode(profile?.uid || user?.uid || profile?.email || user?.email || 'kisan-farmer');

  // Read the active session/demo role
  const demoRole = sessionStorage.getItem('demoRole') || profile?.role || 'farmer';

  const farmerTabs = [
    { id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard, path: '/dashboard' },
    { id: 'crop', label: t('crop_recommendation'), icon: Sprout, path: '/dashboard/crop' },
    { id: 'disease', label: t('disease_detection'), icon: Bug, path: '/dashboard/disease' },
    { id: 'irrigation', label: t('irrigation'), icon: Droplets, path: '/dashboard/irrigation' },
    { id: 'market', label: t('market_harvest') || 'Market & Harvest', icon: TrendingUp, path: '/dashboard/market' },
    { id: 'scenario', label: t('scenario_planner') || 'Scenario Planner', icon: Sliders, path: '/dashboard/scenario' },
    { id: 'advisory', label: t('advisories'), icon: MessageCircle, path: '/dashboard/advisory' },
    { id: 'alerts', label: t('alerts'), icon: Bell, path: '/dashboard/alerts' },
  ];

  const expertTabs = [
    { id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard, path: '/dashboard' },
    { id: 'advisory', label: t('advisories'), icon: MessageCircle, path: '/dashboard/advisory' },
    { id: 'alerts', label: t('alerts'), icon: Bell, path: '/dashboard/alerts' },
  ];

  const adminTabs = [
    { id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard, path: '/dashboard' },
    { id: 'users', label: t('manage_users'), icon: Settings, path: '/dashboard/users' },
    { id: 'alerts', label: t('broadcast_alert'), icon: Bell, path: '/dashboard/alerts' },
  ];

  const tabs = demoRole === 'admin' ? adminTabs : demoRole === 'expert' ? expertTabs : farmerTabs;

  return (
    <>
      {/* Floating Top Glass Bar */}
      <header className="fixed top-3 left-3 right-3 h-14 liquid-glass-elevated rounded-2xl z-50 flex items-center justify-between px-3.5 lg:px-5">
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 rounded-xl hover:bg-white/60 text-[#5E6861] hover:text-[#1D231F] ios-pressable focus:outline-none focus:ring-2 focus:ring-[#245C45]/30"
          >
            {sidebarOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-gradient-to-br from-[#2E7356] to-[#1D4B38] rounded-xl flex items-center justify-center text-white shadow-sm">
              <Sprout size={18} />
            </div>
            <div>
              <h1 className="sr-only sm:not-sr-only sm:text-sm sm:font-semibold sm:text-[#1D231F] sm:leading-tight sm:tracking-tight">
                {t('app_name')}
              </h1>
              <p className="hidden sm:block text-[11px] text-[#5E6861]">{t('tagline')}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* iOS Segmented Language Pill */}
          <div className="flex items-center gap-0.5 bg-black/[0.04] backdrop-blur-md border border-white/60 rounded-full p-1">
            <Globe size={13} className="text-[#5E6861] ml-2 mr-1" />
            {(Object.keys(languageNames) as Language[]).map((lang) => (
              <button
                key={lang}
                onClick={() => setLanguage(lang)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium ios-pressable focus:outline-none focus:ring-2 focus:ring-[#245C45]/30 ${
                  language === lang
                    ? 'bg-white text-[#245C45] shadow-xs'
                    : 'text-[#5E6861] hover:text-[#1D231F]'
                }`}
              >
                {lang.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Profile Pill (Tap to open Profile Card) */}
          <div ref={profileRef} className="relative pl-2.5 border-l border-black/[0.06]">
            <button
              ref={profileTriggerRef}
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-expanded={profileOpen}
              className="ios-pressable flex items-center gap-2 rounded-full pr-2 py-0.5 hover:bg-black/[0.04] transition-all focus:outline-none focus:ring-2 focus:ring-[#245C45]/30"
            >
              <div
                aria-hidden="true"
                className="w-8 h-8 bg-gradient-to-br from-[#2E7356] to-[#1D4B38] rounded-full flex items-center justify-center text-white text-xs font-semibold shadow-xs"
              >
                {(profile?.name || user?.displayName || 'U')[0]?.toUpperCase()}
              </div>
              <div className="hidden md:block text-left">
                <p className="text-xs font-semibold text-[#1D231F] leading-tight">
                  {profile?.name || user?.displayName || 'User'}
                </p>
                <p className="text-[11px] text-[#5E6861] capitalize">{demoRole}</p>
              </div>
              <span className="sr-only">Open profile card</span>
            </button>

            {profileOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="User Profile Card"
                className="fixed sm:absolute right-3 sm:right-0 top-20 sm:top-12 w-[calc(100vw-24px)] sm:w-80 liquid-glass-elevated rounded-[26px] p-5 space-y-4 z-50 ios-page-enter"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#245C45] to-[#1D4B38] text-white flex items-center justify-center text-base font-bold shadow-sm shrink-0">
                      {(profile?.name || user?.displayName || 'U')[0]?.toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#245C45]/80 capitalize">
                        {demoRole} Profile
                      </p>
                      <h3 className="text-sm font-bold text-[#1A201C] truncate">
                        {profile?.name || user?.displayName || 'User'}
                      </h3>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#245C45] text-white text-xs font-bold tracking-wider shadow-xs tabular-nums">
                      <KeyRound size={11} />
                      {uniqueCode}
                    </span>
                    <p className="text-[9px] text-[#5C665E] mt-0.5 font-medium">4-Digit ID</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="liquid-glass-subtle rounded-2xl p-2.5 flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-emerald-500/12 text-[#245C45] flex items-center justify-center shrink-0">
                      <User size={14} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-wider text-[#5C665E] font-semibold">Full Name</p>
                      <p className="text-xs font-semibold text-[#1A201C] truncate">
                        {profile?.name || user?.displayName || 'Not set'}
                      </p>
                    </div>
                  </div>

                  <div className="liquid-glass-subtle rounded-2xl p-2.5 flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-blue-500/12 text-blue-700 flex items-center justify-center shrink-0">
                      <Phone size={14} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-wider text-[#5C665E] font-semibold">Mobile Number</p>
                      <p className="text-xs font-semibold text-[#1A201C] truncate tabular-nums">
                        {profile?.phone || t('not_provided')}
                      </p>
                    </div>
                  </div>

                  <div className="liquid-glass-subtle rounded-2xl p-2.5 flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-purple-500/12 text-purple-700 flex items-center justify-center shrink-0">
                      <Mail size={14} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-wider text-[#5C665E] font-semibold">{t('email_address')}</p>
                      <p className="text-xs font-semibold text-[#1A201C] truncate">
                        {profile?.email || user?.email || t('not_provided')}
                      </p>
                    </div>
                  </div>

                  <div className="liquid-glass-subtle rounded-2xl p-2.5 flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-amber-500/12 text-amber-700 flex items-center justify-center shrink-0">
                      <MapPin size={14} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-wider text-[#5C665E] font-semibold">{t('location_label')}</p>
                      <p className="text-xs font-semibold text-[#1A201C] truncate tabular-nums">
                        {savedLocationText}
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    window.dispatchEvent(new CustomEvent('kisan:replay-onboarding'));
                  }}
                  className="ios-pressable w-full flex items-center justify-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-emerald-500/12 hover:bg-[#245C45] text-[#1D4B38] hover:text-white border border-emerald-500/20 transition-all"
                >
                  <RotateCcw size={13} />
                  {t('replay_onboarding')}
                </button>
              </div>
            )}
          </div>

          <button
            onClick={logout}
            className="p-2 rounded-full hover:bg-red-500/10 text-[#5E6861] hover:text-red-700 ios-pressable focus:outline-none focus:ring-2 focus:ring-red-500/20"
            title={t('logout')}
            aria-label={t('logout')}
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>

      {/* Floating Detached Glass Sidebar */}
      <aside
        className={`fixed top-20 left-3 bottom-3 w-64 liquid-glass-elevated rounded-[26px] z-40 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] flex flex-col justify-between overflow-hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-[115%] lg:translate-x-0'
        }`}
      >
        <nav className="p-3 space-y-1 mt-1 overflow-y-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isRoot = tab.path === '/dashboard';
            return (
              <NavLink
                key={tab.id}
                to={tab.path}
                end={isRoot}
                onClick={onToggleSidebar}
                className={({ isActive }) =>
                  `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm ios-pressable focus:outline-none focus:ring-2 focus:ring-[#245C45]/30 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#245C45] to-[#2E7356] text-white font-semibold shadow-sm'
                      : 'text-[#5E6861] hover:text-[#1D231F] hover:bg-white/60 font-medium'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon size={17} className={isActive ? 'text-white' : 'text-[#5E6861]'} />
                    <span>{tab.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="m-3 p-3.5 rounded-2xl liquid-glass-subtle">
          <p className="text-xs text-[#1D231F] font-semibold tracking-tight">Kisan Alert</p>
          <p className="text-[11px] text-[#5E6861] mt-0.5">Climate-Smart Intelligence</p>
        </div>
      </aside>

      {/* Overlay for mobile sidebar */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/20 backdrop-blur-xs z-30 lg:hidden transition-opacity"
          onClick={onToggleSidebar}
        />
      )}
    </>
  );
};

export default Navbar;

