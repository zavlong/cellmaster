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
            ? 'border-l-[#8c1d18] text-[#1c1813]'
            : n.severity === 'warning'
            ? 'border-l-[#b45309] text-[#1c1813]'
            : n.severity === 'good'
            ? 'border-l-[#166534] text-[#1c1813]'
            : 'border-l-[#1f3a5f] text-[#1c1813]';
        const tagStyle =
          n.severity === 'alert'
            ? 'text-[#8c1d18] border-[#8c1d18]'
            : n.severity === 'warning'
            ? 'text-[#92400e] border-[#92400e]'
            : n.severity === 'good'
            ? 'text-[#166534] border-[#166534]'
            : 'text-[#1f3a5f] border-[#1f3a5f]';
        const tag =
          n.severity === 'alert'
            ? 'ALERT'
            : n.severity === 'warning'
            ? 'WARN'
            : n.severity === 'good'
            ? 'LOG'
            : 'MEMO';
        return (
          <div
            key={n.id}
            className={`prison-panel border-l-4 rounded-none px-2.5 py-1.5 text-[11px] ${border}`}
          >
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className={`paper-stamp text-[9px] font-bold px-1 py-0.2 bg-[#faf5e9] ${tagStyle}`}>
                {tag}
              </span>
              <span className="prison-mono text-[10px] text-[#4c4335]">
                {n.timeStr}
              </span>
            </div>
            <div className="leading-snug font-medium">{n.message}</div>
          </div>
        );
      })}
    </div>
  );
};
