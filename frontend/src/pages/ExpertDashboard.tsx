import React, { useState } from 'react';
import {
  MessageCircle, CheckCircle, Clock, Send,
  User, Sprout, Eye, ChevronRight,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import StatsCard from '../components/common/StatsCard';
import VoiceAssistant from '../components/speech/VoiceAssistant';
import FarmMap from '../components/maps/FarmMap';
import toast from 'react-hot-toast';

// Mock advisory data
const mockAdvisories = [
  {
    id: '1', farmerId: 'F001', farmerName: 'Ramesh Kumar',
    query: 'My rice leaves are turning yellow from tips. What could be the issue?',
    cropType: 'Rice', location: { lat: 17.3, lng: 78.5 },
    soilData: { nitrogen: 45, phosphorus: 30, potassium: 55, pH: 6.2, moisture: 38 },
    status: 'pending' as const, createdAt: new Date(Date.now() - 3600000),
  },
  {
    id: '2', farmerId: 'F002', farmerName: 'Lakshmi Devi',
    query: 'When is the best time to sow cotton in our region? Soil is red clay type.',
    cropType: 'Cotton', location: { lat: 16.5, lng: 79.2 },
    soilData: { nitrogen: 70, phosphorus: 55, potassium: 40, pH: 7.1, moisture: 55 },
    status: 'pending' as const, createdAt: new Date(Date.now() - 7200000),
  },
  {
    id: '3', farmerId: 'F003', farmerName: 'Venkata Rao',
    query: 'Which fertilizer should I use for groundnut at pegging stage?',
    cropType: 'Groundnut', location: { lat: 15.8, lng: 78.0 },
    soilData: { nitrogen: 90, phosphorus: 40, potassium: 35, pH: 6.8, moisture: 42 },
    status: 'resolved' as const, createdAt: new Date(Date.now() - 86400000),
    response: 'Apply Gypsum at 500 kg/ha at pegging stage. Also apply a foliar spray of DAP 2% to improve pod filling.',
  },
];

const ExpertDashboard: React.FC = () => {
  const { t } = useLanguage();
  const { user, profile } = useAuth();
  const [advisories, setAdvisories] = useState(mockAdvisories);
  const [selectedAdvisory, setSelectedAdvisory] = useState<typeof mockAdvisories[0] | null>(null);
  const [responseText, setResponseText] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'resolved'>('all');

  const filteredAdvisories = advisories.filter(
    (a) => filter === 'all' || a.status === filter
  );

  const pendingCount = advisories.filter((a) => a.status === 'pending').length;
  const resolvedCount = advisories.filter((a) => a.status === 'resolved').length;

  const handleRespond = () => {
    if (!selectedAdvisory || !responseText.trim()) {
      toast.error('Please write a response');
      return;
    }

    setAdvisories((prev) =>
      prev.map((a) =>
        a.id === selectedAdvisory.id
          ? { ...a, status: 'resolved' as const, response: responseText }
          : a
      )
    );
    setSelectedAdvisory({ ...selectedAdvisory, status: 'resolved', response: responseText });
    setResponseText('');
    toast.success('Response sent to farmer!');
  };

  return (
    <div className="space-y-6 pt-2">
      {!user && (
        <div className="rounded-2xl border border-amber-300/60 bg-amber-500/10 backdrop-blur-md px-4 py-3 text-xs font-medium text-amber-900 flex items-center gap-2">
          <Clock size={15} className="shrink-0 text-amber-700" />
          <span>{t('demo_mode_banner')}</span>
        </div>
      )}
      {/* Header */}
      <div className="liquid-glass-elevated rounded-[28px] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#245C45]/80 mb-1">
            {t('agronomist_console')}
          </p>
          <h2 className="text-2xl font-bold text-[#1A201C] tracking-tight">
            {t('welcome_expert')}, {profile?.name || 'Expert'}
          </h2>
          <p className="text-[#5C665E] text-sm mt-0.5">{t('expert_subtitle')}</p>
        </div>
        <span className="text-xs font-semibold px-3.5 py-2 rounded-full bg-emerald-500/12 text-[#1D4B38] border border-emerald-500/20">
          {t('agronomist_console')}
        </span>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title={t('total_queries')} value={advisories.length} icon={<MessageCircle size={18} />} color="emerald" />
        <StatsCard title={t('pending')} value={pendingCount} icon={<Clock size={18} />} color="amber" trend={pendingCount > 0 ? 'up' : 'neutral'} trendValue={`${pendingCount} new`} />
        <StatsCard title={t('resolved')} value={resolvedCount} icon={<CheckCircle size={18} />} color="emerald" />
        <StatsCard title={t('farmers_helped')} value={resolvedCount} icon={<User size={18} />} color="blue" />
      </div>

      {/* Filter + List (iOS Split View) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Advisory List */}
        <div className="lg:col-span-1 liquid-glass rounded-[28px] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-[#1A201C]">{t('queries_heading')}</h3>
            <div className="flex gap-1 bg-black/[0.04] rounded-full p-1">
              {(['all', 'pending', 'resolved'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`ios-pressable px-3 py-1 rounded-full text-xs font-semibold transition-all capitalize ${
                    filter === f ? 'bg-white text-[#1D4B38] shadow-xs' : 'text-[#5C665E] hover:text-[#1A201C]'
                  }`}
                >
                  {f === 'all' ? t('filter_all') : t(f)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            {filteredAdvisories.map((advisory) => (
              <button
                key={advisory.id}
                onClick={() => setSelectedAdvisory(advisory)}
                className={`ios-pressable w-full text-left p-3.5 rounded-2xl border transition-all ${
                  selectedAdvisory?.id === advisory.id
                    ? 'bg-emerald-500/12 border-[#245C45]/40 shadow-xs'
                    : 'bg-white/60 border-white/80 hover:bg-white/90'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold text-[#1A201C]">{advisory.farmerName}</span>
                  <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-semibold capitalize ${
                    advisory.status === 'pending' ? 'bg-amber-500/12 text-amber-800 border border-amber-400/30' : 'bg-emerald-500/12 text-[#1D4B38] border border-emerald-500/20'
                  }`}>
                    {advisory.status}
                  </span>
                </div>
                <p className="text-xs text-[#5C665E] line-clamp-2">{advisory.query}</p>
                <div className="flex items-center gap-2 mt-2 text-[10px] text-[#5C665E]">
                  <Sprout size={10} className="text-[#245C45]" /> {advisory.cropType}
                  <span>•</span>
                  <Clock size={10} /> {advisory.createdAt.toLocaleTimeString()}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Detail View */}
        <div className="lg:col-span-2 liquid-glass rounded-[28px] p-5 sm:p-6">
          {selectedAdvisory ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E9E5]">
                <h3 className="text-base font-semibold text-[#252B27] flex items-center gap-2">
                  <Eye size={17} className="text-[#245C45]" />
                  Query Detail
                </h3>
                <span className={`text-xs px-2.5 py-1 rounded-md font-medium capitalize ${
                  selectedAdvisory.status === 'pending' ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-[#EDF3F0] text-[#245C45] border border-[#245C45]/20'
                }`}>
                  {selectedAdvisory.status}
                </span>
              </div>

              {/* Farmer Info */}
              <div className="bg-[#F7F8F6] border border-[#E5E9E5] rounded-xl p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 bg-[#245C45] rounded-full flex items-center justify-center text-white text-sm font-semibold">
                    {selectedAdvisory.farmerName[0]}
                  </div>
                  <div>
                    <p className="font-medium text-sm text-[#252B27]">{selectedAdvisory.farmerName}</p>
                    <p className="text-xs text-[#788078]">Crop: {selectedAdvisory.cropType}</p>
                  </div>
                </div>
                <p className="text-sm text-[#252B27] bg-white border border-[#E5E9E5] rounded-lg p-3">{selectedAdvisory.query}</p>
              </div>

              {/* Soil Data */}
              <div className="bg-[#F7F8F6] border border-[#E5E9E5] rounded-xl p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#788078] mb-3">{t('soil_data')}</h4>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {Object.entries(selectedAdvisory.soilData).map(([key, val]) => (
                    <div key={key} className="bg-white border border-[#E5E9E5] rounded-lg p-2.5 text-center">
                      <p className="text-base font-semibold text-[#252B27]">{val}</p>
                      <p className="text-[11px] text-[#788078] capitalize">{key}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Map */}
              <FarmMap
                initialLat={selectedAdvisory.location.lat}
                initialLng={selectedAdvisory.location.lng}
                height="200px"
                markers={[{ lat: selectedAdvisory.location.lat, lng: selectedAdvisory.location.lng, label: selectedAdvisory.farmerName + "'s Farm" }]}
              />

              {/* Response */}
              {selectedAdvisory.status === 'resolved' && selectedAdvisory.response ? (
                <div className="bg-[#EDF3F0] border border-[#245C45]/20 rounded-xl p-4">
                  <h4 className="text-xs font-semibold text-[#245C45] uppercase tracking-wider mb-1.5">Your Response</h4>
                  <p className="text-sm text-[#252B27]">{selectedAdvisory.response}</p>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-semibold text-[#252B27]">{t('respond')}</h4>
                    <VoiceAssistant onTranscript={setResponseText} textToSpeak={responseText} />
                  </div>
                  <textarea
                    value={responseText}
                    onChange={(e) => setResponseText(e.target.value)}
                    rows={4}
                    className="w-full bg-white border border-[#E5E9E5] rounded-lg px-3.5 py-2.5 text-sm text-[#252B27] placeholder-[#788078]/60 focus:outline-none focus:ring-2 focus:ring-[#245C45]/20 focus:border-[#245C45] transition-colors resize-none"
                    placeholder="Write your expert advice here..."
                  />
                  <button
                    onClick={handleRespond}
                    className="mt-3 w-full bg-[#245C45] hover:bg-[#1D4B38] text-white font-medium text-sm py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#245C45]/40"
                  >
                    <Send size={16} />
                    Send Response
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-96 text-[#788078]">
              <MessageCircle size={40} className="mb-3 opacity-40 text-[#245C45]" />
              <p className="text-sm">Select a query from the list to view details</p>
              <ChevronRight size={16} className="mt-1.5 opacity-60" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ExpertDashboard;
