import React from 'react';
import { GameNotification } from '../types/prison';

interface NotificationFeedProps {
  notifications: GameNotification[];
}

export const NotificationFeed: React.FC<NotificationFeedProps> = ({ notifications }) => {
  const recent = notifications.slice(0, 5);
  if (recent.length === 0) return null;

  return (
    <div className="pointer-events-none flex flex-col gap-1.5 w-80">
      {recent.map((n) => {
        const border =
          n.severity === 'alert'
            ? 'border-l-red-500 border-red-800/60 text-red-100'
            : n.severity === 'warning'
            ? 'border-l-amber-400 border-amber-700/50 text-amber-100'
            : n.severity === 'good'
            ? 'border-l-emerald-400 border-emerald-800/50 text-emerald-100'
            : 'border-l-slate-400 border-slate-700/80 text-slate-200';
        const tag =
          n.severity === 'alert'
            ? 'ALERT'
            : n.severity === 'warning'
            ? 'WARN'
            : n.severity === 'good'
            ? 'LOG'
            : 'DISPATCH';
        return (
          <div
            key={n.id}
            className={`prison-panel border-l-4 rounded-r-sm px-2.5 py-1.5 text-[11px] ${border}`}
          >
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="prison-mono text-[9px] font-bold px-1 py-0.2 bg-black/50 border border-white/10 text-amber-300">
                {tag}
              </span>
              <span className="prison-mono text-[10px] opacity-65">
                {n.timeStr}
              </span>
            </div>
            <div className="leading-snug">{n.message}</div>
          </div>
        );
      })}
    </div>
  );
};
