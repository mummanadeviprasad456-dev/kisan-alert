import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Users, Bell, Shield, BarChart3, Send, Trash2,
  UserCheck, UserX, AlertTriangle, Activity, Globe,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import StatsCard from '../components/common/StatsCard';
import toast from 'react-hot-toast';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || '/api';

// Mock data
const mockUsers = [
  { uid: '1', name: 'Ramesh Kumar', email: 'ramesh@example.com', role: 'farmer' as const, phone: '+919876543210', status: 'active' },
  { uid: '2', name: 'Dr. Priya Sharma', email: 'priya@example.com', role: 'expert' as const, phone: '+919876543211', status: 'active' },
  { uid: '3', name: 'Lakshmi Devi', email: 'lakshmi@example.com', role: 'farmer' as const, phone: '+919876543212', status: 'active' },
  { uid: '4', name: 'Venkata Rao', email: 'venkata@example.com', role: 'farmer' as const, phone: '+919876543213', status: 'active' },
  { uid: '5', name: 'Dr. Suresh Reddy', email: 'suresh@example.com', role: 'expert' as const, phone: '+919876543214', status: 'inactive' },
  { uid: '6', name: 'Anjali Kumari', email: 'anjali@example.com', role: 'farmer' as const, phone: '+919876543215', status: 'active' },
];

const mockAlerts: Array<{
  id: string;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  createdAt: Date;
}> = [];

