import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, Outlet } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import Login from './pages/Login';
import Register from './pages/Register';
import FarmerDashboard from './pages/FarmerDashboard';
import ExpertDashboard from './pages/ExpertDashboard';
import AdminDashboard from './pages/AdminDashboard';
import Navbar from './components/common/Navbar';
import FloatingVoiceAgent from './components/speech/FloatingVoiceAgent';
import OnboardingModal from './components/onboarding/OnboardingModal';

// Protected Route wrapper
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Check for demo mode
  const demoRole = (location.state as any)?.demoRole;
  if (demoRole) return <>{children}</>;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="liquid-glass-elevated rounded-3xl px-8 py-6 flex flex-col items-center gap-3">
          <div className="animate-spin h-9 w-9 border-4 border-[#245C45]/20 border-t-[#245C45] rounded-full" />
          <p className="text-[#5E6861] text-sm font-medium tracking-tight">Loading Kisan Alert…</p>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

// Dashboard Router Layout
const DashboardRouter: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { t } = useLanguage();

  return (
    <div className="min-h-screen text-[#1D231F]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#245C45] focus:text-white focus:text-xs focus:font-semibold"
      >
        {t('skip_to_content')}
      </a>
      <Navbar
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
      />
      <main id="main-content" tabIndex={-1} className="pt-22 lg:pl-72 px-3 sm:px-4 pb-10 lg:px-8 min-h-screen max-w-[1640px] focus:outline-none">
        <div key={useLocation().pathname} className="ios-page-enter">
          <Outlet />
        </div>
      </main>
      <FloatingVoiceAgent />
      <OnboardingModal />
    </div>
  );
};

// Dashboard Content Selector
const DashboardContent: React.FC = () => {
  const { profile } = useAuth();
  const location = useLocation();
  
  // Save demoRole in session storage if present in state
  const stateRole = (location.state as any)?.demoRole;
  if (stateRole) {
    sessionStorage.setItem('demoRole', stateRole);
  }
  
  const demoRole = stateRole || sessionStorage.getItem('demoRole') || profile?.role || 'farmer';

  switch (demoRole) {
    case 'expert':
      return <ExpertDashboard />;
    case 'admin':
      return <AdminDashboard />;
    default:
      return <FarmerDashboard />;
  }
};

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: 'rgba(255, 255, 255, 0.85)',
                backdropFilter: 'blur(20px)',
                color: '#1D231F',
                border: '1px solid rgba(255, 255, 255, 0.85)',
                boxShadow: '0 14px 32px -10px rgba(18, 42, 30, 0.16)',
                borderRadius: '16px',
                fontSize: '13px',
                fontWeight: 500,
              },
              success: {
                iconTheme: { primary: '#245C45', secondary: '#FFFFFF' },
              },
              error: {
                iconTheme: { primary: '#B91C1C', secondary: '#FFFFFF' },
              },
            }}
          />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardRouter />
                </ProtectedRoute>
              }
            >
              {/* Define all child routes that map to the same DashboardContent */}
              <Route index element={<DashboardContent />} />
              <Route path="weather" element={<DashboardContent />} />
              <Route path="crop" element={<DashboardContent />} />
              <Route path="disease" element={<DashboardContent />} />
              <Route path="irrigation" element={<DashboardContent />} />
              <Route path="market" element={<DashboardContent />} />
              <Route path="scenario" element={<DashboardContent />} />
              <Route path="advisory" element={<DashboardContent />} />
              <Route path="alerts" element={<DashboardContent />} />
              <Route path="users" element={<DashboardContent />} />
            </Route>
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
};

export default App;

