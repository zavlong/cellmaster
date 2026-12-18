import React, { useEffect, useState } from 'react';
import {
  X,
  Video,
  Search,
  Lock,
  AlertTriangle,
  Sparkles,
  ShieldAlert,
  MapPin,
  ArrowLeft,
  IdCard,
  Activity,
  CheckCircle2,
  Package,
} from 'lucide-react';
import { Inmate, InmateNeeds, PrisonRules } from '../types/prison';
import { CellRoomInfo } from '../engine/cellRooms';

interface InmateProfileModalProps {
  inmate: Inmate | null;
  rules: PrisonRules;
  assignedCellInfo?: CellRoomInfo | null;
  isFollowing: boolean;
  onToggleFollow: () => void;
  onSearchInmate: (id: string) => void;
  onPunishInmate: (id: string, hours: number, punishmentType?: string) => void;
  onBackToDirectory?: () => void;
  onClose: () => void;
}

type ProfileTab = 'profile' | 'needs';

const NEED_LABELS: Array<{ key: keyof InmateNeeds; label: string }> = [
  { key: 'hunger', label: 'Hunger' },
  { key: 'sleep', label: 'Sleep' },
  { key: 'hygiene', label: 'Hygiene' },
  { key: 'bladder', label: 'Bladder' },
  { key: 'freedom', label: 'Freedom' },
  { key: 'recreation', label: 'Recreation' },
];

