import React from 'react';
import {
  LogOut,
  Shield,
  Footprints,
  AlertTriangle,
  Crosshair,
  Trophy,
} from 'lucide-react';
import {
  Inmate,
  InmateNeeds,
  PlayerControlState,
  RegimeActivity,
  StaffMember,
} from '../types/prison';
import { FirstPersonPrompt } from '../engine/firstPersonMode';

interface FirstPersonHudProps {
  control: PlayerControlState;
  inmate: Inmate | null;
  guard: StaffMember | null;
  timeStr: string;
  currentRegime: RegimeActivity;
  prompt: FirstPersonPrompt;
  emergencyLockdown: boolean;
  waitingDoorCount: number;
  fightingCount: number;
  onAction: (slot: 'interact' | 'slot1' | 'slot2' | 'slot3' | 'slot4') => void;
  onExit: () => void;
}

const NEED_BARS: Array<{ key: keyof InmateNeeds; label: string }> = [
  { key: 'hunger', label: 'HNG' },
  { key: 'sleep', label: 'SLP' },
  { key: 'hygiene', label: 'HYG' },
  { key: 'bladder', label: 'BLD' },
  { key: 'freedom', label: 'FRD' },
  { key: 'recreation', label: 'REC' },
];

export const FirstPersonHud: React.FC<FirstPersonHudProps> = React.memo(
  ({
    control,
    inmate,
    guard,
    timeStr,
    currentRegime,
    prompt,
    emergencyLockdown,
    waitingDoorCount,
    fightingCount,
    onAction,
    onExit,
  }) => {
    const isGuard = control.mode === 'fp_guard';
    const [dismissedEscape, setDismissedEscape] = React.useState(false);
    const floorNum = (isGuard ? guard?.floor ?? 0 : inmate?.floor ?? 0) + 1;
    const recentToast =
      control.lastActionMsg &&
      control.lastActionTime &&
      Date.now() - control.lastActionTime < 3500
        ? control.lastActionMsg
        : null;

    const slots = isGuard
      ? [
          { id: 'slot1' as const, key: '1', label: 'Search' },
          {
            id: 'slot2' as const,
            key: '2',
            label: guard?.escortInmateId ? 'Release' : 'Cuff/Escort',
          },
          { id: 'slot3' as const, key: '3', label: 'Lock Door' },
          {
            id: 'slot4' as const,
            key: '4',
            label: emergencyLockdown ? 'End Lock' : 'Lockdown',
          },
        ]
      : [
          { id: 'slot1' as const, key: '1', label: 'Call Guard' },
          { id: 'slot2' as const, key: '2', label: 'Pry Door' },
          { id: 'slot3' as const, key: '3', label: 'Scavenge' },
          { id: 'slot4' as const, key: '4', label: 'Brawl' },
        ];

    return (
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 select-none">
        {/* Top Strip */}
        <div className="flex items-start justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 prison-panel px-3 py-1.5 rounded-none">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[11px] font-bold prison-mono uppercase ${
                isGuard
                  ? 'bg-[#1f3a5f] text-[#faf6ec]'
                  : 'bg-[#b45309] text-[#faf6ec]'
              }`}
            >
              {isGuard ? <Shield className="w-3.5 h-3.5" /> : <Footprints className="w-3.5 h-3.5" />}
              {isGuard ? 'Officer Mode' : 'Inmate Mode'}
            </span>
            <span className="prison-mono text-[11px] font-bold text-[#14110d]">
              {isGuard ? guard?.name ?? 'Guard' : `${inmate?.name ?? 'Inmate'} ${inmate?.code ?? ''}`}
            </span>
            <span className="text-[#8e7f64]">·</span>
            <span className="prison-mono text-[11px] text-[#4c4335]">{timeStr}</span>
            <span className="prison-mono text-[10px] font-bold px-1.5 py-0.5 bg-[#2c4360]/15 text-[#2c4360] rounded-xs">
              {emergencyLockdown ? 'LOCKDOWN' : currentRegime}
            </span>
            <span className="prison-mono text-[10px] font-bold px-1.5 py-0.5 bg-[#cfc3a8]/70 text-[#26211b] rounded-xs">
              F{floorNum}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            {isGuard && (waitingDoorCount > 0 || fightingCount > 0) && (
              <div className="prison-panel px-2.5 py-1.5 rounded-none flex items-center gap-2 text-[10px] prison-mono font-bold">
                {fightingCount > 0 && (
                  <span className="text-[#8c1d18] flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {fightingCount} Fight{fightingCount === 1 ? '' : 's'}
                  </span>
                )}
                {waitingDoorCount > 0 && (
                  <span className="text-[#b45309]">
                    {waitingDoorCount} Waiting Door{waitingDoorCount === 1 ? '' : 's'}
                  </span>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={onExit}
              className="prison-panel px-3 py-1.5 rounded-none bg-[#8c1d18] hover:bg-[#731612] text-[#faf6ec] font-bold text-xs flex items-center gap-1.5 cursor-pointer border border-[#5e100d]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit to Architect</span>
            </button>
          </div>
        </div>

        {/* Center Crosshair + Context Prompt */}
        <div className="flex flex-col items-center justify-center gap-2">
          <div className="relative flex items-center justify-center">
            <Crosshair className="w-5 h-5 text-white/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]" />
          </div>
          {prompt.kind !== 'none' && (
            <div className="bg-black/75 text-white border border-white/25 px-3 py-1 rounded-xs text-xs font-semibold flex items-center gap-2 shadow-lg">
              <span className="px-1.5 py-0.5 rounded-xs bg-amber-400 text-slate-950 font-mono font-bold text-[10px]">
                {prompt.key}
              </span>
              <span>{prompt.label}</span>
              {prompt.sublabel && (
                <span className="text-amber-300 font-mono text-[10px]">{prompt.sublabel}</span>
              )}
            </div>
          )}
          {recentToast && (
            <div className="bg-[#1f3a5f]/90 text-[#faf6ec] border border-[#faf6ec]/25 px-3 py-1 rounded-xs text-[11px] prison-mono font-bold shadow">
              {recentToast}
            </div>
          )}
        </div>

        {/* Bottom HUD */}
        <div className="flex flex-col items-center gap-1.5">
          {!isGuard && inmate && (
            <div className="pointer-events-auto prison-panel px-3 py-1.5 rounded-none flex flex-wrap items-center gap-3 text-[10px] prison-mono">
              <div className="flex items-center gap-2">
                {NEED_BARS.map(({ key, label }) => {
                  const val = Math.round(inmate.needs[key]);
                  return (
                    <div key={key} className="w-14">
                      <div className="flex justify-between font-bold text-[#4c4335]">
                        <span>{label}</span>
                        <span>{val}</span>
                      </div>
                      <div className="h-1.5 bg-[#cfc3a8] rounded-xs overflow-hidden">
                        <div
                          className={`h-full ${
                            val >= 60
                              ? 'bg-[#166534]'
                              : val >= 30
                              ? 'bg-[#b45309]'
                              : 'bg-[#8c1d18]'
                          }`}
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="h-5 w-px bg-[#8e7f64]/40" />
              <span className="font-bold text-[#14110d]">HP {Math.round(inmate.health ?? 100)}%</span>
              {inmate.contraband && (
                <span className="px-1.5 py-0.5 rounded-xs bg-[#8c1d18]/15 border border-[#8c1d18]/40 text-[#8c1d18] font-bold">
                  {inmate.contraband}
                </span>
              )}
              {inmate.handcuffed && (
                <span className="px-1.5 py-0.5 rounded-xs bg-slate-800 text-white font-bold">
                  HANDCUFFED
                </span>
              )}
              {inmate.hasMealTray && (
                <span className="px-1.5 py-0.5 rounded-xs bg-amber-500/25 text-amber-950 font-bold">
                  MEAL TRAY
                </span>
              )}
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-1.5 prison-panel px-2.5 py-1.5 rounded-none">
            {slots.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onAction(s.id)}
                className="px-2.5 py-1 rounded-xs bg-[#eae1cb]/85 hover:bg-[#d8ccb1] border border-[#8e7f64]/50 text-[#14110d] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <span className="px-1 rounded-xs bg-[#2c4360] text-[#faf6ec] font-mono text-[10px]">
                  {s.key}
                </span>
                <span>{s.label}</span>
              </button>
            ))}
            <div className="h-4 w-px bg-[#8e7f64]/40 mx-1" />
            <span className="text-[10px] prison-mono text-[#5a4f3f]">
              WASD Move · Shift Sprint · Click for Mouse Look · Esc Unlock Cursor
            </span>
          </div>
        </div>

        {/* Escape Victory Modal */}
        {!isGuard && control.escaped && !dismissedEscape && (
          <div className="pointer-events-auto fixed inset-0 bg-black/55 flex items-center justify-center z-50">
            <div className="prison-panel p-6 max-w-sm w-full text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#166534]/15 border-2 border-[#166534] flex items-center justify-center">
                <Trophy className="w-6 h-6 text-[#166534]" />
              </div>
              <div>
                <h2 className="prison-heading text-xl font-bold text-[#14110d]">
                  PRISON BREAK!
                </h2>
                <p className="text-xs text-[#4c4335] mt-1">
                  {inmate?.name} slipped past perimeter security and escaped the facility!
                </p>
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setDismissedEscape(true)}
                  className="px-3 py-1.5 rounded-xs border border-[#8e7f64]/60 bg-[#eae1cb] hover:bg-[#d8ccb1] text-[#14110d] font-bold text-xs cursor-pointer"
                >
                  Keep Roaming
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="px-3 py-1.5 rounded-xs bg-[#1f3a5f] hover:bg-[#162b47] text-[#faf6ec] font-bold text-xs cursor-pointer"
                >
                  Return to Architect
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);
