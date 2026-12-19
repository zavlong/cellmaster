import React from 'react';
import {
  X,
  Video,
  Search,
  Lock,
  AlertTriangle,
  Sparkles,
  User,
  BedDouble,
  CheckCircle2,
  Grid,
  Unlock,
  Cable,
  Shield,
} from 'lucide-react';
import {
  DoorLockMode,
  GridCoord,
  Inmate,
  InmateJob,
  InmateNeeds,
  PrisonRules,
  StaffMember,
} from '../types/prison';
import { INMATE_JOBS } from '../engine/ai/inmateJobs';
import { RoomInfo, ZONE_LABELS } from '../engine/cellRooms';
import { getSectorMeta } from '../engine/securityAccess';

export interface DoorControlSelection {
  kind: 'controller' | 'door';
  coord: GridCoord;
  label: string;
  lockMode: DoorLockMode;
  doorOpen?: boolean;
  powered?: boolean;
  linkedDoorCount?: number;
  wiredToController?: boolean;
  controllerMode?: DoorLockMode;
}

interface InspectorPanelProps {
  inmate: Inmate | null;
  staff: StaffMember | null;
  room?: RoomInfo | null;
  cellInmates?: Inmate[];
  selectedDoorControl?: DoorControlSelection | null;
  rules?: PrisonRules;
  isFollowing: boolean;
  onToggleFollow: () => void;
  onClose: () => void;
  onSearchInmate: (id: string) => void;
  onPunishInmate: (id: string, hours: number) => void;
  onOpenProfile?: (id: string) => void;
  onSelectInmate?: (id: string) => void;
  onAssignJob?: (inmateId: string, job: InmateJob) => void;
  onPossessEntity?: (type: 'guard' | 'inmate', id: string) => void;
  onSetDoorLockMode?: (
    coord: GridCoord,
    kind: 'controller' | 'door',
    mode: DoorLockMode
  ) => void;
  onStartWireController?: (coord: GridCoord) => void;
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
  room,
  cellInmates,
  selectedDoorControl,
  rules,
  isFollowing,
  onToggleFollow,
  onClose,
  onSearchInmate,
  onPunishInmate,
  onOpenProfile,
  onSelectInmate,
  onAssignJob,
  onPossessEntity,
  onSetDoorLockMode,
  onStartWireController,
}) => {
  if (!inmate && !staff && !room && !selectedDoorControl) return null;

  if (!inmate && !staff && selectedDoorControl) {
    const dc = selectedDoorControl;
    const isCtrl = dc.kind === 'controller';
    const effectiveMode: DoorLockMode =
      !isCtrl &&
      dc.wiredToController &&
      (dc.controllerMode === 'locked_shut' || dc.controllerMode === 'locked_open')
        ? dc.controllerMode
        : dc.lockMode;
    const badgeCls =
      effectiveMode === 'locked_shut'
        ? 'bg-[#8c1d18]/15 text-[#8c1d18] border-[#8c1d18]/40'
        : effectiveMode === 'locked_open'
        ? 'bg-[#166534]/15 text-[#166534] border-[#166534]/40'
        : 'bg-[#2c4360]/12 text-[#2c4360] border-[#2c4360]/35';
    const badgeText =
      effectiveMode === 'locked_shut'
        ? 'LOCKED SHUT'
        : effectiveMode === 'locked_open'
        ? 'HOLD OPEN'
        : 'AUTO GUARD';

    return (
      <aside className="pointer-events-auto w-72 prison-panel rounded-none overflow-hidden text-xs">
        <div className="px-3.5 py-2 bg-[#ebe2ce] paper-rule-header flex items-center justify-between">
          <span className="prison-mono text-[10px] font-bold tracking-widest text-[#4c4335] uppercase">
            {isCtrl ? 'REMOTE DOOR CONTROLLER' : 'FORM DOC-S3 · DOOR CONTROL'}
          </span>
          <button onClick={onClose} className="text-[#4c4335] hover:text-[#14110d] p-0.5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-3">
          <div className="flex items-start justify-between border-b border-[#8e7f64]/35 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xs bg-[#e8dec8] border border-[#3c3429] flex items-center justify-center">
                {effectiveMode === 'locked_shut' ? (
                  <Lock className="w-4 h-4 text-[#8c1d18]" />
                ) : effectiveMode === 'locked_open' ? (
                  <Unlock className="w-4 h-4 text-[#166534]" />
                ) : (
                  <Shield className="w-4 h-4 text-[#2c4360]" />
                )}
              </div>
              <div>
                <h3 className="prison-heading font-bold text-sm text-[#14110d]">{dc.label}</h3>
                <div className="text-[11px] prison-mono text-[#4c4335]">
                  F{dc.coord.floor + 1} [{dc.coord.x}, {dc.coord.z}]
                </div>
              </div>
            </div>
            <span className={`text-[10px] prison-mono font-bold px-1.5 py-0.5 rounded-xs border ${badgeCls}`}>
              {badgeText}
            </span>
          </div>

          <div className="prison-inset rounded-xs p-2.5 space-y-1 text-[11px]">
            {isCtrl ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[#5a4f3f]">Power Status</span>
                  <span className={`prison-mono font-bold ${dc.powered ? 'text-[#166534]' : 'text-[#8c1d18]'}`}>
                    {dc.powered ? 'POWERED' : 'NO POWER'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#5a4f3f]">Linked Doors</span>
                  <span className="prison-mono font-bold text-[#14110d]">
                    {dc.linkedDoorCount ?? 0}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[#5a4f3f]">Door Leaf</span>
                  <span className="prison-mono font-bold text-[#14110d]">
                    {dc.doorOpen ? 'OPEN' : 'CLOSED'}
                  </span>
                </div>
                {dc.wiredToController && (
                  <div className="text-[10px] prison-mono text-[#6b21a8] bg-purple-500/10 border border-purple-500/30 rounded-xs px-1.5 py-1 mt-1">
                    Remotely linked to Door Controller
                    {dc.controllerMode === 'locked_shut'
                      ? ' (Deadbolted)'
                      : dc.controllerMode === 'locked_open'
                      ? ' (Held Open)'
                      : ' (Auto)'}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-[10px] uppercase prison-mono font-bold text-[#5a4f3f]">
              {isCtrl ? 'Remote Override Mode' : 'Door Lock Mode'}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['auto', 'Auto', Shield, 'bg-[#2c4360] text-[#faf6ec] border-[#1f334a]'],
                  ['locked_shut', 'Lock Shut', Lock, 'bg-[#8c1d18] text-[#faf6ec] border-[#5e100d]'],
                  ['locked_open', 'Hold Open', Unlock, 'bg-[#166534] text-[#faf6ec] border-[#0f4524]'],
                ] as const
              ).map(([mode, lbl, Icon, activeCls]) => {
                const active = dc.lockMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onSetDoorLockMode?.(dc.coord, dc.kind, mode)}
                    className={`py-1.5 px-1 rounded-xs border text-[10px] font-bold flex flex-col items-center gap-0.5 transition cursor-pointer ${
                      active
                        ? activeCls
                        : 'bg-[#eae1cb]/80 text-[#26211b] border-[#8e7f64]/45 hover:bg-[#d8ccb1]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{lbl}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {isCtrl && onStartWireController && (
            <button
              type="button"
              onClick={() => onStartWireController(dc.coord)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xs bg-[#6b21a8] hover:bg-[#581c87] text-[#faf6ec] prison-heading font-bold transition cursor-pointer"
            >
              <Cable className="w-3.5 h-3.5" />
              <span>Wire Door</span>
            </button>
          )}
        </div>
      </aside>
    );
  }

  if (!inmate && !staff && room) {
    const secMeta = getSectorMeta(room.sector, rules);
    const cell = room.cell;
    const qualPct = cell ? Math.max(0, Math.min(100, cell.quality * 10)) : 0;
    return (
      <aside className="pointer-events-auto w-80 prison-panel rounded-none overflow-hidden text-xs max-h-[75vh] flex flex-col">
        <div className="px-3.5 py-2 bg-[#ebe2ce] paper-rule-header flex items-center justify-between shrink-0">
          <span className="prison-mono text-[10px] font-bold tracking-widest text-[#4c4335] uppercase">
            FORM DOC-C2 · {room.zone === 'cell' ? 'CELL' : 'ROOM'} ASSESSMENT
          </span>
          <button onClick={onClose} className="text-[#4c4335] hover:text-[#14110d] p-0.5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-3 overflow-y-auto">
          <div className="flex items-start justify-between border-b border-[#8e7f64]/35 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xs bg-[#e8dec8] border border-[#3c3429] flex items-center justify-center">
                {room.zone === 'cell' ? (
                  <BedDouble className="w-5 h-5 text-[#2c4360]" />
                ) : (
                  <Grid className="w-5 h-5 text-[#2c4360]" />
                )}
              </div>
              <div>
                <h3 className="prison-heading font-bold text-base text-[#14110d]">{room.label}</h3>
                <div className="text-[11px] prison-mono text-[#4c4335]">
                  F{room.floor + 1} [{room.anchor.x}, {room.anchor.z}] · {room.tileCount} tiles
                </div>
              </div>
            </div>
            <span
              className="paper-stamp text-[10px] font-bold px-1.5 py-0.5 inline-flex items-center gap-1"
              style={{ color: secMeta.color }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full inline-block"
                style={{ backgroundColor: secMeta.color }}
              />
              {secMeta.shortLabel}
            </span>
          </div>

          {!room.isOutdoor && !room.enclosed ? (
            <div className="rounded-xs bg-[#8f2424]/10 border border-[#8f2424]/35 px-2.5 py-2 text-[11px] text-[#8f2424] space-y-1">
              <div className="flex items-start gap-1.5 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Not Enclosed — Rooms must be separated by walls &amp; doors ({room.openEdgeCount}{' '}
                  open edge{room.openEdgeCount === 1 ? '' : 's'}).
                </span>
              </div>
              {room.touchingZones.length > 0 && (
                <div className="pl-5 text-[10px] font-medium">
                  Unseparated from: {room.touchingZones.map((z) => ZONE_LABELS[z]).join(', ')}
                </div>
              )}
            </div>
          ) : room.isOutdoor ? (
            <div className="prison-inset rounded-xs px-2.5 py-1.5 text-[11px] text-[#4c4335]">
              Outdoor Area — walls/fences divide into separate regions.
            </div>
          ) : (
            <div className="rounded-xs bg-[#24593a]/10 border border-[#24593a]/25 px-2.5 py-1.5 text-[11px] text-[#24593a] font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Wall-Enclosed Room</span>
            </div>
          )}

          {cell && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="prison-inset rounded-xs p-2.5">
                  <div className="text-[10px] uppercase text-[#5a4f3f] font-bold">Capacity</div>
                  <div className="prison-mono text-lg font-bold text-[#14110d] mt-0.5">
                    {cell.occupied} / {cell.capacity}
                  </div>
                  {!room.enclosed && cell.bedCapacity > 0 ? (
                    <div className="text-[10px] text-[#8f2424] font-medium mt-0.5">
                      {cell.bedCapacity} bed slot{cell.bedCapacity === 1 ? '' : 's'} inactive until enclosed
                    </div>
                  ) : (
                    <div className="text-[10px] text-[#4c4335] mt-0.5">
                      {cell.singleBeds} Single · {cell.bunkBeds} Bunk
                    </div>
                  )}
                </div>

                <div className="prison-inset rounded-xs p-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[10px] uppercase text-[#5a4f3f] font-bold">Quality</span>
                    <span className="text-[10px] font-bold text-[#2c4360]">{cell.gradeLabel}</span>
                  </div>
                  <div className="prison-mono text-lg font-bold text-[#2c4360] mt-0.5">
                    {cell.quality} / 10
                  </div>
                  <div className="h-1.5 rounded-xs bg-[#cfc3a8] overflow-hidden mt-1.5">
                    <div
                      className="h-full bg-[#2c4360] transition-all"
                      style={{ width: `${qualPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="prison-inset rounded-xs p-2.5 space-y-1.5">
                <div className="text-[10px] uppercase text-[#5a4f3f] font-bold">Quality Factors</div>
                {cell.bonuses.length > 0 ? (
                  <div className="space-y-1">
                    {cell.bonuses.map((b) => (
                      <div key={b} className="flex items-center gap-1.5 text-[11px] text-[#24593a] font-medium">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-[#665b49] italic">No quality bonuses yet.</div>
                )}
                {cell.tips.length > 0 && (
                  <div className="pt-1.5 mt-1 border-t border-[#8e7f64]/25 space-y-0.5">
                    {cell.tips.slice(0, 4).map((t) => (
                      <div key={t} className="text-[10px] text-[#665b49]">
                        + {t}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {cellInmates && cellInmates.length > 0 && (
                <div className="prison-inset rounded-xs p-2.5 space-y-1.5">
                  <div className="text-[10px] uppercase text-[#5a4f3f] font-bold">
                    Assigned Occupants ({cellInmates.length})
                  </div>
                  <div className="space-y-1">
                    {cellInmates.map((occ) => (
                      <button
                        key={occ.id}
                        onClick={() => onSelectInmate?.(occ.id)}
                        className="w-full flex items-center justify-between px-2 py-1 rounded-xs bg-[#eae1cb]/80 hover:bg-[#cfc3a8] text-left transition cursor-pointer"
                      >
                        <span className="truncate font-semibold text-[#14110d]">
                          <span className="prison-mono text-[#8f2424] mr-1.5">{occ.code}</span>
                          {occ.name}
                        </span>
                        <span className="uppercase text-[9px] font-bold text-[#2c4360] shrink-0 ml-2">
                          {occ.security}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    );
  }

  if (staff) {
    return (
      <aside className="pointer-events-auto w-72 prison-panel rounded-none overflow-hidden text-xs">
        <div className="px-3.5 py-2 bg-[#ebe2ce] paper-rule-header flex items-center justify-between">
          <span className="prison-mono text-[10px] font-bold tracking-widest text-[#4c4335] uppercase">
            FORM DOC-P1 · PERSONNEL
          </span>
          <button onClick={onClose} className="text-[#4c4335] hover:text-[#14110d] p-0.5">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3.5">
        <div className="flex items-start justify-between border-b border-slate-700 pb-2.5">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xs bg-[#e8dec8] border border-[#3c3429] flex items-center justify-center">
              <User className="w-5 h-5 text-[#1f3a5f]" />
            </div>
            <div>
              <h3 className="prison-heading font-bold text-base text-[#14110d]">{staff.name}</h3>
              <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                <span className="paper-stamp text-[10px] font-bold px-1.5 py-0.5 text-[#1f3a5f]">
                  {staff.role}
                </span>
                <span className="text-[10px] prison-mono uppercase font-semibold px-1.5 py-0.5 rounded-xs bg-[#cfc3a8]/60 text-[#3c3429]">
                  {staff.state.replace('_', ' ')}
                </span>
                {staff.role === 'cook' && (staff.cookCarryMeals ?? 0) > 0 && (
                  <span className="text-[10px] prison-mono uppercase font-bold px-1.5 py-0.5 rounded-xs bg-amber-500/20 text-amber-900 border border-amber-600/40">
                    CARRYING {staff.cookCarryMeals} MEALS
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 space-y-2.5">
          <div className="prison-inset rounded-xs p-2.5">
            <div className="text-[10px] prison-heading text-[#4c4335] font-bold">
              Duty Assignment
            </div>
            <div className="text-[#14110d] font-medium mt-0.5">{staff.thought}</div>
            <div className="text-[11px] prison-mono text-[#4c4335] mt-1">
              LOC: F{staff.floor + 1} [{Math.round(staff.x)}, {Math.round(staff.z)}]
            </div>
          </div>

          <button
            onClick={onToggleFollow}
            className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-xs prison-heading font-bold transition ${
              isFollowing
                ? 'bg-[#8c1d18] text-[#faf6ec]'
                : 'bg-[#1f3a5f] hover:bg-[#162b47] text-[#faf6ec]'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>{isFollowing ? 'Following (Click to Stop)' : 'Follow Staff Cam'}</span>
          </button>
          {staff.role === 'guard' && onPossessEntity && (
            <button
              onClick={() => onPossessEntity('guard', staff.id)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xs prison-heading font-bold transition bg-[#166534] hover:bg-[#14532d] text-[#faf6ec] cursor-pointer"
            >
              <Shield className="w-4 h-4" />
              <span>Play as This Guard</span>
            </button>
          )}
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
    <aside className="pointer-events-auto w-80 prison-panel rounded-none overflow-hidden text-xs max-h-[75vh] flex flex-col">
      <div className="px-3.5 py-2 bg-[#ebe2ce] paper-rule-header flex items-center justify-between shrink-0">
        <span className="prison-mono text-[10px] font-bold tracking-widest text-[#4c4335] uppercase">
          FORM DOC-I4 · SUBJECT DOSSIER
        </span>
        <button onClick={onClose} className="text-[#4c4335] hover:text-[#14110d] p-0.5">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3.5 overflow-y-auto">
      {/* Header */}
      <div className="flex items-start justify-between border-b border-slate-700 pb-2.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="prison-mono text-[#8c1d18] font-bold">{inmate.code}</span>
            <h3 className="prison-heading font-bold text-base text-[#14110d]">{inmate.name}</h3>
          </div>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            <span className={`uppercase text-[10px] font-bold px-1.5 py-0.5 rounded-xs border ${secBadge}`}>
              {inmate.security} sec
            </span>
            {inmate.intakeStage && inmate.intakeStage !== 'done' && (
              <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded-xs border bg-teal-500/20 text-teal-800 border-teal-600/40">
                INTAKE
              </span>
            )}
            {inmate.handcuffed && (
              <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded-xs border bg-slate-700/20 text-slate-900 border-slate-700/40">
                CUFFED
              </span>
            )}
            {(inmate.suppression ?? 0) > 0 && (
              <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded-xs border bg-indigo-500/15 text-indigo-800 border-indigo-600/35">
                SUPPRESSED {Math.round(inmate.suppression ?? 0)}%
              </span>
            )}
            {(inmate.health ?? 100) < 100 && (
              <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded-xs border bg-rose-500/15 text-rose-800 border-rose-600/35">
                HP {Math.round(inmate.health ?? 100)}%
              </span>
            )}
            {inmate.hasMealTray && (
              <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded-xs border bg-amber-500/20 text-amber-900 border-amber-600/40">
                MEAL TRAY
              </span>
            )}
            {(inmate.cookCarryMeals ?? 0) > 0 && (
              <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded-xs border bg-amber-500/20 text-amber-900 border-amber-600/40">
                CARRYING {inmate.cookCarryMeals} MEALS
              </span>
            )}
            <span className="text-slate-400">Age {inmate.age}</span>
            <span className="text-slate-500">·</span>
            <span className={`font-bold ${moodColor}`}>Mood {inmate.mood}%</span>
          </div>
        </div>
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

      {/* Work Assignment */}
      {onAssignJob && (
        <div className="mt-2.5 flex items-center justify-between gap-2 prison-inset rounded-xs px-2.5 py-1.5">
          <span className="text-[10px] prison-mono uppercase font-bold text-[#4c4335]">
            Work Job
          </span>
          <select
            value={inmate.assignedJob ?? 'unassigned'}
            onChange={(e) => onAssignJob(inmate.id, e.target.value as InmateJob)}
            className="text-[11px] font-semibold bg-[#faf6ec] text-[#14110d] border border-[#8e7f64]/60 rounded-xs px-1.5 py-0.5 cursor-pointer"
          >
            {INMATE_JOBS.map((j) => (
              <option key={j.id} value={j.id}>
                {j.label}
              </option>
            ))}
          </select>
        </div>
      )}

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
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xs prison-heading font-bold transition bg-[#ebe2ce] hover:bg-[#ddd1b7] border border-[#3c3429] text-[#14110d]"
          >
            <User className="w-4 h-4" />
            <span>Open Case File</span>
          </button>
        )}

        <button
          onClick={onToggleFollow}
          className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-xs prison-heading font-bold transition ${
            isFollowing
              ? 'bg-[#8c1d18] text-[#faf6ec]'
              : 'bg-[#1f3a5f] hover:bg-[#162b47] text-[#faf6ec]'
          }`}
        >
          <Video className="w-4 h-4" />
          <span>{isFollowing ? 'Following Inmate (Stop)' : 'Follow Inmate Camera'}</span>
        </button>

        {onPossessEntity && (
          <button
            onClick={() => onPossessEntity('inmate', inmate.id)}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xs prison-heading font-bold transition bg-[#b45309] hover:bg-[#92400e] text-[#faf6ec] cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span>Play as This Inmate</span>
          </button>
        )}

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
