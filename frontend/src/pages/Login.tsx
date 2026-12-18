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
    <div className="min-h-screen bg-[#F7F8F6] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo Section */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-[#245C45] rounded-xl shadow-xs mb-3">
            <Sprout size={24} className="text-white" />
          </div>
          <h1 className="text-2xl font-semibold text-[#252B27] tracking-tight">
            {t('app_name')}
          </h1>
          <p className="text-[#788078] text-sm mt-1">{t('tagline')}</p>
        </div>

        {/* Login Card */}
        <div className="bg-white border border-[#E5E9E5] rounded-2xl p-7 shadow-xs">
          <h2 className="text-lg font-semibold text-[#252B27] mb-5">{t('login')}</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#252B27] mb-1.5">{t('email')}</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-white border border-[#E5E9E5] rounded-lg px-3.5 py-2.5 text-sm text-[#252B27] placeholder-[#788078]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45] transition-colors"
                placeholder="farmer@example.com"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#252B27] mb-1.5">{t('password')}</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-white border border-[#E5E9E5] rounded-lg px-3.5 py-2.5 text-sm text-[#252B27] placeholder-[#788078]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45] transition-colors pr-10"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#788078] hover:text-[#252B27]"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#245C45] hover:bg-[#1D4B38] text-white font-medium text-sm py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#245C45]/40"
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

          {/* Demo Buttons */}
          <div className="mt-6 pt-5 border-t border-[#E5E9E5]">
            <p className="text-xs text-[#788078] text-center mb-2.5">Quick Demo Access</p>
            <div className="grid grid-cols-3 gap-2">
              {['farmer', 'expert', 'admin'].map((role) => (
                <button
                  key={role}
                  onClick={() => handleDemoLogin(role)}
                  className="bg-[#F7F8F6] hover:bg-[#EDF3F0] border border-[#E5E9E5] hover:border-[#245C45]/30 rounded-lg py-2 text-xs font-medium text-[#252B27] hover:text-[#245C45] transition-colors capitalize focus:outline-none focus:ring-2 focus:ring-[#245C45]/20"
                >
                  {t(role)}
                </button>
              ))}
            </div>
          </div>

          <p className="text-center text-[#788078] text-xs mt-5">
            {t('no_account')}{' '}
            <Link to="/register" className="text-[#245C45] hover:underline font-medium">
              {t('register')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
