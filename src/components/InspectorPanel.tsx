import React from 'react';
import {
  X,
  Video,
  Search,
  Lock,
  AlertTriangle,
  Sparkles,
  User,
} from 'lucide-react';
import { Inmate, InmateNeeds, StaffMember } from '../types/prison';

interface InspectorPanelProps {
  inmate: Inmate | null;
  staff: StaffMember | null;
  isFollowing: boolean;
  onToggleFollow: () => void;
  onClose: () => void;
  onSearchInmate: (id: string) => void;
  onPunishInmate: (id: string, hours: number) => void;
  onOpenProfile?: (id: string) => void;
}

const NEED_LABELS: Array<{ key: keyof InmateNeeds; label: string }> = [
  { key: 'hunger', label: 'Hunger' },
  { key: 'sleep', label: 'Sleep' },
  { key: 'hygiene', label: 'Hygiene' },
  { key: 'bladder', label: 'Bladder' },
  { key: 'freedom', label: 'Freedom' },
  { key: 'recreation', label: 'Recreation' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  inmate,
  staff,
  isFollowing,
  onToggleFollow,
  onClose,
  onSearchInmate,
  onPunishInmate,
  onOpenProfile,
}) => {
  if (!inmate && !staff) return null;

  if (staff) {
    return (
      <aside className="pointer-events-auto w-72 prison-panel rounded-sm overflow-hidden text-xs">
        <div className="prison-hazard-bar" />
        <div className="p-3.5">
        <div className="flex items-start justify-between border-b border-slate-700/80 pb-2.5">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-sm bg-amber-500/15 border border-amber-500/50 flex items-center justify-center">
              <User className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="prison-heading font-extrabold text-base text-slate-100">{staff.name}</h3>
              <span className="prison-mono uppercase text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-amber-500/20 border border-amber-500/40 text-amber-300">
                {staff.role}
              </span>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 space-y-2.5">
          <div className="prison-inset rounded-sm p-2.5">
            <div className="text-[10px] prison-heading text-slate-400 font-bold">
              Duty Assignment
            </div>
            <div className="text-slate-100 font-medium mt-0.5">{staff.thought}</div>
            <div className="text-[11px] prison-mono text-slate-400 mt-1">
              LOC: F{staff.floor + 1} [{Math.round(staff.x)}, {Math.round(staff.z)}]
            </div>
          </div>

          <button
            onClick={onToggleFollow}
            className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-sm prison-heading font-bold transition ${
              isFollowing
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>{isFollowing ? 'Following (Click to Stop)' : 'Follow Staff Cam'}</span>
          </button>
        </div>
        </div>
      </aside>
    );
  }

  if (!inmate) return null;

  const secBadge =
    inmate.security === 'max'
      ? 'bg-red-500/25 text-red-300 border-red-500/40'
      : inmate.security === 'med'
      ? 'bg-orange-500/25 text-orange-300 border-orange-500/40'
      : 'bg-amber-500/25 text-amber-300 border-amber-500/40';

  const moodColor =
    inmate.mood >= 65
      ? 'text-emerald-400'
      : inmate.mood >= 40
      ? 'text-amber-400'
      : 'text-rose-400';

  return (
    <aside className="pointer-events-auto w-80 prison-panel rounded-sm overflow-hidden text-xs max-h-[75vh] flex flex-col">
      <div
        className={
          inmate.status === 'fighting' || inmate.status === 'solitary' || inmate.status === 'lockdown'
            ? 'prison-hazard-red shrink-0'
            : 'prison-hazard-bar shrink-0'
        }
      />
      <div className="p-3.5 overflow-y-auto">
      {/* Header */}
      <div className="flex items-start justify-between border-b border-slate-700/80 pb-2.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="prison-mono text-amber-400 font-bold">{inmate.code}</span>
            <h3 className="prison-heading font-extrabold text-base text-slate-100">{inmate.name}</h3>
          </div>
          <div className="flex items-center gap-1.5 mt-1">
            <span className={`uppercase text-[10px] font-bold px-1.5 py-0.5 rounded-sm border ${secBadge}`}>
              {inmate.security} sec
            </span>
            <span className="text-slate-400">Age {inmate.age}</span>
            <span className="text-slate-500">·</span>
            <span className={`font-bold ${moodColor}`}>Mood {inmate.mood}%</span>
          </div>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Thought & Status */}
      <div className="mt-2.5 prison-inset rounded-sm p-2.5">
        <div className="flex items-center justify-between text-[10px] prison-mono uppercase text-slate-400 font-semibold">
          <span>STATUS: {inmate.status.replace('_', ' ')}</span>
          <span>TIER {inmate.floor + 1}</span>
        </div>
        <div className="text-amber-200 italic mt-1">“{inmate.thought}”</div>
      </div>

      {/* Rap Sheet & Traits */}
      <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
        <div className="prison-inset rounded-sm p-2">
          <div className="text-slate-400 text-[10px] uppercase">Conviction</div>
          <div className="font-semibold text-slate-100">{inmate.crime}</div>
        </div>
        <div className="prison-inset rounded-sm p-2">
          <div className="text-slate-400 text-[10px] uppercase">Sentence</div>
          <div className="font-semibold text-slate-100">
            {inmate.servedDays} / {inmate.sentenceDays} days
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        {inmate.traits.map((t) => (
          <span
            key={t}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-indigo-200 text-[10px]"
          >
            <Sparkles className="w-2.5 h-2.5" />
            {t}
          </span>
        ))}
      </div>

      {/* Sims-style Needs */}
      <div className="mt-3 space-y-1.5">
        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
          Inmate Needs
        </div>
        {NEED_LABELS.map(({ key, label }) => {
          const val = Math.round(inmate.needs[key]);
          const barColor =
            val >= 60 ? 'bg-emerald-500' : val >= 32 ? 'bg-amber-500' : 'bg-rose-500';
          return (
            <div key={key} className="space-y-0.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">{label}</span>
                <span className="font-mono text-slate-400">{val}%</span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${barColor}`}
                  style={{ width: `${val}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Actions */}
      <div className="mt-3.5 space-y-1.5 pt-2.5 border-t border-slate-700/80">
        {onOpenProfile && (
          <button
            onClick={() => onOpenProfile(inmate.id)}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-sm prison-heading font-bold transition bg-slate-800 hover:bg-slate-700 border border-amber-500/50 text-amber-200"
          >
            <User className="w-4 h-4" />
            <span>Inmate Dossier</span>
          </button>
        )}

        <button
          onClick={onToggleFollow}
          className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-sm prison-heading font-bold transition ${
            isFollowing
              ? 'bg-amber-500 text-slate-950'
              : 'bg-amber-600 hover:bg-amber-500 text-slate-950'
          }`}
        >
          <Video className="w-4 h-4" />
          <span>{isFollowing ? 'Following Inmate (Stop)' : 'Follow Inmate Camera'}</span>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => onSearchInmate(inmate.id)}
            className="flex items-center justify-center gap-1 py-1.5 rounded-sm bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-medium"
          >
            <Search className="w-3.5 h-3.5 text-amber-400" />
            <span>Search</span>
          </button>
          <button
            onClick={() => onPunishInmate(inmate.id, 4)}
            className="flex items-center justify-center gap-1 py-1.5 rounded-sm bg-rose-950/70 hover:bg-rose-900/80 border border-rose-700/60 text-rose-200 font-medium"
          >
            <Lock className="w-3.5 h-3.5 text-rose-400" />
            <span>Lockup 4h</span>
          </button>
        </div>

        {inmate.misbehaviorCount > 0 && (
          <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-950/40 border border-amber-800/50 rounded-sm px-2 py-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Infractions: {inmate.misbehaviorCount}</span>
          </div>
        )}
      </div>
      </div>
    </aside>
  );
};
