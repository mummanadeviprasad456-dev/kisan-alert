import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff, Sprout, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import toast from 'react-hot-toast';

const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success(t('success'));
      navigate('/dashboard');
    } catch (err: any) {
      toast.error(err.message || t('error'));
    } finally {
      setLoading(false);
    }
  };

  // Demo login for testing without Firebase
  const handleDemoLogin = (role: string) => {
    toast.success(`Demo ${role} mode activated!`);
    navigate('/dashboard', { state: { demoRole: role } });
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-emerald-400/20 blur-3xl ios-float" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-sky-400/15 blur-3xl ios-float" />
      <div className="w-full max-w-md relative z-10 ios-page-enter">
        {/* Logo Section */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-gradient-to-br from-[#2E7356] to-[#1D4B38] rounded-[20px] shadow-md mb-3.5">
            <Sprout size={26} className="text-white" />
          </div>
          <h1 className="text-2xl font-semibold text-[#1D231F] tracking-tight">
            {t('app_name')}
          </h1>
          <p className="text-[#5E6861] text-sm mt-1">{t('tagline')}</p>
        </div>

        {/* Login Glass Card */}
        <div className="liquid-glass-elevated rounded-[28px] p-7">
          <h2 className="text-lg font-semibold text-[#1D231F] mb-5 tracking-tight">{t('login')}</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1D231F] mb-1.5">{t('email')}</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-white/75 backdrop-blur-xs border border-white/80 rounded-2xl px-4 py-2.5 text-sm text-[#1D231F] placeholder-[#5E6861]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/25 focus:border-[#245C45] transition-all"
                placeholder="farmer@example.com"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1D231F] mb-1.5">{t('password')}</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-white/75 backdrop-blur-xs border border-white/80 rounded-2xl px-4 py-2.5 text-sm text-[#1D231F] placeholder-[#5E6861]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/25 focus:border-[#245C45] transition-all pr-10"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-[#5E6861] hover:text-[#1D231F] focus:outline-none focus:ring-2 focus:ring-[#245C45]/30"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-[#245C45] to-[#2E7356] text-white font-semibold text-sm py-3 rounded-2xl shadow-sm ios-pressable disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#245C45]/40"
            >
              {loading ? (
                <div className="animate-spin h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />
              ) : (
                <>
                  {t('login')}
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          {/* Demo Access Pills */}
          <div className="mt-6 pt-5 border-t border-black/[0.06]">
            <p className="text-xs text-[#5E6861] text-center mb-2.5 font-medium">Quick Demo Access</p>
            <div className="grid grid-cols-3 gap-2">
              {['farmer', 'expert', 'admin'].map((role) => (
                <button
                  key={role}
                  onClick={() => handleDemoLogin(role)}
                  className="liquid-glass-subtle hover:bg-white/80 rounded-2xl py-2 text-xs font-medium text-[#1D231F] hover:text-[#245C45] ios-pressable capitalize focus:outline-none focus:ring-2 focus:ring-[#245C45]/20"
                >
                  {t(role)}
                </button>
              ))}
            </div>
          </div>

          <p className="text-center text-[#5E6861] text-xs mt-5">
            {t('no_account')}{' '}
            <Link to="/register" className="text-[#245C45] hover:underline font-semibold">
              {t('register')}
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
};

export default Login;
