import React, { useRef } from 'react';
import {
  Pause,
  Play,
  FastForward,
  ShieldAlert,
  SlidersHorizontal,
  UserPlus,
  Layers,
  Eye,
  RotateCcw,
  RotateCw,
  DollarSign,
  Users,
  ShieldCheck,
  Smile,
  Download,
  Upload,
  Zap,
  Droplets,
  Cable,
} from 'lucide-react';
import {
  CameraMode,
  NUM_FLOORS,
  PrisonRules,
  PrisonStats,
  RegimeActivity,
  UtilityViewMode,
} from '../types/prison';
import { REGIME_META } from '../engine/catalog';

interface TopBarProps {
  timeStr: string;
  currentRegime: RegimeActivity;
  speed: number;
  onSetSpeed: (s: number) => void;
  stats: PrisonStats;
  currentFloor: number;
  onSetFloor: (f: number) => void;
  unlockedFloors: number;
  onAddFloor: () => void;
  showGhostFloors: boolean;
  onToggleGhostFloors: () => void;
  cameraMode: CameraMode;
  onSetCameraMode: (m: CameraMode) => void;
  onRotateCamera: (delta: number) => void;
  rules: PrisonRules;
  onToggleEmergencyLockdown: () => void;
  onOpenRules: () => void;
  onOpenDirectory?: () => void;
  onOpenStaffDirectory?: () => void;
  onIntakeInmate: () => void;
  onOpenCreateMenu: () => void;
  onSavePrison?: () => void;
  onImportPrison?: (file: File) => void;
  prisonName: string;
  utilityView?: UtilityViewMode;
  onSetUtilityView?: (v: UtilityViewMode) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  timeStr,
  currentRegime,
  speed,
  onSetSpeed,
  stats,
  currentFloor,
  onSetFloor,
  unlockedFloors,
  onAddFloor,
  showGhostFloors,
  onToggleGhostFloors,
  cameraMode,
  onSetCameraMode,
  onRotateCamera,
  rules,
  onToggleEmergencyLockdown,
  onOpenRules,
  onOpenDirectory,
  onOpenStaffDirectory,
  onIntakeInmate,
  onOpenCreateMenu,
  onSavePrison,
  onImportPrison,
  prisonName,
  utilityView = 'none',
  onSetUtilityView,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const regimeInfo = REGIME_META[currentRegime];
  const net = stats.dailyIncome - stats.dailyExpense;

  return (
    <header className="pointer-events-auto prison-panel text-xs">
      <div className={rules.emergencyLockdown ? 'prison-hazard-red animate-pulse' : 'prison-hazard-bar'} />
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
        {/* Left: Brand + Time + Speed + Regime */}
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenCreateMenu}
            title="Facility Charter / Main Menu"
            className="flex items-center gap-2 pr-2.5 border-r border-slate-700 hover:opacity-90 transition cursor-pointer"
          >
            <div className="flex items-center justify-center gap-[2px] w-5 h-5 rounded-sm bg-amber-500/15 border border-amber-500/60 px-1">
              <span className="w-[2px] h-3 bg-amber-400" />
              <span className="w-[2px] h-3 bg-amber-400" />
              <span className="w-[2px] h-3 bg-amber-400" />
            </div>
            <div className="text-left leading-none">
              <div className="text-[8px] prison-mono tracking-widest text-amber-400/90 uppercase">
                DOC FACILITY
              </div>
              <span className="prison-heading text-base font-extrabold text-slate-100">
                {prisonName}
              </span>
            </div>
          </button>

