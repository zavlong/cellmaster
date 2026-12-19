import React, { useEffect, useState } from 'react';
import {
  MousePointer2,
  Hammer,
  Grid,
  Users,
  RotateCw,
  RotateCcw,
  FlipHorizontal2,
  FlipVertical2,
  Pipette,
  BrickWall,
  Armchair,
  Zap,
  MoveHorizontal,
  ArrowUpDown,
  ArrowUpFromLine,
  Layers,
  Palette,
  Trash2,
  Square,
  SquareDashed,
  Minus,
  Link2,
  ShieldAlert,
  DoorOpen,
  ArrowLeftFromLine,
  ArrowRightFromLine,
  Lock,
  Unlock,
  LampCeiling,
  Sun,
  LampFloor,
  RectangleHorizontal,
  Clock,
  Power,
  PowerOff,
  BedDouble,
  Bath,
  Utensils,
  Dumbbell,
  Phone,
  ClipboardList,
  Briefcase,
  Wrench,
  Shirt,
  BookOpen,
  Pickaxe,
  Wheat,
  Flower2,
  GraduationCap,
  HeartPulse,
  Home,
} from 'lucide-react';
import {
  BuildToolSelection,
  DemolishTarget,
  FloorLineStyle,
  FurnitureGroup,
  LightMode,
  LightStyle,
  PrisonRules,
  PrisonStats,
  SectorAccess,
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
  isBareGroundTile,
  SINK_MOUNTS,
  STAFF_TOOLS,
  STAIR_STYLES,
  STRUCTURE_TOOLS,
  ToolItemMeta,
  UTILITY_TOOLS,
  WALL_MATERIALS,
  WINDOW_MATERIALS,
  ZONE_TOOLS,
} from '../engine/catalog';
import { HsvColorPicker } from './HsvColorPicker';
import { IsoIcon } from './IsoIcon';
import { MaterialSwatchButton } from './MaterialSwatch';
import { ROOF_COLOR_PRESETS, ROOF_STYLES } from '../renderer/roofBuilder';
import { getAllSectorOptions, getSectorMeta } from '../engine/securityAccess';
import { RoomInfo, ZONE_LABELS } from '../engine/cellRooms';

interface BuildDockProps {
  tool: BuildToolSelection;
  onSelectTool: (t: BuildToolSelection) => void;
  hoverCoord: { floor: number; x: number; z: number } | null;
  hoverAccess?: SectorAccess;
  hoverRoom?: RoomInfo | null;
  eyedropperActive: boolean;
  onToggleEyedropper: () => void;
  furnitureGroup: FurnitureGroup;
  onSelectFurnitureGroup: (g: FurnitureGroup) => void;
  editingCoord: { floor: number; x: number; z: number; kind?: 'furniture' | 'structure' } | null;
  onExitEdit: () => void;
  onClearFloorLines?: () => void;
  stats?: PrisonStats;
  rules?: PrisonRules;
}

type DockTopTab = 'inspect' | 'build' | 'zones' | 'staff';
type BuildSubTab = 'structure' | 'furniture' | 'utilities';

