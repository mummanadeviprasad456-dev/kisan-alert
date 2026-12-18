import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff, Sprout, ArrowRight, User, Phone, Mail, Lock, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../context/AuthContext';

import { useLanguage } from '../context/LanguageContext';
import toast from 'react-hot-toast';

const Register: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('farmer');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    try {
      await register(name, email, password, phone, role);
      toast.success(t('success'));
      navigate('/dashboard');
    } catch (err: any) {
      toast.error(err.message || t('error'));
    } finally {
      setLoading(false);
    }
  };

  const roleOptions: { value: UserRole; label: string; icon: React.ReactNode; desc: string }[] = [
    { value: 'farmer', label: t('farmer'), icon: <Sprout size={20} />, desc: 'Manage farms, get AI crop advice' },
    { value: 'expert', label: t('expert'), icon: <Shield size={20} />, desc: 'Respond to farmer queries' },
    { value: 'admin', label: t('admin'), icon: <User size={20} />, desc: 'System administration' },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8F6] flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        {/* Logo */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-[#245C45] rounded-xl shadow-xs mb-3">
            <Sprout size={24} className="text-white" />
          </div>
          <h1 className="text-2xl font-semibold text-[#252B27] tracking-tight">
            {t('app_name')}
          </h1>
          <p className="text-[#788078] text-sm mt-1">{t('tagline')}</p>
        </div>

        {/* Register Card */}
        <div className="bg-white border border-[#E5E9E5] rounded-2xl p-7 shadow-xs">
          <h2 className="text-lg font-semibold text-[#252B27] mb-5">{t('register')}</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Role Selector */}
            <div>
              <label className="block text-xs font-medium text-[#252B27] mb-1.5">{t('role')}</label>
              <div className="grid grid-cols-3 gap-2">
                {roleOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRole(opt.value)}
                    className={`p-3 rounded-lg border text-center transition-colors focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 ${
                      role === opt.value
                        ? 'bg-[#EDF3F0] border-[#245C45] text-[#245C45]'
                        : 'bg-[#F7F8F6] border-[#E5E9E5] text-[#788078] hover:text-[#252B27]'
                    }`}
                  >
                    <div className="flex justify-center mb-1">{opt.icon}</div>
                    <p className="text-xs font-medium">{opt.label}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#252B27] mb-1.5">{t('name')}</label>
              <div className="relative">
                <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#788078]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-white border border-[#E5E9E5] rounded-lg pl-9 pr-3.5 py-2.5 text-sm text-[#252B27] placeholder-[#788078]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45] transition-colors"
                  placeholder="Ramesh Kumar"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#252B27] mb-1.5">{t('email')}</label>
                <div className="relative">
                  <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#788078]" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-white border border-[#E5E9E5] rounded-lg pl-9 pr-3.5 py-2.5 text-sm text-[#252B27] placeholder-[#788078]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45] transition-colors"
                    placeholder="you@email.com"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#252B27] mb-1.5">{t('phone')}</label>
                <div className="relative">
                  <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#788078]" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-white border border-[#E5E9E5] rounded-lg pl-9 pr-3.5 py-2.5 text-sm text-[#252B27] placeholder-[#788078]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45] transition-colors"
                    placeholder="+91 98765 43210"
                    required
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#252B27] mb-1.5">{t('password')}</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#788078]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-white border border-[#E5E9E5] rounded-lg pl-9 pr-10 py-2.5 text-sm text-[#252B27] placeholder-[#788078]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45] transition-colors"
                  placeholder="••••••••"
                  required
                  minLength={6}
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
              className="w-full bg-[#245C45] hover:bg-[#1D4B38] text-white font-medium text-sm py-2.5 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#245C45]/40"
            >
              {loading ? (
                <div className="animate-spin h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />
              ) : (
                <>
                  {t('register')}
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          <p className="text-center text-[#788078] text-xs mt-5">
            {t('has_account')}{' '}
            <Link to="/login" className="text-[#245C45] hover:underline font-medium">
              {t('login')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Register;
