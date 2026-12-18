import React from 'react';
import { GameNotification } from '../types/prison';

interface NotificationFeedProps {
  notifications: GameNotification[];
}

export const NotificationFeed: React.FC<NotificationFeedProps> = ({ notifications }) => {
  const recent = notifications.slice(0, 5);
  if (recent.length === 0) return null;

  return (
    <div className="pointer-events-none flex flex-col gap-1 w-72">
      {recent.map((n) => {
        const border =
          n.severity === 'alert'
            ? 'border-l-red-500 bg-red-950/80 text-red-100'
            : n.severity === 'warning'
            ? 'border-l-amber-400 bg-slate-900/85 text-amber-100'
            : n.severity === 'good'
            ? 'border-l-emerald-400 bg-slate-900/85 text-emerald-100'
            : 'border-l-sky-400 bg-slate-900/80 text-slate-200';
        return (
          <div
            key={n.id}
            className={`border-l-4 rounded-r-md px-2.5 py-1.5 text-[11px] backdrop-blur-sm shadow-md ${border}`}
          >
            <span className="font-mono text-[10px] opacity-70 mr-1.5">
              {n.timeStr}
            </span>
            <span>{n.message}</span>
          </div>
        );
      })}
    </div>
  );
};
