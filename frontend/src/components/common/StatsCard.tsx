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
  emerald: 'bg-emerald-500/12 text-[#245C45]',
  blue: 'bg-sky-500/12 text-sky-700',
  amber: 'bg-amber-500/14 text-amber-700',
  red: 'bg-red-500/12 text-red-700',
  purple: 'bg-indigo-500/12 text-indigo-700',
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
    <div className="liquid-glass ios-parallax-card rounded-3xl p-5">
      <div className="flex items-start justify-between mb-3.5">
        <div className={`p-2.5 rounded-2xl backdrop-blur-xs ${iconTone}`}>{icon}</div>
        {trend && (
          <div
            className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
              trend === 'up'
                ? 'bg-emerald-500/12 text-[#245C45]'
                : trend === 'down'
                ? 'bg-red-500/12 text-red-700'
                : 'bg-black/[0.04] text-[#5E6861]'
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

      <p className="text-2xl font-semibold text-[#1D231F] tracking-tight tabular-nums mb-0.5">{value}</p>
      <p className="text-xs text-[#5E6861] font-medium">{title}</p>
    </div>
  );
};

export default StatsCard;
