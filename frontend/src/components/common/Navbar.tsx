import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Cloud, Sprout, Bug, Droplets, MessageCircle,
  Bell, Settings, LogOut, Menu, X, Globe, TrendingUp, Sliders,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import type { Language } from '../../context/LanguageContext';

interface NavbarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
}

const Navbar: React.FC<NavbarProps> = ({ sidebarOpen, onToggleSidebar }) => {
  const { profile, logout } = useAuth();
  const { language, setLanguage, t, languageNames } = useLanguage();

  // Read the active session/demo role
  const demoRole = sessionStorage.getItem('demoRole') || profile?.role || 'farmer';

  const farmerTabs = [
    { id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard, path: '/dashboard' },
    { id: 'weather', label: t('weather'), icon: Cloud, path: '/dashboard/weather' },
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
    { id: 'weather', label: t('weather'), icon: Cloud, path: '/dashboard/weather' },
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
      {/* Top Bar */}
      <header className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-[#E5E9E5] z-50 flex items-center justify-between px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 rounded-lg hover:bg-[#F7F8F6] text-[#788078] hover:text-[#252B27] focus:outline-none focus:ring-2 focus:ring-[#245C45]/30"
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[#245C45] rounded-lg flex items-center justify-center text-white shadow-xs">
              <Sprout size={19} />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-sm font-semibold text-[#252B27] leading-tight tracking-tight">
                {t('app_name')}
              </h1>
              <p className="text-[11px] text-[#788078]">{t('tagline')}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Language Switcher */}
          <div className="flex items-center gap-1 bg-[#F7F8F6] border border-[#E5E9E5] rounded-lg p-1">
            <Globe size={14} className="text-[#788078] ml-1.5 mr-0.5" />
            {(Object.keys(languageNames) as Language[]).map((lang) => (
              <button
                key={lang}
                onClick={() => setLanguage(lang)}
                className={`px-2 py-1 rounded-md text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#245C45]/30 ${
                  language === lang
                    ? 'bg-white text-[#245C45] shadow-xs border border-[#E5E9E5]'
                    : 'text-[#788078] hover:text-[#252B27]'
                }`}
              >
                {lang.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Profile */}
          <div className="flex items-center gap-2.5 pl-2 border-l border-[#E5E9E5]">
            <div className="w-8 h-8 bg-[#245C45] rounded-full flex items-center justify-center text-white text-xs font-semibold">
              {profile?.name?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="hidden md:block">
              <p className="text-xs font-medium text-[#252B27] leading-tight">{profile?.name || 'User'}</p>
              <p className="text-[11px] text-[#788078] capitalize">{demoRole}</p>
            </div>
          </div>

          <button
            onClick={logout}
            className="p-2 rounded-lg hover:bg-red-50 text-[#788078] hover:text-red-700 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500/20"
            title={t('logout')}
            aria-label={t('logout')}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={`fixed top-16 left-0 bottom-0 w-64 bg-white border-r border-[#E5E9E5] z-40 transform transition-transform duration-200 flex flex-col justify-between ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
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
                  `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[#245C45]/30 ${
                    isActive
                      ? 'bg-[#245C45] text-white font-medium shadow-xs'
                      : 'text-[#788078] hover:text-[#252B27] hover:bg-[#F7F8F6] font-medium'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon size={17} className={isActive ? 'text-white' : 'text-[#788078]'} />
                    <span>{tab.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E9E5] bg-[#F7F8F6]/60">
          <p className="text-xs text-[#252B27] font-medium">Kisan Alert Platform</p>
          <p className="text-[11px] text-[#788078] mt-0.5">Climate-Smart Advisory</p>
        </div>
      </aside>

      {/* Overlay for mobile sidebar */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-[#252B27]/30 z-30 lg:hidden"
          onClick={onToggleSidebar}
        />
      )}
    </>
  );
};

export default Navbar;

