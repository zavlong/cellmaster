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
  Shield,
  FileText,
  Grid,
} from 'lucide-react';
import {
  CameraMode,
  NUM_FLOORS,
  PrisonRules,
  PrisonStats,
  RegimeActivity,
  RoofStyle,
  UtilityViewMode,
} from '../types/prison';
import { REGIME_META } from '../engine/catalog';
import { ROOF_COLOR_PRESETS, ROOF_STYLES } from '../renderer/roofBuilder';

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
  roofStyle?: RoofStyle;
  roofColor?: string;
  onSetRoofStyle?: (s: RoofStyle) => void;
  onSetRoofColor?: (c: string) => void;
  rendererBackend?: 'webgpu' | 'webgl2' | null;
  fps?: number | null;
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
  roofStyle = 'flat',
  roofColor = '#475569',
  onSetRoofStyle,
  onSetRoofColor,
  rendererBackend = null,
  fps = null,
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
            title="Save prison as .cellmaster file"
            className="flex items-center gap-1 bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] border border-[#8e7f64]/45 font-semibold px-2 py-1 rounded-xs transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Save</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Import .cellmaster prison file"
            className="flex items-center gap-1 bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] border border-[#8e7f64]/45 font-semibold px-2 py-1 rounded-xs transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-sky-400" />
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

        <div className="flex items-center gap-1.5 prison-inset rounded-xs px-2.5 py-1">
          <span className="prison-mono font-bold text-[#1c1813]">{timeStr}</span>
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
              className="px-1.5 py-0.5 rounded-xs font-bold text-[11px] bg-[#166534] hover:bg-[#14532d] text-[#faf6ec] transition"
            >
              + Tier
            </button>
          )}
          <button
            onClick={onToggleGhostFloors}
            title="Toggle Transparent Ghost Floors Above/Below (G)"
            className={`ml-1 px-1.5 py-0.5 rounded-xs text-[10px] font-semibold border transition ${
              showGhostFloors
                ? 'bg-[#2c4360] border-[#1f334a] text-[#faf6ec]'
                : 'bg-[#eae1cb]/75 border-[#8e7f64]/45 text-[#4c4335] hover:bg-[#d8ccb1]'
            }`}
          >
            Ghost
          </button>
        </div>

        {/* Camera Mode Switcher */}
        <div className="flex items-center gap-0.5 prison-inset rounded-xs p-0.5">
          <Eye className="w-3.5 h-3.5 text-[#1e3a8a] mx-1" />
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
              className={`px-2 py-0.5 rounded-xs text-[11px] font-semibold transition ${
                cameraMode === mode
                  ? 'bg-[#231f1a] text-[#faf6ec] font-bold'
                  : 'text-[#2e281f] hover:bg-[#ddd1b7]'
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

        {/* Exterior Roof Style & Color Selector */}
        {cameraMode === 'exterior' && (
          <div className="flex items-center gap-1 prison-inset rounded-xs px-1.5 py-0.5">
            <span className="text-[9px] font-bold uppercase tracking-wider text-[#5a4f3f] mr-0.5">
              Roof
            </span>
            {ROOF_STYLES.map((rs) => {
              const active = roofStyle === rs.id;
              return (
                <button
                  key={rs.id}
                  type="button"
                  onClick={() => onSetRoofStyle?.(rs.id)}
                  title={rs.label}
                  className={`w-6 h-5 rounded-xs border transition cursor-pointer flex items-center justify-center ${
                    active
                      ? 'bg-[#2c4360] text-[#efe7d4] border-[#1f334a]'
                      : 'bg-[#eae1cb]/80 text-[#332d25] border-[#8e7f64]/45 hover:bg-[#d8ccb1]'
                  }`}
                >
                  <svg
                    viewBox="0 0 18 14"
                    className="w-4 h-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {rs.id === 'flat' && (
                      <>
                        <path d="M2 8h14" />
                        <path d="M3.5 8v4h11V8" strokeWidth="1.2" />
                      </>
                    )}
                    {rs.id === 'parapet' && (
                      <>
                        <path d="M2 5v7h14V5" />
                        <path d="M2 7h14" strokeWidth="1.2" />
                      </>
                    )}
                    {rs.id === 'gable' && (
                      <>
                        <path d="M1.5 8.5L9 2.5l7.5 6" />
                        <path d="M3.5 8.5v3.5h11V8.5" strokeWidth="1.2" />
                      </>
                    )}
                    {rs.id === 'hip' && (
                      <>
                        <path d="M2 8.5L5.5 4h7L16 8.5Z" />
                        <path d="M3.5 8.5v3.5h11V8.5" strokeWidth="1.2" />
                      </>
                    )}
                    {rs.id === 'mansard' && (
                      <>
                        <path d="M2 8.5L4.5 3.5h9L16 8.5" />
                        <path d="M4.5 3.5L6 6h6l1.5-2.5" strokeWidth="1.1" />
                        <path d="M3.5 8.5v3.5h11V8.5" strokeWidth="1.2" />
                      </>
                    )}
                    {rs.id === 'sawtooth' && (
                      <>
                        <path d="M2 8.5L6.5 3.5v5L11 3.5v5L15.5 3.5v5" />
                        <path d="M3 8.5v3.5h12V8.5" strokeWidth="1.2" />
                      </>
                    )}
                  </svg>
                </button>
              );
            })}
            <div className="h-3.5 w-px bg-[#8e7f64]/35 mx-0.5" />
            {ROOF_COLOR_PRESETS.map((rc) => {
              const active = roofColor.toLowerCase() === rc.hex.toLowerCase();
              return (
                <button
                  key={rc.hex}
                  type="button"
                  onClick={() => onSetRoofColor?.(rc.hex)}
                  title={rc.label}
                  className={`w-3.5 h-3.5 rounded-xs border transition cursor-pointer ${
                    active
                      ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                      : 'border-[#8e7f64]/50 hover:scale-105'
                  }`}
                  style={{ backgroundColor: rc.hex }}
                />
              );
            })}
          </div>
        )}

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
          <button
            onClick={() => onSetUtilityView?.(utilityView === 'security' ? 'none' : 'security')}
            title="Toggle Security & Punishment Sector Overlay"
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition ${
              utilityView === 'security'
                ? 'bg-[#2c4360] text-[#efe7d4] shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Shield className={`w-3.5 h-3.5 ${utilityView === 'security' ? 'text-[#efe7d4]' : 'text-[#263c5e]'}`} />
            <span>Security</span>
          </button>
          <button
            onClick={onToggleZones}
            title="Toggle Zone Overlay"
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition ${
              showZones !== false
                ? 'bg-[#2c4360] text-[#efe7d4] shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Grid className={`w-3.5 h-3.5 ${showZones !== false ? 'text-[#efe7d4]' : 'text-[#4c4335]'}`} />
            <span>Zones</span>
          </button>
        </div>

        <button
          onClick={onIntakeInmate}
          title="Accept 1 New Inmate"
          className="flex items-center gap-1 bg-[#166534] hover:bg-[#14532d] text-[#faf6ec] prison-heading font-bold tracking-wider px-2.5 py-1 rounded-xs border border-[#0f4524] transition"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Intake</span>
        </button>

        <button
          onClick={onOpenDirectory}
          title="Open Inmate Roster"
          className="flex items-center gap-1 bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] prison-heading font-bold tracking-wider px-2.5 py-1 rounded-xs border border-[#8e7f64]/45 transition"
        >
          <Users className="w-3.5 h-3.5 text-[#1e3a8a]" />
          <span>Inmates</span>
        </button>

        <button
          onClick={onOpenStaffDirectory}
          title="Open Staff Roster"
          className="flex items-center gap-1 bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] prison-heading font-bold tracking-wider px-2.5 py-1 rounded-xs border border-[#8e7f64]/45 transition"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#1e3a8a]" />
          <span>Staff</span>
        </button>

        <button
          onClick={onOpenRules}
          className="flex items-center gap-1 bg-[#eae1cb]/75 hover:bg-[#d8ccb1] text-[#1c1813] prison-heading font-bold tracking-wider px-2.5 py-1 rounded-xs border border-[#8e7f64]/45 transition"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#92400e]" />
          <span>Rules &amp; Regime</span>
        </button>

        <button
          onClick={onToggleEmergencyLockdown}
          title="Toggle Emergency Lockdown"
          className={`flex items-center gap-1 prison-heading font-bold tracking-wider px-2.5 py-1 rounded-xs transition ${
            rules.emergencyLockdown
              ? 'bg-[#8c1d18] hover:bg-[#731612] text-[#faf6ec] border border-[#5e100d]'
              : 'bg-[#faf5e9] hover:bg-red-100 text-[#8c1d18] border-2 border-[#8c1d18]'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Lockdown</span>
        </button>
        </div>
      </div>
    </header>
  );
});