function formatDuration(minutes: number): string {
  const totalMins = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

function formatHeight(hCm: number): string {
  const totalInches = Math.round(hCm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${hCm} cm (${feet}'${inches}")`;
}

function buildBarcodeBars(seed: string): number[] {
  const bars: number[] = [];
  for (let i = 0; i < 28; i++) {
    const ch = seed.charCodeAt(i % Math.max(1, seed.length)) || 65;
    bars.push(((ch * (i + 3)) % 3) + 1);
  }
  return bars;
}

export const InmateProfileModal: React.FC<InmateProfileModalProps> = ({
  inmate,
  rules,
  assignedCellInfo,
  isFollowing,
  onToggleFollow,
  onSearchInmate,
  onPunishInmate,
  onBackToDirectory,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>('profile');
  const [punishmentType, setPunishmentType] = useState<string>('lockdown');
  const [punishmentHours, setPunishmentHours] = useState<number>(4);

  useEffect(() => {
    setActiveTab('profile');
  }, [inmate?.id]);

  if (!inmate) return null;

  const secBadge =
    inmate.security === 'max'
      ? 'bg-red-500/25 text-red-300 border-red-500/40'
      : inmate.security === 'med'
      ? 'bg-orange-500/25 text-orange-300 border-orange-500/40'
      : 'bg-amber-500/25 text-amber-300 border-amber-500/40';

  const secLabel =
    inmate.security === 'max'
      ? 'MAX SECURITY'
      : inmate.security === 'med'
      ? 'MED SECURITY'
      : 'MIN SECURITY';

  const moodColor =
    inmate.mood >= 65
      ? 'text-emerald-400'
      : inmate.mood >= 40
      ? 'text-amber-400'
      : 'text-rose-400';

  const uniformColor =
    rules.securityRules[inmate.security]?.uniformColor ?? '#f97316';

  const hCm = inmate.heightCm ?? 175;
  const heightDisplay = formatHeight(hCm);

  const sentenceTotal = Math.max(1, inmate.sentenceDays);
  const sentencePct = Math.min(
    100,
    Math.max(0, Math.round((inmate.servedDays / sentenceTotal) * 100))
  );

  const cellText = inmate.assignedCell
    ? `Floor ${inmate.assignedCell.floor + 1} [${inmate.assignedCell.x}, ${inmate.assignedCell.z}]`
    : 'Unassigned';

  const customPunishments = rules.customPunishments ?? [];
  const punishmentOptions: Array<{ id: string; label: string }> = [
    { id: 'lockdown', label: 'Lockdown' },
    { id: 'solitary', label: 'Solitary' },
    { id: 'restricted', label: 'Restricted' },
    ...customPunishments.map((cp) => ({ id: cp.id, label: cp.label })),
  ];

  const activePunishmentLabel =
    punishmentOptions.find((p) => p.id === (inmate.punishmentType ?? 'lockdown'))
      ?.label ??
    inmate.punishmentType ??
    'lockdown';

  const handleApplyPunishment = () => {
    const clampedHours = Math.max(1, Math.min(48, Math.round(punishmentHours || 1)));
    setPunishmentHours(clampedHours);
    onPunishInmate(inmate.id, clampedHours, punishmentType);
  };

  const barcodeBars = buildBarcodeBars(inmate.code);
  const infractionLog = inmate.infractionLog ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14110d]/75 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl prison-panel rounded-none shadow-2xl overflow-hidden text-xs max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#ebe2ce] paper-rule-header shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {onBackToDirectory && (
              <button
                onClick={onBackToDirectory}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xs bg-[#faf5e9] hover:bg-[#ddd1b7] border border-[#3c3429] text-[#14110d] font-semibold text-[11px] transition shrink-0"
                title="Back to Inmate Roster"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Roster</span>
              </button>
            )}

            <div className="min-w-0">
              <div className="prison-mono text-[9px] font-bold text-[#4c4335] uppercase tracking-widest">
                FORM DOC-I7 · INDIVIDUAL INMATE CASE FILE
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="prison-mono text-[#8c1d18] font-bold text-xs">
                  {inmate.code}
                </span>
                <h2 className="prison-heading text-xl font-bold text-[#14110d] truncate">
                  {inmate.name}
                </h2>
                <span
                  className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded-xs border ${secBadge}`}
                >
                  {inmate.security.toUpperCase()}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[#4c4335]">
                <span className="capitalize">{inmate.gender ?? 'male'}</span>
                <span>·</span>
                <span>Age {inmate.age}</span>
                <span>·</span>
                <span>Tier {inmate.floor + 1}</span>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xs text-[#4c4335] hover:text-[#14110d] hover:bg-[#ddd1b7] transition shrink-0"
            aria-label="Close inmate profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Tab Switcher */}
        <div className="px-5 pt-2.5 bg-slate-900 border-b border-slate-800 flex items-center gap-2 shrink-0">
          <button
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-lg font-semibold text-xs border-b-2 transition ${
              activeTab === 'profile'
                ? 'border-sky-400 text-sky-300 bg-slate-800/70'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <IdCard className="w-3.5 h-3.5" />
            <span>Prison Profile</span>
          </button>

          <button
            onClick={() => setActiveTab('needs')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-lg font-semibold text-xs border-b-2 transition ${
              activeTab === 'needs'
                ? 'border-emerald-400 text-emerald-300 bg-slate-800/70'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Live Needs</span>
            <span className={`ml-1 font-mono font-bold ${moodColor}`}>
              {Math.round(inmate.mood)}%
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {activeTab === 'profile' ? (
            <>
              {/* Official ID Card */}
              <div className="rounded-xl border border-slate-600/80 bg-gradient-to-br from-slate-800 via-slate-800/95 to-slate-900 shadow-lg overflow-hidden">
                {/* ID Card Top Header Bar */}
                <div className="px-4 py-2 bg-slate-950/90 border-b border-slate-700/80 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: uniformColor }}
                    />
                    <span className="font-mono font-bold tracking-widest text-[10px] text-amber-400 uppercase">
                      CELLMASTER CORRECTIONS · INMATE ID CARD
                    </span>
                  </div>

                  {/* Simulated Barcode */}
                  <div
                    className="flex items-center gap-[1.5px] bg-slate-100 px-2 py-0.5 rounded-sm"
                    title={`Barcode ${inmate.code}`}
                  >
                    {barcodeBars.map((w, idx) => (
                      <span
                        key={idx}
                        className="bg-slate-950 block h-3.5"
                        style={{ width: `${w}px` }}
                      />
                    ))}
                  </div>
                </div>

                {/* ID Card Content */}
                <div className="p-4 grid grid-cols-1 md:grid-cols-[176px_1fr] gap-4 items-start">
                  {/* Left: Mugshot SVG */}
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-44 h-52 rounded-lg overflow-hidden border-2 border-slate-600 bg-slate-200 shadow-inner shrink-0">
                      <svg
                        viewBox="0 0 160 190"
                        className="w-full h-full block"
                        role="img"
                        aria-label={`Booking mugshot for ${inmate.name}`}
                      >
                        {/* Mugshot backdrop */}
                        <rect width="160" height="190" fill="#e2e8f0" />

                        {/* Height-chart ruler lines */}
                        {[
                          { y: 20, label: '195' },
                          { y: 40, label: '185' },
                          { y: 60, label: '175' },
                          { y: 80, label: '165' },
                          { y: 100, label: '155' },
                          { y: 120, label: '145' },
                          { y: 140, label: '135' },
                        ].map((tick) => (
                          <g key={tick.y}>
                            <line
                              x1="0"
                              y1={tick.y}
                              x2="160"
                              y2={tick.y}
                              stroke="#94a3b8"
                              strokeWidth="0.8"
                            />
                            <line
                              x1="0"
                              y1={tick.y + 10}
                              x2="160"
                              y2={tick.y + 10}
                              stroke="#cbd5e1"
                              strokeWidth="0.6"
                              strokeDasharray="3 3"
                            />
                            <text
                              x="4"
                              y={tick.y - 2}
                              fill="#64748b"
                              fontSize="6.5"
                              fontFamily="monospace"
                              fontWeight="bold"
                            >
                              {tick.label}
                            </text>
                            <text
                              x="140"
                              y={tick.y - 2}
                              fill="#64748b"
                              fontSize="6.5"
                              fontFamily="monospace"
                              fontWeight="bold"
                            >
                              {tick.label}
                            </text>
                          </g>
                        ))}

                        {/* Shoulders / Uniform */}
                        <path
                          d="M22,190 L28,136 Q34,118 60,114 L100,114 Q126,118 132,136 L138,190 Z"
                          fill={uniformColor}
                          stroke="#1e293b"
                          strokeWidth="1.5"
                        />
                        {/* Uniform V-neck collar */}
                        <path
                          d="M62,114 L80,134 L98,114"
                          fill="none"
                          stroke="#0f172a"
                          strokeOpacity="0.35"
                          strokeWidth="2"
                        />

                        {/* Neck */}
                        <rect
                          x="68"
                          y="96"
                          width="24"
                          height="24"
                          rx="6"
                          fill={inmate.skinTone}
                        />
                        <path
                          d="M68,104 Q80,111 92,104"
                          fill="#000000"
                          fillOpacity="0.14"
                        />

                        {/* Long hair back layer for female inmates */}
                        {inmate.gender === 'female' && (
                          <path
                            d="M46,62 Q44,108 52,126 L108,126 Q116,108 114,62 Q112,32 80,32 Q48,32 46,62 Z"
                            fill={inmate.hairColor}
                          />
                        )}

                        {/* Ears */}
                        <ellipse cx="52" cy="74" rx="4.5" ry="7.5" fill={inmate.skinTone} />
                        <ellipse cx="108" cy="74" rx="4.5" ry="7.5" fill={inmate.skinTone} />

                        {/* Face */}
                        <rect
                          x="53"
                          y="42"
                          width="54"
                          height="64"
                          rx="24"
                          fill={inmate.skinTone}
                          stroke="#0f172a"
                          strokeOpacity="0.15"
                          strokeWidth="1"
                        />

                        {/* Hair top */}
                        <path
                          d="M52,64 Q52,35 80,35 Q108,35 108,64 Q103,50 88,49 Q70,48 52,64 Z"
                          fill={inmate.hairColor}
                        />

                        {/* Eyebrows */}
                        <path
                          d="M61,64 Q67,61 73,63"
                          fill="none"
                          stroke={inmate.hairColor}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                        <path
                          d="M87,63 Q93,61 99,64"
                          fill="none"
                          stroke={inmate.hairColor}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />

                        {/* Eyes */}
                        <ellipse cx="67" cy="71" rx="3.8" ry="2.6" fill="#ffffff" />
                        <circle cx="67" cy="71" r="1.9" fill="#1e293b" />
                        <ellipse cx="93" cy="71" rx="3.8" ry="2.6" fill="#ffffff" />
                        <circle cx="93" cy="71" r="1.9" fill="#1e293b" />

                        {/* Nose & Mouth */}
                        <path
                          d="M80,72 L78.5,82 L82,83"
                          fill="none"
                          stroke="#0f172a"
                          strokeOpacity="0.3"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />
                        <path
                          d="M72,92 Q80,94 88,92"
                          fill="none"
                          stroke="#0f172a"
                          strokeOpacity="0.45"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />

                        {/* Booking Placard */}
                        <rect
                          x="24"
                          y="146"
                          width="112"
                          height="34"
                          rx="3"
                          fill="#0f172a"
                          stroke="#cbd5e1"
                          strokeWidth="1.2"
                        />
                        <text
                          x="80"
                          y="157"
                          textAnchor="middle"
                          fill="#94a3b8"
                          fontSize="6.5"
                          fontFamily="monospace"
                          fontWeight="bold"
                        >
                          CELLMASTER DOC
                        </text>
                        <text
                          x="80"
                          y="172"
                          textAnchor="middle"
                          fill="#fbbf24"
                          fontSize="12"
                          fontFamily="monospace"
                          fontWeight="bold"
                        >
                          {inmate.code}
                        </text>
                      </svg>
                    </div>
                  </div>

                  {/* Right: Identification & Sentence Details */}
                  <div className="space-y-3 min-w-0">
                    {/* Name / ID / Security Class */}
                    <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-700/70">
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                          Inmate Name &amp; ID
                        </div>
                        <div className="text-base font-bold text-slate-100 truncate">
                          {inmate.name}{' '}
                          <span className="font-mono text-amber-400 text-xs">
                            {inmate.code}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${secBadge}`}
                      >
                        {secLabel}
                      </span>
                    </div>

                    {/* Demographics & Cell Grid */}
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                      <div>
                        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                          Age / Height / Gender
                        </div>
                        <div className="text-slate-100 font-medium mt-0.5 capitalize">
                          {inmate.age} yrs · {heightDisplay} · {inmate.gender ?? 'male'}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-sky-400" />
                          Assigned Cell
                        </div>
                        <div className="font-mono text-slate-100 mt-0.5">{cellText}</div>
                        {assignedCellInfo && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Cap {assignedCellInfo.occupied}/{assignedCellInfo.capacity} · Quality {assignedCellInfo.quality}/10 ({assignedCellInfo.gradeLabel})
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                          Conviction
                        </div>
                        <div className="text-slate-100 font-semibold mt-0.5">
                          {inmate.crime}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
                          <Package className="w-3 h-3 text-rose-400" />
                          Contraband
                        </div>
                        <div
                          className={`font-semibold mt-0.5 ${
                            inmate.contraband ? 'text-rose-300' : 'text-slate-400'
                          }`}
                        >
                          {inmate.contraband ?? 'None'}
                        </div>
                      </div>
                    </div>

                    {/* Sentence Progress */}
                    <div className="pt-1">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                          Sentence
                        </span>
                        <span className="font-mono text-slate-200">
                          {inmate.servedDays} / {inmate.sentenceDays} days ({sentencePct}%)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-700/70">
                        <div
                          className="h-full bg-sky-500 transition-all duration-300"
                          style={{ width: `${sentencePct}%` }}
                        />
                      </div>
                    </div>

                    {/* Current Status + Thought */}
                    <div className="bg-slate-950/60 border border-slate-700/70 rounded-lg px-3 py-2 space-y-1">
                      <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        <span>Current Status</span>
                        <span className="text-amber-300 font-semibold">
                          {inmate.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-sky-200 italic text-xs leading-relaxed">
                        “{inmate.thought}”
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Below ID Card: Infraction Log + Quick Actions */}
              <div className="grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-4">
                {/* Infraction Log Table */}
                <div className="bg-slate-800/60 border border-slate-700/70 rounded-xl overflow-hidden flex flex-col">
                  <div className="px-3.5 py-2.5 bg-slate-800/90 border-b border-slate-700/70 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold text-slate-300 tracking-wider">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      <span>Infraction Log</span>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-slate-300">
                      Total: {inmate.misbehaviorCount}
                    </span>
                  </div>

                  {infractionLog.length === 0 ? (
                    <div className="p-4 text-center text-slate-400 text-[11px] flex-1 flex items-center justify-center">
                      No recorded infractions on file.
                    </div>
                  ) : (
                    <div className="max-h-44 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead className="sticky top-0 bg-slate-900/95 text-[10px] uppercase text-slate-400 border-b border-slate-700/70">
                          <tr>
                            <th className="py-1.5 px-3">Time</th>
                            <th className="py-1.5 px-2">Infraction / Reason</th>
                            <th className="py-1.5 px-2">Punishment</th>
                            <th className="py-1.5 px-3 text-right">Hours</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {infractionLog.map((entry, idx) => (
                            <tr key={idx} className="hover:bg-slate-800/50">
                              <td className="py-1.5 px-3 font-mono text-slate-400 whitespace-nowrap">
                                {entry.timeStr}
                              </td>
                              <td className="py-1.5 px-2 text-slate-200">{entry.reason}</td>
                              <td className="py-1.5 px-2 capitalize text-rose-300 font-medium whitespace-nowrap">
                                {entry.punishment}
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono text-slate-300 whitespace-nowrap">
                                {entry.hours}h
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Quick Actions */}
                <div className="bg-slate-800/60 border border-slate-700/70 rounded-xl p-3.5 space-y-3">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Quick Actions
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={onToggleFollow}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg font-semibold transition ${
                        isFollowing
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-sky-600 hover:bg-sky-500 text-white'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>{isFollowing ? 'Following' : 'Follow Camera'}</span>
                    </button>

                    <button
                      onClick={() => onSearchInmate(inmate.id)}
                      className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 border border-slate-600 text-slate-100 font-semibold transition"
                    >
                      <Search className="w-3.5 h-3.5 text-amber-400" />
                      <span>Search Inmate</span>
                    </button>
                  </div>

                  {/* Assign Punishment */}
                  <div className="pt-2.5 border-t border-slate-700/60 space-y-2">
                    <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold text-rose-300 tracking-wider">
                      <Lock className="w-3 h-3" />
                      <span>Assign Punishment</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={punishmentType}
                        onChange={(e) => setPunishmentType(e.target.value)}
                        className="flex-1 min-w-0 bg-slate-900 border border-slate-600 rounded-lg px-2 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                      >
                        {punishmentOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={48}
                          value={punishmentHours}
                          onChange={(e) => setPunishmentHours(Number(e.target.value))}
                          className="w-14 bg-slate-900 border border-slate-600 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-400"
                          aria-label="Punishment hours"
                        />
                        <span className="text-slate-400 text-[11px]">h</span>
                      </div>

                      <button
                        onClick={handleApplyPunishment}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition shrink-0"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Tab 2: Live Needs */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Overall Mood & 6 Needs Bars */}
              <div className="bg-slate-800/60 border border-slate-700/70 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-700/60 pb-2.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Overall Mood &amp; Needs
                  </span>
                  <span className={`font-bold text-base font-mono ${moodColor}`}>
                    {Math.round(inmate.mood)}%
                  </span>
                </div>

                <div className="space-y-2.5">
                  {NEED_LABELS.map(({ key, label }) => {
                    const val = Math.round(inmate.needs[key]);
                    const barColor =
                      val >= 60
                        ? 'bg-emerald-500'
                        : val >= 32
                        ? 'bg-amber-500'
                        : 'bg-rose-500';
                    return (
                      <div key={key} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-200 font-medium">{label}</span>
                          <span className="font-mono text-slate-300">{val}%</span>
                        </div>
                        <div className="h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-700/50">
                          <div
                            className={`h-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${val}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Personality Traits & Active Punishment */}
              <div className="space-y-4">
                {/* Personality Traits */}
                <div className="bg-slate-800/60 border border-slate-700/70 rounded-xl p-4 space-y-2.5">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Personality Traits
                  </div>
                  {inmate.traits.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {inmate.traits.map((trait) => (
                        <span
                          key={trait}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-500/20 border border-indigo-500/35 text-indigo-200 text-[11px] font-medium"
                        >
                          <Sparkles className="w-3 h-3" />
                          {trait}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="text-slate-400 text-[11px]">
                      No notable personality traits recorded.
                    </div>
                  )}
                </div>

                {/* Active Punishment Banner */}
                <div className="bg-slate-800/60 border border-slate-700/70 rounded-xl p-4 space-y-2.5">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Disciplinary Status
                  </div>

                  {inmate.punishmentTimer > 0 ? (
                    <div className="flex items-center justify-between gap-2 bg-rose-950/60 border border-rose-500/40 rounded-lg px-3.5 py-2.5 text-rose-200">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
                        <div className="truncate">
                          <div className="font-bold uppercase text-[10px] text-rose-300">
                            Active: {activePunishmentLabel}
                          </div>
                          <div className="text-xs font-mono">
                            {formatDuration(inmate.punishmentTimer)} remaining
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => onPunishInmate(inmate.id, 0, 'none')}
                        className="px-3 py-1.5 rounded bg-rose-900/80 hover:bg-rose-800 border border-rose-500/50 text-[11px] font-semibold text-white shrink-0 transition"
                      >
                        Clear
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5 bg-emerald-950/30 border border-emerald-500/30 rounded-lg px-3.5 py-2.5 text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <div className="font-semibold text-xs">Good Standing</div>
                        <div className="text-[11px] text-emerald-300/80">
                          No active disciplinary punishment.
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
