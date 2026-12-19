import React, { useEffect, useState } from 'react';
import { X, Clock, Shield, Utensils, Shirt, Copy, Gavel, Trash2 } from 'lucide-react';
import {
  CustomPunishmentBlock,
  InfractionPolicy,
  InmateJob,
  MealQuality,
  PrisonRules,
  PunishmentDegree,
  PunishmentScheduleKey,
  RegimeActivity,
  SearchPolicy,
  SecurityLevel,
} from '../types/prison';
import { REGIME_META } from '../engine/catalog';
import { ASSIGNABLE_JOBS } from '../engine/ai/inmateJobs';
import { HsvColorPicker } from './HsvColorPicker';
import { UniformEditorModal } from './UniformEditorModal';

interface RulesModalProps {
  open: boolean;
  rules: PrisonRules;
  onUpdateRules: (next: PrisonRules) => void;
  onClose: () => void;
}

const REGIME_OPTIONS: RegimeActivity[] = [
  'SLEEP',
  'LOCKUP',
  'EAT',
  'YARD',
  'SHOWER',
  'FREETIME',
  'WORK',
  'CLASS',
];

const SHORT_REGIME_LABELS: Record<RegimeActivity, string> = {
  SLEEP: 'Sleep',
  LOCKUP: 'Lockup',
  EAT: 'Eat',
  YARD: 'Yard',
  SHOWER: 'Shower',
  FREETIME: 'Free',
  WORK: 'Work',
  CLASS: 'Class',
};

const HOURS = Array.from({ length: 24 }, (_, i) => i);

const SECURITY_TABS: Array<{ id: SecurityLevel; label: string; badge: string }> = [
  { id: 'min', label: 'Minimum Security', badge: 'text-amber-300 border-amber-500/40' },
  { id: 'med', label: 'Medium Security', badge: 'text-orange-300 border-orange-500/40' },
  { id: 'max', label: 'Maximum Security', badge: 'text-rose-300 border-rose-500/40' },
];

const SECURITY_SCHEDULE_ROWS: Array<{
  key: SecurityLevel;
  label: string;
  textColor: string;
  indicatorColor: string;
}> = [
  { key: 'min', label: 'Min Sec', textColor: 'text-amber-300', indicatorColor: 'bg-amber-400' },
  { key: 'med', label: 'Med Sec', textColor: 'text-orange-300', indicatorColor: 'bg-orange-400' },
  { key: 'max', label: 'Max Sec', textColor: 'text-rose-300', indicatorColor: 'bg-rose-400' },
];

const PUNISHMENT_SCHEDULE_ROWS: Array<{
  key: PunishmentScheduleKey;
  label: string;
  textColor: string;
}> = [
  { key: 'lockdown', label: 'Lockdown', textColor: 'text-amber-200' },
  { key: 'solitary', label: 'Solitary', textColor: 'text-rose-300' },
  { key: 'restricted', label: 'Restricted', textColor: 'text-sky-300' },
];

const PUNISHMENT_OPTIONS: Array<{ value: PunishmentDegree; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'lockdown', label: 'Lockdown' },
  { value: 'solitary', label: 'Solitary' },
  { value: 'restricted', label: 'Restricted' },
];

const DEFAULT_CUSTOM_PUNISHMENT_REGIME: RegimeActivity[] = HOURS.map((h) =>
  h >= 22 || h <= 5 ? 'SLEEP' : 'LOCKUP',
);

const clampPunishmentHours = (raw: string): number => {
  const parsed = Number(raw);
  return Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(72, Math.round(parsed)));
};

const UNIFORM_PRESETS = ['#f59e0b', '#ea580c', '#dc2626', '#2563eb', '#16a34a', '#7c3aed', '#475569', '#e2e8f0'];

