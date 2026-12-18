import type { ReactNode } from 'react';
import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: ReactNode;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  color?: 'emerald' | 'blue' | 'amber' | 'red' | 'purple';
}

const iconToneMap = {
  emerald: 'bg-[#245C45]/10 text-[#245C45]',
  blue: 'bg-[#F7F8F6] text-[#245C45]',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
  purple: 'bg-[#F7F8F6] text-[#252B27]',
};

const StatsCard: React.FC<StatsCardProps> = ({
  title,
  value,
  icon,
  trend,
  trendValue,
  color = 'emerald',
}) => {
  const iconTone = iconToneMap[color] || iconToneMap.emerald;

  return (
    <div className="bg-white rounded-xl border border-[#E5E9E5] p-5 shadow-xs">
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2.5 rounded-lg ${iconTone}`}>{icon}</div>
        {trend && (
          <div
            className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md ${
              trend === 'up'
                ? 'bg-[#245C45]/10 text-[#245C45]'
                : trend === 'down'
                ? 'bg-red-50 text-red-700'
                : 'bg-[#F7F8F6] text-[#788078]'
            }`}
          >
            {trend === 'up' ? (
              <TrendingUp size={12} />
            ) : trend === 'down' ? (
              <TrendingDown size={12} />
            ) : (
              <Minus size={12} />
            )}
            {trendValue}
          </div>
        )}
      </div>

      <p className="text-2xl font-semibold text-[#252B27] tracking-tight mb-0.5">{value}</p>
      <p className="text-xs text-[#788078] font-medium">{title}</p>
    </div>
  );
};

export default StatsCard;