const AdminDashboard: React.FC = () => {
  const { t } = useLanguage();
  const { user, profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname.split('/').pop() || 'overview';
  const activeTab = (path === 'dashboard' || path === 'overview') ? 'overview' : path;
  const [users, setUsers] = useState(mockUsers);
  const [alerts, setAlerts] = useState(mockAlerts);
  const [userFilter, setUserFilter] = useState<'all' | 'farmer' | 'expert'>('all');

  // New alert form
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMessage, setAlertMessage] = useState('');
  const [alertSeverity, setAlertSeverity] = useState<'info' | 'warning' | 'critical'>('warning');

  const filteredUsers = users.filter((u) => userFilter === 'all' || u.role === userFilter);
  const farmers = users.filter((u) => u.role === 'farmer');
  const experts = users.filter((u) => u.role === 'expert');

  const handleBroadcastAlert = async () => {
    if (!user) {
      toast.error(t('demo_mode_banner'));
      return;
    }
    if (!alertTitle.trim() || !alertMessage.trim()) {
      toast.error('Please fill in all fields');
      return;
    }

    try {
      const phones = farmers.map((f) => f.phone);
      await axios.post(`${API_URL}/sms/bulk`, {
        phones,
        alertTitle,
        alertMessage,
      });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to broadcast alert');
      return;
    }

    setAlerts([
      {
        id: Date.now().toString(),
        type: 'system',
        severity: alertSeverity,
        title: alertTitle,
        message: alertMessage,
        createdAt: new Date(),
      },
      ...alerts,
    ]);

    toast.success(`Alert broadcast to ${farmers.length} farmers!`);
    setAlertTitle('');
    setAlertMessage('');
  };

  const toggleUserStatus = (uid: string) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.uid === uid ? { ...u, status: u.status === 'active' ? 'inactive' : 'active' } : u
      )
    );
    toast.success('User status updated');
  };

  const severityColors: Record<string, string> = {
    info: 'bg-[#F7F8F6] text-[#252B27] border-[#E5E9E5]',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    critical: 'bg-red-50 text-red-800 border-red-200',
  };

  return (
    <div className="space-y-6 pt-2">
      {!user && (
        <div className="rounded-2xl border border-amber-300/60 bg-amber-500/10 backdrop-blur-md px-4 py-3 text-xs font-medium text-amber-900 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0 text-amber-700" />
          <span>{t('demo_mode_banner')}</span>
        </div>
      )}
      {/* Header */}
      <div className="liquid-glass-elevated rounded-[28px] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#245C45]/80 mb-1">
            {t('system_administration')}
          </p>
          <h2 className="text-2xl font-bold text-[#1A201C] tracking-tight">
            {t('welcome_admin')}, {profile?.name || 'Admin'}
          </h2>
          <p className="text-[#5C665E] text-sm mt-0.5">{t('admin_subtitle')}</p>
        </div>
        <span className="text-xs font-semibold px-3.5 py-2 rounded-full bg-emerald-500/12 text-[#1D4B38] border border-emerald-500/20">
          {t('system_administration')}
        </span>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title={t('total_farmers')} value={farmers.length} icon={<Users size={18} />} color="emerald" trend="up" trendValue="+3" />
        <StatsCard title={t('total_experts')} value={experts.length} icon={<Shield size={18} />} color="blue" />
        <StatsCard title={t('active_alerts')} value={alerts.length} icon={<Bell size={18} />} color="amber" />
        <StatsCard title={t('queries_today')} value={12} icon={<Activity size={18} />} color="emerald" trend="up" trendValue="+5" />
      </div>

      {/* Floating Segmented Tab Capsule */}
      <div className="liquid-glass-subtle rounded-full p-1.5 inline-flex flex-wrap gap-1.5">
        {[
          { id: 'overview', icon: BarChart3, label: t('overview_tab') },
          { id: 'users', icon: Users, label: t('manage_users') },
          { id: 'alerts', icon: Bell, label: t('broadcast_alert') },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => navigate(tab.id === 'overview' ? '/dashboard' : `/dashboard/${tab.id}`)}
            className={`ios-pressable flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
              activeTab === tab.id
                ? 'bg-[#245C45] text-white shadow-sm'
                : 'text-[#5C665E] hover:text-[#1A201C] hover:bg-white/60'
            }`}
          >
            <tab.icon size={15} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* ─── OVERVIEW TAB ────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Alerts */}
          <div className="liquid-glass rounded-[28px] p-5 sm:p-6">
            <h3 className="text-base font-semibold text-[#1A201C] mb-4 flex items-center gap-2">
              <Bell size={17} className="text-amber-700" /> Recent Alerts
            </h3>
            <div className="space-y-3">
              {alerts.slice(0, 5).map((alert) => (
                <div key={alert.id} className={`p-3.5 rounded-2xl border backdrop-blur-md ${severityColors[alert.severity]}`}>
                  <div className="flex items-center justify-between mb-1">
                    <h4 className="font-semibold text-sm">{alert.title}</h4>
                    <span className="text-[10px] uppercase font-semibold">{alert.severity}</span>
                  </div>
                  <p className="text-xs opacity-90">{alert.message}</p>
                  <p className="text-[10px] opacity-70 mt-1.5">{alert.createdAt.toLocaleString()}</p>
                </div>
              ))}
            </div>
          </div>

          {/* User Distribution */}
          <div className="liquid-glass rounded-[28px] p-5 sm:p-6">
            <h3 className="text-base font-semibold text-[#252B27] mb-4 flex items-center gap-2">
              <Globe size={17} className="text-[#245C45]" /> System Overview
            </h3>
            <div className="space-y-3.5">
              <div className="bg-[#F7F8F6] border border-[#E5E9E5] rounded-lg p-3.5">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-medium text-[#5C665E]">Farmers</span>
                  <span className="text-sm font-semibold text-[#252B27]">{farmers.length}</span>
                </div>
                <div className="h-2 bg-[#E5E9E5] rounded-full overflow-hidden">
                  <div className="h-full bg-[#245C45] rounded-full transition-all" style={{ width: `${(farmers.length / users.length) * 100}%` }} />
                </div>
              </div>
              <div className="bg-[#F7F8F6] border border-[#E5E9E5] rounded-lg p-3.5">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-medium text-[#5C665E]">Experts</span>
                  <span className="text-sm font-semibold text-[#252B27]">{experts.length}</span>
                </div>
                <div className="h-2 bg-[#E5E9E5] rounded-full overflow-hidden">
                  <div className="h-full bg-[#245C45]/75 rounded-full transition-all" style={{ width: `${(experts.length / users.length) * 100}%` }} />
                </div>
              </div>
              <div className="bg-[#F7F8F6] border border-[#E5E9E5] rounded-lg p-3.5">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-medium text-[#5C665E]">Active Users</span>
                  <span className="text-sm font-semibold text-[#252B27]">{users.filter((u) => u.status === 'active').length}</span>
                </div>
                <div className="h-2 bg-[#E5E9E5] rounded-full overflow-hidden">
                  <div className="h-full bg-[#245C45]/55 rounded-full transition-all" style={{ width: `${(users.filter((u) => u.status === 'active').length / users.length) * 100}%` }} />
                </div>
              </div>

              {/* Platform stats */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="bg-[#EDF3F0] rounded-lg p-3.5 text-center border border-[#245C45]/15">
                  <p className="text-xl font-semibold text-[#245C45]">156</p>
                  <p className="text-xs text-[#5C665E]">Total Queries</p>
                </div>
                <div className="bg-[#F7F8F6] rounded-lg p-3.5 text-center border border-[#E5E9E5]">
                  <p className="text-xl font-semibold text-[#252B27]">89%</p>
                  <p className="text-xs text-[#5C665E]">Resolution Rate</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── USERS TAB ───────────────────────────────────────── */}
      {activeTab === 'users' && (
        <div className="liquid-glass rounded-[28px] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="text-base font-semibold text-[#1A201C] flex items-center gap-2">
              <Users size={17} className="text-[#245C45]" /> {t('manage_users')}
            </h3>
            <div className="flex gap-1 bg-black/[0.04] rounded-full p-1">
              {(['all', 'farmer', 'expert'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setUserFilter(f)}
                  className={`ios-pressable px-3.5 py-1 rounded-full text-xs font-semibold transition-all capitalize ${
                    userFilter === f ? 'bg-white text-[#1D4B38] shadow-xs' : 'text-[#5C665E] hover:text-[#1A201C]'
                  }`}
                >
                  {f === 'all' ? 'All' : t(f)}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[#E5E9E5]">
                  <th className="text-left py-2.5 px-4 text-xs font-medium text-[#788078] uppercase tracking-wider">User</th>
                  <th className="text-left py-2.5 px-4 text-xs font-medium text-[#788078] uppercase tracking-wider">{t('role')}</th>
                  <th className="text-left py-2.5 px-4 text-xs font-medium text-[#788078] uppercase tracking-wider">{t('phone')}</th>
                  <th className="text-left py-2.5 px-4 text-xs font-medium text-[#788078] uppercase tracking-wider">Status</th>
                  <th className="text-right py-2.5 px-4 text-xs font-medium text-[#788078] uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9E5]">
                {filteredUsers.map((user) => (
                  <tr key={user.uid} className="hover:bg-[#F7F8F6] transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#EDF3F0] border border-[#245C45]/20 flex items-center justify-center text-[#245C45] text-xs font-semibold">
                          {user.name[0]}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-[#252B27]">{user.name}</p>
                          <p className="text-xs text-[#788078]">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-xs px-2 py-0.5 rounded-md font-medium capitalize bg-[#F7F8F6] border border-[#E5E9E5] text-[#252B27]">
                        {user.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-sm text-[#788078]">{user.phone}</td>
                    <td className="py-3 px-4">
                      <span className={`text-xs px-2 py-0.5 rounded-md font-medium capitalize ${
                        user.status === 'active'
                          ? 'bg-[#EDF3F0] text-[#245C45] border border-[#245C45]/20'
                          : 'bg-red-50 text-red-700 border border-red-200'
                      }`}>
                        {user.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => toggleUserStatus(user.uid)}
                        className={`p-1.5 rounded-lg transition-colors ${
                          user.status === 'active'
                            ? 'hover:bg-red-50 text-[#788078] hover:text-red-700'
                            : 'hover:bg-[#EDF3F0] text-[#788078] hover:text-[#245C45]'
                        }`}
                        title={user.status === 'active' ? 'Deactivate' : 'Activate'}
                      >
                        {user.status === 'active' ? <UserX size={16} /> : <UserCheck size={16} />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── ALERTS TAB ──────────────────────────────────────── */}
      {activeTab === 'alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create Alert */}
          <div className="liquid-glass rounded-[28px] p-5 sm:p-6">
            <h3 className="text-base font-semibold text-[#1A201C] mb-4 flex items-center gap-2">
              <AlertTriangle size={17} className="text-amber-700" /> {t('broadcast_alert')}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#1A201C] mb-1.5">Severity</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['info', 'warning', 'critical'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setAlertSeverity(sev)}
                      className={`ios-pressable py-2 rounded-full text-xs font-semibold capitalize transition-all border ${
                        alertSeverity === sev ? severityColors[sev] : 'bg-white/70 text-[#5C665E] border-black/[0.08]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#252B27] mb-1.5">{t('alert_title')}</label>
                <input
                  type="text"
                  value={alertTitle}
                  onChange={(e) => setAlertTitle(e.target.value)}
                  className="w-full bg-white border border-[#E5E9E5] rounded-lg px-3.5 py-2.5 text-sm text-[#252B27] placeholder-[#788078]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45] transition-colors"
                  placeholder="e.g., Heavy Rainfall Warning"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#252B27] mb-1.5">{t('alert_message')}</label>
                <textarea
                  value={alertMessage}
                  onChange={(e) => setAlertMessage(e.target.value)}
                  rows={4}
                  className="w-full bg-white border border-[#E5E9E5] rounded-lg px-3.5 py-2.5 text-sm text-[#252B27] placeholder-[#788078]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45] transition-colors resize-none"
                  placeholder="Detailed alert message..."
                />
              </div>
              <button
                onClick={handleBroadcastAlert}
                className="w-full bg-[#245C45] hover:bg-[#1D4B38] text-white font-medium text-sm py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#245C45]/40"
              >
                <Send size={16} />
                {t('send_alert')} ({farmers.length} {t('farmer')}s)
              </button>
            </div>
          </div>

          {/* Alert History */}
          <div className="bg-white border border-[#E5E9E5] rounded-xl p-5 shadow-xs">
            <h3 className="text-base font-semibold text-[#252B27] mb-4">Alert History</h3>
            <div className="space-y-3 max-h-[500px] overflow-y-auto">
              {alerts.map((alert) => (
                <div key={alert.id} className={`p-3.5 rounded-lg border ${severityColors[alert.severity]}`}>
                  <div className="flex items-center justify-between mb-1">
                    <h4 className="font-medium text-sm">{alert.title}</h4>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase font-semibold">{alert.severity}</span>
                      <button
                        onClick={() => setAlerts((prev) => prev.filter((a) => a.id !== alert.id))}
                        aria-label="Delete alert"
                        className="p-1 rounded-md hover:bg-black/5 opacity-60 hover:opacity-100 transition-opacity"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs opacity-90">{alert.message}</p>
                  <p className="text-[10px] opacity-70 mt-1.5">{alert.createdAt.toLocaleString()}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