        <div className="flex items-center gap-1 pr-2 border-r border-slate-700">
          <button
            onClick={onSavePrison}
            title="Save prison as .cellmaster file"
            className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 font-semibold px-2 py-1 rounded-sm transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Save</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Import .cellmaster prison file"
            className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 font-semibold px-2 py-1 rounded-sm transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-amber-400" />
            <span>Import</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".cellmaster,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportPrison?.(file);
              }
              e.target.value = '';
            }}
          />
        </div>

        <div className="flex items-center gap-1.5 prison-inset rounded-sm px-2.5 py-1">
          <span className="prison-mono font-bold text-amber-300">{timeStr}</span>
          <div className="flex items-center gap-0.5 ml-1.5">
            <button
              onClick={() => onSetSpeed(0)}
              title="Pause (Space)"
              className={`p-1 rounded ${
                speed === 0 ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onSetSpeed(1)}
              title="Normal Speed"
              className={`px-1.5 py-0.5 rounded font-semibold ${
                speed === 1 ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Play className="w-3.5 h-3.5 inline" />
            </button>
            <button
              onClick={() => onSetSpeed(2)}
              title="Fast (2x)"
              className={`px-1.5 py-0.5 rounded font-semibold ${
                speed === 2 ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              2x
            </button>
            <button
              onClick={() => onSetSpeed(4)}
              title="Ultra (4x)"
              className={`px-1.5 py-0.5 rounded font-semibold flex items-center ${
                speed === 4 ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              <FastForward className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div
          className={`px-2.5 py-1 rounded-sm prison-heading font-extrabold tracking-wider text-xs text-white border border-white/15 shadow-sm ${
            rules.emergencyLockdown ? 'bg-red-700 animate-pulse border-red-400' : regimeInfo.bg
          }`}
        >
          {rules.emergencyLockdown ? 'EMERGENCY LOCKDOWN' : regimeInfo.label}
        </div>
      </div>

      {/* Center: Economy & Prison Metrics */}
      <div className="flex items-center gap-3 prison-inset rounded-sm px-3 py-1">
        <div className="flex items-center gap-1" title={`Daily Net: ${net >= 0 ? '+' : ''}$${net}`}>
          <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
          <span className="prison-mono font-bold text-slate-100">${stats.budget.toLocaleString()}</span>
          <span className={`prison-mono text-[10px] ${net >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            ({net >= 0 ? '+' : ''}${net}/d)
          </span>
        </div>

        <div className="h-3.5 w-px bg-slate-700" />

        <div className="flex items-center gap-1" title="Inmates / Cell Capacity">
          <Users className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-semibold">
            {stats.inmateCount}/{stats.capacity}
          </span>
          <span className="text-slate-400 text-[10px]">
            ({stats.guardCount}G · {stats.cookCount}C)
          </span>
        </div>

        <div className="h-3.5 w-px bg-slate-700" />

        <div className="flex items-center gap-1" title="Average Inmate Mood">
          <Smile
            className={`w-3.5 h-3.5 ${
              stats.avgMood >= 65
                ? 'text-emerald-400'
                : stats.avgMood >= 40
                ? 'text-amber-400'
                : 'text-rose-400'
            }`}
          />
          <span className="font-semibold">{stats.avgMood}%</span>
        </div>
      </div>

      {/* Right: Floor Level, Camera Mode, Rules, Intake, Lockdown */}
      <div className="flex items-center gap-2">
        {/* Floor Level Switcher */}
        <div
          className="flex items-center gap-1 prison-inset rounded-sm px-2 py-1"
          title="Switch Floor Level (F1–F6)"
        >
          <Layers className="w-3.5 h-3.5 text-amber-400 mr-0.5" />
          {Array.from({ length: unlockedFloors }, (_, f) => (
            <button
              key={f}
              onClick={() => onSetFloor(f)}
              className={`px-1.5 py-0.5 rounded-sm prison-mono font-bold text-[11px] transition ${
                currentFloor === f
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              F{f + 1}
            </button>
          ))}
          {unlockedFloors < NUM_FLOORS && (
            <button
              onClick={onAddFloor}
              title="Add Upper Floor"
              className="px-1.5 py-0.5 rounded-sm font-bold text-[11px] bg-emerald-700/90 hover:bg-emerald-600 text-white transition"
            >
              + Tier
            </button>
          )}
          <button
            onClick={onToggleGhostFloors}
            title="Toggle Transparent Ghost Floors Above/Below (G)"
            className={`ml-1 px-1.5 py-0.5 rounded-sm text-[10px] font-semibold border transition ${
              showGhostFloors
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                : 'bg-slate-900/60 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            Ghost
          </button>
        </div>

        {/* Camera Mode Switcher */}
        <div className="flex items-center gap-0.5 prison-inset rounded-sm p-0.5">
          <Eye className="w-3.5 h-3.5 text-amber-400 mx-1" />
          {(
            [
              ['topdown', '2D Top'],
              ['isometric', '2.5D Iso'],
              ['firstperson', '3D 1st-Person'],
              ['exterior', 'Exterior', 'Exterior view (all floors opaque, Key 4)'],
            ] as [CameraMode, string, string?][]
          ).map(([mode, label, tooltip]) => (
            <button
              key={mode}
              onClick={() => onSetCameraMode(mode)}
              title={tooltip}
              className={`px-2 py-0.5 rounded-sm text-[11px] font-semibold transition ${
                cameraMode === mode
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            onClick={() => onRotateCamera(Math.PI / 4)}
            title="Rotate Left (Q)"
            className="p-1 text-slate-300 hover:bg-slate-700 rounded ml-0.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onRotateCamera(-Math.PI / 4)}
            title="Rotate Right (E)"
            className="p-1 text-slate-300 hover:bg-slate-700 rounded"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Utility Overlay Toggles */}
        <div className="flex items-center gap-0.5 prison-inset rounded-sm p-0.5">
          <button
            onClick={() => onSetUtilityView?.(utilityView === 'power' ? 'none' : 'power')}
            title="Toggle Power Grid Overlay"
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition ${
              utilityView === 'power'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Zap className={`w-3.5 h-3.5 ${utilityView === 'power' ? 'text-slate-950' : 'text-amber-400'}`} />
            <span>Power</span>
          </button>
          <button
            onClick={() => onSetUtilityView?.(utilityView === 'water' ? 'none' : 'water')}
            title="Toggle Water Pipe Overlay"
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition ${
              utilityView === 'water'
                ? 'bg-cyan-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Droplets className={`w-3.5 h-3.5 ${utilityView === 'water' ? 'text-slate-950' : 'text-cyan-400'}`} />
            <span>Water</span>
          </button>
          <button
            onClick={() => onSetUtilityView?.(utilityView === 'wiring' ? 'none' : 'wiring')}
            title="Toggle Hidden Door/Light Control Wiring Overlay"
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition ${
              utilityView === 'wiring'
                ? 'bg-purple-500 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Cable className={`w-3.5 h-3.5 ${utilityView === 'wiring' ? 'text-white' : 'text-purple-400'}`} />
            <span>Wiring</span>
          </button>
        </div>

        <button
          onClick={onIntakeInmate}
          title="Accept 1 New Inmate"
          className="flex items-center gap-1 bg-emerald-700 hover:bg-emerald-600 text-white prison-heading font-bold tracking-wider px-2.5 py-1 rounded-sm border border-emerald-500/60 transition"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Intake</span>
        </button>

        <button
          onClick={onOpenDirectory}
          title="Open Inmate Roster"
          className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-100 prison-heading font-bold tracking-wider px-2.5 py-1 rounded-sm border border-slate-600 transition"
        >
          <Users className="w-3.5 h-3.5 text-amber-400" />
          <span>Inmates</span>
        </button>

        <button
          onClick={onOpenStaffDirectory}
          title="Open Staff Roster"
          className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-100 prison-heading font-bold tracking-wider px-2.5 py-1 rounded-sm border border-slate-600 transition"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
          <span>Staff</span>
        </button>

        <button
          onClick={onOpenRules}
          className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-100 prison-heading font-bold tracking-wider px-2.5 py-1 rounded-sm border border-slate-600 transition"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
          <span>Rules &amp; Regime</span>
        </button>

        <button
          onClick={onToggleEmergencyLockdown}
          title="Toggle Emergency Lockdown"
          className={`flex items-center gap-1 prison-heading font-extrabold tracking-wider px-2.5 py-1 rounded-sm transition ${
            rules.emergencyLockdown
              ? 'bg-red-600 hover:bg-red-500 text-white border border-red-400'
              : 'bg-slate-900 hover:bg-red-950 text-red-400 border border-red-800/70'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Lockdown</span>
        </button>
        </div>
      </div>
    </header>
  );
};
