import React, { useRef } from 'react';
import {
  Pause,
  Play,
  FastForward,
  ShieldAlert,
  SlidersHorizontal,
  UserPlus,
  Layers,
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
  Shield,
  FileText,
  Grid,
  Plus,
  Ghost,
  Map,
  Box,
  Footprints,
  Building2,
  ClipboardCheck,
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
  showZones?: boolean;
  onToggleZones?: () => void;
  rendererBackend?: 'webgpu' | 'webgl2' | null;
  fps?: number | null;
  checklistOpen?: boolean;
  onToggleChecklist?: () => void;
  checklistSummary?: { done: number; total: number };
  onEnterPlayMode?: (mode: 'fp_guard' | 'fp_inmate') => void;
}

export const TopBar: React.FC<TopBarProps> = React.memo(({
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
  showZones = true,
  onToggleZones,
  rendererBackend = null,
  fps = null,
  checklistOpen = false,
  onToggleChecklist,
  checklistSummary,
  onEnterPlayMode,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const regimeInfo = REGIME_META[currentRegime];
  const net = stats.dailyIncome - stats.dailyExpense;

  return (
    <header className="pointer-events-auto prison-panel paper-rule-header text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
        {/* Left: Brand + Time + Speed + Regime */}
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenCreateMenu}
            title="Facility Charter / Main Menu"
            className="flex items-center gap-2 pr-2.5 border-r border-[#8e7f64]/35 hover:opacity-85 transition cursor-pointer"
          >
            <div className="flex items-center justify-center w-6 h-6 rounded-xs bg-[#ebe2ce] border border-[#3c3429]">
              <FileText className="w-3.5 h-3.5 text-[#231f1a]" />
            </div>
            <div className="text-left leading-none">
              <div className="text-[8px] prison-mono tracking-widest text-[#695e4c] uppercase font-bold">
                DOC CHARTER LEDGER
              </div>
              <span className="prison-heading text-base font-bold text-[#14110d]">
                {prisonName}
              </span>
            </div>
          </button>

        <div className="flex items-center gap-1 pr-2 border-r border-[#8e7f64]/35">
          <button
            onClick={onSavePrison}
            title="Save Prison (.cellmaster)"
            aria-label="Save Prison (.cellmaster)"
            className="w-7 h-6 flex items-center justify-center bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] border border-[#8e7f64]/45 rounded-xs transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-500" />
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Import Prison (.cellmaster)"
            aria-label="Import Prison (.cellmaster)"
            className="w-7 h-6 flex items-center justify-center bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] border border-[#8e7f64]/45 rounded-xs transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-sky-500" />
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

        <div className="flex items-center gap-1.5 prison-inset rounded-xs px-2.5 py-1">
          <span className="prison-mono font-bold text-[#1c1813]">{timeStr}</span>
          <div className="flex items-center gap-0.5 ml-1.5">
            <button
              onClick={() => onSetSpeed(0)}
              title="Pause (Space)"
              aria-label="Pause (Space)"
              className={`p-1 rounded ${
                speed === 0 ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onSetSpeed(1)}
              title="Normal Speed"
              aria-label="Normal Speed"
              className={`px-1.5 py-0.5 rounded font-semibold ${
                speed === 1 ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Play className="w-3.5 h-3.5 inline" />
            </button>
            <button
              onClick={() => onSetSpeed(2)}
              title="Fast (2x)"
              aria-label="Fast (2x)"
              className={`px-1.5 py-0.5 rounded font-semibold ${
                speed === 2 ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              2x
            </button>
            <button
              onClick={() => onSetSpeed(4)}
              title="Ultra (4x)"
              aria-label="Ultra (4x)"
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

        <div className="h-3.5 w-px bg-[#8e7f64]/35" />

        <div className="flex items-center gap-1" title="Inmates / Cell Capacity">
          <Users className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-semibold">
            {stats.inmateCount}/{stats.capacity}
          </span>
          <span className="text-slate-400 text-[10px]">
            ({stats.guardCount}G · {stats.cookCount}C)
          </span>
        </div>

        <div className="h-3.5 w-px bg-[#8e7f64]/35" />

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

        {rendererBackend && (
          <>
            <div className="h-3.5 w-px bg-[#8e7f64]/35" />
            <span
              title={
                rendererBackend === 'webgpu'
                  ? 'Rendering via native WebGPU (WGSL shaders)'
                  : 'WebGPU unavailable — automatically using WebGL2 fallback'
              }
              className={`prison-mono text-[10px] font-bold tracking-wide px-1.5 py-0.5 rounded-xs ${
                rendererBackend === 'webgpu'
                  ? 'bg-[#24593a]/15 text-[#24593a]'
                  : 'bg-[#5a4f3f]/12 text-[#5a4f3f]'
              }`}
            >
              {rendererBackend === 'webgpu' ? 'WebGPU' : 'WebGL2'}
              {fps !== null ? ` · ${fps} fps` : ''}
            </span>
          </>
        )}
      </div>

      {/* Right: Floor Level, Camera Mode, Rules, Intake, Lockdown */}
      <div className="flex items-center gap-2">
        {/* Floor Level Switcher */}
        <div
          className="flex items-center gap-1 prison-inset rounded-xs px-2 py-1"
          title="Switch Floor Level (F1–F6)"
        >
          <Layers className="w-3.5 h-3.5 text-[#1e3a8a] mr-0.5" />
          {Array.from({ length: unlockedFloors }, (_, f) => (
            <button
              key={f}
              onClick={() => onSetFloor(f)}
              className={`px-1.5 py-0.5 rounded-xs prison-mono font-bold text-[11px] transition ${
                currentFloor === f
                  ? 'bg-[#231f1a] text-[#faf6ec]'
                  : 'text-[#2e281f] hover:bg-[#ddd1b7]'
              }`}
            >
              F{f + 1}
            </button>
          ))}
          {unlockedFloors < NUM_FLOORS && (
            <button
              onClick={onAddFloor}
              title="Add Upper Floor"
              aria-label="Add Upper Floor"
              className="w-6 h-6 flex items-center justify-center rounded-xs bg-[#166534] hover:bg-[#14532d] text-[#faf6ec] transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={onToggleGhostFloors}
            title="Toggle Ghost Floors (G)"
            aria-label="Toggle Ghost Floors (G)"
            className={`ml-0.5 w-7 h-6 flex items-center justify-center rounded-xs border transition cursor-pointer ${
              showGhostFloors
                ? 'bg-[#2c4360] border-[#1f334a] text-[#faf6ec]'
                : 'bg-[#eae1cb]/75 border-[#8e7f64]/45 text-[#4c4335] hover:bg-[#d8ccb1]'
            }`}
          >
            <Ghost className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Camera Mode Switcher */}
        <div className="flex items-center gap-0.5 prison-inset rounded-xs p-0.5">
          {(
            [
              ['topdown', '2D Top-Down (1)', <Map className="w-3.5 h-3.5" />],
              ['isometric', '2.5D Isometric (2)', <Box className="w-3.5 h-3.5" />],
              ['firstperson', '3D First-Person (3)', <Footprints className="w-3.5 h-3.5" />],
              ['exterior', 'Exterior View — All Floors Opaque (4)', <Building2 className="w-3.5 h-3.5" />],
            ] as [CameraMode, string, React.ReactNode][]
          ).map(([mode, tooltip, icon]) => (
            <button
              key={mode}
              onClick={() => onSetCameraMode(mode)}
              title={tooltip}
              aria-label={tooltip}
              className={`w-7 h-6 flex items-center justify-center rounded-xs transition cursor-pointer ${
                cameraMode === mode
                  ? 'bg-[#231f1a] text-[#faf6ec]'
                  : 'text-[#2e281f] hover:bg-[#ddd1b7]'
              }`}
            >
              {icon}
            </button>
          ))}
          <button
            onClick={() => onRotateCamera(Math.PI / 4)}
            title="Rotate Left (Q)"
            aria-label="Rotate Left (Q)"
            className="w-7 h-6 flex items-center justify-center text-[#2e281f] hover:bg-[#ddd1b7] rounded-xs ml-0.5 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onRotateCamera(-Math.PI / 4)}
            title="Rotate Right (E)"
            aria-label="Rotate Right (E)"
            className="w-7 h-6 flex items-center justify-center text-[#2e281f] hover:bg-[#ddd1b7] rounded-xs transition cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          {onEnterPlayMode && (
            <>
              <div className="h-4 w-px bg-[#8e7f64]/40 mx-0.5" />
              <button
                onClick={() => onEnterPlayMode('fp_guard')}
                title="First-Person Game Mode: Play as Guard"
                aria-label="First-Person Game Mode: Play as Guard"
                className="w-7 h-6 flex items-center justify-center rounded-xs bg-[#1f3a5f] hover:bg-[#162b47] text-[#faf6ec] transition cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onEnterPlayMode('fp_inmate')}
                title="First-Person Game Mode: Play as Inmate"
                aria-label="First-Person Game Mode: Play as Inmate"
                className="w-7 h-6 flex items-center justify-center rounded-xs bg-[#b45309] hover:bg-[#92400e] text-[#faf6ec] transition cursor-pointer"
              >
                <Footprints className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        {/* Utility Overlay Toggles */}
        <div className="flex items-center gap-0.5 prison-inset rounded-sm p-0.5">
          <button
            onClick={() => onSetUtilityView?.(utilityView === 'power' ? 'none' : 'power')}
            title="Power Grid Overlay"
            aria-label="Power Grid Overlay"
            className={`w-7 h-6 flex items-center justify-center rounded-xs transition cursor-pointer ${
              utilityView === 'power'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Zap className={`w-3.5 h-3.5 ${utilityView === 'power' ? 'text-slate-950' : 'text-amber-400'}`} />
          </button>
          <button
            onClick={() => onSetUtilityView?.(utilityView === 'water' ? 'none' : 'water')}
            title="Water Pipe Overlay"
            aria-label="Water Pipe Overlay"
            className={`w-7 h-6 flex items-center justify-center rounded-xs transition cursor-pointer ${
              utilityView === 'water'
                ? 'bg-cyan-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Droplets className={`w-3.5 h-3.5 ${utilityView === 'water' ? 'text-slate-950' : 'text-cyan-400'}`} />
          </button>
          <button
            onClick={() => onSetUtilityView?.(utilityView === 'wiring' ? 'none' : 'wiring')}
            title="Control Wiring Overlay"
            aria-label="Control Wiring Overlay"
            className={`w-7 h-6 flex items-center justify-center rounded-xs transition cursor-pointer ${
              utilityView === 'wiring'
                ? 'bg-purple-500 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Cable className={`w-3.5 h-3.5 ${utilityView === 'wiring' ? 'text-white' : 'text-purple-400'}`} />
          </button>
          <button
            onClick={() => onSetUtilityView?.(utilityView === 'security' ? 'none' : 'security')}
            title="Security & Punishment Sectors"
            aria-label="Security & Punishment Sectors"
            className={`w-7 h-6 flex items-center justify-center rounded-xs transition cursor-pointer ${
              utilityView === 'security'
                ? 'bg-[#2c4360] text-[#efe7d4] shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Shield className={`w-3.5 h-3.5 ${utilityView === 'security' ? 'text-[#efe7d4]' : 'text-[#263c5e]'}`} />
          </button>
          <button
            onClick={onToggleZones}
            title="Toggle Zone Overlay (Z)"
            aria-label="Toggle Zone Overlay (Z)"
            className={`w-7 h-6 flex items-center justify-center rounded-xs transition cursor-pointer ${
              showZones !== false
                ? 'bg-[#2c4360] text-[#efe7d4] shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Grid className={`w-3.5 h-3.5 ${showZones !== false ? 'text-[#efe7d4]' : 'text-[#4c4335]'}`} />
          </button>
        </div>

        {onToggleChecklist && checklistSummary && (
          <button
            onClick={onToggleChecklist}
            title={`Prison Essentials Checklist (${checklistSummary.done}/${checklistSummary.total} ready)`}
            aria-label={`Prison Essentials Checklist (${checklistSummary.done}/${checklistSummary.total} ready)`}
            className={`px-1.5 h-6 flex items-center gap-1 rounded-xs border prison-mono text-[10px] font-bold transition cursor-pointer ${
              checklistSummary.done === checklistSummary.total
                ? 'bg-[#166534] border-[#0f4524] text-[#faf6ec]'
                : checklistOpen
                ? 'bg-[#2c4360] border-[#1f334a] text-[#efe7d4]'
                : 'bg-[#eae1cb]/75 border-[#8e7f64]/45 text-[#1c1813] hover:bg-[#d8ccb1]'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>
              {checklistSummary.done}/{checklistSummary.total}
            </span>
          </button>
        )}

        <button
          onClick={onIntakeInmate}
          title="Accept 1 New Inmate"
          aria-label="Accept 1 New Inmate"
          className="w-7 h-6 flex items-center justify-center bg-[#166534] hover:bg-[#14532d] text-[#faf6ec] rounded-xs border border-[#0f4524] transition cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onOpenDirectory}
          title="Inmate Roster"
          aria-label="Inmate Roster"
          className="w-7 h-6 flex items-center justify-center bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] rounded-xs border border-[#8e7f64]/45 transition cursor-pointer"
        >
          <Users className="w-3.5 h-3.5 text-[#1e3a8a]" />
        </button>

        <button
          onClick={onOpenStaffDirectory}
          title="Staff Roster"
          aria-label="Staff Roster"
          className="w-7 h-6 flex items-center justify-center bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] rounded-xs border border-[#8e7f64]/45 transition cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#1e3a8a]" />
        </button>

        <button
          onClick={onOpenRules}
          title="Rules, Regime & Uniforms"
          aria-label="Rules, Regime & Uniforms"
          className="w-7 h-6 flex items-center justify-center bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] rounded-xs border border-[#8e7f64]/45 transition cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#92400e]" />
        </button>

        <button
          onClick={onToggleEmergencyLockdown}
          title="Emergency Lockdown"
          aria-label="Emergency Lockdown"
          className={`w-7 h-6 flex items-center justify-center rounded-xs transition cursor-pointer ${
            rules.emergencyLockdown
              ? 'bg-[#8c1d18] hover:bg-[#731612] text-[#faf6ec] border border-[#5e100d]'
              : 'bg-[#faf5e9] hover:bg-red-100 text-[#8c1d18] border-2 border-[#8c1d18]'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
        </button>
        </div>
      </div>
    </header>
  );
});
