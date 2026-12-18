import React, { useState } from 'react';
import {
  MousePointer2,
  Hammer,
  Grid,
  Armchair,
  Users,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Pipette,
  Zap,
} from 'lucide-react';
import {
  BuildToolSelection,
  FloorLineStyle,
  FurnitureGroup,
  LightMode,
  LightStyle,
  PrisonStats,
  ToolCategory,
  WallDragMode,
} from '../types/prison';
import {
  BED_BASES,
  BED_MATERIALS,
  BED_MOUNTS,
  BED_STYLES,
  DOOR_ACTIONS,
  DOOR_MATERIALS,
  FLOOR_MATERIALS,
  FURNITURE_GROUPS,
  FURNITURE_TOOLS,
  SINK_MOUNTS,
  STAFF_TOOLS,
  STRUCTURE_TOOLS,
  ToolItemMeta,
  UTILITY_TOOLS,
  WALL_MATERIALS,
  WINDOW_MATERIALS,
  ZONE_TOOLS,
} from '../engine/catalog';
import { HsvColorPicker } from './HsvColorPicker';
import { IsoIcon } from './IsoIcon';

interface BuildDockProps {
  tool: BuildToolSelection;
  onSelectTool: (t: BuildToolSelection) => void;
  hoverCoord: { floor: number; x: number; z: number } | null;
  eyedropperActive: boolean;
  onToggleEyedropper: () => void;
  furnitureGroup: FurnitureGroup;
  onSelectFurnitureGroup: (g: FurnitureGroup) => void;
  editingCoord: { floor: number; x: number; z: number; kind?: 'furniture' | 'structure' } | null;
  onExitEdit: () => void;
  onClearFloorLines?: () => void;
  stats?: PrisonStats;
}