export const RulesModal: React.FC<RulesModalProps> = ({
  open,
  rules,
  onUpdateRules,
  onClose,
}) => {
  const [secTab, setSecTab] = useState<SecurityLevel>('min');
  const [brush, setBrush] = useState<RegimeActivity | 'ROLL_CALL'>('EAT');
  const [isDragging, setIsDragging] = useState(false);
  const [rollCallDragMode, setRollCallDragMode] = useState<'add' | 'remove' | null>(null);
  const [hsvOpen, setHsvOpen] = useState(false);
  const [uniformEditorOpen, setUniformEditorOpen] = useState(false);
  const [newPunishmentLabel, setNewPunishmentLabel] = useState('');
  const [newInfractionLabel, setNewInfractionLabel] = useState('');
  const [newInfractionPunishment, setNewInfractionPunishment] =
    useState<PunishmentDegree>('lockdown');
  const [newInfractionHours, setNewInfractionHours] = useState<number>(4);

  useEffect(() => {
    if (!isDragging) return;
    const stopDragging = () => {
      setIsDragging(false);
      setRollCallDragMode(null);
    };
    window.addEventListener('mouseup', stopDragging);
    return () => window.removeEventListener('mouseup', stopDragging);
  }, [isDragging]);

  useEffect(() => {
    if (!open) {
      setIsDragging(false);
      setRollCallDragMode(null);
    }
  }, [open]);

  if (!open) return null;

  const secRules = rules.securityRules[secTab];
  const rollCallHours = rules.rollCallHours ?? [];
  const customPunishments = rules.customPunishments ?? [];
  const punishmentOptions: Array<{ value: PunishmentDegree; label: string }> = [
    ...PUNISHMENT_OPTIONS,
    ...customPunishments.map((cp) => ({ value: cp.id, label: cp.label })),
  ];

  const updateSec = (patch: Partial<typeof secRules>) => {
    const nextSec = { ...secRules, ...patch };
    const nextAll = { ...rules.securityRules, [secTab]: nextSec };
    onUpdateRules({
      ...rules,
      regime: secTab === 'med' ? nextSec.regime : rules.regime,
      securityRules: nextAll,
    });
  };

  const toggleRollCall = (hour: number) => {
    const current = rules.rollCallHours ?? [];
    const next = current.includes(hour)
      ? current.filter((h) => h !== hour)
      : [...current, hour].sort((a, b) => a - b);
    onUpdateRules({ ...rules, rollCallHours: next });
  };

  const paintSecurityHour = (secKey: SecurityLevel, hour: number) => {
    if (brush === 'ROLL_CALL') return;
    const target = rules.securityRules[secKey];
    if (target.regime[hour] === brush) return;
    const nextRegime = [...target.regime];
    nextRegime[hour] = brush;
    onUpdateRules({
      ...rules,
      regime: secKey === 'med' ? nextRegime : rules.regime,
      securityRules: {
        ...rules.securityRules,
        [secKey]: { ...target, regime: nextRegime },
      },
    });
  };

  const paintPunishmentHour = (pKey: PunishmentScheduleKey, hour: number) => {
    if (brush === 'ROLL_CALL') return;
    const current = rules.punishmentRegimes[pKey];
    if (current[hour] === brush) return;
    const nextRegime = [...current];
    nextRegime[hour] = brush;
    onUpdateRules({
      ...rules,
      punishmentRegimes: {
        ...rules.punishmentRegimes,
        [pKey]: nextRegime,
      },
    });
  };

  const paintCustomPunishmentHour = (cpId: string, hour: number) => {
    if (brush === 'ROLL_CALL') return;
    const target = customPunishments.find((cp) => cp.id === cpId);
    if (!target || target.regime[hour] === brush) return;
    const nextRegime = [...target.regime];
    nextRegime[hour] = brush;
    onUpdateRules({
      ...rules,
      customPunishments: customPunishments.map((cp) =>
        cp.id === cpId ? { ...cp, regime: nextRegime } : cp,
      ),
    });
  };

  const addCustomPunishment = () => {
    const trimmed = newPunishmentLabel.trim();
    if (!trimmed) return;
    const block: CustomPunishmentBlock = {
      id: `pun_${Date.now()}`,
      label: trimmed,
      color: '#f43f5e',
      regime: [...DEFAULT_CUSTOM_PUNISHMENT_REGIME],
    };
    onUpdateRules({
      ...rules,
      customPunishments: [...customPunishments, block],
    });
    setNewPunishmentLabel('');
  };

  const renameCustomPunishment = (cpId: string, label: string) => {
    onUpdateRules({
      ...rules,
      customPunishments: customPunishments.map((cp) =>
        cp.id === cpId ? { ...cp, label } : cp,
      ),
    });
  };

  const deleteCustomPunishment = (cpId: string) => {
    const nextCustom = customPunishments.filter((cp) => cp.id !== cpId);
    const nextInfractions: Record<string, InfractionPolicy> = {};
    for (const [key, inf] of Object.entries(rules.infractions)) {
      nextInfractions[key] =
        inf.punishment === cpId ? { ...inf, punishment: 'lockdown' } : inf;
    }
    if (newInfractionPunishment === cpId) {
      setNewInfractionPunishment('lockdown');
    }
    onUpdateRules({
      ...rules,
      customPunishments: nextCustom,
      infractions: nextInfractions,
    });
  };

  const renderScheduleCells = (
    rowLabel: string,
    schedule: RegimeActivity[],
    onPaintHour: (hour: number) => void,
  ) =>
    HOURS.map((hour) => {
      const act = schedule[hour] ?? 'LOCKUP';
      const meta = REGIME_META[act];
      const isRollCall = rollCallHours.includes(hour);
      const hh = hour.toString().padStart(2, '0');
      return (
        <td
          key={hour}
          onMouseDown={(e) =>
            handleScheduleCellMouseDown(e, hour, () => onPaintHour(hour))
          }
          onMouseEnter={() =>
            handleScheduleCellMouseEnter(hour, () => onPaintHour(hour))
          }
          title={`${rowLabel} · ${hh}:00 — ${meta.label}: ${meta.desc}${
            isRollCall ? ' · Roll Call (Count)' : ''
          }`}
          className={`border-y border-r border-slate-700 ${
            isRollCall
              ? 'border-l-[3px] border-l-red-500'
              : 'border-l border-l-slate-700'
          } p-0 text-center cursor-crosshair transition-[filter] hover:brightness-110 ${meta.bg}`}
        >
          <div className="px-0.5 py-1.5 font-semibold text-[10px] leading-none text-white truncate">
            {SHORT_REGIME_LABELS[act]}
          </div>
        </td>
      );
    });

  const handleScheduleCellMouseDown = (
    e: React.MouseEvent,
    hour: number,
    paintActivity: () => void,
  ) => {
    e.preventDefault();
    setIsDragging(true);
    if (brush === 'ROLL_CALL') {
      const active = rollCallHours.includes(hour);
      setRollCallDragMode(active ? 'remove' : 'add');
      toggleRollCall(hour);
      return;
    }
    setRollCallDragMode(null);
    paintActivity();
  };

  const handleScheduleCellMouseEnter = (hour: number, paintActivity: () => void) => {
    if (!isDragging) return;
    if (brush === 'ROLL_CALL') {
      if (!rollCallDragMode) return;
      const active = rollCallHours.includes(hour);
      if (rollCallDragMode === 'add' && !active) {
        toggleRollCall(hour);
      } else if (rollCallDragMode === 'remove' && active) {
        toggleRollCall(hour);
      }
      return;
    }
    paintActivity();
  };

  const updateInfraction = (
    id: string,
    patch: Partial<InfractionPolicy>,
  ) => {
    const current = rules.infractions[id];
    if (!current) return;
    onUpdateRules({
      ...rules,
      infractions: {
        ...rules.infractions,
        [id]: { ...current, ...patch },
      },
    });
  };

  const addCustomInfraction = () => {
    const trimmed = newInfractionLabel.trim();
    if (!trimmed) return;
    const id = `custom_${Date.now()}`;
    onUpdateRules({
      ...rules,
      infractions: {
        ...rules.infractions,
        [id]: {
          id,
          label: trimmed,
          punishment: newInfractionPunishment,
          hours: newInfractionHours,
          custom: true,
        },
      },
    });
    setNewInfractionLabel('');
  };

  const removeCustomInfraction = (id: string) => {
    const target = rules.infractions[id];
    if (!target?.custom) return;
    const nextInfractions = { ...rules.infractions };
    delete nextInfractions[id];
    onUpdateRules({
      ...rules,
      infractions: nextInfractions,
    });
  };

  const copyToAllClasses = () => {
    onUpdateRules({
      ...rules,
      regime: [...secRules.regime],
      securityRules: {
        min: { ...secRules, regime: [...secRules.regime] },
        med: { ...secRules, regime: [...secRules.regime] },
        max: { ...secRules, regime: [...secRules.regime] },
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14110d]/75 backdrop-blur-xs p-4">
      <div className="w-full max-w-5xl prison-panel rounded-none shadow-2xl overflow-hidden text-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#ebe2ce] paper-rule-header">
          <div>
            <div className="prison-mono text-[10px] font-bold text-[#4c4335] tracking-widest uppercase">
              FORM DOC-R2 · INSTITUTIONAL DIRECTIVES &amp; REGIME SCHEDULE
            </div>
            <h2 className="prison-heading text-xl font-bold text-[#14110d]">
              Prison Rules, Regime &amp; Uniforms
            </h2>
            <p className="text-[#4c4335] text-[11px]">
              Customize schedules, uniforms, meals, and security policies separately for each security class.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xs text-[#4c4335] hover:text-[#14110d] hover:bg-[#ddd1b7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Security Class Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-slate-900/95 border-b border-slate-800">
          <div className="flex items-center gap-1.5">
            {SECURITY_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setSecTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border transition ${
                  secTab === t.id
                    ? `bg-slate-800 ${t.badge} shadow`
                    : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: rules.securityRules[t.id].uniformColor }}
                />
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <button
            onClick={copyToAllClasses}
            title="Copy this security class's regime & rules to all classes"
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[11px]"
          >
            <Copy className="w-3.5 h-3.5 text-sky-400" />
            <span>Apply to All</span>
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[72vh] overflow-y-auto">
          {/* Uniform Color */}
          <section className="relative flex flex-wrap items-center justify-between gap-3 bg-slate-800/40 border border-slate-800 rounded-xl px-4 py-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-100">
              <Shirt className="w-4 h-4 text-amber-400" />
              <span>Uniform Color ({secTab.toUpperCase()})</span>
            </div>

            <div className="relative flex items-center gap-1.5">
              {UNIFORM_PRESETS.map((c) => (
                <button
                  key={c}
                  onClick={() => updateSec({ uniformColor: c })}
                  className={`w-5 h-5 rounded border transition ${
                    secRules.uniformColor.toLowerCase() === c
                      ? 'border-white scale-110'
                      : 'border-slate-600'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Uniform Color"
                className="w-6 h-5 rounded bg-black text-white font-bold flex items-center justify-center border border-slate-500 hover:border-white"
              >
                *
              </button>
              <button
                onClick={() => setUniformEditorOpen(true)}
                className="ml-2 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow transition"
              >
                Open 3D Uniform Editor
              </button>
              {hsvOpen && (
                <div className="absolute right-0 top-7 z-50">
                  <HsvColorPicker
                    color={secRules.uniformColor}
                    onChange={(hex) => updateSec({ uniformColor: hex })}
                    eyedropperActive={false}
                    onToggleEyedropper={() => {}}
                    onClose={() => setHsvOpen(false)}
                  />
                </div>
              )}
            </div>
          </section>

          {/* 24-Hour Daily Regime Matrix */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Clock className="w-4 h-4 text-amber-400" />
                <span>24-Hour Daily Regime Matrix</span>
              </div>
              <span className="text-[11px] text-slate-400">
                Select an activity brush, then click or click-and-drag across cells
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {REGIME_OPTIONS.map((act) => {
                const meta = REGIME_META[act];
                const active = brush === act;
                return (
                  <button
                    key={act}
                    type="button"
                    onClick={() => setBrush(act)}
                    className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 border transition ${
                      active
                        ? 'border-white ring-2 ring-amber-400/60 text-white ' + meta.bg
                        : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setBrush('ROLL_CALL')}
                className={`px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 border transition ${
                  brush === 'ROLL_CALL'
                    ? 'border-red-400 ring-2 ring-red-500/50 bg-red-950/60 text-red-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <span className="w-1 h-3.5 bg-red-500 rounded-full" />
                <span>Roll Call (Count)</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-700 bg-slate-950/60">
              <table className="w-full border-collapse table-fixed select-none text-[10px]">
                <thead>
                  <tr className="bg-slate-900">
                    <th className="sticky left-0 z-10 w-36 bg-slate-900 border border-slate-700 px-2 py-1.5 text-left font-bold uppercase tracking-wider text-slate-300">
                      Schedule
                    </th>
                    {HOURS.map((hour) => {
                      const isRollCall = rollCallHours.includes(hour);
                      const hh = hour.toString().padStart(2, '0');
                      return (
                        <th
                          key={hour}
                          onClick={() => toggleRollCall(hour)}
                          title={`Click to toggle Roll Call / Count at ${hh}:00`}
                          className={`min-w-[32px] border-y border-r border-slate-700 py-1.5 px-0.5 text-center font-mono font-semibold cursor-pointer transition-colors hover:bg-slate-800 ${
                            isRollCall
                              ? 'border-l-[3px] border-l-red-500 bg-red-950/40 text-red-200'
                              : 'border-l border-l-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="flex flex-col items-center justify-center gap-0.5 leading-none">
                            {isRollCall && (
                              <span className="px-0.5 py-[1px] rounded bg-red-600 text-[7px] font-bold tracking-tight text-white uppercase">
                                COUNT
                              </span>
                            )}
                            <span>{hh}</span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {SECURITY_SCHEDULE_ROWS.map((row) => {
                    const isActive = secTab === row.key;
                    const schedule = rules.securityRules[row.key].regime;
                    return (
                      <tr key={row.key}>
                        <th
                          scope="row"
                          onClick={() => setSecTab(row.key)}
                          title={`Switch active tab to ${row.label}`}
                          className={`sticky left-0 z-10 cursor-pointer border border-slate-700 px-2 py-1.5 text-left font-bold transition ${
                            isActive
                              ? 'bg-slate-800 text-white'
                              : 'bg-slate-900/95 hover:bg-slate-800/80'
                          }`}
                        >
                          <div className="relative flex items-center gap-1.5 pl-1.5">
                            <span
                              className={`absolute left-0 top-0 bottom-0 w-0.5 ${
                                isActive ? row.indicatorColor : 'bg-transparent'
                              }`}
                            />
                            <span className={row.textColor}>{row.label}</span>
                          </div>
                        </th>
                        {renderScheduleCells(row.label, schedule, (hour) =>
                          paintSecurityHour(row.key, hour),
                        )}
                      </tr>
                    );
                  })}

                  <tr className="bg-slate-900/90">
                    <td
                      colSpan={25}
                      className="border border-slate-700 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400"
                    >
                      Punishment Schedules
                    </td>
                  </tr>

                  {PUNISHMENT_SCHEDULE_ROWS.map((row) => {
                    const schedule = rules.punishmentRegimes[row.key];
                    return (
                      <tr key={row.key}>
                        <th
                          scope="row"
                          className="sticky left-0 z-10 bg-slate-900/95 border border-slate-700 px-2 py-1.5 text-left font-bold"
                        >
                          <div className="pl-1.5">
                            <span className={row.textColor}>{row.label}</span>
                          </div>
                        </th>
                        {renderScheduleCells(row.label, schedule, (hour) =>
                          paintPunishmentHour(row.key, hour),
                        )}
                      </tr>
                    );
                  })}

                  {customPunishments.map((cp) => (
                    <tr key={cp.id}>
                      <th
                        scope="row"
                        className="sticky left-0 z-10 bg-slate-900/95 border border-slate-700 px-1.5 py-1 text-left font-bold"
                      >
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={cp.label}
                            onChange={(e) =>
                              renameCustomPunishment(cp.id, e.target.value)
                            }
                            onBlur={(e) => {
                              if (!e.target.value.trim()) {
                                renameCustomPunishment(cp.id, 'Custom Punishment');
                              }
                            }}
                            aria-label={`Custom punishment block ${cp.label}`}
                            className="w-full min-w-0 bg-slate-950/70 border border-slate-700/80 rounded px-1.5 py-0.5 text-[10px] font-semibold text-rose-200 focus:outline-none focus:border-amber-400"
                          />
                          <button
                            type="button"
                            onClick={() => deleteCustomPunishment(cp.id)}
                            title={`Delete custom punishment "${cp.label}"`}
                            className="shrink-0 p-0.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </th>
                      {renderScheduleCells(cp.label, cp.regime, (hour) =>
                        paintCustomPunishmentHour(cp.id, hour),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center gap-2 border border-slate-700 bg-slate-900/70 px-2.5 py-2">
              <input
                type="text"
                value={newPunishmentLabel}
                onChange={(e) => setNewPunishmentLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomPunishment();
                  }
                }}
                placeholder="New punishment block (e.g. Hard Labor, Chain Gang)..."
                className="flex-1 min-w-[220px] bg-slate-950 border border-slate-700 px-2.5 py-1 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={addCustomPunishment}
                disabled={!newPunishmentLabel.trim()}
                className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold transition"
              >
                + Add Punishment Block
              </button>
            </div>
          </section>

          {/* Infractions & Punishments Table */}
          <section className="space-y-2 pt-2 border-t border-slate-800">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Gavel className="w-4 h-4 text-rose-400" />
              <span>Infractions &amp; Punishments</span>
            </div>

            <div className="overflow-x-auto border border-slate-700 bg-slate-950/60">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-[11px] uppercase tracking-wider text-slate-300">
                    <th className="border border-slate-700 px-3 py-1.5 text-left font-bold">
                      Infraction
                    </th>
                    <th className="border border-slate-700 px-3 py-1.5 text-left font-bold w-48">
                      Punishment
                    </th>
                    <th className="border border-slate-700 px-3 py-1.5 text-left font-bold w-36">
                      Time (hrs)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {Object.values(rules.infractions).map((inf) => {
                    const disabled = inf.punishment === 'none';
                    return (
                      <tr key={inf.id} className="hover:bg-slate-800/40">
                        <td className="border border-slate-700 px-3 py-1.5 font-medium text-slate-200">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5">
                              <span>{inf.label}</span>
                              {inf.custom && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-400">
                                  Custom
                                </span>
                              )}
                            </span>
                            {inf.custom && (
                              <button
                                type="button"
                                onClick={() => removeCustomInfraction(inf.id)}
                                title={`Delete custom infraction "${inf.label}"`}
                                className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="border border-slate-700 p-1">
                          <select
                            value={inf.punishment}
                            onChange={(e) =>
                              updateInfraction(inf.id, {
                                punishment: e.target.value as PunishmentDegree,
                              })
                            }
                            className="w-full bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100 focus:outline-none focus:border-amber-400"
                          >
                            {punishmentOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="border border-slate-700 p-1">
                          <input
                            type="number"
                            min={0}
                            max={72}
                            value={inf.hours}
                            disabled={disabled}
                            onChange={(e) =>
                              updateInfraction(inf.id, {
                                hours: clampPunishmentHours(e.target.value),
                              })
                            }
                            className="w-full bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100 focus:outline-none focus:border-amber-400 disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center gap-2 border border-slate-700 bg-slate-900/70 px-2.5 py-2">
              <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                + Add Custom Infraction
              </span>
              <input
                type="text"
                value={newInfractionLabel}
                onChange={(e) => setNewInfractionLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomInfraction();
                  }
                }}
                placeholder="e.g. Smuggling / Stash, Disrespecting Guard..."
                className="flex-1 min-w-[180px] bg-slate-950 border border-slate-700 px-2.5 py-1 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              <select
                value={newInfractionPunishment}
                onChange={(e) =>
                  setNewInfractionPunishment(e.target.value as PunishmentDegree)
                }
                className="w-36 bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100 focus:outline-none focus:border-amber-400"
              >
                {punishmentOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={72}
                  value={newInfractionHours}
                  disabled={newInfractionPunishment === 'none'}
                  onChange={(e) =>
                    setNewInfractionHours(clampPunishmentHours(e.target.value))
                  }
                  className="w-20 bg-slate-950 border border-slate-700 px-2 py-1 font-mono text-slate-100 focus:outline-none focus:border-amber-400 disabled:opacity-40 disabled:cursor-not-allowed"
                />
                <span className="text-[11px] text-slate-400">hrs</span>
              </div>
              <button
                type="button"
                onClick={addCustomInfraction}
                disabled={!newInfractionLabel.trim()}
                className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold transition"
              >
                + Add
              </button>
            </div>
          </section>

          {/* Policies Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
            <section className="space-y-3 bg-slate-800/40 border border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-100">
                <Utensils className="w-4 h-4 text-emerald-400" />
                <span>Nutrition &amp; Living Standards</span>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Meal Quality</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['low', 'medium', 'high'] as MealQuality[]).map((q) => (
                    <button
                      key={q}
                      onClick={() => updateSec({ mealQuality: q })}
                      className={`py-1.5 rounded-lg font-semibold capitalize border ${
                        secRules.mealQuality === q
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  {secRules.mealQuality === 'high'
                    ? '$10/inmate/day · +6% Mood bonus & faster hunger recovery'
                    : secRules.mealQuality === 'medium'
                    ? '$5/inmate/day · Balanced standard prison fare'
                    : '$2/inmate/day · Cheap slop, -8% Mood penalty'}
                </p>
              </div>

              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <span className="text-slate-200 font-medium">Lights Out at Night (Fallback 22:00–06:00)</span>
                <input
                  type="checkbox"
                  checked={rules.lightsOutAtNight}
                  onChange={(e) =>
                    onUpdateRules({ ...rules, lightsOutAtNight: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#2c4360]"
                />
              </label>

              {/* 24-Hour Global Lighting Schedule */}
              <div className="pt-1 border-t border-slate-700/70">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-slate-300 font-semibold text-[11px]">
                    24h Automated Lighting Schedule
                  </span>
                  <div className="flex items-center gap-1 text-[10px]">
                    {[
                      { label: 'Day 06–22', fn: (h: number) => h >= 6 && h < 22 },
                      { label: 'Night 18–07', fn: (h: number) => h >= 18 || h < 7 },
                      { label: 'All On', fn: () => true },
                      { label: 'All Off', fn: () => false },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        onClick={() =>
                          onUpdateRules({
                            ...rules,
                            lightSchedule: Array.from({ length: 24 }, (_, h) => preset.fn(h)),
                          })
                        }
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  {Array.from({ length: 24 }, (_, h) => {
                    const sched =
                      rules.lightSchedule && rules.lightSchedule.length === 24
                        ? rules.lightSchedule
                        : Array.from({ length: 24 }, (_, i) => !(rules.lightsOutAtNight && (i >= 22 || i < 6)));
                    const isOn = sched[h];
                    return (
                      <button
                        key={h}
                        onClick={() => {
                          const next = [...sched];
                          next[h] = !isOn;
                          onUpdateRules({ ...rules, lightSchedule: next });
                        }}
                        title={`${h.toString().padStart(2, '0')}:00 — Lights ${isOn ? 'ON' : 'OFF'}`}
                        className={`py-1 rounded font-mono text-[10px] font-bold border transition ${
                          isOn
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        {h.toString().padStart(2, '0')}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-200 font-medium">Allow Family Visitation</span>
                <input
                  type="checkbox"
                  checked={secRules.allowVisitation}
                  onChange={(e) =>
                    updateSec({ allowVisitation: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#2c4360]"
                />
              </label>
            </section>

            <section className="space-y-3 bg-slate-800/40 border border-slate-800 rounded-xl p-3.5">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-100">
                <Shield className="w-4 h-4 text-sky-400" />
                <span>Security &amp; Disciplinary Code</span>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Contraband Search Policy</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['none', 'random', 'strict'] as SearchPolicy[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => updateSec({ searchPolicy: p })}
                      className={`py-1.5 rounded-lg font-semibold capitalize border ${
                        secRules.searchPolicy === p
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Lockdown Punishment</span>
                  <span className="font-mono text-amber-400">
                    {secRules.punishmentLockdownHours} hrs
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  value={secRules.punishmentLockdownHours}
                  onChange={(e) =>
                    updateSec({
                      punishmentLockdownHours: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#2c4360]"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Solitary Confinement</span>
                  <span className="font-mono text-rose-400">
                    {secRules.punishmentSolitaryHours} hrs
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  value={secRules.punishmentSolitaryHours}
                  onChange={(e) =>
                    updateSec({
                      punishmentSolitaryHours: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#2c4360]"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Maximum Hair Length</span>
                  <span className="font-mono text-sky-400">
                    {(secRules.maxHairLength ?? 0.65) <= 0.08
                      ? 'Bald / Shaved'
                      : (secRules.maxHairLength ?? 0.65) <= 0.35
                      ? 'Buzzcut'
                      : (secRules.maxHairLength ?? 0.65) <= 0.65
                      ? 'Short'
                      : (secRules.maxHairLength ?? 0.65) <= 0.9
                      ? 'Medium'
                      : 'Any / Long'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={secRules.maxHairLength ?? 0.65}
                  onChange={(e) =>
                    updateSec({
                      maxHairLength: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#2c4360]"
                />
              </div>
            </section>
          </div>

          {/* Inmate Labor Quotas */}
          <section className="space-y-2.5 bg-slate-800/45 border border-slate-700/80 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
                Inmate Labor Quotas
              </div>
              <span className="text-[10px] text-slate-400">
                Auto-assigns unassigned inmates hourly &amp; fills Kitchen/Maintenance without hired staff
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ASSIGNABLE_JOBS.map((job) => {
                const jobKey = job.id as Exclude<InmateJob, 'unassigned'>;
                const count = rules.jobQuotas?.[jobKey] ?? 0;
                const setCount = (nextVal: number) => {
                  const clamped = Math.max(0, Math.min(50, nextVal));
                  onUpdateRules({
                    ...rules,
                    jobQuotas: {
                      ...(rules.jobQuotas ?? {}),
                      [jobKey]: clamped,
                    },
                  });
                };
                return (
                  <div
                    key={job.id}
                    className="flex items-center justify-between bg-slate-900/60 border border-slate-700 rounded-lg px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: job.color }}
                      />
                      <span className="text-[11px] font-semibold text-slate-200 truncate">
                        {job.shortLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCount(count - 1)}
                        className="w-5 h-5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-mono text-[11px] text-amber-300 font-bold">
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCount(count + 1)}
                        className="w-5 h-5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="px-5 py-3 bg-slate-800/60 border-t border-slate-700 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
          >
            Save &amp; Apply Regulations
          </button>
        </div>
      </div>

      <UniformEditorModal
        open={uniformEditorOpen}
        securityLevel={secTab}
        uniform={secRules.uniform}
        maxHairLength={secRules.maxHairLength ?? 0.65}
        onChangeMaxHairLength={(len) => updateSec({ maxHairLength: len })}
        onChange={(nextUniform) =>
          updateSec({
            uniform: nextUniform,
            uniformColor: nextUniform.topColor,
          })
        }
        onClose={() => setUniformEditorOpen(false)}
      />
    </div>
  );
};