const CATEGORIES: Array<{ id: DockTopTab; label: string; icon: React.ReactNode }> = [
  { id: 'inspect', label: 'Observe', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
  { id: 'build', label: 'Build', icon: <Hammer className="w-3.5 h-3.5" /> },
  { id: 'zones', label: 'Zones', icon: <Grid className="w-3.5 h-3.5" /> },
  { id: 'staff', label: 'Staff', icon: <Users className="w-3.5 h-3.5" /> },
];

const BUILD_SUB_TABS: Array<{ id: BuildSubTab; label: string; defaultId: string; icon: React.ReactNode }> = [
  { id: 'structure', label: 'Structure', defaultId: STRUCTURE_TOOLS[0].id, icon: <BrickWall className="w-3.5 h-3.5" /> },
  { id: 'furniture', label: 'Furniture', defaultId: FURNITURE_TOOLS[0].id, icon: <Armchair className="w-3.5 h-3.5" /> },
  { id: 'utilities', label: 'Utilities', defaultId: UTILITY_TOOLS[0].id, icon: <Zap className="w-3.5 h-3.5" /> },
];

const FURNITURE_GROUP_ICONS: Record<FurnitureGroup, React.ReactNode> = {
  cell: <BedDouble className="w-3.5 h-3.5" />,
  bathroom: <Bath className="w-3.5 h-3.5" />,
  kitchen: <Utensils className="w-3.5 h-3.5" />,
  rec: <Dumbbell className="w-3.5 h-3.5" />,
  visitation: <Phone className="w-3.5 h-3.5" />,
  intake: <ClipboardList className="w-3.5 h-3.5" />,
  office: <Briefcase className="w-3.5 h-3.5" />,
  workshop: <Wrench className="w-3.5 h-3.5" />,
  laundry: <Shirt className="w-3.5 h-3.5" />,
  library: <BookOpen className="w-3.5 h-3.5" />,
  mines: <Pickaxe className="w-3.5 h-3.5" />,
  farm: <Wheat className="w-3.5 h-3.5" />,
  garden: <Flower2 className="w-3.5 h-3.5" />,
  classroom: <GraduationCap className="w-3.5 h-3.5" />,
  medical: <HeartPulse className="w-3.5 h-3.5" />,
};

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

const DIVIDER = 'h-3.5 w-px bg-[#8e7f64]/35 shrink-0';
const SECTION_TAG = 'text-[9px] uppercase tracking-[0.14em] text-[#665b49] font-bold shrink-0';
const FIELD_LABEL = 'text-[10px] uppercase tracking-wide text-[#5a4f3f] font-semibold shrink-0';
const SLIDER_CLS = 'accent-[#2c4360] cursor-pointer';
const VALUE_READOUT = 'font-mono text-[11px] font-semibold text-[#2c4360]';
const VALUE_RESET_BTN =
  'font-mono text-[11px] font-semibold text-[#2c4360] hover:text-[#14110d] cursor-pointer';
const BAND_CLS =
  'flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-[#d8ccb1]/50 border-t border-[#8e7f64]/35 px-2.5 py-1.5 text-xs';
const VARIANTS_CLUSTER =
  'flex flex-wrap items-center gap-x-2 gap-y-1 bg-[#cfc3a8]/55 px-2 py-0.5 rounded-xs';

const optionBtn = (active: boolean) =>
  active
    ? 'px-2 py-0.5 rounded-xs text-[11px] font-bold bg-[#2c4360] text-[#efe7d4] transition cursor-pointer'
    : 'px-2 py-0.5 rounded-xs text-[11px] font-medium text-[#332d25] hover:bg-[#cfc3a8]/80 transition cursor-pointer';

const iconBtn = (active: boolean) =>
  active
    ? 'w-7 h-6 flex items-center justify-center rounded-xs bg-[#2c4360] text-[#efe7d4] transition cursor-pointer shrink-0'
    : 'w-7 h-6 flex items-center justify-center rounded-xs text-[#332d25] hover:bg-[#cfc3a8]/80 transition cursor-pointer shrink-0';

const ghostBtn = (active: boolean) =>
  active
    ? 'flex items-center gap-1 px-2 py-0.5 rounded-xs text-[11px] font-bold bg-[#2c4360] text-[#efe7d4] transition cursor-pointer'
    : 'flex items-center gap-1 px-2 py-0.5 rounded-xs text-[11px] font-medium text-[#332d25] hover:bg-[#cfc3a8]/80 transition cursor-pointer';

export const BuildDock: React.FC<BuildDockProps> = ({
  tool,
  onSelectTool,
  hoverCoord,
  hoverAccess,
  hoverRoom,
  eyedropperActive,
  onToggleEyedropper,
  furnitureGroup,
  onSelectFurnitureGroup,
  editingCoord,
  onExitEdit,
  onClearFloorLines,
  stats,
  rules,
}) => {
  const [hsvOpen, setHsvOpen] = useState(false);
  const [lastBuildSubTab, setLastBuildSubTab] = useState<BuildSubTab>('structure');

  useEffect(() => {
    if (
      tool.category === 'structure' ||
      tool.category === 'furniture' ||
      tool.category === 'utilities'
    ) {
      setLastBuildSubTab(tool.category);
    }
  }, [tool.category]);

  const isBuildMode =
    tool.category === 'structure' ||
    tool.category === 'furniture' ||
    tool.category === 'utilities';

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
  const isDemolishTool =
    tool.category === 'structure' && tool.id === 'demolish';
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
  const isStairTool = tool.id === 'stairs_up';
  const isElevatorTool = tool.id === 'elevator';
  const isRoofTool = tool.id === 'roof';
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
    tool.category === 'furniture' ||
    isWallTool ||
    isDoorTool ||
    isStairTool ||
    isElevatorTool;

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
      <div className="flex items-center gap-3 prison-panel rounded-none px-3.5 py-1 text-[11px] text-[#1c1813]">
        {editingCoord && (
          <div className="flex items-center gap-2 pr-2 border-r border-[#8e7f64]/35">
            <span className="px-2 py-0.5 rounded-xs bg-[#24593a]/15 text-[#24593a] font-bold">
              EDITING F{editingCoord.floor + 1} [{editingCoord.x},{editingCoord.z}]
            </span>
            <button
              onClick={onExitEdit}
              title="Exit edit mode (Right-Click)"
              className="px-2 py-0.5 rounded-xs bg-[#cfc3a8]/70 hover:bg-[#cfc3a8] text-[#26211b] text-[10px] font-semibold cursor-pointer transition"
            >
              Done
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
                : isDemolishTool
                ? `Demolish (${
                    tool.demolishTarget === 'furniture'
                      ? 'Furniture'
                      : tool.demolishTarget === 'walls'
                      ? 'Walls & Doors'
                      : tool.demolishTarget === 'floors'
                      ? 'Floors & Lines'
                      : tool.demolishTarget === 'roofs'
                      ? 'Roofs'
                      : tool.demolishTarget === 'zones'
                      ? 'Zones'
                      : 'All'
                  })`
                : activeItem.label}
            </span>
            {displayCost > 0 && (
              <span className="font-mono text-emerald-400 font-semibold">
                ${displayCost}
              </span>
            )}
          </>
        ) : (
          <strong className="text-emerald-400">Observe</strong>
        )}
        {tool.category === 'utilities' && stats && (
          <div className="flex items-center gap-2 border-l border-[#8e7f64]/35 pl-2 font-mono text-[11px]">
            <span
              className={`px-2 py-0.5 rounded-xs font-semibold ${
                (stats.powerCapKw ?? 0) === 0 || (stats.powerUsedKw ?? 0) > (stats.powerCapKw ?? 0)
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              ⚡ Power: {stats.powerUsedKw ?? 0}/{stats.powerCapKw ?? 0} kW
            </span>
            <span
              className={`px-2 py-0.5 rounded-xs font-semibold ${
                (stats.waterUsed ?? 0) > (stats.waterCap ?? 0)
                  ? 'bg-rose-500/15 text-rose-300'
                  : 'bg-cyan-500/15 text-cyan-300'
              }`}
            >
              💧 Water: {stats.waterUsed ?? 0}/{stats.waterCap ?? 0}
            </span>
          </div>
        )}
        {hoverCoord && (
          <span className="flex items-center gap-1.5 font-mono text-slate-400 border-l border-[#8e7f64]/35 pl-2">
            <span>
              F{hoverCoord.floor + 1} [{hoverCoord.x},{hoverCoord.z}]
            </span>
            {hoverAccess && hoverAccess !== 'shared' && (() => {
              const sm = getSectorMeta(hoverAccess, rules);
              return (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-[#cfc3a8]/70 text-[10px] font-bold text-[#26211b]">
                  <span
                    className="w-2 h-2 rounded-full inline-block shrink-0"
                    style={{ backgroundColor: sm.color }}
                  />
                  {sm.shortLabel}
                </span>
              );
            })()}
            {hoverRoom && (() => {
              const enclosureTooltip = `${hoverRoom.openEdgeCount} open edge${
                hoverRoom.openEdgeCount === 1 ? '' : 's'
              }${
                hoverRoom.touchingZones.length > 0
                  ? ` · Unseparated from: ${hoverRoom.touchingZones
                      .map((z) => ZONE_LABELS[z])
                      .join(', ')}`
                  : ''
              }`;
              if (hoverRoom.cell) {
                const cell = hoverRoom.cell;
                if (!hoverRoom.enclosed) {
                  return (
                    <span
                      title={enclosureTooltip}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-[#8f2424]/15 text-[10px] font-bold text-[#8f2424]"
                    >
                      Cell · Needs Walls
                    </span>
                  );
                }
                return (
                  <span
                    title={`${cell.gradeLabel} · ${cell.singleBeds} single, ${cell.bunkBeds} bunk (${cell.tileCount} tiles) · Bonuses: ${cell.bonuses.join(', ') || 'None'}`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-[#2c4360]/12 text-[10px] font-bold text-[#2c4360]"
                  >
                    Cell · Cap {cell.occupied}/{cell.capacity} · Q {cell.quality}/10
                  </span>
                );
              }
              return (
                <>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-[#2c4360]/12 text-[10px] font-bold text-[#2c4360]">
                    {hoverRoom.label} · {hoverRoom.tileCount} tiles
                  </span>
                  {!hoverRoom.isOutdoor && !hoverRoom.enclosed && (
                    <span
                      title={enclosureTooltip}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-[#8f2424]/15 text-[10px] font-bold text-[#8f2424]"
                    >
                      Needs Walls
                    </span>
                  )}
                </>
              );
            })()}
          </span>
        )}
      </div>

      {/* Main Dock */}
      <div className="flex flex-col gap-1.5 prison-panel rounded-none border-t-2 border-t-[#2c251d] p-2 max-w-[95vw]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {CATEGORIES.map((cat) => {
              const active = cat.id === 'build' ? isBuildMode : tool.category === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    if (cat.id === 'build') {
                      if (!isBuildMode) {
                        const subDefaultId =
                          lastBuildSubTab === 'structure'
                            ? STRUCTURE_TOOLS[0].id
                            : lastBuildSubTab === 'furniture'
                            ? FURNITURE_TOOLS[0].id
                            : UTILITY_TOOLS[0].id;
                        onSelectTool({
                          ...tool,
                          category: lastBuildSubTab,
                          id: subDefaultId,
                        });
                      }
                      return;
                    }
                    const defaultId =
                      cat.id === 'inspect'
                        ? 'select'
                        : cat.id === 'zones'
                        ? ZONE_TOOLS[0].id
                        : STAFF_TOOLS[0].id;
                    onSelectTool({ ...tool, category: cat.id, id: defaultId });
                  }}
                  title={cat.label}
                  aria-label={cat.label}
                  className={`w-7 h-7 flex items-center justify-center rounded-xs border transition cursor-pointer ${
                    active
                      ? 'bg-[#2c4360] text-[#efe7d4] border-[#1f334a] shadow-xs'
                      : 'border-transparent bg-transparent text-[#332d25] hover:bg-[#cfc3a8]/70'
                  }`}
                >
                  {cat.icon}
                </button>
              );
            })}

            {isBuildMode && (
              <>
                <div className={DIVIDER} />
                <div className="flex items-center gap-1">
                  {BUILD_SUB_TABS.map((sub) => (
                    <button
                      key={sub.id}
                      onClick={() => {
                        if (tool.category !== sub.id) {
                          onSelectTool({
                            ...tool,
                            category: sub.id,
                            id: sub.defaultId,
                          });
                        }
                      }}
                      title={sub.label}
                      aria-label={sub.label}
                      className={iconBtn(tool.category === sub.id)}
                    >
                      {sub.icon}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {showRotate && (
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              {tool.category === 'furniture' && (
                <>
                  <div
                    className="flex items-center gap-1.5"
                    title="Side offset (← / →)"
                  >
                    <MoveHorizontal className="w-3.5 h-3.5 text-[#5a4f3f]" />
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
                      aria-label="Side offset"
                      className={`w-14 ${SLIDER_CLS}`}
                    />
                    <button
                      onClick={() =>
                        onSelectTool({ ...tool, furnitureOffsetX: 0 })
                      }
                      title="Reset side offset (0.00m)"
                      className={`${VALUE_RESET_BTN} w-11 text-left`}
                    >
                      {tool.furnitureOffsetX >= 0 ? '+' : ''}
                      {tool.furnitureOffsetX.toFixed(2)}m
                    </button>
                  </div>

                  <div
                    className="flex items-center gap-1.5"
                    title="Depth offset (↑ / ↓)"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#5a4f3f]" />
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
                      aria-label="Depth offset"
                      className={`w-14 ${SLIDER_CLS}`}
                    />
                    <button
                      onClick={() =>
                        onSelectTool({ ...tool, furnitureOffset: 0 })
                      }
                      title="Reset depth offset (0.00m)"
                      className={`${VALUE_RESET_BTN} w-11 text-left`}
                    >
                      {tool.furnitureOffset >= 0 ? '+' : ''}
                      {tool.furnitureOffset.toFixed(2)}m
                    </button>
                  </div>
                </>
              )}

              {/* Vertical Offset (PgUp/PgDn in Build Mode) */}
              <div
                className="flex items-center gap-1.5"
                title="Height offset (PgUp / PgDn)"
              >
                <ArrowUpFromLine className="w-3.5 h-3.5 text-[#5a4f3f]" />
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
                  aria-label="Height offset"
                  className={`w-16 ${SLIDER_CLS}`}
                />
                <button
                  onClick={() => onSelectTool({ ...tool, offsetY: 0 })}
                  title="Reset height offset (0.00m)"
                  className={`${VALUE_RESET_BTN} w-11 text-left`}
                >
                  +{tool.offsetY.toFixed(2)}m
                </button>
              </div>

              <div className={DIVIDER} />

              <div className="flex items-center gap-1">
                <button
                  onClick={() => onSelectTool({ ...tool, flip: !tool.flip })}
                  title="Flip Horizontal (F)"
                  aria-label="Flip Horizontal (F)"
                  className={iconBtn(tool.flip)}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => onSelectTool({ ...tool, flipZ: !tool.flipZ })}
                  title="Flip Vertical (V)"
                  aria-label="Flip Vertical (V)"
                  className={iconBtn(tool.flipZ)}
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className={DIVIDER} />

              {tool.category === 'furniture' ? (
                <div
                  className="flex items-center gap-1.5"
                  title="Rotation angle (R)"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#5a4f3f]" />
                  <button
                    onClick={() =>
                      onSelectTool({
                        ...tool,
                        rot: ((tool.rot - 15 / 90) % 4 + 4) % 4,
                      })
                    }
                    title="Rotate -15° (Shift+R)"
                    className="px-1.5 py-0.5 rounded-xs text-[10px] font-semibold text-[#332d25] hover:bg-[#cfc3a8]/80 transition cursor-pointer"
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
                    aria-label="Rotation angle"
                    className={`w-20 ${SLIDER_CLS}`}
                  />
                  <span className={`${VALUE_READOUT} w-9 text-right`}>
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
                    className="px-1.5 py-0.5 rounded-xs text-[10px] font-semibold text-[#332d25] hover:bg-[#cfc3a8]/80 transition cursor-pointer"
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
                    className="px-1.5 py-0.5 rounded-xs text-[10px] font-bold text-[#2c4360] hover:bg-[#cfc3a8]/80 transition cursor-pointer"
                  >
                    90°
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => onSelectTool({ ...tool, rot: (Math.round(tool.rot) + 1) % 4 })}
                  title="Rotate 90° (R)"
                  aria-label="Rotate 90° (R)"
                  className={`${ghostBtn(false)} border border-[#8e7f64]/40`}
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#2c4360]" />
                  <span>{Math.round(((tool.rot % 4) + 4) % 4 * 90) % 360}°</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Demolish Target Filter */}
        {isDemolishTool && (
          <div className={BAND_CLS}>
            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  {
                    id: 'all',
                    label: 'All',
                    title: 'Demolish All — everything on tiles (click peels layer-by-layer; drag clears all)',
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'furniture',
                    label: 'Furniture',
                    title: 'Demolish Furniture — only furniture & lights (keeps walls, floors & zones)',
                    icon: <Armchair className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'walls',
                    label: 'Walls & Doors',
                    title: 'Demolish Walls — only walls, windows, doors & stairs (keeps furniture, floors & zones)',
                    icon: <BrickWall className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'floors',
                    label: 'Floors & Lines',
                    title: 'Demolish Floors — reset only custom floors & floor lines (keeps walls & furniture)',
                    icon: <Square className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'roofs',
                    label: 'Roofs',
                    title: 'Demolish Roofs only (keeps walls, floors & furniture)',
                    icon: <Home className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'zones',
                    label: 'Zones',
                    title: 'Demolish Zones — clear only room zones & security access (keeps walls, furniture & floors)',
                    icon: <Grid className="w-3.5 h-3.5" />,
                  },
                ] as Array<{ id: DemolishTarget; label: string; title: string; icon: React.ReactNode }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => onSelectTool({ ...tool, demolishTarget: opt.id })}
                  title={opt.title}
                  aria-label={opt.label}
                  className={iconBtn(tool.demolishTarget === opt.id)}
                >
                  {opt.icon}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Floor Line Customizer */}
        {isFloorLineTool && (
          <div className={BAND_CLS}>
            <div className="flex items-center gap-1">
              <span className={`${FIELD_LABEL} mr-1`}>Style</span>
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
                  className={optionBtn(tool.floorLineStyle === ls.id)}
                >
                  {ls.label}
                </button>
              ))}
            </div>

            <div className={DIVIDER} />

            <div className="flex items-center gap-2">
              <span className={FIELD_LABEL}>Width</span>
              <input
                type="range"
                min={0.08}
                max={0.5}
                step={0.02}
                value={tool.floorLineWidth}
                onChange={(e) =>
                  onSelectTool({ ...tool, floorLineWidth: Number(e.target.value) })
                }
                className={`w-20 ${SLIDER_CLS}`}
              />
              <span className={`${VALUE_READOUT} w-10`}>
                {tool.floorLineWidth.toFixed(2)}m
              </span>
            </div>

            <div className={DIVIDER} />

            <div className="relative flex items-center gap-1.5">
              <span title="Color" className="shrink-0">
                <Palette className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              <div className="flex items-center gap-1">
                {['#facc15', '#ffffff', '#ef4444', '#22c55e', '#38bdf8', '#f97316', '#cbd5e1', '#1e293b'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, floorLineColor: c })}
                      className={`w-4 h-4 rounded-xs border transition cursor-pointer ${
                        tool.floorLineColor.toLowerCase() === c
                          ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                          : 'border-[#8e7f64]/50'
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
                className={`w-5 h-5 rounded-xs bg-black text-white font-bold text-xs flex items-center justify-center border transition cursor-pointer ${
                  hsvOpen
                    ? 'border-[#2c4360] ring-1 ring-[#2c4360]'
                    : 'border-[#8e7f64]/60 hover:border-[#26211b]'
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
                <div className={DIVIDER} />
                <button
                  onClick={onClearFloorLines}
                  title="Clear Floor Lines"
                  aria-label="Clear Floor Lines"
                  className="w-7 h-6 flex items-center justify-center rounded-xs bg-[#8f2424]/15 hover:bg-[#8f2424] text-[#8f2424] hover:text-[#efe7d4] transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        )}

        {/* Floor Material & Color Customizer */}
        {isFloorTool && (() => {
          const isNaturalFloor = isBareGroundTile(tool.floorMaterial);
          return (
          <div className={BAND_CLS}>
            <div className="flex items-center gap-1 flex-wrap">
              <span title="Floor Texture" className="mr-0.5 shrink-0">
                <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              {FLOOR_MATERIALS.map((fm) => (
                <MaterialSwatchButton
                  key={fm.id}
                  kind="floor"
                  id={fm.id}
                  label={fm.label}
                  cost={fm.cost}
                  active={tool.floorMaterial === fm.id}
                  onClick={() => {
                    const natural = isBareGroundTile(fm.id);
                    if (natural) setHsvOpen(false);
                    onSelectTool({
                      ...tool,
                      floorMaterial: fm.id,
                      ...(natural ? { floorColor: '' } : {}),
                    });
                  }}
                />
              ))}
            </div>

            {!isNaturalFloor && (
              <>
            <div className={DIVIDER} />

            <div className="relative flex items-center gap-1.5">
              <span title="Floor Color" className="shrink-0">
                <Palette className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              <button
                onClick={() => onSelectTool({ ...tool, floorColor: '' })}
                title="Default / Auto Color"
                aria-label="Default / Auto Color"
                className={iconBtn(tool.floorColor === '')}
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <div className="flex items-center gap-1">
                {['#ffffff', '#cbd5e1', '#9ca3af', '#64748b', '#a1623b', '#3b82f6', '#22c55e', '#eab308'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, floorColor: c })}
                      className={`w-4 h-4 rounded-xs border transition cursor-pointer ${
                        tool.floorColor.toLowerCase() === c
                          ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                          : 'border-[#8e7f64]/50'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c === '#ffffff' ? '#ffffff (White)' : c}
                    />
                  )
                )}
              </div>

              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-xs bg-black text-white font-bold text-xs flex items-center justify-center border transition cursor-pointer ${
                  hsvOpen
                    ? 'border-[#2c4360] ring-1 ring-[#2c4360]'
                    : 'border-[#8e7f64]/60 hover:border-[#26211b]'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded-xs transition cursor-pointer ${
                  eyedropperActive
                    ? 'bg-[#2c4360] text-[#efe7d4]'
                    : 'text-[#332d25] hover:bg-[#cfc3a8]/80'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.floorColor || floorMatMeta?.defaultColor || '#9ca3af'}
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
              </>
            )}
          </div>
          );
        })()}

        {/* Wall / Window Material, Color & Thickness Customizer */}
        {isWallTool && (
          <div className={BAND_CLS}>
            {/* Materials */}
            {tool.id === 'window' ? (
              <div className="flex items-center gap-1 flex-wrap">
                <span title="Window Material" className="mr-0.5 shrink-0">
                  <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
                </span>
                {WINDOW_MATERIALS.map((wm) => (
                  <MaterialSwatchButton
                    key={wm.id}
                    kind="window"
                    id={wm.id}
                    label={wm.label}
                    active={tool.windowMaterial === wm.id}
                    onClick={() =>
                      onSelectTool({ ...tool, windowMaterial: wm.id })
                    }
                  />
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1 flex-wrap">
                <span title="Wall Material" className="mr-0.5 shrink-0">
                  <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
                </span>
                {WALL_MATERIALS.map((m) => (
                  <MaterialSwatchButton
                    key={m.id}
                    kind="wall"
                    id={m.id}
                    label={m.label}
                    cost={m.cost}
                    active={tool.wallMaterial === m.id}
                    onClick={() =>
                      onSelectTool({
                        ...tool,
                        wallMaterial: m.id,
                        wallColor: m.defaultColor,
                      })
                    }
                  />
                ))}
              </div>
            )}

            <div className={DIVIDER} />

            {/* Color Presets + Custom HSV [*] + Eyedropper */}
            <div className="relative flex items-center gap-1.5">
              <span title="Wall Color" className="shrink-0">
                <Palette className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              <div className="flex items-center gap-1">
                {WALL_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    onClick={() => onSelectTool({ ...tool, wallColor: c })}
                    className={`w-4 h-4 rounded-xs border transition cursor-pointer ${
                      tool.wallColor.toLowerCase() === c
                        ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                        : 'border-[#8e7f64]/50'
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
                className={`w-5 h-5 rounded-xs bg-black text-white font-bold text-xs flex items-center justify-center border transition cursor-pointer ${
                  hsvOpen
                    ? 'border-[#2c4360] ring-1 ring-[#2c4360]'
                    : 'border-[#8e7f64]/60 hover:border-[#26211b]'
                }`}
              >
                *
              </button>

              {/* Eyedropper Button */}
              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any wall, window, or floor in 3D to copy its color"
                className={`p-1 rounded-xs transition cursor-pointer ${
                  eyedropperActive
                    ? 'bg-[#2c4360] text-[#efe7d4]'
                    : 'text-[#332d25] hover:bg-[#cfc3a8]/80'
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

            <div className={DIVIDER} />

            {/* Thickness Slider (0.25m - 1.00m) */}
            <div className="flex items-center gap-2">
              <span className={FIELD_LABEL}>Thickness</span>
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
                className={`w-24 ${SLIDER_CLS}`}
              />
              <span className={`${VALUE_READOUT} w-10`}>
                {tool.wallThickness.toFixed(2)}m
              </span>
            </div>

            {/* Wall Offset / Displacement Slider (-0.50m to +0.50m) */}
            {(tool.id === 'wall' ||
              tool.id === 'wall_inner' ||
              tool.id === 'wall_outer') && (
              <>
                <div className={DIVIDER} />
                <div className="flex items-center gap-2">
                  <span className={FIELD_LABEL}>Offset</span>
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
                    className={`w-20 ${SLIDER_CLS}`}
                  />
                  <button
                    onClick={() => onSelectTool({ ...tool, wallOffset: 0 })}
                    title="Click to reset offset to 0.00m"
                    className={`${VALUE_RESET_BTN} w-12 text-left`}
                  >
                    {tool.wallOffset >= 0 ? '+' : ''}
                    {tool.wallOffset.toFixed(2)}m
                  </button>
                </div>

                <div className={DIVIDER} />

                <button
                  onClick={() =>
                    onSelectTool({
                      ...tool,
                      wallAutoConnect: !tool.wallAutoConnect,
                    })
                  }
                  title="Toggle Auto-Connect to adjacent walls"
                  aria-label="Toggle Auto-Connect to adjacent walls"
                  className={iconBtn(tool.wallAutoConnect)}
                >
                  <Link2 className="w-3.5 h-3.5" />
                </button>

                <div className={DIVIDER} />

                <div className="flex items-center gap-1">
                  {(
                    [
                      {
                        id: 'room',
                        label: 'Room Mode',
                        title: 'Room Mode — perimeter outline',
                        icon: <SquareDashed className="w-3.5 h-3.5" />,
                      },
                      {
                        id: 'line',
                        label: 'Line Mode',
                        title: 'Line Mode — straight/diagonal wall',
                        icon: <Minus className="w-3.5 h-3.5" />,
                      },
                    ] as Array<{ id: WallDragMode; label: string; title: string; icon: React.ReactNode }>
                  ).map((dm) => (
                    <button
                      key={dm.id}
                      onClick={() => onSelectTool({ ...tool, wallDragMode: dm.id })}
                      title={dm.title}
                      aria-label={dm.label}
                      className={iconBtn(tool.wallDragMode === dm.id)}
                    >
                      {dm.icon}
                    </button>
                  ))}
                </div>

                {editingCoord?.kind === 'structure' && (
                  <>
                    <div className={DIVIDER} />
                    <div className="flex items-center gap-1">
                      <span className={`${FIELD_LABEL} mr-0.5`}>Segments</span>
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
                            className={`w-6 h-5 rounded-xs text-[11px] font-bold uppercase transition cursor-pointer ${
                              isRemoved
                                ? 'bg-[#8f2424]/15 text-[#8f2424] line-through hover:bg-[#8f2424]/25'
                                : 'bg-[#2c4360] text-[#efe7d4] hover:bg-[#22354c]'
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
                <div className={DIVIDER} />
                <div className="flex items-center gap-2">
                  <span className={FIELD_LABEL}>Height</span>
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
                    className={`w-20 ${SLIDER_CLS}`}
                  />
                  <span className={`${VALUE_READOUT} w-10`}>
                    {tool.wallHeight.toFixed(2)}m
                  </span>
                </div>

                <div className={DIVIDER} />

                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      onSelectTool({ ...tool, barbedWire: !tool.barbedWire })
                    }
                    title="Barbed Wire top upgrade (+$25)"
                    aria-label="Barbed Wire top upgrade (+$25)"
                    className={iconBtn(!!tool.barbedWire)}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() =>
                      onSelectTool({ ...tool, electrified: !tool.electrified })
                    }
                    title="Electrified perimeter upgrade (+$40)"
                    aria-label="Electrified perimeter upgrade (+$40)"
                    className={iconBtn(!!tool.electrified)}
                  >
                    <Zap className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}

            {/* Window Size & Sill Height Controls */}
            {tool.id === 'window' && (
              <>
                <div className={DIVIDER} />
                <div className="flex items-center gap-2">
                  <span className={FIELD_LABEL}>Width</span>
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
                    className={`w-20 ${SLIDER_CLS}`}
                  />
                  <span className={`${VALUE_READOUT} w-9`}>
                    {tool.windowWidth.toFixed(2)}m
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className={FIELD_LABEL}>Height</span>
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
                    className={`w-20 ${SLIDER_CLS}`}
                  />
                  <span className={`${VALUE_READOUT} w-9`}>
                    {tool.windowHeight.toFixed(2)}m
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className={FIELD_LABEL}>Sill</span>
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
                    className={`w-20 ${SLIDER_CLS}`}
                  />
                  <span className={`${VALUE_READOUT} w-9`}>
                    {tool.windowSill.toFixed(2)}m
                  </span>
                </div>
              </>
            )}
          </div>
        )}

        {/* Door Material, Color, Width & Height Customizer */}
        {isDoorTool && (
          <div className={BAND_CLS}>
            <div className="flex items-center gap-1 flex-wrap">
              <span title="Door Material" className="mr-0.5 shrink-0">
                <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              {DOOR_MATERIALS.map((dm) => (
                <MaterialSwatchButton
                  key={dm.id}
                  kind="door"
                  id={dm.id}
                  label={dm.label}
                  active={tool.doorMaterial === dm.id}
                  onClick={() =>
                    onSelectTool({
                      ...tool,
                      doorMaterial: dm.id,
                      doorColor: dm.defaultColor,
                    })
                  }
                />
              ))}
            </div>

            <div className={DIVIDER} />

            <div className="relative flex items-center gap-1.5">
              <span title="Door Color" className="shrink-0">
                <Palette className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              <div className="flex items-center gap-1">
                {['#64748b', '#475569', '#92400e', '#78350f', '#1e293b', '#e2e8f0'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, doorColor: c })}
                      className={`w-4 h-4 rounded-xs border transition cursor-pointer ${
                        tool.doorColor.toLowerCase() === c
                          ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                          : 'border-[#8e7f64]/50'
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
                className={`w-5 h-5 rounded-xs bg-black text-white font-bold text-xs flex items-center justify-center border transition cursor-pointer ${
                  hsvOpen
                    ? 'border-[#2c4360] ring-1 ring-[#2c4360]'
                    : 'border-[#8e7f64]/60 hover:border-[#26211b]'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded-xs transition cursor-pointer ${
                  eyedropperActive
                    ? 'bg-[#2c4360] text-[#efe7d4]'
                    : 'text-[#332d25] hover:bg-[#cfc3a8]/80'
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

            <div className={DIVIDER} />

            <div className="flex items-center gap-2">
              <span className={FIELD_LABEL}>Width</span>
              <input
                type="range"
                min={0.5}
                max={1.0}
                step={0.05}
                value={tool.doorWidth}
                onChange={(e) =>
                  onSelectTool({ ...tool, doorWidth: Number(e.target.value) })
                }
                className={`w-20 ${SLIDER_CLS}`}
              />
              <span className={`${VALUE_READOUT} w-9`}>
                {tool.doorWidth.toFixed(2)}m
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className={FIELD_LABEL}>Height</span>
              <input
                type="range"
                min={1.8}
                max={2.6}
                step={0.05}
                value={tool.doorHeight}
                onChange={(e) =>
                  onSelectTool({ ...tool, doorHeight: Number(e.target.value) })
                }
                className={`w-20 ${SLIDER_CLS}`}
              />
              <span className={`${VALUE_READOUT} w-9`}>
                {tool.doorHeight.toFixed(2)}m
              </span>
            </div>

            <div className={DIVIDER} />

            <div className="flex items-center gap-1">
              {DOOR_ACTIONS.map((da) => (
                <button
                  key={da.id}
                  onClick={() => onSelectTool({ ...tool, doorAction: da.id })}
                  title={da.label}
                  aria-label={da.label}
                  className={iconBtn(tool.doorAction === da.id)}
                >
                  {da.id === 'swing' ? (
                    <DoorOpen className="w-3.5 h-3.5" />
                  ) : da.id === 'slide_left' ? (
                    <ArrowLeftFromLine className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowRightFromLine className="w-3.5 h-3.5" />
                  )}
                </button>
              ))}
              <button
                onClick={() => onSelectTool({ ...tool, doorOpen: !tool.doorOpen })}
                title={tool.doorOpen ? 'Default: Open' : 'Default: Closed'}
                aria-label={tool.doorOpen ? 'Default: Open' : 'Default: Closed'}
                className={`ml-1 ${iconBtn(tool.doorOpen)}`}
              >
                {tool.doorOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              </button>
            </div>

            {tool.doorMaterial === 'glass_panel' && (
              <>
                <div className={DIVIDER} />
                <div className="flex items-center gap-1 flex-wrap">
                  <span title="Panel Material" className="mr-0.5 shrink-0">
                    <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
                  </span>
                  {WINDOW_MATERIALS.map((pm) => (
                    <MaterialSwatchButton
                      key={pm.id}
                      kind="window"
                      id={pm.id}
                      label={pm.label}
                      active={tool.doorPanelMaterial === pm.id}
                      onClick={() =>
                        onSelectTool({ ...tool, doorPanelMaterial: pm.id })
                      }
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Staircase & Elevator Style, Material & Color Customizer */}
        {(isStairTool || isElevatorTool) && (
          <div className={BAND_CLS}>
            {isStairTool && (
              <>
                <div className="flex items-center gap-1">
                  {STAIR_STYLES.map((ss) => {
                    const stairLabel =
                      ss.id === 'diagonal'
                        ? 'Diagonal Staircase'
                        : ss.id === 'spiral'
                        ? 'Spiral Staircase'
                        : 'Ladder';
                    return (
                      <button
                        key={ss.id}
                        type="button"
                        onClick={() => onSelectTool({ ...tool, stairStyle: ss.id })}
                        title={stairLabel}
                        aria-label={stairLabel}
                        className={`w-7 h-6 rounded-xs border transition cursor-pointer flex items-center justify-center ${
                          tool.stairStyle === ss.id
                            ? 'bg-[#2c4360] text-[#efe7d4] border-[#1f334a]'
                            : 'bg-[#eae1cb]/80 text-[#332d25] border-[#8e7f64]/45 hover:bg-[#d8ccb1]'
                        }`}
                      >
                        <svg
                          viewBox="0 0 20 14"
                          className="w-5 h-3.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          {ss.id === 'diagonal' && (
                            <path d="M2 12h4V9h4V6h4V3h4" />
                          )}
                          {ss.id === 'spiral' && (
                            <>
                              <path d="M10 1.5v11" />
                              <ellipse cx="10" cy="4.5" rx="5.5" ry="2" />
                              <ellipse cx="10" cy="9.5" rx="5.5" ry="2" />
                            </>
                          )}
                          {ss.id === 'ladder' && (
                            <path d="M6.5 1.5v11M13.5 1.5v11M6.5 4h7M6.5 7h7M6.5 10h7" />
                          )}
                        </svg>
                      </button>
                    );
                  })}
                </div>
                <div className={DIVIDER} />
              </>
            )}

            <div className="flex items-center gap-1 flex-wrap">
              <span title="Material" className="mr-0.5 shrink-0">
                <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              {WALL_MATERIALS.map((m) => (
                <MaterialSwatchButton
                  key={m.id}
                  kind="wall"
                  id={m.id}
                  label={m.label}
                  cost={m.cost}
                  active={tool.stairMaterial === m.id}
                  onClick={() =>
                    onSelectTool({
                      ...tool,
                      stairMaterial: m.id,
                      stairColor: m.defaultColor,
                    })
                  }
                />
              ))}
            </div>

            <div className={DIVIDER} />

            <div className="relative flex items-center gap-1.5">
              <span title="Color" className="shrink-0">
                <Palette className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              <div className="flex items-center gap-1">
                {WALL_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    onClick={() => onSelectTool({ ...tool, stairColor: c })}
                    className={`w-4 h-4 rounded-xs border transition cursor-pointer ${
                      tool.stairColor.toLowerCase() === c
                        ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                        : 'border-[#8e7f64]/50'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>

              <button
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-xs bg-black text-white font-bold text-xs flex items-center justify-center border transition cursor-pointer ${
                  hsvOpen
                    ? 'border-[#2c4360] ring-1 ring-[#2c4360]'
                    : 'border-[#8e7f64]/60 hover:border-[#26211b]'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded-xs transition cursor-pointer ${
                  eyedropperActive
                    ? 'bg-[#2c4360] text-[#efe7d4]'
                    : 'text-[#332d25] hover:bg-[#cfc3a8]/80'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.stairColor}
                    onChange={(hex) =>
                      onSelectTool({ ...tool, stairColor: hex })
                    }
                    eyedropperActive={eyedropperActive}
                    onToggleEyedropper={onToggleEyedropper}
                    onClose={() => setHsvOpen(false)}
                  />
                </div>
              )}
            </div>

            {isStairTool && (
              <>
                <div className={DIVIDER} />
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className={FIELD_LABEL}>Width</span>
                    <input
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.25}
                      value={tool.stairWidth}
                      onChange={(e) =>
                        onSelectTool({
                          ...tool,
                          stairWidth: Number(e.target.value),
                        })
                      }
                      className={`w-16 ${SLIDER_CLS}`}
                    />
                    <button
                      onClick={() => onSelectTool({ ...tool, stairWidth: 1.0 })}
                      title="Click to reset width to 2.0m"
                      className={`${VALUE_RESET_BTN} w-9 text-left`}
                    >
                      {(tool.stairWidth * 2).toFixed(1)}m
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className={FIELD_LABEL}>Run</span>
                    <input
                      type="range"
                      min={0.5}
                      max={4.0}
                      step={0.25}
                      value={tool.stairLength}
                      onChange={(e) =>
                        onSelectTool({
                          ...tool,
                          stairLength: Number(e.target.value),
                        })
                      }
                      className={`w-16 ${SLIDER_CLS}`}
                    />
                    <button
                      onClick={() => onSelectTool({ ...tool, stairLength: 1.0 })}
                      title="Click to reset run to 2.0m"
                      className={`${VALUE_RESET_BTN} w-9 text-left`}
                    >
                      {(tool.stairLength * 2).toFixed(1)}m
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className={FIELD_LABEL}>Rise</span>
                    <input
                      type="range"
                      min={1.6}
                      max={6.4}
                      step={0.2}
                      value={tool.stairHeight}
                      onChange={(e) =>
                        onSelectTool({
                          ...tool,
                          stairHeight: Number(e.target.value),
                        })
                      }
                      className={`w-16 ${SLIDER_CLS}`}
                    />
                    <button
                      onClick={() => onSelectTool({ ...tool, stairHeight: 3.2 })}
                      title="Click to reset rise to 3.2m"
                      className={`${VALUE_RESET_BTN} w-9 text-left`}
                    >
                      {tool.stairHeight.toFixed(1)}m
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className={FIELD_LABEL}>Slope</span>
                    <span
                      className="font-mono text-[11px] font-bold text-[#2c4360] bg-[#cfc3a8]/65 px-1.5 py-0.5 rounded-xs"
                      title="Calculated Staircase Slope"
                    >
                      {Math.round((Math.atan2(tool.stairHeight, tool.stairLength * 2) * 180) / Math.PI)}°
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Roof Profile & Color Customizer */}
        {isRoofTool && (
          <div className={BAND_CLS}>
            <div className="flex items-center gap-1 flex-wrap">
              <span title="Roof Style" className="mr-0.5 shrink-0">
                <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              {ROOF_STYLES.map((rs) => {
                const active = tool.roofStyle === rs.id;
                return (
                  <button
                    key={rs.id}
                    type="button"
                    onClick={() => onSelectTool({ ...tool, roofStyle: rs.id })}
                    title={rs.label}
                    aria-label={rs.label}
                    className={`w-7 h-6 rounded-xs border transition cursor-pointer flex items-center justify-center ${
                      active
                        ? 'bg-[#2c4360] text-[#efe7d4] border-[#1f334a]'
                        : 'bg-[#eae1cb]/80 text-[#332d25] border-[#8e7f64]/45 hover:bg-[#d8ccb1]'
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 18"
                      className="w-5 h-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {rs.id === 'flat' && (
                        <>
                          <path d="M2.5 10h19" />
                          <path d="M4.5 10v5h15v-5" strokeWidth="1.3" />
                        </>
                      )}
                      {rs.id === 'parapet' && (
                        <>
                          <path d="M3 6v9h18V6" />
                          <path d="M3 8.5h18" strokeWidth="1.3" />
                        </>
                      )}
                      {rs.id === 'gable' && (
                        <>
                          <path d="M2 10.5L12 3l10 7.5" />
                          <path d="M4.5 10.5V15h15v-4.5" strokeWidth="1.3" />
                        </>
                      )}
                      {rs.id === 'hip' && (
                        <>
                          <path d="M2 10.5L7 4.5h10l5 6Z" />
                          <path d="M4.5 10.5V15h15v-4.5" strokeWidth="1.3" />
                        </>
                      )}
                      {rs.id === 'mansard' && (
                        <>
                          <path d="M2 10.5L5.5 4h13L22 10.5" />
                          <path d="M5.5 4L7.5 7.5h9L18.5 4" strokeWidth="1.2" />
                          <path d="M4.5 10.5V15h15v-4.5" strokeWidth="1.3" />
                        </>
                      )}
                      {rs.id === 'sawtooth' && (
                        <>
                          <path d="M2.5 10.5L8.5 4v6.5L14.5 4v6.5L20.5 4v6.5" />
                          <path d="M3.5 10.5V15h16.5v-4.5" strokeWidth="1.3" />
                        </>
                      )}
                    </svg>
                  </button>
                );
              })}
              {(tool.roofStyle === 'gable' || tool.roofStyle === 'sawtooth') && (() => {
                const isGable = tool.roofStyle === 'gable';
                const mod = isGable ? 2 : 4;
                const r = ((Math.round(tool.roofRot ?? 0) % mod) + mod) % mod;
                const label = isGable
                  ? r === 0
                    ? 'E–W'
                    : 'N–S'
                  : (['S', 'E', 'N', 'W'] as const)[r];
                const fullDir = isGable
                  ? r === 0
                    ? 'East–West'
                    : 'North–South'
                  : (['South (0°)', 'East (90°)', 'North (180°)', 'West (270°)'] as const)[r];
                const title = isGable
                  ? `Rotate Gable Ridge (R) — ${fullDir}`
                  : `Rotate Sawtooth Skylight (R) — facing ${fullDir}`;
                return (
                  <button
                    type="button"
                    onClick={() => onSelectTool({ ...tool, roofRot: (r + 1) % mod })}
                    title={title}
                    aria-label={title}
                    className="ml-0.5 px-1.5 h-6 rounded-xs border border-[#8e7f64]/55 bg-[#eae1cb]/85 text-[#26211b] hover:bg-[#d8ccb1] transition cursor-pointer flex items-center gap-1 text-[10px] font-bold"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-[#2c4360]" />
                    <span>{label}</span>
                  </button>
                );
              })()}
            </div>

            <div className={DIVIDER} />

            <div className="flex items-center gap-1 flex-wrap">
              <span title="Roof Material" className="mr-0.5 shrink-0">
                <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              {WALL_MATERIALS.map((m) => (
                <MaterialSwatchButton
                  key={m.id}
                  kind="wall"
                  id={m.id}
                  label={m.label}
                  active={tool.roofMaterial === m.id}
                  onClick={() =>
                    onSelectTool({
                      ...tool,
                      roofMaterial: m.id,
                      roofColor: m.defaultColor,
                    })
                  }
                />
              ))}
            </div>

            <div className={DIVIDER} />

            <div className="relative flex items-center gap-1.5">
              <span title="Roof Color" className="shrink-0">
                <Palette className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              <div className="flex items-center gap-1">
                {ROOF_COLOR_PRESETS.map((rc) => {
                  const active =
                    (tool.roofColor || '#475569').toLowerCase() === rc.hex.toLowerCase();
                  return (
                    <button
                      key={rc.hex}
                      type="button"
                      onClick={() => onSelectTool({ ...tool, roofColor: rc.hex })}
                      title={rc.label}
                      className={`w-4 h-4 rounded-xs border transition cursor-pointer ${
                        active
                          ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                          : 'border-[#8e7f64]/50'
                      }`}
                      style={{ backgroundColor: rc.hex }}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setHsvOpen((o) => !o)}
                title="Custom HSV Color Picker"
                className={`w-5 h-5 rounded-xs bg-black text-white font-bold text-xs flex items-center justify-center border transition cursor-pointer ${
                  hsvOpen
                    ? 'border-[#2c4360] ring-1 ring-[#2c4360]'
                    : 'border-[#8e7f64]/60 hover:border-[#26211b]'
                }`}
              >
                *
              </button>

              <button
                type="button"
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded-xs transition cursor-pointer ${
                  eyedropperActive
                    ? 'bg-[#2c4360] text-[#efe7d4]'
                    : 'text-[#332d25] hover:bg-[#cfc3a8]/80'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
              </button>

              {hsvOpen && (
                <div className="absolute bottom-8 left-0 z-50">
                  <HsvColorPicker
                    color={tool.roofColor || '#475569'}
                    onChange={(hex) =>
                      onSelectTool({ ...tool, roofColor: hex })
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

        {/* Bed Appearance & Variants Customizer */}
        {isBedTool && (
          <div className={BAND_CLS}>
            <div className="flex items-center gap-1">
              <span title="Frame Material" className="mr-0.5 shrink-0">
                <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              {BED_MATERIALS.map((bm) => (
                <MaterialSwatchButton
                  key={bm.id}
                  kind="finish"
                  id={bm.id}
                  label={bm.label}
                  active={tool.bedMaterial === bm.id}
                  onClick={() => onSelectTool({ ...tool, bedMaterial: bm.id })}
                />
              ))}
            </div>

            <div className={DIVIDER} />

            <div className="flex items-center gap-1">
              <span title="Base Material" className="mr-0.5 shrink-0">
                <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              {BED_BASES.map((bb) => (
                <MaterialSwatchButton
                  key={bb.id}
                  kind="bed_base"
                  id={bb.id}
                  label={bb.label}
                  active={tool.bedBase === bb.id}
                  onClick={() => onSelectTool({ ...tool, bedBase: bb.id })}
                />
              ))}
            </div>

            <div className={DIVIDER} />

            <div className="relative flex items-center gap-1.5">
              <span title="Bedding Color" className="shrink-0">
                <Palette className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              <div className="flex items-center gap-1">
                {['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#475569', '#f8fafc'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, bedColor: c })}
                      className={`w-4 h-4 rounded-xs border transition cursor-pointer ${
                        tool.bedColor.toLowerCase() === c
                          ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                          : 'border-[#8e7f64]/50'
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
                className={`w-5 h-5 rounded-xs bg-black text-white font-bold text-xs flex items-center justify-center border transition cursor-pointer ${
                  hsvOpen
                    ? 'border-[#2c4360] ring-1 ring-[#2c4360]'
                    : 'border-[#8e7f64]/60 hover:border-[#26211b]'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded-xs transition cursor-pointer ${
                  eyedropperActive
                    ? 'bg-[#2c4360] text-[#efe7d4]'
                    : 'text-[#332d25] hover:bg-[#cfc3a8]/80'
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

            <div className={VARIANTS_CLUSTER}>
              <div className="flex items-center gap-1">
                <span className={`${FIELD_LABEL} mr-0.5`}>Type</span>
                {BED_STYLES.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => onSelectTool({ ...tool, bedStyle: st.id })}
                    className={optionBtn(tool.bedStyle === st.id)}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <div className={DIVIDER} />
              <div className="flex items-center gap-1">
                <span className={`${FIELD_LABEL} mr-0.5`}>Mount</span>
                {BED_MOUNTS.map((bm) => (
                  <button
                    key={bm.id}
                    onClick={() => onSelectTool({ ...tool, bedMount: bm.id })}
                    className={optionBtn(tool.bedMount === bm.id)}
                  >
                    {bm.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Universal Appearance (Material + Color + Scale) & Item Variants */}
        {showUniversalFinishBar && (
          <div className={BAND_CLS}>
            <div className="flex items-center gap-1">
              <span title="Material" className="mr-0.5 shrink-0">
                <Layers className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              {BED_MATERIALS.map((sm) => (
                <MaterialSwatchButton
                  key={sm.id}
                  kind="finish"
                  id={sm.id}
                  label={sm.label}
                  active={tool.seatingMaterial === sm.id}
                  onClick={() =>
                    onSelectTool({ ...tool, seatingMaterial: sm.id })
                  }
                />
              ))}
            </div>

            <div className={DIVIDER} />

            <div className="relative flex items-center gap-1.5">
              <span title="Color" className="shrink-0">
                <Palette className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              <button
                onClick={() => onSelectTool({ ...tool, seatingColor: '' })}
                title="Default / Auto Color"
                aria-label="Default / Auto Color"
                className={iconBtn(tool.seatingColor === '')}
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <div className="flex items-center gap-1">
                {['#8b5a3c', '#d4a373', '#f8fafc', '#94a3b8', '#475569', '#1e293b', '#dc2626', '#2563eb', '#eab308', '#16a34a'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() =>
                        onSelectTool({ ...tool, seatingColor: c })
                      }
                      className={`w-4 h-4 rounded-xs border transition cursor-pointer ${
                        tool.seatingColor.toLowerCase() === c
                          ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                          : 'border-[#8e7f64]/50'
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
                className={`w-5 h-5 rounded-xs bg-black text-white font-bold text-xs flex items-center justify-center border transition cursor-pointer ${
                  hsvOpen
                    ? 'border-[#2c4360] ring-1 ring-[#2c4360]'
                    : 'border-[#8e7f64]/60 hover:border-[#26211b]'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded-xs transition cursor-pointer ${
                  eyedropperActive
                    ? 'bg-[#2c4360] text-[#efe7d4]'
                    : 'text-[#332d25] hover:bg-[#cfc3a8]/80'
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

            {isCabinetTool && (
              <>
                <div className={DIVIDER} />
                <div className="flex items-center gap-2">
                  <span className={FIELD_LABEL}>Scale</span>
                  <input
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.05}
                    value={tool.cabinetScale}
                    onChange={(e) =>
                      onSelectTool({ ...tool, cabinetScale: Number(e.target.value) })
                    }
                    className={`w-20 ${SLIDER_CLS}`}
                  />
                  <button
                    onClick={() => onSelectTool({ ...tool, cabinetScale: 1 })}
                    title="Click to reset scale to 1.00x"
                    className={`${VALUE_RESET_BTN} w-10 text-left`}
                  >
                    {tool.cabinetScale.toFixed(2)}x
                  </button>
                </div>
              </>
            )}

            {(isCabinetTool || isSinkTool) && (
              <div className={VARIANTS_CLUSTER}>
                {isCabinetTool && (
                  <div className="flex items-center gap-1">
                    <span className={`${FIELD_LABEL} mr-0.5`}>Lockers</span>
                    {[1, 2, 3, 4].map((n) => (
                      <button
                        key={n}
                        onClick={() => onSelectTool({ ...tool, cabinetLockers: n })}
                        className={optionBtn(tool.cabinetLockers === n)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
                {isSinkTool && (
                  <div className="flex items-center gap-1">
                    <span className={`${FIELD_LABEL} mr-0.5`}>Mount</span>
                    {SINK_MOUNTS.map((sm) => (
                      <button
                        key={sm.id}
                        onClick={() => onSelectTool({ ...tool, sinkMount: sm.id })}
                        className={optionBtn(tool.sinkMount === sm.id)}
                      >
                        {sm.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Light Appearance & Variants Customizer */}
        {isLightTool && (
          <div className={BAND_CLS}>
            <div className="relative flex items-center gap-1.5">
              <span title="Color" className="shrink-0">
                <Palette className="w-3.5 h-3.5 text-[#5a4f3f]" />
              </span>
              <div className="flex items-center gap-1">
                {['#fef3c7', '#f8fafc', '#fde047', '#f59e0b', '#38bdf8', '#22c55e', '#ef4444', '#a855f7'].map(
                  (c) => (
                    <button
                      key={c}
                      onClick={() => onSelectTool({ ...tool, seatingColor: c })}
                      className={`w-4 h-4 rounded-xs border transition cursor-pointer ${
                        tool.seatingColor.toLowerCase() === c
                          ? 'border-[#14110d] ring-1 ring-[#2c4360] scale-110'
                          : 'border-[#8e7f64]/50'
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
                className={`w-5 h-5 rounded-xs bg-black text-white font-bold text-xs flex items-center justify-center border transition cursor-pointer ${
                  hsvOpen
                    ? 'border-[#2c4360] ring-1 ring-[#2c4360]'
                    : 'border-[#8e7f64]/60 hover:border-[#26211b]'
                }`}
              >
                *
              </button>

              <button
                onClick={onToggleEyedropper}
                title="Eyedropper: Click any element in 3D to copy its color"
                className={`p-1 rounded-xs transition cursor-pointer ${
                  eyedropperActive
                    ? 'bg-[#2c4360] text-[#efe7d4]'
                    : 'text-[#332d25] hover:bg-[#cfc3a8]/80'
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

            <div className={DIVIDER} />

            <div className="flex items-center gap-2">
              <span className={FIELD_LABEL}>Brightness</span>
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
                className={`w-20 ${SLIDER_CLS}`}
              />
              <span className={`${VALUE_READOUT} w-9`}>
                {tool.lightIntensity.toFixed(1)}x
              </span>
            </div>

            <div className={VARIANTS_CLUSTER}>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'pendant', label: 'Pendant', icon: <LampCeiling className="w-3.5 h-3.5" /> },
                    { id: 'floodlight', label: 'Floodlight', icon: <Sun className="w-3.5 h-3.5" /> },
                    { id: 'standing_lamp', label: 'Standing Lamp', icon: <LampFloor className="w-3.5 h-3.5" /> },
                    { id: 'fluoro', label: 'Fluoro', icon: <RectangleHorizontal className="w-3.5 h-3.5" /> },
                  ] as Array<{ id: LightStyle; label: string; icon: React.ReactNode }>
                ).map((st) => (
                  <button
                    key={st.id}
                    onClick={() => onSelectTool({ ...tool, lightStyle: st.id })}
                    title={st.label}
                    aria-label={st.label}
                    className={iconBtn(tool.lightStyle === st.id)}
                  >
                    {st.icon}
                  </button>
                ))}
              </div>
              <div className={DIVIDER} />
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'schedule', label: 'Schedule', icon: <Clock className="w-3.5 h-3.5" /> },
                    { id: 'on', label: 'Force On', icon: <Power className="w-3.5 h-3.5" /> },
                    { id: 'off', label: 'Force Off', icon: <PowerOff className="w-3.5 h-3.5" /> },
                  ] as Array<{ id: LightMode; label: string; icon: React.ReactNode }>
                ).map((lm) => (
                  <button
                    key={lm.id}
                    onClick={() => onSelectTool({ ...tool, lightMode: lm.id })}
                    title={lm.label}
                    aria-label={lm.label}
                    className={iconBtn(tool.lightMode === lm.id)}
                  >
                    {lm.icon}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Zone Security & Punishment Access Selector */}
        {tool.category === 'zones' && (() => {
          const allSectors = getAllSectorOptions(rules);
          const accessOpts = allSectors.filter((o) => o.kind !== 'punishment');
          const punOpts = allSectors.filter((o) => o.kind === 'punishment');
          return (
            <div className={BAND_CLS}>
              <div className="flex items-center gap-1 flex-wrap">
                <span className={`${SECTION_TAG} mr-0.5`}>Access</span>
                {accessOpts.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onSelectTool({ ...tool, zoneSecurity: opt.id })}
                    className={`${optionBtn(tool.zoneSecurity === opt.id)} flex items-center gap-1.5`}
                    title={`Restrict room/tile access to ${opt.label}`}
                  >
                    <span
                      className="w-2 h-2 rounded-full inline-block shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
              <div className={DIVIDER} />
              <div className="flex items-center gap-1 flex-wrap">
                <span className={`${SECTION_TAG} mr-0.5`}>Punishment</span>
                {punOpts.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onSelectTool({ ...tool, zoneSecurity: opt.id })}
                    className={`${optionBtn(tool.zoneSecurity === opt.id)} flex items-center gap-1.5`}
                    title={`Restrict cells/area for inmates serving ${opt.label}`}
                  >
                    <span
                      className="w-2 h-2 rounded-full inline-block shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Furniture Role Sub-Tabs */}
        {tool.category === 'furniture' && (
          <div className="flex flex-wrap items-center gap-1 pb-1 border-b border-[#8e7f64]/30">
            {FURNITURE_GROUPS.map((fg) => (
              <button
                key={fg.id}
                onClick={() => onSelectFurnitureGroup(fg.id)}
                title={fg.label}
                aria-label={fg.label}
                className={iconBtn(furnitureGroup === fg.id)}
              >
                {FURNITURE_GROUP_ICONS[fg.id]}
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
                  title={`${item.label}${item.cost > 0 ? ` ($${item.cost})` : ''}`}
                  aria-label={item.label}
                  className={`w-9 h-9 flex items-center justify-center rounded-xs border transition cursor-pointer shrink-0 ${
                    selected
                      ? 'bg-[#e6d6b3] border-[#2c4360] ring-1 ring-[#2c4360] text-[#14110d] shadow-xs'
                      : 'bg-[#eae1cb]/80 border-[#8e7f64]/45 text-[#1c1813] hover:bg-[#d8ccb1]'
                  }`}
                >
                  <IsoIcon id={item.id} color={item.color} />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