const CATEGORIES: Array<{ id: ToolCategory; label: string; icon: React.ReactNode }> = [
  { id: 'inspect', label: 'Observe', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
  { id: 'structure', label: 'Build', icon: <Hammer className="w-3.5 h-3.5" /> },
  { id: 'zones', label: 'Zones', icon: <Grid className="w-3.5 h-3.5" /> },
  { id: 'furniture', label: 'Furniture', icon: <Armchair className="w-3.5 h-3.5" /> },
  { id: 'utilities', label: 'Utilities', icon: <Zap className="w-3.5 h-3.5" /> },
  { id: 'staff', label: 'Staff', icon: <Users className="w-3.5 h-3.5" /> },
];

const WALL_COLOR_PRESETS = [
  '#b96a5d',
  '#9ca3af',
  '#78716c',
  '#475569',
  '#9a6845',
  '#e2e8f0',
  '#1e293b',
  '#bae6fd',
];

export const BuildDock: React.FC<BuildDockProps> = ({
  tool,
  onSelectTool,
  hoverCoord,
  eyedropperActive,
  onToggleEyedropper,
  furnitureGroup,
  onSelectFurnitureGroup,
  editingCoord,
  onExitEdit,
  onClearFloorLines,
  stats,
}) => {
  const [hsvOpen, setHsvOpen] = useState(false);
  const items: ToolItemMeta[] =
    tool.category === 'structure'
      ? STRUCTURE_TOOLS
      : tool.category === 'zones'
      ? ZONE_TOOLS
      : tool.category === 'furniture'
      ? FURNITURE_TOOLS.filter((f) => f.groups?.includes(furnitureGroup))
      : tool.category === 'utilities'
      ? UTILITY_TOOLS
      : tool.category === 'staff'
      ? STAFF_TOOLS
      : [];

  const activeItem = items.find((i) => i.id === tool.id);
  const isFloorLineTool =
    tool.category === 'structure' && tool.id === 'floor_line';
  const isFloorTool =
    tool.category === 'structure' &&
    (tool.id === 'floor' ||
      tool.id === 'concrete' ||
      tool.id === 'floor_tile' ||
      tool.id === 'floor_wood' ||
      tool.id === 'floor_yard');
  const isWallTool =
    tool.category === 'structure' &&
    (tool.id === 'wall' ||
      tool.id === 'wall_inner' ||
      tool.id === 'wall_outer' ||
      tool.id === 'window');
  const isDoorTool =
    tool.category === 'structure' &&
    (tool.id === 'door_jail' || tool.id === 'door_wooden' || tool.id === 'door_fence');
  const isBedTool = tool.category === 'furniture' && tool.id === 'bed';
  const isSinkTool = tool.category === 'furniture' && tool.id === 'sink';
  const isCabinetTool = tool.category === 'furniture' && tool.id === 'cabinet';
  const isLightTool = tool.category === 'furniture' && tool.id === 'light';
  const showUniversalFinishBar =
    (tool.category === 'furniture' && !isBedTool && !isLightTool) ||
    (tool.category === 'utilities' &&
      (tool.id === 'power_generator' ||
        tool.id === 'water_pump' ||
        tool.id === 'door_controller' ||
        tool.id === 'light_controller'));
  const showRotate =
    tool.category === 'furniture' || isWallTool || isDoorTool;

  const floorMatMeta = FLOOR_MATERIALS.find((m) => m.id === tool.floorMaterial);
  const wallMatMeta = WALL_MATERIALS.find((m) => m.id === tool.wallMaterial);
  const wallUpgradeCost =
    tool.id === 'wall_outer'
      ? (tool.barbedWire ? 25 : 0) + (tool.electrified ? 40 : 0)
      : 0;
  const displayCost =
    tool.id === 'floor'
      ? floorMatMeta?.cost ?? 20
      : tool.id === 'wall' || tool.id === 'wall_inner' || tool.id === 'wall_outer'
      ? (wallMatMeta?.cost ?? 50) + wallUpgradeCost
      : isBedTool && tool.bedStyle === 'bunk'
      ? 240
      : isSinkTool && tool.sinkMount === 'toilet_combo'
      ? 185
      : activeItem?.cost ?? 0;

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1.5">
      {/* Sub-bar description & controls hint */}
      <div className="flex items-center gap-3 prison-inset rounded-sm border border-amber-500/35 px-3.5 py-1 text-[11px] text-slate-200 shadow-lg">
        {editingCoord && (
          <div className="flex items-center gap-2 pr-2 border-r border-slate-700">
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold">
              EDITING F{editingCoord.floor + 1} [{editingCoord.x},{editingCoord.z}]
            </span>
            <button
              onClick={onExitEdit}
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[10px] font-semibold"
            >
              Done (Right-Click)
            </button>
          </div>
        )}
        {activeItem ? (
          <>
            <span className="font-bold text-amber-400">
              {isWallTool
                ? `${wallMatMeta?.label ?? ''} ${
                    tool.id === 'wall_outer'
                      ? 'Outer Wall'
                      : tool.id === 'window'
                      ? 'Window'
                      : 'Wall'
                  }`
                : activeItem.label}
            </span>
            <span>{activeItem.description}</span>
            {displayCost > 0 && (
              <span className="font-mono text-emerald-400 font-semibold">
                ${displayCost}
              </span>
            )}
          </>
        ) : (
          <span>
            <strong className="text-emerald-400">Observe Mode</strong> (Read-only) ·
            WASD Pan · R/F Camera Height · PgUp/PgDn or F1–F6 Floor · Click Inmate/Door
          </span>
        )}
        {tool.category === 'utilities' && stats && (
          <div className="flex items-center gap-2 border-l border-slate-700 pl-2 font-mono text-[11px]">
            <span
              className={`px-2 py-0.5 rounded-full border font-semibold ${
                (stats.powerCapKw ?? 0) === 0 || (stats.powerUsedKw ?? 0) > (stats.powerCapKw ?? 0)
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                  : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
              }`}
            >
              ⚡ Power: {stats.powerUsedKw ?? 0}/{stats.powerCapKw ?? 0} kW
            </span>
            <span
              className={`px-2 py-0.5 rounded-full border font-semibold ${
                (stats.waterUsed ?? 0) > (stats.waterCap ?? 0)
                  ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
                  : 'bg-cyan-500/15 border-cyan-400/50 text-cyan-300'
              }`}
            >
              💧 Water: {stats.waterUsed ?? 0}/{stats.waterCap ?? 0}
            </span>
          </div>
        )}
        {hoverCoord && (
          <span className="font-mono text-slate-400 border-l border-slate-700 pl-2">
            F{hoverCoord.floor + 1} [{hoverCoord.x},{hoverCoord.z}]
          </span>
        )}
      </div>

      {/* Main Dock */}
      <div className="flex flex-col gap-1.5 prison-panel rounded-sm border-t-2 border-t-amber-500/80 p-2 max-w-[95vw]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  const defaultId =
                    cat.id === 'inspect'
                      ? 'select'
                      : cat.id === 'structure'
                      ? STRUCTURE_TOOLS[0].id
                      : cat.id === 'zones'
                      ? ZONE_TOOLS[0].id
                      : cat.id === 'furniture'
                      ? FURNITURE_TOOLS[0].id
                      : cat.id === 'utilities'
                      ? UTILITY_TOOLS[0].id
                      : STAFF_TOOLS[0].id;
                  onSelectTool({ ...tool, category: cat.id, id: defaultId });
                }}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-sm prison-heading text-xs font-bold border transition ${
                  tool.category === cat.id
                    ? 'bg-amber-500 text-slate-950 border-amber-300 shadow'
                    : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {cat.icon}
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          {showRotate && (
            <div className="flex flex-wrap items-center gap-2">
              {tool.category === 'furniture' && (
                <>
                  <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-lg px-2 py-1 text-xs">
                    <span className="text-[10px] uppercase text-slate-400 font-bold">
                      Side (←/→):
                    </span>
                    <input
                      type="range"
                      min={-0.5}
                      max={0.5}
                      step={0.05}
                      value={tool.furnitureOffsetX}
                      onChange={(e) =>
                        onSelectTool({
                          ...tool,
                          furnitureOffsetX: Number(e.target.value),
                        })
                      }
                      className="w-14 accent-sky-400 cursor-pointer"
                    />
                    <button
                      onClick={() =>
                        onSelectTool({ ...tool, furnitureOffsetX: 0 })
                      }
                      title="Reset left/right offset"
                      className="font-mono text-[11px] text-sky-300 hover:text-white w-11 text-left"
                    >
                      {tool.furnitureOffsetX >= 0 ? '+' : ''}
                      {tool.furnitureOffsetX.toFixed(2)}m
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-lg px-2 py-1 text-xs">
                    <span className="text-[10px] uppercase text-slate-400 font-bold">
                      Depth (↑/↓):
                    </span>
                    <input
                      type="range"
                      min={-0.5}
                      max={0.5}
                      step={0.05}
                      value={tool.furnitureOffset}
                      onChange={(e) =>
                        onSelectTool({
                          ...tool,
                          furnitureOffset: Number(e.target.value),
                        })
                      }
                      className="w-14 accent-sky-400 cursor-pointer"
                    />
                    <button
                      onClick={() =>
                        onSelectTool({ ...tool, furnitureOffset: 0 })
                      }
                      title="Reset front/back offset"
                      className="font-mono text-[11px] text-sky-300 hover:text-white w-11 text-left"
                    >
                      {tool.furnitureOffset >= 0 ? '+' : ''}
                      {tool.furnitureOffset.toFixed(2)}m
                    </button>
                  </div>
                </>
              )}

              {/* Vertical Offset (PgUp/PgDn in Build Mode) */}
              <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-lg px-2 py-1 text-xs">
                <span className="text-[10px] uppercase text-slate-400 font-bold">
                  Elev (PgUp/Dn):
                </span>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={tool.offsetY}
                  onChange={(e) =>
                    onSelectTool({
                      ...tool,
                      offsetY: Number(e.target.value),
                    })
                  }
                  className="w-16 accent-emerald-400 cursor-pointer"
                />
                <button
                  onClick={() => onSelectTool({ ...tool, offsetY: 0 })}
                  title="Click to reset vertical offset"
                  className="font-mono text-[11px] text-emerald-300 hover:text-white w-11 text-left"
                >
                  +{tool.offsetY.toFixed(2)}m
                </button>
              </div>

              <button
                onClick={() => onSelectTool({ ...tool, flip: !tool.flip })}
                title="Flip Horizontal (F)"
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs border transition ${
                  tool.flip
                    ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5 text-indigo-400" />
                <span>Flip H (F)</span>
              </button>

              <button
                onClick={() => onSelectTool({ ...tool, flipZ: !tool.flipZ })}
                title="Flip Vertical (V)"
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs border transition ${
                  tool.flipZ
                    ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
              >
                <FlipVertical2 className="w-3.5 h-3.5 text-indigo-400" />
                <span>Flip V (V)</span>
              </button>

              {tool.category === 'furniture' ? (
                <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-lg px-2 py-1 text-xs">
                  <span className="text-[10px] uppercase text-amber-300 font-bold">
                    Angle (R):
                  </span>
                  <button
                    onClick={() =>
                      onSelectTool({
                        ...tool,
                        rot: ((tool.rot - 15 / 90) % 4 + 4) % 4,
                      })
                    }
                    title="Rotate -15° (Shift+R)"
                    className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[10px]"
                  >
                    -15°
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={359}
                    step={1}
                    value={Math.round(((tool.rot % 4) + 4) % 4 * 90) % 360}
                    onChange={(e) =>
                      onSelectTool({
                        ...tool,
                        rot: Number(e.target.value) / 90,
                      })
                    }
                    className="w-24 accent-amber-400 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] text-amber-300 w-9 text-right">
                    {Math.round(((tool.rot % 4) + 4) % 4 * 90) % 360}°
                  </span>
                  <button
                    onClick={() =>
                      onSelectTool({
                        ...tool,
                        rot: ((tool.rot + 15 / 90) % 4 + 4) % 4,
                      })
                    }
                    title="Rotate +15° (R)"
                    className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[10px]"
                  >
                    +15°
                  </button>
                  <button
                    onClick={() =>
                      onSelectTool({
                        ...tool,
                        rot: (Math.round(tool.rot) + 1) % 4,
                      })
                    }
                    title="Snap +90° (Alt+R)"
                    className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-700 text-amber-300 border border-slate-600 text-[10px] font-semibold"
                  >
                    90°
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => onSelectTool({ ...tool, rot: (Math.round(tool.rot) + 1) % 4 })}
                  title="Rotate 90° (R)"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs border border-slate-700"
                >
                  <RotateCw className="w-3.5 h-3.5 text-amber-400" />
                  <span>Rotate ({Math.round(((tool.rot % 4) + 4) % 4 * 90) % 360}°) · R</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Floor Line Customizer */}
        {isFloorLineTool && (
          <div className="flex flex-wrap items-center gap-3 bg-slate-800/70 border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-amber-300 font-bold mr-1">
                Line Style:
              </span>
              {(
                [
                  { id: 'solid', label: 'Solid' },
                  { id: 'dashed', label: 'Dashed' },
                  { id: 'double', label: 'Double' },
                ] as Array<{ id: FloorLineStyle; label: string }>
              ).map((ls) => (
                <button
                  key={ls.id}
                  onClick={() => onSelectTool({ ...tool, floorLineStyle: ls.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.floorLineStyle === ls.id
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {ls.label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Width:
              </span>
              <input
                type="range"
                min={0.08}
                max={0.5}
                step={0.02}
                value={tool.floorLineWidth}
                onChange={(e) =>
                  onSelectTool({ ...tool, floorLineWidth: Number(e.target.value) })
                }
                className="w-20 accent-amber-400 cursor-pointer"
              />
              <span className="font-mono text-[11px] text-amber-300 w-10">
                {tool.floorLineWidth.toFixed(2)}m
              </span>
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="relative flex items-center gap-1.5">
              <span className="text-[10px] uppercase text-amber-300 font-bold mr-1">
                Color:
              </span>
              <div className="flex items-center gap-1">
                {['#facc15', '#ffffff', '#ef4444', '#22c55e', '#38bdf8', '#f97316', '#cbd5e1', '#1e293b'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, floorLineColor: c })}
                      className={`w-4 h-4 rounded-sm border transition ${
                        tool.floorLineColor.toLowerCase() === c
                          ? 'border-white scale-110'
                          : 'border-slate-600'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  )
                )}
              </div>

              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-sm bg-black text-white font-bold text-xs flex items-center justify-center border transition ${
                  hsvOpen
                    ? 'border-sky-400 ring-1 ring-sky-400'
                    : 'border-slate-500 hover:border-white'
                }`}
              >
                *
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.floorLineColor}
                    onChange={(hex) =>
                      onSelectTool({ ...tool, floorLineColor: hex })
                    }
                    eyedropperActive={eyedropperActive}
                    onToggleEyedropper={onToggleEyedropper}
                    onClose={() => setHsvOpen(false)}
                  />
                </div>
              )}
            </div>

            {onClearFloorLines && (
              <>
                <div className="h-4 w-px bg-slate-700" />
                <button
                  onClick={onClearFloorLines}
                  className="px-2 py-0.5 rounded bg-rose-950/70 hover:bg-rose-800/80 border border-rose-500/50 text-rose-200 text-[11px] font-semibold"
                >
                  Clear Floor Lines
                </button>
              </>
            )}
          </div>
        )}

        {/* Floor Material & Color Customizer */}
        {isFloorTool && (
          <div className="flex flex-wrap items-center gap-3 bg-slate-800/70 border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] uppercase text-sky-300 font-bold mr-1">
                Texture:
              </span>
              {FLOOR_MATERIALS.map((fm) => (
                <button
                  key={fm.id}
                  onClick={() => onSelectTool({ ...tool, floorMaterial: fm.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.floorMaterial === fm.id
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {fm.label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="relative flex items-center gap-1.5">
              <span className="text-[10px] uppercase text-sky-300 font-bold mr-1">
                Floor Color:
              </span>
              <div className="flex items-center gap-1">
                {['#ffffff', '#cbd5e1', '#9ca3af', '#64748b', '#a1623b', '#3b82f6', '#22c55e', '#eab308'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, floorColor: c })}
                      className={`w-4 h-4 rounded-sm border transition ${
                        tool.floorColor.toLowerCase() === c
                          ? 'border-white scale-110'
                          : 'border-slate-600'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c === '#ffffff' ? 'Natural / Untinted' : c}
                    />
                  )
                )}
              </div>

              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-sm bg-black text-white font-bold text-xs flex items-center justify-center border transition ${
                  hsvOpen
                    ? 'border-sky-400 ring-1 ring-sky-400'
                    : 'border-slate-500 hover:border-white'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded border transition ${
                  eyedropperActive
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-slate-900/70 border-slate-600 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.floorColor}
                    onChange={(hex) =>
                      onSelectTool({ ...tool, floorColor: hex })
                    }
                    eyedropperActive={eyedropperActive}
                    onToggleEyedropper={onToggleEyedropper}
                    onClose={() => setHsvOpen(false)}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Wall / Window Material, Color & Thickness Customizer */}
        {isWallTool && (
          <div className="flex flex-wrap items-center gap-3 bg-slate-800/70 border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs">
            {tool.id === 'wall_outer' && (
              <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-[10px] text-sky-300 font-semibold">
                Ground Floor Only · No Ceiling
              </span>
            )}
            {tool.id === 'wall_inner' && (
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[10px] text-emerald-300 font-semibold">
                Auto-Room &amp; Ceiling
              </span>
            )}
            {/* Materials */}
            {tool.id === 'window' ? (
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[10px] uppercase text-sky-300 font-bold mr-1">
                  Window:
                </span>
                {WINDOW_MATERIALS.map((wm) => (
                  <button
                    key={wm.id}
                    onClick={() =>
                      onSelectTool({ ...tool, windowMaterial: wm.id })
                    }
                    className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                      tool.windowMaterial === wm.id
                        ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                        : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {wm.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[10px] uppercase text-slate-400 font-bold mr-1">
                  Material:
                </span>
                {WALL_MATERIALS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() =>
                      onSelectTool({
                        ...tool,
                        wallMaterial: m.id,
                        wallColor: m.defaultColor,
                      })
                    }
                    className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                      tool.wallMaterial === m.id
                        ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                        : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            <div className="h-4 w-px bg-slate-700" />

            {/* Color Presets + Custom HSV [*] + Eyedropper */}
            <div className="relative flex items-center gap-1.5">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Color:
              </span>
              <div className="flex items-center gap-1">
                {WALL_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    onClick={() => onSelectTool({ ...tool, wallColor: c })}
                    className={`w-4 h-4 rounded-sm border transition ${
                      tool.wallColor.toLowerCase() === c
                        ? 'border-white scale-110'
                        : 'border-slate-600'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>

              {/* Black Box + Asterisk Custom HSV Color Button */}
              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-sm bg-black text-white font-bold text-xs flex items-center justify-center border transition ${
                  hsvOpen
                    ? 'border-sky-400 ring-1 ring-sky-400'
                    : 'border-slate-500 hover:border-white'
                }`}
              >
                *
              </button>

              {/* Eyedropper Button */}
              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any wall, window, or floor in 3D to copy its color"
                className={`p-1 rounded border transition ${
                  eyedropperActive
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-slate-900/70 border-slate-600 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.wallColor}
                    onChange={(hex) =>
                      onSelectTool({ ...tool, wallColor: hex })
                    }
                    eyedropperActive={eyedropperActive}
                    onToggleEyedropper={onToggleEyedropper}
                    onClose={() => setHsvOpen(false)}
                  />
                </div>
              )}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            {/* Thickness Slider (0.25m - 1.00m) */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Thickness:
              </span>
              <input
                type="range"
                min={0.25}
                max={1.0}
                step={0.05}
                value={tool.wallThickness}
                onChange={(e) =>
                  onSelectTool({
                    ...tool,
                    wallThickness: Number(e.target.value),
                  })
                }
                className="w-24 accent-amber-500 cursor-pointer"
              />
              <span className="font-mono text-[11px] font-bold text-amber-400 w-10">
                {tool.wallThickness.toFixed(2)}m
              </span>
            </div>

            {/* Wall Offset / Displacement Slider (-0.50m to +0.50m) */}
            {(tool.id === 'wall' ||
              tool.id === 'wall_inner' ||
              tool.id === 'wall_outer') && (
              <>
                <div className="h-4 w-px bg-slate-700" />
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase text-slate-400 font-bold">
                    Offset:
                  </span>
                  <input
                    type="range"
                    min={-0.5}
                    max={0.5}
                    step={0.05}
                    value={tool.wallOffset}
                    onChange={(e) =>
                      onSelectTool({
                        ...tool,
                        wallOffset: Number(e.target.value),
                      })
                    }
                    className="w-20 accent-sky-400 cursor-pointer"
                  />
                  <button
                    onClick={() => onSelectTool({ ...tool, wallOffset: 0 })}
                    title="Click to reset offset to 0.00m"
                    className="font-mono text-[11px] text-sky-300 hover:text-white w-12 text-left"
                  >
                    {tool.wallOffset >= 0 ? '+' : ''}
                    {tool.wallOffset.toFixed(2)}m
                  </button>
                </div>

                <div className="h-4 w-px bg-slate-700" />

                <button
                  onClick={() =>
                    onSelectTool({
                      ...tool,
                      wallAutoConnect: !tool.wallAutoConnect,
                    })
                  }
                  title="Toggle automatic wall connection with adjacent walls"
                  className={`px-2 py-0.5 rounded-sm text-[11px] font-semibold border transition ${
                    tool.wallAutoConnect
                      ? 'bg-emerald-600/80 border-emerald-400 text-white'
                      : 'bg-slate-800 border-slate-600 text-slate-400'
                  }`}
                >
                  Auto-Connect
                </button>

                <div className="h-4 w-px bg-slate-700" />

                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase text-amber-300 font-bold mr-0.5">
                    Drag:
                  </span>
                  {(
                    [
                      { id: 'room', label: 'Room', title: 'Drag a rectangular room perimeter' },
                      { id: 'line', label: 'Line', title: 'Drag a straight or diagonal line' },
                    ] as Array<{ id: WallDragMode; label: string; title: string }>
                  ).map((dm) => (
                    <button
                      key={dm.id}
                      onClick={() => onSelectTool({ ...tool, wallDragMode: dm.id })}
                      title={dm.title}
                      className={`px-2 py-0.5 rounded-sm text-[11px] font-semibold border transition ${
                        tool.wallDragMode === dm.id
                          ? 'bg-amber-500 border-amber-300 text-slate-950 font-bold'
                          : 'bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {dm.label}
                    </button>
                  ))}
                </div>

                {editingCoord?.kind === 'structure' && (
                  <>
                    <div className="h-4 w-px bg-slate-700" />
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] uppercase text-slate-400 font-bold mr-0.5">
                        Segments:
                      </span>
                      {(['n', 's', 'e', 'w'] as const).map((seg) => {
                        const isRemoved = !!tool.wallRemovedArms?.[seg];
                        return (
                          <button
                            key={seg}
                            onClick={() =>
                              onSelectTool({
                                ...tool,
                                wallRemovedArms: {
                                  ...(tool.wallRemovedArms ?? {}),
                                  [seg]: !tool.wallRemovedArms?.[seg],
                                },
                              })
                            }
                            title={
                              isRemoved
                                ? `Restore ${seg.toUpperCase()} wall segment`
                                : `Delete ${seg.toUpperCase()} wall segment`
                            }
                            className={`w-6 h-5 rounded text-[11px] font-bold uppercase border transition ${
                              isRemoved
                                ? 'bg-rose-950/60 border-rose-500/50 text-rose-400 line-through hover:bg-rose-900/70'
                                : 'bg-emerald-600/75 border-emerald-400 text-white hover:bg-emerald-500/80'
                            }`}
                          >
                            {seg.toUpperCase()}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            )}

            {/* Outer Wall / Fence Height & Security Upgrades */}
            {tool.id === 'wall_outer' && (
              <>
                <div className="h-4 w-px bg-slate-700" />
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase text-slate-400 font-bold">
                    Height:
                  </span>
                  <input
                    type="range"
                    min={1.5}
                    max={6.0}
                    step={0.25}
                    value={tool.wallHeight}
                    onChange={(e) =>
                      onSelectTool({
                        ...tool,
                        wallHeight: Number(e.target.value),
                      })
                    }
                    className="w-20 accent-sky-400 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] font-bold text-sky-300 w-10">
                    {tool.wallHeight.toFixed(2)}m
                  </span>
                </div>

                <div className="h-4 w-px bg-slate-700" />

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      onSelectTool({ ...tool, barbedWire: !tool.barbedWire })
                    }
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition ${
                      tool.barbedWire
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Barbed Wire (+$25)
                  </button>
                  <button
                    onClick={() =>
                      onSelectTool({ ...tool, electrified: !tool.electrified })
                    }
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition ${
                      tool.electrified
                        ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                        : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Electrified (+$40)
                  </button>
                </div>
              </>
            )}

            {/* Window Size & Sill Height Controls */}
            {tool.id === 'window' && (
              <>
                <div className="h-4 w-px bg-slate-700" />
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase text-slate-400 font-bold">
                    Width:
                  </span>
                  <input
                    type="range"
                    min={0.35}
                    max={1.0}
                    step={0.05}
                    value={tool.windowWidth}
                    onChange={(e) =>
                      onSelectTool({
                        ...tool,
                        windowWidth: Number(e.target.value),
                      })
                    }
                    className="w-20 accent-sky-400 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] text-sky-300 w-9">
                    {tool.windowWidth.toFixed(2)}m
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase text-slate-400 font-bold">
                    Height:
                  </span>
                  <input
                    type="range"
                    min={0.4}
                    max={2.2}
                    step={0.05}
                    value={tool.windowHeight}
                    onChange={(e) =>
                      onSelectTool({
                        ...tool,
                        windowHeight: Number(e.target.value),
                      })
                    }
                    className="w-20 accent-sky-400 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] text-sky-300 w-9">
                    {tool.windowHeight.toFixed(2)}m
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase text-slate-400 font-bold">
                    Sill:
                  </span>
                  <input
                    type="range"
                    min={0.2}
                    max={1.8}
                    step={0.05}
                    value={tool.windowSill}
                    onChange={(e) =>
                      onSelectTool({
                        ...tool,
                        windowSill: Number(e.target.value),
                      })
                    }
                    className="w-20 accent-sky-400 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] text-sky-300 w-9">
                    {tool.windowSill.toFixed(2)}m
                  </span>
                </div>
              </>
            )}
          </div>
        )}

        {/* Door Material, Color, Width & Height Customizer */}
        {isDoorTool && (
          <div className="flex flex-wrap items-center gap-3 bg-slate-800/70 border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] uppercase text-amber-300 font-bold mr-1">
                Door:
              </span>
              {DOOR_MATERIALS.map((dm) => (
                <button
                  key={dm.id}
                  onClick={() =>
                    onSelectTool({
                      ...tool,
                      doorMaterial: dm.id,
                      doorColor: dm.defaultColor,
                    })
                  }
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.doorMaterial === dm.id
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {dm.label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="relative flex items-center gap-1.5">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Color:
              </span>
              <div className="flex items-center gap-1">
                {['#64748b', '#475569', '#92400e', '#78350f', '#1e293b', '#e2e8f0'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, doorColor: c })}
                      className={`w-4 h-4 rounded-sm border transition ${
                        tool.doorColor.toLowerCase() === c
                          ? 'border-white scale-110'
                          : 'border-slate-600'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  )
                )}
              </div>

              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-sm bg-black text-white font-bold text-xs flex items-center justify-center border transition ${
                  hsvOpen
                    ? 'border-sky-400 ring-1 ring-sky-400'
                    : 'border-slate-500 hover:border-white'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded border transition ${
                  eyedropperActive
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-slate-900/70 border-slate-600 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.doorColor}
                    onChange={(hex) =>
                      onSelectTool({ ...tool, doorColor: hex })
                    }
                    eyedropperActive={eyedropperActive}
                    onToggleEyedropper={onToggleEyedropper}
                    onClose={() => setHsvOpen(false)}
                  />
                </div>
              )}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Width:
              </span>
              <input
                type="range"
                min={0.5}
                max={1.0}
                step={0.05}
                value={tool.doorWidth}
                onChange={(e) =>
                  onSelectTool({ ...tool, doorWidth: Number(e.target.value) })
                }
                className="w-20 accent-sky-400 cursor-pointer"
              />
              <span className="font-mono text-[11px] text-sky-300 w-9">
                {tool.doorWidth.toFixed(2)}m
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Height:
              </span>
              <input
                type="range"
                min={1.8}
                max={2.6}
                step={0.05}
                value={tool.doorHeight}
                onChange={(e) =>
                  onSelectTool({ ...tool, doorHeight: Number(e.target.value) })
                }
                className="w-20 accent-sky-400 cursor-pointer"
              />
              <span className="font-mono text-[11px] text-sky-300 w-9">
                {tool.doorHeight.toFixed(2)}m
              </span>
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-slate-400 font-bold mr-1">
                Open Style:
              </span>
              {DOOR_ACTIONS.map((da) => (
                <button
                  key={da.id}
                  onClick={() => onSelectTool({ ...tool, doorAction: da.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.doorAction === da.id
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {da.label}
                </button>
              ))}
              <button
                onClick={() => onSelectTool({ ...tool, doorOpen: !tool.doorOpen })}
                className={`ml-1 px-2 py-0.5 rounded text-[11px] font-semibold border transition ${
                  tool.doorOpen
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {tool.doorOpen ? 'Open' : 'Closed'}
              </button>
            </div>

            {tool.doorMaterial === 'glass_panel' && (
              <>
                <div className="h-4 w-px bg-slate-700" />
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-[10px] uppercase text-sky-300 font-bold mr-1">
                    Panel:
                  </span>
                  {WINDOW_MATERIALS.map((pm) => (
                    <button
                      key={pm.id}
                      onClick={() =>
                        onSelectTool({ ...tool, doorPanelMaterial: pm.id })
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                        tool.doorPanelMaterial === pm.id
                          ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                          : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Bed Style, Material & Color Customizer */}
        {isBedTool && (
          <div className="flex flex-wrap items-center gap-3 bg-slate-800/70 border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-amber-300 font-bold mr-1">
                Bed Type:
              </span>
              {BED_STYLES.map((st) => (
                <button
                  key={st.id}
                  onClick={() => onSelectTool({ ...tool, bedStyle: st.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.bedStyle === st.id
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-slate-400 font-bold mr-1">
                Frame:
              </span>
              {BED_MATERIALS.map((bm) => (
                <button
                  key={bm.id}
                  onClick={() => onSelectTool({ ...tool, bedMaterial: bm.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.bedMaterial === bm.id
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {bm.label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-slate-400 font-bold mr-1">
                Base:
              </span>
              {BED_BASES.map((bb) => (
                <button
                  key={bb.id}
                  onClick={() => onSelectTool({ ...tool, bedBase: bb.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.bedBase === bb.id
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {bb.label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-slate-400 font-bold mr-1">
                Mount:
              </span>
              {BED_MOUNTS.map((bm) => (
                <button
                  key={bm.id}
                  onClick={() => onSelectTool({ ...tool, bedMount: bm.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.bedMount === bm.id
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {bm.label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="relative flex items-center gap-1.5">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Bedding:
              </span>
              <div className="flex items-center gap-1">
                {['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#475569', '#f8fafc'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, bedColor: c })}
                      className={`w-4 h-4 rounded-sm border transition ${
                        tool.bedColor.toLowerCase() === c
                          ? 'border-white scale-110'
                          : 'border-slate-600'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  )
                )}
              </div>

              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-sm bg-black text-white font-bold text-xs flex items-center justify-center border transition ${
                  hsvOpen
                    ? 'border-sky-400 ring-1 ring-sky-400'
                    : 'border-slate-500 hover:border-white'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded border transition ${
                  eyedropperActive
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-slate-900/70 border-slate-600 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.bedColor}
                    onChange={(hex) =>
                      onSelectTool({ ...tool, bedColor: hex })
                    }
                    eyedropperActive={eyedropperActive}
                    onToggleEyedropper={onToggleEyedropper}
                    onClose={() => setHsvOpen(false)}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Sink Style Customizer */}
        {isSinkTool && (
          <div className="flex flex-wrap items-center gap-3 bg-slate-800/70 border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-cyan-300 font-bold mr-1">
                Sink Type:
              </span>
              {SINK_MOUNTS.map((sm) => (
                <button
                  key={sm.id}
                  onClick={() => onSelectTool({ ...tool, sinkMount: sm.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.sinkMount === sm.id
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {sm.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Universal Furniture & Console Material & Color Customizer */}
        {showUniversalFinishBar && (
          <div className="flex flex-wrap items-center gap-3 prison-inset rounded-sm px-2.5 py-1.5 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-amber-300 font-bold mr-1">
                Material:
              </span>
              {BED_MATERIALS.map((sm) => (
                <button
                  key={sm.id}
                  onClick={() =>
                    onSelectTool({ ...tool, seatingMaterial: sm.id })
                  }
                  className={`px-2 py-0.5 rounded-sm text-[11px] font-semibold border transition ${
                    tool.seatingMaterial === sm.id
                      ? 'bg-amber-500 border-amber-300 text-slate-950 font-bold'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {sm.label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="relative flex items-center gap-1.5">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Color:
              </span>
              <button
                onClick={() => onSelectTool({ ...tool, seatingColor: '' })}
                title="Use Default / Material Color"
                className={`px-1.5 py-0.5 rounded-sm text-[10px] font-bold border transition ${
                  tool.seatingColor === ''
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-slate-900 border-slate-600 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Auto
              </button>
              <div className="flex items-center gap-1">
                {['#8b5a3c', '#d4a373', '#f8fafc', '#94a3b8', '#475569', '#1e293b', '#dc2626', '#2563eb', '#eab308', '#16a34a'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() =>
                        onSelectTool({ ...tool, seatingColor: c })
                      }
                      className={`w-4 h-4 rounded-sm border transition ${
                        tool.seatingColor.toLowerCase() === c
                          ? 'border-white scale-110 ring-1 ring-amber-400'
                          : 'border-slate-600'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  )
                )}
              </div>

              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-sm bg-black text-white font-bold text-xs flex items-center justify-center border transition ${
                  hsvOpen
                    ? 'border-amber-400 ring-1 ring-amber-400'
                    : 'border-slate-500 hover:border-white'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded-sm border transition ${
                  eyedropperActive
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-slate-900/70 border-slate-600 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.seatingColor || '#8b5a3c'}
                    onChange={(hex) =>
                      onSelectTool({ ...tool, seatingColor: hex })
                    }
                    eyedropperActive={eyedropperActive}
                    onToggleEyedropper={onToggleEyedropper}
                    onClose={() => setHsvOpen(false)}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Cabinet Lockers & Scale Customizer */}
        {isCabinetTool && (
          <div className="flex flex-wrap items-center gap-3 bg-slate-800/70 border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-sky-300 font-bold mr-1">
                Lockers:
              </span>
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  onClick={() => onSelectTool({ ...tool, cabinetLockers: n })}
                  className={`px-2.5 py-0.5 rounded text-[11px] font-bold border transition ${
                    tool.cabinetLockers === n
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Scale:
              </span>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.05}
                value={tool.cabinetScale}
                onChange={(e) =>
                  onSelectTool({ ...tool, cabinetScale: Number(e.target.value) })
                }
                className="w-24 accent-amber-400 cursor-pointer"
              />
              <span className="font-mono text-[11px] text-amber-300 w-10">
                {tool.cabinetScale.toFixed(2)}x
              </span>
            </div>
          </div>
        )}

        {/* Light Style, Color & Brightness Customizer */}
        {isLightTool && (
          <div className="flex flex-wrap items-center gap-3 bg-slate-800/70 border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-amber-300 font-bold mr-1">
                Style:
              </span>
              {(
                [
                  { id: 'pendant', label: 'Pendant' },
                  { id: 'floodlight', label: 'Floodlight' },
                  { id: 'standing_lamp', label: 'Standing Lamp' },
                  { id: 'fluoro', label: 'Fluoro' },
                ] as Array<{ id: LightStyle; label: string }>
              ).map((st) => (
                <button
                  key={st.id}
                  onClick={() => onSelectTool({ ...tool, lightStyle: st.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.lightStyle === st.id
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="relative flex items-center gap-1.5">
              <span className="text-[10px] uppercase text-amber-300 font-bold mr-1">
                Light Color:
              </span>
              <div className="flex items-center gap-1">
                {['#fef3c7', '#f8fafc', '#fde047', '#f59e0b', '#38bdf8', '#22c55e', '#ef4444', '#a855f7'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, seatingColor: c })}
                      className={`w-4 h-4 rounded-sm border transition ${
                        tool.seatingColor.toLowerCase() === c
                          ? 'border-white scale-110'
                          : 'border-slate-600'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  )
                )}
              </div>

              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-sm bg-black text-white font-bold text-xs flex items-center justify-center border transition ${
                  hsvOpen
                    ? 'border-sky-400 ring-1 ring-sky-400'
                    : 'border-slate-500 hover:border-white'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded border transition ${
                  eyedropperActive
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-slate-900/70 border-slate-600 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.seatingColor || '#fef08a'}
                    onChange={(hex) =>
                      onSelectTool({ ...tool, seatingColor: hex })
                    }
                    eyedropperActive={eyedropperActive}
                    onToggleEyedropper={onToggleEyedropper}
                    onClose={() => setHsvOpen(false)}
                  />
                </div>
              )}
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase text-slate-400 font-bold">
                Brightness:
              </span>
              <input
                type="range"
                min={0.4}
                max={2.5}
                step={0.1}
                value={tool.lightIntensity}
                onChange={(e) =>
                  onSelectTool({
                    ...tool,
                    lightIntensity: Number(e.target.value),
                  })
                }
                className="w-24 accent-amber-400 cursor-pointer"
              />
              <span className="font-mono text-[11px] text-amber-300 w-10">
                {tool.lightIntensity.toFixed(1)}x
              </span>
            </div>

            <div className="h-4 w-px bg-slate-700" />

            <div className="flex items-center gap-1">
              <span className="text-[10px] uppercase text-amber-300 font-bold mr-1">
                Power Mode:
              </span>
              {(
                [
                  { id: 'schedule', label: 'Schedule' },
                  { id: 'on', label: 'Force On' },
                  { id: 'off', label: 'Force Off' },
                ] as Array<{ id: LightMode; label: string }>
              ).map((lm) => (
                <button
                  key={lm.id}
                  onClick={() => onSelectTool({ ...tool, lightMode: lm.id })}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                    tool.lightMode === lm.id
                      ? lm.id === 'off'
                        ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                        : 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {lm.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Furniture Role Sub-Tabs */}
        {tool.category === 'furniture' && (
          <div className="flex flex-wrap items-center gap-1 pb-0.5 border-b border-slate-800">
            <span className="text-[10px] uppercase text-slate-400 font-bold mr-1 shrink-0">
              Room Role:
            </span>
            {FURNITURE_GROUPS.map((fg) => (
              <button
                key={fg.id}
                onClick={() => onSelectFurnitureGroup(fg.id)}
                className={`px-2.5 py-0.5 rounded-sm text-[11px] font-semibold whitespace-nowrap border transition ${
                  furnitureGroup === fg.id
                    ? 'bg-amber-500 border-amber-300 text-slate-950 shadow-sm'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {fg.label}
              </button>
            ))}
          </div>
        )}

        {items.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {items.map((item) => {
              const selected = tool.id === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTool({ ...tool, id: item.id })}
                  className={`flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 rounded-sm text-xs font-medium border transition ${
                    selected
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-inner'
                      : 'bg-[#101216]/90 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <IsoIcon id={item.id} color={item.color} />
                  <span>{item.label}</span>
                  {item.cost > 0 && (
                    <span className="text-[10px] font-mono text-emerald-400">
                      ${item.cost}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
