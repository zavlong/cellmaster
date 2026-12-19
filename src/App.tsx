import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  BuildToolSelection,
  CameraMode,
  DemolishTarget,
  DoorLockMode,
  FLOOR_HEIGHT,
  FloorLine,
  FloorTileType,
  FurnitureGroup,
  FurnitureType,
  GridCoord,
  InmateJob,
  NUM_FLOORS,
  PlayMode,
  PrisonRules,
  RemoteWireLink,
  SectorAccess,
  StaffRole,
  TileType,
  UtilityViewMode,
  ZoneType,
} from './types/prison';
import {
  findNearestWallRotation,
  FLOOR_MATERIALS,
  FURNITURE_TOOLS,
  isBareGroundTile,
  isDoorTile,
  isWallTile,
  requiresBareGround,
  STAFF_TOOLS,
  STRUCTURE_TOOLS,
  UTILITY_TOOLS,
  WALL_MATERIALS,
  zoneToFurnitureGroup,
} from './engine/catalog';
import { computeUtilityNetworks, isTilePowered } from './engine/utilities';
import { cuffInmateForPunishment } from './engine/ai/securitySystem';
import { getControllerDoorMode, isDoorWiredToController } from './engine/ai/securityDoors';
import { getJobMeta, syncJobQuotas } from './engine/ai/inmateJobs';
import {
  ChecklistQuickAction,
  evaluatePrisonEssentials,
} from './engine/essentialsChecklist';
import { getEffectiveCellAccess } from './engine/securityAccess';
import { evaluateCellRoomAt, evaluateRoomAt, isRoomBarrier } from './engine/cellRooms';
import {
  CellData,
  GRID_H,
  GRID_W,
  PlacedFurniture,
} from './types/prison';
import { createStarterPrison } from './engine/initialPrison';
import { computeEnclosedIndoorMask, syncAutoFloorsFromFloor } from './engine/autoFloor';
import { deserializePrisonFile, serializePrisonFile } from './engine/prisonFile';
import {
  applyInfraction,
  computeStats,
  formatGameTime,
  pushNotification,
  SimContext,
  spawnInmateIntake,
  stepSimulation,
} from './engine/simulation';
import {
  enterFirstPersonMode,
  exitFirstPersonMode,
  FirstPersonActionType,
  getFirstPersonPrompt,
  performFirstPersonAction,
  stepFirstPersonPlayer,
} from './engine/firstPersonMode';
import { PrisonScene } from './renderer/PrisonScene';
import { TopBar } from './components/TopBar';
import { FirstPersonHud } from './components/FirstPersonHud';
import { BuildDock } from './components/BuildDock';
import { InspectorPanel, DoorControlSelection } from './components/InspectorPanel';
import { RulesModal } from './components/RulesModal';
import { NotificationFeed } from './components/NotificationFeed';
import { CreatePrisonModal } from './components/CreatePrisonModal';
import { InmateProfileModal } from './components/InmateProfileModal';
import { InmateDirectoryModal } from './components/InmateDirectoryModal';
import { StaffDirectoryModal } from './components/StaffDirectoryModal';
import { EssentialsChecklist } from './components/EssentialsChecklist';
import { PrisonConfig } from './types/prison';

function clearCellFurniture(cell: CellData) {
  cell.furniture = 'none';
  cell.furnitureList = undefined;
  cell.furnitureStyle = undefined;
  cell.furnitureMaterial = undefined;
  cell.furnitureColor = undefined;
  cell.furnitureBase = undefined;
  cell.furnitureMount = undefined;
  cell.furnitureSinkMount = undefined;
  cell.furnitureOffset = undefined;
  cell.furnitureOffsetX = undefined;
  cell.cabinetLockers = undefined;
  cell.cabinetScale = undefined;
  cell.lightIntensity = undefined;
  cell.lightMode = undefined;
  cell.controllerOn = undefined;
  cell.doorLockMode = undefined;
}

function clearCellStructure(cell: CellData) {
  cell.tile = cell.floorTile;
  cell.wallMaterial = undefined;
  cell.wallColor = undefined;
  cell.wallKind = undefined;
  cell.wallThickness = undefined;
  cell.wallHeight = undefined;
  cell.barbedWire = undefined;
  cell.electrified = undefined;
  cell.wallAutoConnect = undefined;
  cell.wallRemovedArms = undefined;
  cell.wallOffset = undefined;
  cell.windowWidth = undefined;
  cell.windowHeight = undefined;
  cell.windowSill = undefined;
  cell.windowMaterial = undefined;
  cell.doorMaterial = undefined;
  cell.doorColor = undefined;
  cell.doorWidth = undefined;
  cell.doorHeight = undefined;
  cell.doorAction = undefined;
  cell.doorOpen = undefined;
  cell.doorLockMode = undefined;
  cell.doorPanelMaterial = undefined;
  cell.roofStyle = undefined;
  cell.roofMaterial = undefined;
  cell.roofColor = undefined;
  cell.roofRot = undefined;
}

function clearCellFloor(cell: CellData, floor: number) {
  const resetFloor: FloorTileType = floor === 0 ? 'concrete' : 'empty';
  cell.floorTile = resetFloor;
  cell.autoFloor = undefined;
  cell.floorColor = undefined;
  cell.roofStyle = undefined;
  cell.roofMaterial = undefined;
  cell.roofColor = undefined;
  cell.roofRot = undefined;
  if (
    !isWallTile(cell.tile) &&
    !isDoorTile(cell.tile) &&
    cell.tile !== 'stairs_up' &&
    cell.tile !== 'stairs_down'
  ) {
    cell.tile = resetFloor;
  }
}

function inferDemolishTargetFromTool(t: BuildToolSelection): DemolishTarget | null {
  if (t.category === 'furniture') return 'furniture';
  if (t.category === 'zones' && t.id !== 'none') return 'zones';
  if (
    t.category === 'utilities' &&
    (t.id === 'power_generator' ||
      t.id === 'water_pump' ||
      t.id === 'door_controller' ||
      t.id === 'light_controller')
  ) {
    return 'furniture';
  }
  if (t.category === 'structure') {
    if (t.id === 'roof') {
      return 'roofs';
    }
    if (
      t.id === 'floor' ||
      t.id === 'concrete' ||
      t.id === 'floor_tile' ||
      t.id === 'floor_wood' ||
      t.id === 'floor_yard' ||
      t.id === 'floor_line'
    ) {
      return 'floors';
    }
    if (
      t.id === 'wall' ||
      t.id === 'wall_inner' ||
      t.id === 'wall_outer' ||
      t.id === 'window' ||
      t.id === 'door_jail' ||
      t.id === 'door_wooden' ||
      t.id === 'door_fence' ||
      t.id === 'stairs_up' ||
      t.id === 'elevator'
    ) {
      return 'walls';
    }
  }
  return null;
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PrisonScene | null>(null);

  const simRef = useRef<SimContext | null>(null);
  if (!simRef.current) {
    const defaultCfg: PrisonConfig = {
      name: 'CELLMASTER',
      lotSize: 32,
      startingMoney: 50000,
      securityRange: 'all',
      inmateGender: 'mixed',
    };
    const starter = createStarterPrison(defaultCfg);
    simRef.current = {
      grid: starter.grid,
      inmates: starter.inmates,
      staff: starter.staff,
      rules: starter.rules,
      config: defaultCfg,
      gameMinutes: 7 * 60, // Day 1 07:00
      budget: defaultCfg.startingMoney,
      incidentsToday: 0,
      notifications: [
        {
          id: 'notif-0',
          timeStr: 'Day 1 · 07:00',
          message: 'Simulation paused. Build your prison across F1–F3, then press Space to start.',
          severity: 'info',
        },
      ],
      nextIdCounter: 100,
      floorLines: [],
      wireLinks: [],
      dirtyTiles: [],
    };
  }

  const [createOpen, setCreateOpen] = useState(true);
  const [hasLaunched, setHasLaunched] = useState(false);

  const [speed, setSpeed] = useState<number>(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const [currentFloor, setCurrentFloor] = useState<number>(0);
  const [unlockedFloors, setUnlockedFloors] = useState<number>(1);
  const unlockedFloorsRef = useRef(unlockedFloors);
  unlockedFloorsRef.current = unlockedFloors;
  const [showGhostFloors, setShowGhostFloors] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(true);
  const [checklistOpen, setChecklistOpen] = useState<boolean>(true);
  const [cameraMode, setCameraMode] = useState<CameraMode>('isometric');
  const [playMode, setPlayMode] = useState<PlayMode>('architect');
  const playModeRef = useRef<PlayMode>('architect');
  playModeRef.current = playMode;
  const [tool, setTool] = useState<BuildToolSelection>({
    category: 'inspect',
    id: 'select',
    rot: 0,
    flip: false,
    flipZ: false,
    offsetY: 0,
    wallMaterial: 'brick',
    wallColor: '#b96a5d',
    wallThickness: 0.5,
    wallHeight: 3.2,
    barbedWire: false,
    electrified: false,
    wallAutoConnect: true,
    wallDragMode: 'room',
    wallOffset: 0,
    windowWidth: 0.85,
    windowHeight: 1.65,
    windowSill: 0.95,
    windowMaterial: 'glass',
    doorMaterial: 'steel_bars',
    doorColor: '#64748b',
    doorWidth: 0.85,
    doorHeight: 2.45,
    doorAction: 'swing',
    doorOpen: false,
    doorPanelMaterial: 'glass',
    bedStyle: 'single',
    bedMaterial: 'metal',
    bedColor: '#2563eb',
    bedBase: 'metal',
    bedMount: 'freestanding',
    sinkMount: 'freestanding',
    furnitureOffset: 0,
    furnitureOffsetX: 0,
    seatingMaterial: 'wood',
    seatingColor: '',
    cabinetLockers: 2,
    cabinetScale: 1.0,
    floorMaterial: 'concrete',
    floorColor: '',
    floorLineColor: '#facc15',
    floorLineWidth: 0.16,
    floorLineStyle: 'solid',
    zoneSecurity: 'shared',
    demolishTarget: 'all',
    lightIntensity: 1.2,
    lightStyle: 'pendant',
    lightMode: 'schedule',
    stairStyle: 'diagonal',
    stairMaterial: 'concrete',
    stairColor: '#9ca3af',
    stairWidth: 1.0,
    stairLength: 1.0,
    stairHeight: 3.2,
    roofStyle: 'hip',
    roofMaterial: 'metal',
    roofColor: '#475569',
    roofRot: 0,
  });
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const manualRotRef = useRef(false);
  const lastBuildTargetRef = useRef<DemolishTarget>('all');

  const [selectedEntity, setSelectedEntity] = useState<{
    type: 'inmate' | 'staff';
    id: string;
  } | null>(null);
  const selectedRef = useRef(selectedEntity);
  selectedRef.current = selectedEntity;
  const [selectedCellCoord, setSelectedCellCoord] = useState<GridCoord | null>(null);
  const selectedCellRef = useRef(selectedCellCoord);
  selectedCellRef.current = selectedCellCoord;

  const [followId, setFollowId] = useState<string | null>(null);
  const [rendererBackend, setRendererBackend] = useState<'webgpu' | 'webgl2' | null>(null);
  const [fps, setFps] = useState<number | null>(null);
  const followIdRef = useRef(followId);
  followIdRef.current = followId;
  const [rulesOpen, setRulesOpen] = useState(false);
  const [utilityView, setUtilityView] = useState<UtilityViewMode>('none');
  const utilityViewRef = useRef(utilityView);
  utilityViewRef.current = utilityView;
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [staffDirectoryOpen, setStaffDirectoryOpen] = useState(false);
  const [profileInmateId, setProfileInmateId] = useState<string | null>(null);
  const rulesOpenRef = useRef(rulesOpen);
  rulesOpenRef.current = rulesOpen;
  const createOpenRef = useRef(createOpen);
  createOpenRef.current = createOpen;
  const hasLaunchedRef = useRef(hasLaunched);
  hasLaunchedRef.current = hasLaunched;
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [editingTile, setEditingTile] = useState<{
    floor: number;
    x: number;
    z: number;
    kind: 'furniture' | 'structure';
  } | null>(null);
  const [selectedSegment, setSelectedSegment] = useState<{
    floor: number;
    x: number;
    z: number;
    seg: 'n' | 's' | 'e' | 'w';
  } | null>(null);
  const selectedSegmentRef = useRef(selectedSegment);
  selectedSegmentRef.current = selectedSegment;
  const editingTileRef = useRef(editingTile);
  editingTileRef.current = editingTile;
  const [furnitureGroup, setFurnitureGroup] = useState<FurnitureGroup>('cell');
  const manualGroupRef = useRef(false);
  const lastHoverZoneRef = useRef<string>('none');
  const eyedropperRef = useRef(eyedropperActive);
  eyedropperRef.current = eyedropperActive;
  const [hoverCoord, setHoverCoord] = useState<{
    floor: number;
    x: number;
    z: number;
  } | null>(null);
  const hoverCoordRef = useRef(hoverCoord);
  hoverCoordRef.current = hoverCoord;
  const areaSelectionRef = useRef<{ floor: number; keys: Set<string> }>({
    floor: 0,
    keys: new Set(),
  });
  const clipboardRef = useRef<Array<{ dx: number; dz: number; data: CellData }>>([]);
  const wireSourceRef = useRef<GridCoord | null>(null);
  const undoStackRef = useRef<
    Array<{ budget: number; tiles: CellData[]; floorLines?: FloorLine[] }>
  >([]);

  const pushUndo = useCallback((cells: CellData[], includeLines = false) => {
    const ctx = simRef.current;
    if (!ctx || (cells.length === 0 && !includeLines)) return;
    undoStackRef.current.push({
      budget: ctx.budget,
      tiles: cells.map((c) => JSON.parse(JSON.stringify(c))),
      floorLines: includeLines ? ctx.floorLines.map((l) => ({ ...l })) : undefined,
    });
    if (undoStackRef.current.length > 40) {
      undoStackRef.current.shift();
    }
  }, []);

  const distPointToSegment = (
    px: number,
    pz: number,
    x1: number,
    z1: number,
    x2: number,
    z2: number
  ) => {
    const vx = x2 - x1;
    const vz = z2 - z1;
    const lenSq = vx * vx + vz * vz;
    if (lenSq === 0) return Math.hypot(px - x1, pz - z1);
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / lenSq));
    return Math.hypot(px - (x1 + t * vx), pz - (z1 + t * vz));
  };

  const pasteClipboardAt = useCallback(
    (floor: number, x: number, z: number) => {
      const ctx = simRef.current;
      const sc = sceneRef.current;
      if (!ctx || !sc || clipboardRef.current.length === 0) return;
      const gridH = ctx.grid[0].length;
      const gridW = ctx.grid[0][0].length;
      const destCells: CellData[] = [];
      for (const item of clipboardRef.current) {
        const tx = x + item.dx;
        const tz = z + item.dz;
        if (tx >= 0 && tx < gridW && tz >= 0 && tz < gridH) {
          destCells.push(ctx.grid[floor][tz][tx]);
        }
      }
      pushUndo(destCells);
      let pasted = 0;
      const changedCoords: Array<{ x: number; z: number }> = [];
      for (const item of clipboardRef.current) {
        const tx = x + item.dx;
        const tz = z + item.dz;
        if (tx < 0 || tx >= gridW || tz < 0 || tz >= gridH) continue;
        const dest = ctx.grid[floor][tz][tx];
        Object.assign(dest, JSON.parse(JSON.stringify(item.data)), {
          floor,
          x: tx,
          z: tz,
        });
        changedCoords.push({ x: tx, z: tz });
        pasted++;
      }
      if (changedCoords.length > 0) {
        const upperChanged = syncAutoFloorsFromFloor(ctx.grid, floor);
        for (const uc of upperChanged) {
          sc.rebuildTile(ctx.grid[floor + 1][uc.z][uc.x]);
        }
        sc.rebuildTilesBatch(ctx.grid, floor, changedCoords);
        sc.refreshUtilityOverlay(ctx.grid, computeUtilityNetworks(ctx.grid));
      }
      pushNotification(ctx, `Pasted ${pasted} tiles at F${floor + 1} [${x},${z}]`, 'good');
      setHudTick((t) => t + 1);
    },
    [pushUndo]
  );

  const handleFloorLineDraw = useCallback(
    (floor: number, x1: number, z1: number, x2: number, z2: number) => {
      const ctx = simRef.current;
      const sc = sceneRef.current;
      if (!ctx || !sc) return;
      const t = toolRef.current;
      const cost = Math.max(2, Math.ceil(Math.hypot(x2 - x1, z2 - z1)) * 2);
      if (ctx.budget < cost) {
        pushNotification(ctx, 'Insufficient funds for floor line!', 'warning');
        setHudTick((v) => v + 1);
        return;
      }
      pushUndo([], true);
      ctx.budget -= cost;
      const line: FloorLine = {
        id: `fl-${++ctx.nextIdCounter}`,
        floor,
        x1,
        z1,
        x2,
        z2,
        color: t.floorLineColor,
        width: t.floorLineWidth,
        style: t.floorLineStyle,
      };
      ctx.floorLines.push(line);
      sc.refreshFloorLines(ctx.floorLines);
      lastBuildTargetRef.current = 'floors';
      setHudTick((v) => v + 1);
    },
    [pushUndo]
  );

  const moveSelectedArea = useCallback(
    (floor: number, dx: number, dz: number) => {
      const ctx = simRef.current;
      const sc = sceneRef.current;
      const sel = areaSelectionRef.current;
      if (!ctx || !sc || sel.keys.size === 0 || (dx === 0 && dz === 0)) return;
      const gridH = ctx.grid[0].length;
      const gridW = ctx.grid[0][0].length;

      const srcCoords: Array<{ x: number; z: number }> = [];
      for (const k of sel.keys) {
        const [xs, zs] = k.split(',');
        const x = Number(xs);
        const z = Number(zs);
        if (x + dx < 0 || x + dx >= gridW || z + dz < 0 || z + dz >= gridH) {
          pushNotification(ctx, 'Cannot move selection outside lot!', 'warning');
          setHudTick((t) => t + 1);
          return;
        }
        srcCoords.push({ x, z });
      }

      // Snapshot both source & destination tiles for Ctrl+Z
      const affected = new Map<string, CellData>();
      for (const { x, z } of srcCoords) {
        affected.set(`${x},${z}`, ctx.grid[floor][z][x]);
        affected.set(`${x + dx},${z + dz}`, ctx.grid[floor][z + dz][x + dx]);
      }
      pushUndo(Array.from(affected.values()));

      const snapshots = srcCoords.map(({ x, z }) => ({
        x,
        z,
        data: JSON.parse(JSON.stringify(ctx.grid[floor][z][x])) as CellData,
      }));

      // Clear sources
      for (const { x, z } of srcCoords) {
        ctx.grid[floor][z][x] = {
          floor,
          x,
          z,
          floorTile: floor === 0 ? 'concrete' : 'empty',
          tile: floor === 0 ? 'concrete' : 'empty',
          zone: 'none',
          furniture: 'none',
          rot: 0,
        };
      }

      // Place at destinations & update selection keys
      const nextKeys = new Set<string>();
      for (const s of snapshots) {
        const nx = s.x + dx;
        const nz = s.z + dz;
        ctx.grid[floor][nz][nx] = {
          ...s.data,
          floor,
          x: nx,
          z: nz,
        };
        nextKeys.add(`${nx},${nz}`);
      }

      areaSelectionRef.current = { floor, keys: nextKeys };
      sc.setAreaSelection(floor, nextKeys);
      for (const key of affected.keys()) {
        const [ax, az] = key.split(',').map(Number);
        sc.rebuildTileAndNeighbors(ctx.grid, floor, ax, az);
      }
      setHudTick((t) => t + 1);
    },
    [pushUndo]
  );

  // Periodic UI state tick
  const [hudTick, setHudTick] = useState(0);

  const handleTileClick = useCallback((floor: number, x: number, z: number) => {
    const ctx = simRef.current;
    const sc = sceneRef.current;
    if (!ctx || !sc) return;

    const cell = ctx.grid[floor][z][x];

    if (eyedropperRef.current) {
      const tileFallbackColors: Partial<Record<TileType, string>> = {
        wall_brick: '#b96a5d',
        wall_bars: '#94a3b8',
        window: '#b96a5d',
        door_jail: '#475569',
        door_wooden: '#92400e',
        concrete: '#9ca3af',
        floor_tile: '#cbd5e1',
        floor_wood: '#8b5a3c',
        floor_yard: '#525866',
        grass: '#3f6237',
        dirt: '#6b4c35',
        stone: '#78716c',
        sand: '#d6be8a',
        gravel: '#8f8d88',
        stairs_up: '#f59e0b',
        stairs_down: '#f59e0b',
      };
      const sampled =
        cell.doorColor ??
        cell.furnitureColor ??
        cell.wallColor ??
        cell.floorColor ??
        tileFallbackColors[cell.tile] ??
        '#9ca3af';
      setTool((prev) => ({
        ...prev,
        wallColor: sampled,
        bedColor: sampled,
        doorColor: sampled,
        seatingColor: sampled,
        floorColor: sampled,
        wallMaterial: cell.wallMaterial ?? prev.wallMaterial,
      }));
      setEyedropperActive(false);
      pushNotification(ctx, `Eyedropper sampled color ${sampled}`, 'info');
      setHudTick((t) => t + 1);
      return;
    }

    if (clipboardRef.current.length > 0) {
      pasteClipboardAt(floor, x, z);
      return;
    }

    const activeTool = toolRef.current;
    if (activeTool.category === 'inspect') {
      if (
        cell.furniture === 'light_controller' ||
        cell.furnitureList?.some((i) => i.type === 'light_controller')
      ) {
        pushUndo([cell]);
        cell.controllerOn = cell.controllerOn === false ? true : false;
        sc.rebuildTile(cell);
        sc.syncUtilityVisuals(ctx.grid, computeUtilityNetworks(ctx.grid));
        pushNotification(
          ctx,
          `Light Controller switched ${cell.controllerOn ? 'ON' : 'OFF'}`,
          'info'
        );
        setHudTick((t) => t + 1);
        return;
      }
      if (
        cell.furniture === 'door_controller' ||
        cell.furnitureList?.some((i) => i.type === 'door_controller')
      ) {
        const curMode = getControllerDoorMode(cell);
        const nextMode: DoorLockMode =
          curMode === 'auto'
            ? 'locked_shut'
            : curMode === 'locked_shut'
            ? 'locked_open'
            : 'auto';
        setSelectedEntity(null);
        setSelectedCellCoord({ floor, x, z });
        applyDoorLockMode({ floor, x, z }, 'controller', nextMode);
        return;
      }
      const lightListItem = cell.furnitureList?.find((i) => i.type === 'light');
      if (cell.furniture === 'light' || lightListItem) {
        pushUndo([cell]);
        const curMode = lightListItem?.lightMode ?? cell.lightMode ?? 'schedule';
        const nextMode = curMode === 'off' ? 'on' : 'off';
        cell.lightMode = nextMode;
        if (lightListItem) lightListItem.lightMode = nextMode;
        sc.rebuildTile(cell);
        pushNotification(ctx, `Light turned ${nextMode.toUpperCase()}`, 'info');
        setHudTick((t) => t + 1);
        return;
      }
      if (isDoorTile(cell.tile)) {
        setSelectedEntity(null);
        setSelectedCellCoord({ floor, x, z });
        if ((cell.doorLockMode ?? 'auto') === 'auto') {
          cell.doorOpen = !cell.doorOpen;
          sc.rebuildTile(cell);
        }
        setHudTick((t) => t + 1);
        return;
      }
      if (cell.zone !== 'none' && !isRoomBarrier(cell)) {
        setSelectedEntity(null);
        setSelectedCellCoord({ floor, x, z });
      } else {
        setSelectedCellCoord(null);
      }
      return;
    }

    if (activeTool.category === 'structure') {
      const meta = STRUCTURE_TOOLS.find((t) => t.id === activeTool.id);
      const cost = meta?.cost ?? 0;

      if (activeTool.id === 'floor_line') {
        return;
      }

      if (activeTool.id === 'demolish') {
        const target = activeTool.demolishTarget ?? 'all';
        const hadLines = ctx.floorLines.some(
          (l) => l.floor === floor && distPointToSegment(x, z, l.x1, l.z1, l.x2, l.z2) < 0.72
        );
        const hadWires = ctx.wireLinks.some(
          (w) =>
            (w.controller.floor === floor && w.controller.x === x && w.controller.z === z) ||
            (w.target.floor === floor && w.target.x === x && w.target.z === z)
        );
        const hasFurn =
          cell.furniture !== 'none' || Boolean(cell.furnitureList && cell.furnitureList.length > 0);
        const hasStruct = cell.tile !== cell.floorTile;
        const resetFloor: FloorTileType = floor === 0 ? 'concrete' : 'empty';
        const hasFloorOrLine =
          cell.floorTile !== resetFloor || Boolean(cell.floorColor) || hadLines;
        const hasZone = cell.zone !== 'none' || Boolean(cell.securityZone);
        const enclosedMask =
          target === 'roofs' || target === 'all'
            ? computeEnclosedIndoorMask(ctx.grid[floor])
            : null;
        const hasAutoRoof = Boolean(
          enclosedMask &&
            enclosedMask[z * ctx.grid[floor][0].length + x] === 1 &&
            !cell.roofRemoved
        );
        const hasRoof = Boolean(cell.roofStyle) || hasAutoRoof;

        if (target === 'furniture' && !hasFurn) return;
        if (target === 'walls' && !hasStruct) return;
        if (target === 'floors' && !hasFloorOrLine) return;
        if (target === 'roofs' && !hasRoof) return;
        if (target === 'zones' && !hasZone) return;
        if (
          target === 'all' &&
          !hasFurn &&
          !hasStruct &&
          !hasFloorOrLine &&
          !hasRoof &&
          !hasZone &&
          !hadWires
        ) {
          return;
        }

        const charge = target === 'zones' ? 0 : cost;
        if (ctx.budget < charge) return;

        pushUndo([cell], hadLines && (target === 'all' || target === 'floors'));
        ctx.budget -= charge;

        if (target === 'furniture') {
          clearCellFurniture(cell);
          const prevWires = ctx.wireLinks.length;
          ctx.wireLinks = ctx.wireLinks.filter(
            (w) =>
              !(w.controller.floor === floor && w.controller.x === x && w.controller.z === z) &&
              !(
                w.kind === 'light' &&
                w.target.floor === floor &&
                w.target.x === x &&
                w.target.z === z
              )
          );
          if (ctx.wireLinks.length !== prevWires) {
            sc.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
          }
        } else if (target === 'walls') {
          clearCellStructure(cell);
          const prevWires = ctx.wireLinks.length;
          ctx.wireLinks = ctx.wireLinks.filter(
            (w) =>
              !(
                w.kind === 'door' &&
                w.target.floor === floor &&
                w.target.x === x &&
                w.target.z === z
              )
          );
          if (ctx.wireLinks.length !== prevWires) {
            sc.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
          }
        } else if (target === 'floors') {
          clearCellFloor(cell, floor);
          if (hadLines) {
            ctx.floorLines = ctx.floorLines.filter(
              (l) =>
                l.floor !== floor ||
                distPointToSegment(x, z, l.x1, l.z1, l.x2, l.z2) >= 0.72
            );
            sc.refreshFloorLines(ctx.floorLines);
          }
        } else if (target === 'roofs') {
          cell.roofStyle = undefined;
          cell.roofMaterial = undefined;
          cell.roofColor = undefined;
          cell.roofRot = undefined;
          if (hasAutoRoof) cell.roofRemoved = true;
        } else if (target === 'zones') {
          cell.zone = 'none';
          cell.securityZone = undefined;
          if (utilityViewRef.current === 'security') {
            sc.refreshUtilityOverlay(ctx.grid);
          }
        } else {
          ctx.wireLinks = ctx.wireLinks.filter(
            (w) =>
              !(w.controller.floor === floor && w.controller.x === x && w.controller.z === z) &&
              !(w.target.floor === floor && w.target.x === x && w.target.z === z)
          );
          if (hadLines) {
            ctx.floorLines = ctx.floorLines.filter(
              (l) =>
                l.floor !== floor ||
                distPointToSegment(x, z, l.x1, l.z1, l.x2, l.z2) >= 0.72
            );
            sc.refreshFloorLines(ctx.floorLines);
          }
          sc.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
          if (hasFurn) {
            clearCellFurniture(cell);
          } else if (hasStruct) {
            clearCellStructure(cell);
          } else if (cell.roofStyle) {
            cell.roofStyle = undefined;
            cell.roofMaterial = undefined;
            cell.roofColor = undefined;
            cell.roofRot = undefined;
          } else {
            cell.zone = 'none';
            cell.securityZone = undefined;
            clearCellFloor(cell, floor);
            if (hasAutoRoof) cell.roofRemoved = true;
            if (utilityViewRef.current === 'security') {
              sc.refreshUtilityOverlay(ctx.grid);
            }
          }
        }

        if (target === 'walls' || target === 'all') {
          const upperChanged = syncAutoFloorsFromFloor(ctx.grid, floor);
          if (upperChanged.length > 0) {
            sc.rebuildTilesDirect(ctx.grid, floor + 1, upperChanged);
          }
        }
        sc.rebuildTileAndNeighbors(ctx.grid, floor, x, z, target === 'walls' || target === 'all' || target === 'floors');
        if (target === 'furniture' || target === 'walls' || target === 'all') {
          sc.syncUtilityVisuals(ctx.grid, computeUtilityNetworks(ctx.grid));
        }
        manualRotRef.current = false;
        setHudTick((t) => t + 1);
        return;
      }

      if (
        activeTool.id === 'wall' ||
        activeTool.id === 'wall_inner' ||
        activeTool.id === 'wall_outer' ||
        activeTool.id === 'window'
      ) {
        const isWindow = activeTool.id === 'window';
        const isOuter = activeTool.id === 'wall_outer';
        if (isOuter && floor !== 0) {
          pushNotification(
            ctx,
            'Outer walls & fences can only be placed on the ground floor (Floor 1).',
            'warning'
          );
          setHudTick((t) => t + 1);
          return;
        }
        const wMeta = WALL_MATERIALS.find((m) => m.id === activeTool.wallMaterial);
        const upgradeCost = isOuter
          ? (activeTool.barbedWire ? 25 : 0) + (activeTool.electrified ? 40 : 0)
          : 0;
        const wCost = (isWindow ? 65 : wMeta?.cost ?? 50) + upgradeCost;
        if (ctx.budget < wCost) {
          pushNotification(ctx, 'Insufficient funds!', 'warning');
          setHudTick((t) => t + 1);
          return;
        }
        ctx.budget -= wCost;
        pushUndo([cell]);
        if (isWindow) {
          // Inherit wall material/color/thickness from existing or adjacent wall
          let inherited: CellData | null = isWallTile(cell.tile) ? cell : null;
          if (!inherited) {
            for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
              const nx = x + dx;
              const nz = z + dz;
              if (nx >= 0 && nx < GRID_W && nz >= 0 && nz < GRID_H) {
                const nb = ctx.grid[floor][nz][nx];
                if (isWallTile(nb.tile)) {
                  inherited = nb;
                  break;
                }
              }
            }
          }
          cell.tile = 'window';
          cell.zone = 'none';
          cell.wallKind = 'inner';
          cell.wallMaterial = inherited?.wallMaterial ?? activeTool.wallMaterial;
          cell.wallColor = inherited?.wallColor ?? activeTool.wallColor;
          cell.wallThickness = inherited?.wallThickness ?? activeTool.wallThickness;
          cell.wallOffset = inherited?.wallOffset ?? activeTool.wallOffset;
          cell.wallHeight = undefined;
          cell.barbedWire = undefined;
          cell.electrified = undefined;
          cell.windowWidth = activeTool.windowWidth;
          cell.windowHeight = activeTool.windowHeight;
          cell.windowSill = activeTool.windowSill;
          cell.windowMaterial = activeTool.windowMaterial;
        } else {
          cell.tile =
            activeTool.wallMaterial === 'iron_bars' || activeTool.wallMaterial === 'fence'
              ? 'wall_bars'
              : 'wall_brick';
          cell.zone = 'none';
          cell.wallKind = isOuter ? 'outer' : 'inner';
          cell.wallMaterial = activeTool.wallMaterial;
          cell.wallColor = activeTool.wallColor;
          cell.wallThickness = activeTool.wallThickness;
          cell.wallHeight = isOuter ? activeTool.wallHeight : undefined;
          cell.barbedWire = isOuter ? activeTool.barbedWire : undefined;
          cell.electrified = isOuter ? activeTool.electrified : undefined;
          cell.wallAutoConnect = activeTool.wallAutoConnect;
          cell.wallRemovedArms = undefined;
          cell.wallOffset = activeTool.wallOffset;
          cell.windowWidth = undefined;
          cell.windowHeight = undefined;
          cell.windowSill = undefined;
          cell.windowMaterial = undefined;
        }
        cell.rot = activeTool.rot;
        cell.flip = activeTool.flip;
        cell.flipZ = activeTool.flipZ;
        cell.offsetY = activeTool.offsetY;
        const upperChanged = syncAutoFloorsFromFloor(ctx.grid, floor);
        if (upperChanged.length > 0) {
          sc.rebuildTilesDirect(ctx.grid, floor + 1, upperChanged);
        }
        sc.rebuildTileAndNeighbors(ctx.grid, floor, x, z);
        if (activeTool.id === 'wall_outer' && activeTool.electrified) {
          sc.syncUtilityVisuals(ctx.grid, computeUtilityNetworks(ctx.grid));
        }
        manualRotRef.current = false;
        setHudTick((t) => t + 1);
        return;
      }

      if (ctx.budget < cost) {
        pushNotification(ctx, 'Insufficient funds!', 'warning');
        setHudTick((t) => t + 1);
        return;
      }

      ctx.budget -= cost;
      pushUndo([cell]);
      if (activeTool.id === 'roof') {
        const targetRoofRot =
          activeTool.roofStyle === 'gable'
            ? ((Math.round(activeTool.roofRot) % 2) + 2) % 2
            : activeTool.roofStyle === 'sawtooth'
            ? ((Math.round(activeTool.roofRot) % 4) + 4) % 4
            : 0;
        if (
          cell.roofStyle === activeTool.roofStyle &&
          cell.roofMaterial === activeTool.roofMaterial &&
          (cell.roofColor ?? '#475569').toLowerCase() === activeTool.roofColor.toLowerCase() &&
          cell.roofRot === targetRoofRot &&
          !cell.roofRemoved
        ) {
          ctx.budget += cost;
          return;
        }
        cell.roofStyle = activeTool.roofStyle;
        cell.roofMaterial = activeTool.roofMaterial;
        cell.roofColor = activeTool.roofColor;
        cell.roofRot = targetRoofRot;
        cell.roofRemoved = undefined;
        sc.rebuildTileAndNeighbors(ctx.grid, floor, x, z, true);
        lastBuildTargetRef.current = 'roofs';
        setHudTick((t) => t + 1);
        return;
      }
      const isFloorTool =
        activeTool.id === 'floor' ||
        activeTool.id === 'concrete' ||
        activeTool.id === 'floor_tile' ||
        activeTool.id === 'floor_wood' ||
        activeTool.id === 'floor_yard';

      if (isFloorTool) {
        const chosenFloor: FloorTileType =
          activeTool.id === 'floor'
            ? activeTool.floorMaterial
            : (activeTool.id as FloorTileType);
        const fMeta = FLOOR_MATERIALS.find((f) => f.id === chosenFloor);
        const fCost = fMeta?.cost ?? cost;
        if (ctx.budget + cost < fCost) {
          ctx.budget += cost;
          pushNotification(ctx, 'Insufficient funds!', 'warning');
          setHudTick((t) => t + 1);
          return;
        }
        ctx.budget = ctx.budget + cost - fCost;
        cell.floorTile = chosenFloor;
        cell.autoFloor = false;
        cell.floorColor = isBareGroundTile(chosenFloor)
          ? undefined
          : activeTool.floorColor || undefined;
        if (cell.tile === 'concrete' || cell.tile === 'floor_tile' || cell.tile === 'floor_wood' || cell.tile === 'floor_yard' || cell.tile === 'grass' || cell.tile === 'dirt' || cell.tile === 'stone' || cell.tile === 'sand' || cell.tile === 'gravel' || cell.tile === 'empty') {
          cell.tile = chosenFloor as TileType;
        }
      } else if (
        activeTool.id === 'door_jail' ||
        activeTool.id === 'door_wooden' ||
        activeTool.id === 'door_fence'
      ) {
        let inherited: CellData | null = isWallTile(cell.tile) ? cell : null;
        if (!inherited) {
          for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const nx = x + dx;
            const nz = z + dz;
            if (nx >= 0 && nx < GRID_W && nz >= 0 && nz < GRID_H) {
              const nb = ctx.grid[floor][nz][nx];
              if (isWallTile(nb.tile)) {
                inherited = nb;
                break;
              }
            }
          }
        }
        cell.tile = activeTool.id as TileType;
        cell.zone = 'none';
        cell.wallMaterial = inherited?.wallMaterial ?? activeTool.wallMaterial;
        cell.wallColor = inherited?.wallColor ?? activeTool.wallColor;
        cell.wallThickness = inherited?.wallThickness ?? activeTool.wallThickness;
        cell.wallOffset = inherited?.wallOffset ?? activeTool.wallOffset;
        cell.doorMaterial = activeTool.doorMaterial;
        cell.doorColor = activeTool.doorColor;
        cell.doorWidth = activeTool.doorWidth;
        cell.doorHeight = activeTool.doorHeight;
        cell.doorAction = activeTool.doorAction;
        cell.doorOpen = activeTool.doorOpen;
        cell.doorPanelMaterial = activeTool.doorPanelMaterial;
      } else if (activeTool.id === 'stairs_up' || activeTool.id === 'elevator') {
        cell.tile = activeTool.id === 'elevator' ? 'elevator' : 'stairs_up';
        cell.stairStyle = activeTool.stairStyle;
        cell.stairMaterial = activeTool.stairMaterial;
        cell.stairColor = activeTool.stairColor;
        if (activeTool.id === 'stairs_up') {
          cell.stairWidth = activeTool.stairWidth;
          cell.stairLength = activeTool.stairLength;
          cell.stairHeight = activeTool.stairHeight;
        }
      } else {
        cell.tile = activeTool.id as TileType;
      }
      cell.rot = activeTool.rot;

      // Auto-create upper landing when placing stairs_up
      if (activeTool.id === 'stairs_up' && floor + 1 < NUM_FLOORS) {
        const above = ctx.grid[floor + 1][z][x];
        above.tile = 'stairs_down';
        above.stairStyle = activeTool.stairStyle;
        above.stairMaterial = activeTool.stairMaterial;
        above.stairColor = activeTool.stairColor;
        sc.rebuildTile(above);
      }
      // Auto-connect elevator shaft on upper floor if unlocked & empty/bare
      if (
        activeTool.id === 'elevator' &&
        floor + 1 < unlockedFloorsRef.current &&
        floor + 1 < NUM_FLOORS
      ) {
        const above = ctx.grid[floor + 1][z][x];
        if (above.tile === 'empty' || above.tile === 'concrete' || above.autoFloor) {
          if (above.floorTile === 'empty') above.floorTile = 'concrete';
          above.tile = 'elevator';
          above.rot = activeTool.rot;
          above.stairMaterial = activeTool.stairMaterial;
          above.stairColor = activeTool.stairColor;
          sc.rebuildTile(above);
        }
      }

      sc.rebuildTileAndNeighbors(ctx.grid, floor, x, z);
      const inferred = inferDemolishTargetFromTool(activeTool);
      if (inferred) lastBuildTargetRef.current = inferred;
      manualRotRef.current = false;
      setHudTick((t) => t + 1);
      return;
    }

    if (activeTool.category === 'zones') {
      if (cell.tile === 'empty') {
        pushNotification(ctx, 'Build a floor slab on this upper level first!', 'warning');
        return;
      }
      if (activeTool.id !== 'set_access' && activeTool.id !== 'none' && isRoomBarrier(cell)) {
        pushNotification(ctx, 'Cannot paint room zones on walls or doors — walls separate rooms.', 'warning');
        return;
      }
      if (activeTool.id === 'set_access') {
        cell.securityZone =
          activeTool.zoneSecurity === 'shared' ? undefined : activeTool.zoneSecurity;
      } else if (activeTool.id === 'none') {
        cell.zone = 'none';
        cell.securityZone = undefined;
      } else {
        cell.zone = activeTool.id as ZoneType;
        cell.securityZone =
          activeTool.zoneSecurity !== 'shared'
            ? activeTool.zoneSecurity
            : activeTool.id === 'solitary'
            ? 'solitary'
            : undefined;
      }
      sc.rebuildTileAndNeighbors(ctx.grid, floor, x, z, false);
      if (utilityViewRef.current === 'security') {
        sc.refreshUtilityOverlay(ctx.grid);
      }
      const inferred = inferDemolishTargetFromTool(activeTool);
      if (inferred) lastBuildTargetRef.current = inferred;
      manualRotRef.current = false;
      setHudTick((t) => t + 1);
      return;
    }

    if (activeTool.category === 'furniture') {
      if (cell.floorTile === 'empty' && cell.tile === 'empty') {
        pushNotification(ctx, 'Cannot place furniture on empty air!', 'warning');
        return;
      }
      const meta = FURNITURE_TOOLS.find((t) => t.id === activeTool.id);
      const cost =
        activeTool.id === 'bed' && activeTool.bedStyle === 'bunk'
          ? 240
          : activeTool.id === 'sink' && activeTool.sinkMount === 'toilet_combo'
          ? 185
          : meta?.cost ?? 0;
      if (ctx.budget < cost) {
        pushNotification(ctx, 'Insufficient funds!', 'warning');
        return;
      }
      ctx.budget -= cost;
      pushUndo([cell]);

      const newItem: PlacedFurniture = {
        type: activeTool.id as FurnitureType,
        rot: activeTool.rot,
        flip: activeTool.flip,
        flipZ: activeTool.flipZ,
        offsetY: activeTool.offsetY,
        offsetX: activeTool.furnitureOffsetX,
        offsetZ: activeTool.furnitureOffset,
      };
      if (activeTool.id === 'bed') {
        newItem.style = activeTool.bedStyle;
        newItem.material = activeTool.bedMaterial;
        newItem.color = activeTool.bedColor;
        newItem.base = activeTool.bedBase;
        newItem.mount = activeTool.bedMount;
      } else if (activeTool.id === 'light') {
        newItem.color = activeTool.seatingColor || '#fef08a';
        newItem.lightIntensity = activeTool.lightIntensity;
        newItem.lightStyle = activeTool.lightStyle;
        newItem.lightMode = activeTool.lightMode;
      } else {
        newItem.material = activeTool.seatingMaterial;
        newItem.color = activeTool.seatingColor || undefined;
        if (activeTool.id === 'cabinet') {
          newItem.cabinetLockers = activeTool.cabinetLockers;
          newItem.cabinetScale = activeTool.cabinetScale;
        } else if (activeTool.id === 'sink') {
          newItem.sinkMount = activeTool.sinkMount;
        }
      }

      const list = cell.furnitureList ? [...cell.furnitureList] : [];
      if (list.length === 0 && cell.furniture !== 'none') {
        list.push({
          type: cell.furniture,
          rot: cell.rot,
          flip: cell.flip,
          flipZ: cell.flipZ,
          offsetY: cell.offsetY,
          offsetX: cell.furnitureOffsetX,
          offsetZ: cell.furnitureOffset,
          style: cell.furnitureStyle,
          material: cell.furnitureMaterial,
          color: cell.furnitureColor,
          base: cell.furnitureBase,
          mount: cell.furnitureMount,
          sinkMount: cell.furnitureSinkMount,
          cabinetLockers: cell.cabinetLockers,
          cabinetScale: cell.cabinetScale,
          lightIntensity: cell.lightIntensity,
          lightStyle: cell.lightStyle,
          lightMode: cell.lightMode,
        });
      }
      list.push(newItem);
      cell.furnitureList = list;
      cell.furniture = newItem.type;
      cell.rot = newItem.rot;
      cell.flip = newItem.flip;
      cell.flipZ = newItem.flipZ;
      cell.offsetY = newItem.offsetY;
      cell.furnitureOffset = newItem.offsetZ;
      cell.furnitureOffsetX = newItem.offsetX;
      cell.furnitureStyle = newItem.style;
      cell.furnitureMaterial = newItem.material;
      cell.furnitureColor = newItem.color;
      cell.furnitureBase = newItem.base;
      cell.furnitureMount = newItem.mount;
      cell.furnitureSinkMount = newItem.sinkMount;
      cell.cabinetLockers = newItem.cabinetLockers;
      cell.cabinetScale = newItem.cabinetScale;
      if (newItem.type === 'light') {
        cell.lightIntensity = newItem.lightIntensity;
        cell.lightStyle = newItem.lightStyle;
        cell.lightMode = newItem.lightMode;
      }

      if (requiresBareGround(newItem.type) && (floor !== 0 || !isBareGroundTile(cell.floorTile))) {
        pushNotification(
          ctx,
          `${meta?.label ?? newItem.type} placed on paved floor — only functions on bare ground (Stone, Grass, or Dirt on Floor 1).`,
          'warning'
        );
      }

      sc.rebuildTile(cell);
      lastBuildTargetRef.current = 'furniture';
      setHudTick((t) => t + 1);
      return;
    }

    if (activeTool.category === 'staff') {
      if (cell.tile === 'empty' || cell.tile === 'wall_brick' || cell.tile === 'wall_bars') {
        pushNotification(ctx, 'Click a walkable floor tile to hire staff.', 'warning');
        return;
      }
      const meta = STAFF_TOOLS.find((t) => t.id === activeTool.id);
      const cost = meta?.cost ?? 0;
      if (ctx.budget < cost) {
        pushNotification(ctx, 'Insufficient funds to hire staff!', 'warning');
        return;
      }
      ctx.budget -= cost;
      const role = activeTool.id as StaffRole;
      const idx = ++ctx.nextIdCounter;
      const prefix =
        role === 'guard'
          ? 'Officer'
          : role === 'cook'
          ? 'Chef'
          : role === 'doctor'
          ? 'Dr.'
          : 'Janitor';
      ctx.staff.push({
        id: `staff-${idx}`,
        name: `${prefix} #${idx}`,
        role,
        floor,
        x,
        z,
        facing: 0,
        path: [],
        state: 'patrolling',
        thought: 'Reporting for duty',
        actionTimer: 0,
      });
      pushNotification(ctx, `Hired ${prefix} #${idx}`, 'good');
      setHudTick((t) => t + 1);
      return;
    }

    if (activeTool.category === 'utilities') {
      const meta = UTILITY_TOOLS.find((u) => u.id === activeTool.id);
      const cost = meta?.cost ?? 0;
      if (ctx.budget < cost) {
        pushNotification(ctx, 'Insufficient funds!', 'warning');
        setHudTick((t) => t + 1);
        return;
      }
      if (
        activeTool.id === 'power_generator' ||
        activeTool.id === 'water_pump' ||
        activeTool.id === 'door_controller' ||
        activeTool.id === 'light_controller'
      ) {
        if (cell.tile === 'empty' || isWallTile(cell.tile) || isDoorTile(cell.tile)) {
          pushNotification(ctx, 'Place utilities on a clear floor tile.', 'warning');
          return;
        }
        ctx.budget -= cost;
        pushUndo([cell]);
        cell.furniture = activeTool.id as FurnitureType;
        cell.furnitureList = undefined;
        cell.rot = activeTool.rot;
        cell.furnitureMaterial = activeTool.seatingMaterial;
        cell.furnitureColor = activeTool.seatingColor || undefined;
        if (activeTool.id === 'power_generator') cell.powerCable = true;
        if (activeTool.id === 'water_pump') cell.waterPipe = true;
        if (activeTool.id === 'door_controller') cell.controllerOn = false;
        if (activeTool.id === 'light_controller') cell.controllerOn = true;
        sc.rebuildTile(cell);
        sc.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
        lastBuildTargetRef.current = 'furniture';
      } else if (activeTool.id === 'remote_wire') {
        if (
          cell.furniture === 'door_controller' ||
          cell.furniture === 'light_controller' ||
          cell.furnitureList?.some(
            (i) => i.type === 'door_controller' || i.type === 'light_controller'
          )
        ) {
          wireSourceRef.current = { floor, x, z };
          sc.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
          const isDoorCtrl =
            cell.furniture === 'door_controller' ||
            cell.furnitureList?.some((i) => i.type === 'door_controller');
          pushNotification(
            ctx,
            `Selected ${isDoorCtrl ? 'Door' : 'Light'} Controller at F${floor + 1} [${x},${z}] — click ${isDoorCtrl ? 'Doors' : 'Lights'} to wire/unwire.`,
            'info'
          );
          setHudTick((t) => t + 1);
          return;
        }

        const src = wireSourceRef.current;
        if (!src) {
          pushNotification(ctx, 'Click a Door Controller or Light Controller first!', 'warning');
          return;
        }
        const srcCell = ctx.grid[src.floor]?.[src.z]?.[src.x];
        if (!srcCell) {
          wireSourceRef.current = null;
          sc.refreshWireOverlay(ctx.wireLinks, null);
          return;
        }
        const srcIsDoor =
          srcCell.furniture === 'door_controller' ||
          srcCell.furnitureList?.some((i) => i.type === 'door_controller');
        const srcIsLight =
          srcCell.furniture === 'light_controller' ||
          srcCell.furnitureList?.some((i) => i.type === 'light_controller');

        const tgtIsDoor = isDoorTile(cell.tile);
        const tgtIsLight =
          cell.furniture === 'light' ||
          cell.furnitureList?.some((i) => i.type === 'light');

        if ((srcIsDoor && tgtIsDoor) || (srcIsLight && tgtIsLight)) {
          const kind: RemoteWireLink['kind'] = srcIsDoor ? 'door' : 'light';
          const existingIdx = ctx.wireLinks.findIndex(
            (w) =>
              w.kind === kind &&
              w.controller.floor === src.floor &&
              w.controller.x === src.x &&
              w.controller.z === src.z &&
              w.target.floor === floor &&
              w.target.x === x &&
              w.target.z === z
          );
          if (existingIdx >= 0) {
            ctx.wireLinks.splice(existingIdx, 1);
            pushNotification(ctx, `Removed ${kind} control wire.`, 'info');
          } else {
            ctx.budget -= cost;
            ctx.wireLinks.push({
              id: `wire-${++ctx.nextIdCounter}`,
              controller: { ...src },
              target: { floor, x, z },
              kind,
            });
            pushNotification(ctx, `Linked ${kind} to controller ($${cost}).`, 'good');
          }
          sc.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
          sc.syncUtilityVisuals(ctx.grid, computeUtilityNetworks(ctx.grid));
          setHudTick((t) => t + 1);
          return;
        } else {
          pushNotification(
            ctx,
            srcIsDoor
              ? 'Door Controller can only wire to Doors (Jail, Room, or Fence Gate).'
              : 'Light Controller can only wire to Light fixtures.',
            'warning'
          );
          return;
        }
      } else if (activeTool.id === 'power_cable') {
        if (cell.powerCable) return;
        ctx.budget -= cost;
        pushUndo([cell]);
        cell.powerCable = true;
      } else if (activeTool.id === 'water_pipe') {
        if (cell.waterPipe) return;
        ctx.budget -= cost;
        pushUndo([cell]);
        cell.waterPipe = true;
      } else if (activeTool.id === 'utility_remove') {
        const hadWire = ctx.wireLinks.some(
          (w) =>
            (w.controller.floor === floor && w.controller.x === x && w.controller.z === z) ||
            (w.target.floor === floor && w.target.x === x && w.target.z === z)
        );
        const hasCtrl =
          cell.furniture === 'power_generator' ||
          cell.furniture === 'water_pump' ||
          cell.furniture === 'door_controller' ||
          cell.furniture === 'light_controller';
        if (!cell.powerCable && !cell.waterPipe && !hasCtrl && !hadWire) return;
        ctx.budget -= cost;
        pushUndo([cell]);
        cell.powerCable = undefined;
        cell.waterPipe = undefined;
        if (hasCtrl) {
          cell.furniture = 'none';
          cell.furnitureList = undefined;
          cell.controllerOn = undefined;
          sc.rebuildTile(cell);
        }
        if (hadWire) {
          ctx.wireLinks = ctx.wireLinks.filter(
            (w) =>
              !(w.controller.floor === floor && w.controller.x === x && w.controller.z === z) &&
              !(w.target.floor === floor && w.target.x === x && w.target.z === z)
          );
          sc.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
        }
      }
      sc.refreshUtilityOverlay(ctx.grid, computeUtilityNetworks(ctx.grid));
      setHudTick((t) => t + 1);
    }
  }, [pasteClipboardAt, pushUndo]);

  const handleTileRangeBuild = useCallback(
    (floor: number, coords: Array<{ x: number; z: number }>) => {
      const ctx = simRef.current;
      const sc = sceneRef.current;
      if (!ctx || !sc) return;

      const activeTool = toolRef.current;
      if (
        activeTool.category !== 'structure' &&
        activeTool.category !== 'zones' &&
        activeTool.category !== 'utilities'
      ) {
        return;
      }

      const demolishTarget = activeTool.demolishTarget ?? 'all';
      pushUndo(
        coords.map(({ x, z }) => ctx.grid[floor][z][x]),
        activeTool.id === 'demolish' && (demolishTarget === 'all' || demolishTarget === 'floors')
      );
      let placed = 0;
      let outOfFunds = false;
      const changedCoords: Array<{ x: number; z: number }> = [];
      let linesModified = false;
      let wiresModified = false;
      const dragRoofMask =
        activeTool.id === 'demolish' &&
        (demolishTarget === 'roofs' || demolishTarget === 'all') &&
        ctx.grid[floor]
          ? computeEnclosedIndoorMask(ctx.grid[floor])
          : null;

      for (const { x, z } of coords) {
        const cell = ctx.grid[floor][z][x];

        if (activeTool.category === 'utilities') {
          const meta = UTILITY_TOOLS.find((u) => u.id === activeTool.id);
          const uCost = meta?.cost ?? 0;
          if (ctx.budget < uCost) {
            outOfFunds = true;
            break;
          }
          if (activeTool.id === 'power_cable') {
            if (cell.powerCable) continue;
            ctx.budget -= uCost;
            cell.powerCable = true;
            placed++;
          } else if (activeTool.id === 'water_pipe') {
            if (cell.waterPipe) continue;
            ctx.budget -= uCost;
            cell.waterPipe = true;
            placed++;
          } else if (activeTool.id === 'utility_remove') {
            const hasCtrl =
              cell.furniture === 'power_generator' ||
              cell.furniture === 'water_pump' ||
              cell.furniture === 'door_controller' ||
              cell.furniture === 'light_controller';
            const hadWire = ctx.wireLinks.some(
              (w) =>
                (w.controller.floor === floor && w.controller.x === x && w.controller.z === z) ||
                (w.target.floor === floor && w.target.x === x && w.target.z === z)
            );
            if (!cell.powerCable && !cell.waterPipe && !hasCtrl && !hadWire) continue;
            ctx.budget -= uCost;
            cell.powerCable = undefined;
            cell.waterPipe = undefined;
            if (hasCtrl) {
              cell.furniture = 'none';
              cell.furnitureList = undefined;
              cell.controllerOn = undefined;
              changedCoords.push({ x, z });
            }
            if (hadWire) {
              ctx.wireLinks = ctx.wireLinks.filter(
                (w) =>
                  !(w.controller.floor === floor && w.controller.x === x && w.controller.z === z) &&
                  !(w.target.floor === floor && w.target.x === x && w.target.z === z)
              );
              wiresModified = true;
            }
            placed++;
          }
          continue;
        }

        if (activeTool.category === 'zones') {
          if (cell.tile === 'empty') continue;
          if (activeTool.id !== 'set_access' && activeTool.id !== 'none' && isRoomBarrier(cell)) {
            continue;
          }
          if (activeTool.id === 'set_access') {
            cell.securityZone =
              activeTool.zoneSecurity === 'shared' ? undefined : activeTool.zoneSecurity;
          } else if (activeTool.id === 'none') {
            cell.zone = 'none';
            cell.securityZone = undefined;
          } else {
            cell.zone = activeTool.id as ZoneType;
            cell.securityZone =
              activeTool.zoneSecurity !== 'shared'
                ? activeTool.zoneSecurity
                : activeTool.id === 'solitary'
                ? 'solitary'
                : undefined;
          }
          changedCoords.push({ x, z });
          placed++;
          continue;
        }

        if (activeTool.id === 'demolish') {
          const hasFurn =
            cell.furniture !== 'none' || Boolean(cell.furnitureList && cell.furnitureList.length > 0);
          const hasStruct = cell.tile !== cell.floorTile;
          const resetFloor: FloorTileType = floor === 0 ? 'concrete' : 'empty';
          const hadLines =
            (demolishTarget === 'all' || demolishTarget === 'floors') &&
            ctx.floorLines.some(
              (l) =>
                l.floor === floor && distPointToSegment(x, z, l.x1, l.z1, l.x2, l.z2) < 0.72
            );
          const hasFloorOrLine =
            cell.floorTile !== resetFloor || Boolean(cell.floorColor) || hadLines;
          const hasZone = cell.zone !== 'none' || Boolean(cell.securityZone);
          const hasAutoRoof = Boolean(
            dragRoofMask &&
              dragRoofMask[z * ctx.grid[floor][0].length + x] === 1 &&
              !cell.roofRemoved
          );
          const hasRoof = Boolean(cell.roofStyle) || hasAutoRoof;
          const hadWires =
            demolishTarget === 'all' &&
            ctx.wireLinks.some(
              (w) =>
                (w.controller.floor === floor && w.controller.x === x && w.controller.z === z) ||
                (w.target.floor === floor && w.target.x === x && w.target.z === z)
            );

          if (demolishTarget === 'furniture' && !hasFurn) continue;
          if (demolishTarget === 'walls' && !hasStruct) continue;
          if (demolishTarget === 'floors' && !hasFloorOrLine) continue;
          if (demolishTarget === 'roofs' && !hasRoof) continue;
          if (demolishTarget === 'zones' && !hasZone) continue;
          if (
            demolishTarget === 'all' &&
            !hasFurn &&
            !hasStruct &&
            !hasFloorOrLine &&
            !hasRoof &&
            !hasZone &&
            !hadWires
          ) {
            continue;
          }

          if (demolishTarget !== 'zones') {
            if (ctx.budget < 5) {
              outOfFunds = true;
              break;
            }
            ctx.budget -= 5;
          }

          if (demolishTarget === 'furniture') {
            clearCellFurniture(cell);
            const prevWires = ctx.wireLinks.length;
            ctx.wireLinks = ctx.wireLinks.filter(
              (w) =>
                !(w.controller.floor === floor && w.controller.x === x && w.controller.z === z) &&
                !(
                  w.kind === 'light' &&
                  w.target.floor === floor &&
                  w.target.x === x &&
                  w.target.z === z
                )
            );
            if (ctx.wireLinks.length !== prevWires) wiresModified = true;
          } else if (demolishTarget === 'walls') {
            clearCellStructure(cell);
            const prevWires = ctx.wireLinks.length;
            ctx.wireLinks = ctx.wireLinks.filter(
              (w) =>
                !(
                  w.kind === 'door' &&
                  w.target.floor === floor &&
                  w.target.x === x &&
                  w.target.z === z
                )
            );
            if (ctx.wireLinks.length !== prevWires) wiresModified = true;
          } else if (demolishTarget === 'floors') {
            clearCellFloor(cell, floor);
            if (hadLines) {
              ctx.floorLines = ctx.floorLines.filter(
                (l) =>
                  l.floor !== floor ||
                  distPointToSegment(x, z, l.x1, l.z1, l.x2, l.z2) >= 0.72
              );
              linesModified = true;
            }
          } else if (demolishTarget === 'roofs') {
            cell.roofStyle = undefined;
            cell.roofMaterial = undefined;
            cell.roofColor = undefined;
            cell.roofRot = undefined;
            if (hasAutoRoof) cell.roofRemoved = true;
          } else if (demolishTarget === 'zones') {
            cell.zone = 'none';
            cell.securityZone = undefined;
          } else {
            const prevWires = ctx.wireLinks.length;
            ctx.wireLinks = ctx.wireLinks.filter(
              (w) =>
                !(w.controller.floor === floor && w.controller.x === x && w.controller.z === z) &&
                !(w.target.floor === floor && w.target.x === x && w.target.z === z)
            );
            if (ctx.wireLinks.length !== prevWires) wiresModified = true;
            if (hadLines) {
              ctx.floorLines = ctx.floorLines.filter(
                (l) =>
                  l.floor !== floor ||
                  distPointToSegment(x, z, l.x1, l.z1, l.x2, l.z2) >= 0.72
              );
              linesModified = true;
            }
            clearCellFurniture(cell);
            clearCellStructure(cell);
            clearCellFloor(cell, floor);
            if (hasAutoRoof) cell.roofRemoved = true;
            cell.zone = 'none';
            cell.securityZone = undefined;
          }
          changedCoords.push({ x, z });
          placed++;
          continue;
        }

        if (activeTool.id === 'roof') {
          const targetRoofRot =
            activeTool.roofStyle === 'gable'
              ? ((Math.round(activeTool.roofRot) % 2) + 2) % 2
              : activeTool.roofStyle === 'sawtooth'
              ? ((Math.round(activeTool.roofRot) % 4) + 4) % 4
              : 0;
          if (
            cell.roofStyle !== activeTool.roofStyle ||
            cell.roofMaterial !== activeTool.roofMaterial ||
            (cell.roofColor ?? '#475569').toLowerCase() !== activeTool.roofColor.toLowerCase() ||
            cell.roofRot !== targetRoofRot ||
            cell.roofRemoved
          ) {
            cell.roofStyle = activeTool.roofStyle;
            cell.roofMaterial = activeTool.roofMaterial;
            cell.roofColor = activeTool.roofColor;
            cell.roofRot = targetRoofRot;
            cell.roofRemoved = undefined;
            changedCoords.push({ x, z });
            placed++;
          }
          continue;
        }

        if (
          activeTool.id === 'wall' ||
          activeTool.id === 'wall_inner' ||
          activeTool.id === 'wall_outer' ||
          activeTool.id === 'window'
        ) {
          const isWindow = activeTool.id === 'window';
          const isOuter = activeTool.id === 'wall_outer';
          if (isOuter && floor !== 0) {
            pushNotification(
              ctx,
              'Outer walls & fences can only be placed on the ground floor (Floor 1).',
              'warning'
            );
            break;
          }
          const wMeta = WALL_MATERIALS.find((m) => m.id === activeTool.wallMaterial);
          const upgradeCost = isOuter
            ? (activeTool.barbedWire ? 25 : 0) + (activeTool.electrified ? 40 : 0)
            : 0;
          const wCost = (isWindow ? 65 : wMeta?.cost ?? 50) + upgradeCost;
          if (ctx.budget < wCost) {
            outOfFunds = true;
            break;
          }
          ctx.budget -= wCost;
          if (isWindow) {
            let inherited: CellData | null = isWallTile(cell.tile) ? cell : null;
            if (!inherited) {
              for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
                const nx = x + dx;
                const nz = z + dz;
                if (nx >= 0 && nx < GRID_W && nz >= 0 && nz < GRID_H) {
                  const nb = ctx.grid[floor][nz][nx];
                  if (isWallTile(nb.tile)) {
                    inherited = nb;
                    break;
                  }
                }
              }
            }
            cell.tile = 'window';
            cell.zone = 'none';
            cell.wallKind = 'inner';
            cell.wallMaterial = inherited?.wallMaterial ?? activeTool.wallMaterial;
            cell.wallColor = inherited?.wallColor ?? activeTool.wallColor;
            cell.wallThickness = inherited?.wallThickness ?? activeTool.wallThickness;
            cell.wallOffset = inherited?.wallOffset ?? activeTool.wallOffset;
            cell.wallHeight = undefined;
            cell.barbedWire = undefined;
            cell.electrified = undefined;
            cell.windowWidth = activeTool.windowWidth;
            cell.windowHeight = activeTool.windowHeight;
            cell.windowSill = activeTool.windowSill;
            cell.windowMaterial = activeTool.windowMaterial;
          } else {
            cell.tile =
              activeTool.wallMaterial === 'iron_bars' || activeTool.wallMaterial === 'fence'
                ? 'wall_bars'
                : 'wall_brick';
            cell.zone = 'none';
            cell.wallKind = isOuter ? 'outer' : 'inner';
            cell.wallMaterial = activeTool.wallMaterial;
            cell.wallColor = activeTool.wallColor;
            cell.wallThickness = activeTool.wallThickness;
            cell.wallHeight = isOuter ? activeTool.wallHeight : undefined;
            cell.barbedWire = isOuter ? activeTool.barbedWire : undefined;
            cell.electrified = isOuter ? activeTool.electrified : undefined;
            cell.wallAutoConnect = activeTool.wallAutoConnect;
            cell.wallRemovedArms = undefined;
            cell.wallOffset = activeTool.wallOffset;
            cell.windowWidth = undefined;
            cell.windowHeight = undefined;
            cell.windowSill = undefined;
            cell.windowMaterial = undefined;
          }
          cell.rot = activeTool.rot;
          changedCoords.push({ x, z });
          placed++;
          continue;
        }

        const meta = STRUCTURE_TOOLS.find((t) => t.id === activeTool.id);
        const cost = meta?.cost ?? 0;
        if (ctx.budget < cost) {
          outOfFunds = true;
          break;
        }
        ctx.budget -= cost;
        const isFloorTool =
          activeTool.id === 'floor' ||
          activeTool.id === 'concrete' ||
          activeTool.id === 'floor_tile' ||
          activeTool.id === 'floor_wood' ||
          activeTool.id === 'floor_yard';
        if (isFloorTool) {
          const chosenFloor: FloorTileType =
            activeTool.id === 'floor'
              ? activeTool.floorMaterial
              : (activeTool.id as FloorTileType);
          cell.floorTile = chosenFloor;
          cell.autoFloor = false;
          cell.floorColor = isBareGroundTile(chosenFloor)
            ? undefined
            : activeTool.floorColor || undefined;
          if (cell.tile === 'concrete' || cell.tile === 'floor_tile' || cell.tile === 'floor_wood' || cell.tile === 'floor_yard' || cell.tile === 'grass' || cell.tile === 'dirt' || cell.tile === 'stone' || cell.tile === 'sand' || cell.tile === 'gravel' || cell.tile === 'empty') {
            cell.tile = chosenFloor as TileType;
          }
        } else if (
        activeTool.id === 'door_jail' ||
        activeTool.id === 'door_wooden' ||
        activeTool.id === 'door_fence'
      ) {
          let inherited: CellData | null = isWallTile(cell.tile) ? cell : null;
          if (!inherited) {
            for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
              const nx = x + dx;
              const nz = z + dz;
              if (nx >= 0 && nx < GRID_W && nz >= 0 && nz < GRID_H) {
                const nb = ctx.grid[floor][nz][nx];
                if (isWallTile(nb.tile)) {
                  inherited = nb;
                  break;
                }
              }
            }
          }
          cell.tile = activeTool.id as TileType;
          cell.zone = 'none';
          cell.wallMaterial = inherited?.wallMaterial ?? activeTool.wallMaterial;
          cell.wallColor = inherited?.wallColor ?? activeTool.wallColor;
          cell.wallThickness = inherited?.wallThickness ?? activeTool.wallThickness;
          cell.wallOffset = inherited?.wallOffset ?? activeTool.wallOffset;
          cell.doorMaterial = activeTool.doorMaterial;
          cell.doorColor = activeTool.doorColor;
          cell.doorWidth = activeTool.doorWidth;
          cell.doorHeight = activeTool.doorHeight;
          cell.doorAction = activeTool.doorAction;
          cell.doorOpen = activeTool.doorOpen;
          cell.doorPanelMaterial = activeTool.doorPanelMaterial;
        } else if (activeTool.id === 'stairs_up' || activeTool.id === 'elevator') {
          cell.tile = activeTool.id === 'elevator' ? 'elevator' : 'stairs_up';
          cell.stairStyle = activeTool.stairStyle;
          cell.stairMaterial = activeTool.stairMaterial;
          cell.stairColor = activeTool.stairColor;
          if (activeTool.id === 'stairs_up') {
            cell.stairWidth = activeTool.stairWidth;
            cell.stairLength = activeTool.stairLength;
            cell.stairHeight = activeTool.stairHeight;
          }
        } else {
          cell.tile = activeTool.id as TileType;
        }
        cell.rot = activeTool.rot;
        if (activeTool.id === 'stairs_up' && floor + 1 < NUM_FLOORS) {
          const above = ctx.grid[floor + 1][z][x];
          above.tile = 'stairs_down';
          above.stairStyle = activeTool.stairStyle;
          above.stairMaterial = activeTool.stairMaterial;
          above.stairColor = activeTool.stairColor;
          sc.rebuildTile(above);
        }
        changedCoords.push({ x, z });
        placed++;
      }

      if (changedCoords.length > 0) {
        if (
          activeTool.category !== 'zones' &&
          (activeTool.id !== 'demolish' ||
            demolishTarget === 'walls' ||
            demolishTarget === 'all')
        ) {
          const upperChanged = syncAutoFloorsFromFloor(ctx.grid, floor);
          if (upperChanged.length > 0) {
            sc.rebuildTilesDirect(ctx.grid, floor + 1, upperChanged);
          }
        }
        sc.rebuildTilesBatch(
          ctx.grid,
          floor,
          changedCoords,
          activeTool.category !== 'zones'
        );
      }
      if (activeTool.category === 'utilities' || utilityViewRef.current === 'security') {
        sc.refreshUtilityOverlay(ctx.grid, computeUtilityNetworks(ctx.grid));
      } else if (
        changedCoords.length > 0 &&
        (activeTool.id === 'demolish' ||
          (activeTool.id === 'wall_outer' && activeTool.electrified))
      ) {
        sc.syncUtilityVisuals(ctx.grid, computeUtilityNetworks(ctx.grid));
      }
      if (linesModified) {
        sc.refreshFloorLines(ctx.floorLines);
      }
      if (wiresModified) {
        sc.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
      }

      if (outOfFunds) {
        pushNotification(ctx, `Built ${placed} blocks (stopped: insufficient funds).`, 'warning');
      }
      if (placed > 0 && activeTool.id !== 'demolish') {
        const inferred = inferDemolishTargetFromTool(activeTool);
        if (inferred) lastBuildTargetRef.current = inferred;
      }
      manualRotRef.current = false;
      setHudTick((t) => t + 1);
    },
    [pushUndo]
  );

  const handleRightClick = useCallback(
    (floor: number, x: number | null, z: number | null) => {
      const ctx = simRef.current;
      if (!ctx) return;

      if (clipboardRef.current.length > 0) {
        clipboardRef.current = [];
        sceneRef.current?.setClipboardCoords(null);
        pushNotification(ctx, 'Clipboard cleared.', 'info');
        setHudTick((t) => t + 1);
        return;
      }

      if (wireSourceRef.current !== null) {
        wireSourceRef.current = null;
        sceneRef.current?.refreshWireOverlay(ctx.wireLinks, null);
      }

      // Right-click in Zones mode on a zoned tile -> dezone it
      if (toolRef.current.category === 'zones' && x !== null && z !== null) {
        const zCell = ctx.grid[floor][z][x];
        if (toolRef.current.id === 'set_access') {
          if (zCell.securityZone) {
            zCell.securityZone = undefined;
            sceneRef.current?.rebuildTile(zCell);
            if (utilityViewRef.current === 'security') {
              sceneRef.current?.refreshUtilityOverlay(ctx.grid);
            }
            setHudTick((t) => t + 1);
            return;
          }
        } else if (zCell.zone !== 'none' || zCell.securityZone) {
          zCell.zone = 'none';
          zCell.securityZone = undefined;
          sceneRef.current?.rebuildTileAndNeighbors(ctx.grid, floor, x, z, false);
          if (utilityViewRef.current === 'security') {
            sceneRef.current?.refreshUtilityOverlay(ctx.grid);
          }
          setHudTick((t) => t + 1);
          return;
        }
      }

      // If in Build Mode or Edit Mode -> deselect back to Observe Mode
      if (editingTileRef.current !== null || toolRef.current.category !== 'inspect') {
        setEditingTile(null);
        setSelectedSegment(null);
        sceneRef.current?.setSelectedWallSegment(null);
        setEyedropperActive(false);
        setTool((prev) => ({ ...prev, category: 'inspect', id: 'select' }));
        return;
      }

      // Currently deselected (Observe Mode): right-click an existing object to edit it, or dezone
      if (x === null || z === null) return;
      const cell = ctx.grid[floor][z][x];

      if (cell.furniture !== 'none') {
        const isUtilityPlaceable =
          cell.furniture === 'power_generator' ||
          cell.furniture === 'water_pump' ||
          cell.furniture === 'door_controller' ||
          cell.furniture === 'light_controller';
        if (!isUtilityPlaceable) {
          const fMeta = FURNITURE_TOOLS.find((f) => f.id === cell.furniture);
          if (fMeta?.groups?.[0]) {
            setFurnitureGroup(fMeta.groups[0]);
          }
        }
        manualRotRef.current = true;
        setTool((prev) => ({
          ...prev,
          category: isUtilityPlaceable ? 'utilities' : 'furniture',
          id: cell.furniture,
          rot: cell.rot,
          flip: !!cell.flip,
          flipZ: !!cell.flipZ,
          offsetY: cell.offsetY ?? 0,
          furnitureOffset: cell.furnitureOffset ?? 0,
          furnitureOffsetX: cell.furnitureOffsetX ?? 0,
          bedStyle: cell.furnitureStyle ?? prev.bedStyle,
          bedMaterial: cell.furnitureMaterial ?? prev.bedMaterial,
          bedColor: cell.furnitureColor ?? prev.bedColor,
          bedBase: cell.furnitureBase ?? prev.bedBase,
          bedMount: cell.furnitureMount ?? prev.bedMount,
          sinkMount: cell.furnitureSinkMount ?? prev.sinkMount,
          seatingMaterial: cell.furnitureMaterial ?? prev.seatingMaterial,
          seatingColor: cell.furnitureColor ?? '',
          cabinetLockers: cell.cabinetLockers ?? prev.cabinetLockers,
          cabinetScale: cell.cabinetScale ?? prev.cabinetScale,
          lightIntensity: cell.lightIntensity ?? prev.lightIntensity,
          lightStyle: cell.lightStyle ?? prev.lightStyle,
          lightMode: cell.lightMode ?? prev.lightMode,
        }));
        setEditingTile({ floor, x, z, kind: 'furniture' });
        return;
      }

      if (isWallTile(cell.tile) || isDoorTile(cell.tile)) {
        const toolId =
          cell.tile === 'wall_brick' || cell.tile === 'wall_bars'
            ? cell.wallKind === 'outer'
              ? 'wall_outer'
              : 'wall_inner'
            : cell.tile;
        manualRotRef.current = true;
        setTool((prev) => ({
          ...prev,
          category: 'structure',
          id: toolId,
          rot: cell.rot,
          flip: !!cell.flip,
          flipZ: !!cell.flipZ,
          offsetY: cell.offsetY ?? 0,
          wallMaterial: cell.wallMaterial ?? prev.wallMaterial,
          wallColor: cell.wallColor ?? prev.wallColor,
          wallThickness: cell.wallThickness ?? prev.wallThickness,
          wallHeight: cell.wallHeight ?? prev.wallHeight,
          barbedWire: !!cell.barbedWire,
          electrified: !!cell.electrified,
          wallAutoConnect: cell.wallAutoConnect !== false,
          wallRemovedArms: cell.wallRemovedArms ? { ...cell.wallRemovedArms } : {},
          wallOffset: cell.wallOffset ?? 0,
          windowWidth: cell.windowWidth ?? prev.windowWidth,
          windowHeight: cell.windowHeight ?? prev.windowHeight,
          windowSill: cell.windowSill ?? prev.windowSill,
          windowMaterial: cell.windowMaterial ?? prev.windowMaterial,
          doorMaterial: cell.doorMaterial ?? prev.doorMaterial,
          doorColor: cell.doorColor ?? prev.doorColor,
          doorWidth: cell.doorWidth ?? prev.doorWidth,
          doorHeight: cell.doorHeight ?? prev.doorHeight,
          doorAction: cell.doorAction ?? prev.doorAction,
          doorOpen: cell.doorOpen ?? prev.doorOpen,
          doorPanelMaterial: cell.doorPanelMaterial ?? prev.doorPanelMaterial,
        }));
        setEditingTile({ floor, x, z, kind: 'structure' });
        return;
      }

      if (cell.zone !== 'none') {
        cell.zone = 'none';
        sceneRef.current?.rebuildTile(cell);
        setHudTick((t) => t + 1);
      }
    },
    []
  );

  // Mount Three.js scene
  useEffect(() => {
    if (!mountRef.current || !simRef.current) return;

    const sc = new PrisonScene(mountRef.current, {
      onTileClick: handleTileClick,
      onTileRangeBuild: handleTileRangeBuild,
      onFloorLineDraw: handleFloorLineDraw,
      onAreaSelect: (floor, minX, minZ, maxX, maxZ, isDeselect) => {
        if (areaSelectionRef.current.floor !== floor) {
          areaSelectionRef.current = { floor, keys: new Set() };
        }
        for (let z = minZ; z <= maxZ; z++) {
          for (let x = minX; x <= maxX; x++) {
            const k = `${x},${z}`;
            if (isDeselect) areaSelectionRef.current.keys.delete(k);
            else areaSelectionRef.current.keys.add(k);
          }
        }
        sceneRef.current?.setAreaSelection(floor, areaSelectionRef.current.keys);
      },
      onAreaMove: moveSelectedArea,
      onRightClick: handleRightClick,
      onTileHover: (floor, x, z) => {
        if (z === null) {
          setHoverCoord((prev) => (prev === null ? prev : null));
          return;
        }
        setHoverCoord((prev) =>
          prev && prev.floor === floor && prev.x === x && prev.z === z
            ? prev
            : { floor, x, z }
        );
        if (simRef.current) {
          const hoveredCell = simRef.current.grid[floor][z][x];
          if (hoveredCell.zone !== lastHoverZoneRef.current) {
            lastHoverZoneRef.current = hoveredCell.zone;
            manualGroupRef.current = false;
          }
          if (
            toolRef.current.category === 'furniture' &&
            !manualGroupRef.current
          ) {
            const autoGroup = zoneToFurnitureGroup(hoveredCell.zone);
            if (autoGroup) {
              setFurnitureGroup(autoGroup);
            }
          }
          if (!manualRotRef.current && toolRef.current.category === 'structure') {
            const autoRot = findNearestWallRotation(simRef.current.grid, floor, x, z);
            if (autoRot !== toolRef.current.rot) {
              setTool((prev) => ({ ...prev, rot: autoRot }));
            }
          }
        }
      },
      onEntityClick: (type, id) => {
        setSelectedCellCoord(null);
        setSelectedEntity({ type, id });
        setTool((prev) => ({ ...prev, category: 'inspect', id: 'select' }));
      },
      onFloorAutoChange: (f) => {
        setCurrentFloor(f);
      },
      onBackendReady: (backend) => {
        setRendererBackend(backend);
      },
      onFpsUpdate: (v) => {
        setFps((prev) => (prev === v ? prev : v));
      },
    });
    sc.setRules(simRef.current.rules);
    sc.rebuildAll(simRef.current.grid);
    sceneRef.current = sc;

    let lastSim = performance.now();
    let lastHud = performance.now();
    let lastFpFloor = -1;
    let raf = 0;

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastSim) / 1000);
      lastSim = now;

      const ctx = simRef.current!;
      stepSimulation(ctx, dt, speedRef.current);

      if (playModeRef.current !== 'architect' && ctx.playerControl) {
        const input = sc.getFirstPersonInput();
        stepFirstPersonPlayer(ctx, input, dt);
        const pc = ctx.playerControl;
        const ent =
          pc.mode === 'fp_guard'
            ? ctx.staff.find((s) => s.id === pc.entityId)
            : ctx.inmates.find((i) => i.id === pc.entityId);
        if (ent) {
          sc.setFirstPersonPose(
            ent.x * 2,
            ent.floor * FLOOR_HEIGHT + 1.62,
            ent.z * 2
          );
          if (ent.floor !== lastFpFloor) {
            lastFpFloor = ent.floor;
            setCurrentFloor(ent.floor);
            sc.setFloor(ent.floor);
          }
        }
      } else {
        lastFpFloor = -1;
      }

      const { hour } = formatGameTime(ctx.gameMinutes);
      sc.updateLighting(hour, ctx.rules.lightsOutAtNight, ctx.rules.lightSchedule);
      if (ctx.dirtyTiles && ctx.dirtyTiles.length > 0) {
        const queued = ctx.dirtyTiles.splice(0, ctx.dirtyTiles.length);
        for (const dtCoord of queued) {
          const dCell = ctx.grid[dtCoord.floor]?.[dtCoord.z]?.[dtCoord.x];
          if (dCell) sc.rebuildTile(dCell);
        }
        sc.syncUtilityVisuals(ctx.grid, computeUtilityNetworks(ctx.grid));
      }
      if (speedRef.current > 0 || ctx.inmates.length > 0 || ctx.staff.length > 0) {
        sc.syncCharacters(
          ctx.inmates,
          ctx.staff,
          selectedRef.current?.id ?? null,
          now / 1000,
          {
            min: {
              uniform: ctx.rules.securityRules.min.uniform,
              maxHairLength: ctx.rules.securityRules.min.maxHairLength ?? 1.0,
            },
            med: {
              uniform: ctx.rules.securityRules.med.uniform,
              maxHairLength: ctx.rules.securityRules.med.maxHairLength ?? 0.65,
            },
            max: {
              uniform: ctx.rules.securityRules.max.uniform,
              maxHairLength: ctx.rules.securityRules.max.maxHairLength ?? 0.25,
            },
          }
        );
      }

      const hudInterval = playModeRef.current !== 'architect' ? 140 : 250;
      if ((speedRef.current > 0 || playModeRef.current !== 'architect') && now - lastHud > hudInterval) {
        lastHud = now;
        setHudTick((t) => t + 1);
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      sc.dispose();
      sceneRef.current = null;
    };
  }, [handleTileClick, handleTileRangeBuild, handleFloorLineDraw, handleRightClick]);

  // Sync preview tool OR live-update edited object in 3D scene
  useEffect(() => {
    const et = editingTileRef.current;
    const ctx = simRef.current;
    const sc = sceneRef.current;
    if (et && ctx && sc) {
      sc.setPreviewTool(null);
      const cell = ctx.grid[et.floor][et.z][et.x];
      cell.rot = tool.rot;
      cell.flip = tool.flip;
      cell.flipZ = tool.flipZ;
      cell.offsetY = tool.offsetY;

      if (et.kind === 'furniture' && cell.furniture !== 'none') {
        cell.furnitureOffset = tool.furnitureOffset;
        cell.furnitureOffsetX = tool.furnitureOffsetX;
        if (cell.furniture === 'bed') {
          cell.furnitureStyle = tool.bedStyle;
          cell.furnitureMaterial = tool.bedMaterial;
          cell.furnitureColor = tool.bedColor;
          cell.furnitureBase = tool.bedBase;
          cell.furnitureMount = tool.bedMount;
        } else if (cell.furniture === 'light') {
          cell.furnitureColor = tool.seatingColor || '#fef08a';
          cell.lightIntensity = tool.lightIntensity;
          cell.lightStyle = tool.lightStyle;
          cell.lightMode = tool.lightMode;
          const li = cell.furnitureList?.find((i) => i.type === 'light');
          if (li) {
            li.color = cell.furnitureColor;
            li.lightIntensity = tool.lightIntensity;
            li.lightStyle = tool.lightStyle;
            li.lightMode = tool.lightMode;
          }
        } else {
          cell.furnitureMaterial = tool.seatingMaterial;
          cell.furnitureColor = tool.seatingColor || undefined;
          if (cell.furniture === 'sink') {
            cell.furnitureSinkMount = tool.sinkMount;
          } else if (cell.furniture === 'cabinet') {
            cell.cabinetLockers = tool.cabinetLockers;
            cell.cabinetScale = tool.cabinetScale;
          }
          const lastItem = cell.furnitureList?.[cell.furnitureList.length - 1];
          if (lastItem && lastItem.type === cell.furniture) {
            lastItem.material = cell.furnitureMaterial;
            lastItem.color = cell.furnitureColor;
            if (cell.furniture === 'sink') lastItem.sinkMount = tool.sinkMount;
            if (cell.furniture === 'cabinet') {
              lastItem.cabinetLockers = tool.cabinetLockers;
              lastItem.cabinetScale = tool.cabinetScale;
            }
          }
        }
        sc.rebuildTile(cell);
      } else if (et.kind === 'structure') {
        cell.wallMaterial = tool.wallMaterial;
        cell.wallColor = tool.wallColor;
        cell.wallThickness = tool.wallThickness;
        cell.wallOffset = tool.wallOffset;
        if (cell.tile === 'wall_brick' || cell.tile === 'wall_bars') {
          const isOuter = tool.id === 'wall_outer';
          cell.wallKind = isOuter ? 'outer' : 'inner';
          cell.wallHeight = isOuter ? tool.wallHeight : undefined;
          cell.barbedWire = isOuter ? tool.barbedWire : undefined;
          cell.electrified = isOuter ? tool.electrified : undefined;
          cell.wallAutoConnect = tool.wallAutoConnect;
          cell.wallRemovedArms = tool.wallRemovedArms ? { ...tool.wallRemovedArms } : undefined;
          cell.tile =
            tool.wallMaterial === 'iron_bars' || tool.wallMaterial === 'fence'
              ? 'wall_bars'
              : 'wall_brick';
        } else if (cell.tile === 'window') {
          cell.windowWidth = tool.windowWidth;
          cell.windowHeight = tool.windowHeight;
          cell.windowSill = tool.windowSill;
          cell.windowMaterial = tool.windowMaterial;
        } else if (isDoorTile(cell.tile)) {
          cell.doorMaterial = tool.doorMaterial;
          cell.doorColor = tool.doorColor;
          cell.doorWidth = tool.doorWidth;
          cell.doorHeight = tool.doorHeight;
          cell.doorAction = tool.doorAction;
          cell.doorOpen = tool.doorOpen;
          cell.doorPanelMaterial = tool.doorPanelMaterial;
        }
        sc.rebuildTileAndNeighbors(ctx.grid, et.floor, et.x, et.z);
      }
      return;
    }

    sc?.setPreviewTool(tool);
  }, [tool]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (playModeRef.current !== 'architect') {
        const actionMap: Record<string, FirstPersonActionType> = {
          KeyF: 'interact',
          Digit1: 'slot1',
          Digit2: 'slot2',
          Digit3: 'slot3',
          Digit4: 'slot4',
        };
        const mapped = actionMap[e.code];
        if (mapped && simRef.current && sceneRef.current) {
          e.preventDefault();
          const res = performFirstPersonAction(
            simRef.current,
            mapped,
            sceneRef.current.getFirstPersonInput().yaw,
            applyInfraction
          );
          if (res.floorChanged !== undefined) {
            setCurrentFloor(res.floorChanged);
            sceneRef.current.setFloor(res.floorChanged);
          }
          setHudTick((t) => t + 1);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        const ctx = simRef.current;
        const sc = sceneRef.current;
        const snap = undoStackRef.current.pop();
        if (ctx && sc && snap) {
          e.preventDefault();
          ctx.budget = snap.budget;
          for (const prev of snap.tiles) {
            ctx.grid[prev.floor][prev.z][prev.x] = prev;
            sc.rebuildTileAndNeighbors(ctx.grid, prev.floor, prev.x, prev.z);
          }
          if (snap.floorLines) {
            ctx.floorLines = snap.floorLines;
            sc.refreshFloorLines(ctx.floorLines);
          }
          sc.refreshUtilityOverlay(ctx.grid, computeUtilityNetworks(ctx.grid));
          pushNotification(ctx, 'Undid last action (Ctrl+Z)', 'info');
          setHudTick((t) => t + 1);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyC') {
        const sel = areaSelectionRef.current;
        const ctx = simRef.current;
        if (ctx && sel.keys.size > 0) {
          e.preventDefault();
          let minX = Infinity,
            minZ = Infinity;
          const coords: Array<{ x: number; z: number }> = [];
          for (const k of sel.keys) {
            const [xs, zs] = k.split(',');
            const x = Number(xs);
            const z = Number(zs);
            if (x < minX) minX = x;
            if (z < minZ) minZ = z;
            coords.push({ x, z });
          }
          clipboardRef.current = coords.map(({ x, z }) => ({
            dx: x - minX,
            dz: z - minZ,
            data: JSON.parse(JSON.stringify(ctx.grid[sel.floor][z][x])),
          }));
          sceneRef.current?.setClipboardCoords(
            clipboardRef.current.map((c) => ({ dx: c.dx, dz: c.dz }))
          );
          pushNotification(
            ctx,
            `Copied ${coords.length} tiles — Left-click anywhere to paste (Esc/Right-click cancels)`,
            'info'
          );
          setHudTick((t) => t + 1);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyV') {
        const hc = hoverCoordRef.current;
        if (hc && clipboardRef.current.length > 0) {
          e.preventDefault();
          pasteClipboardAt(hc.floor, hc.x, hc.z);
        }
        return;
      }

      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'z' || e.key === 'Z')
      ) {
        e.preventDefault();
        setShowZones((prev) => {
          const next = !prev;
          sceneRef.current?.setShowZones(next);
          return next;
        });
        return;
      }

      if (e.code >= 'F1' && e.code <= 'F6' && e.code.length === 2) {
        const idx = Number(e.code.slice(1)) - 1;
        const maxViewFloor = Math.min(NUM_FLOORS - 1, unlockedFloorsRef.current);
        if (idx >= 0 && idx <= maxViewFloor) {
          e.preventDefault();
          setCurrentFloor(idx);
          sceneRef.current?.setFloor(idx);
        }
        return;
      }

      const isObserve = toolRef.current.category === 'inspect';

      if (e.code === 'PageUp') {
        e.preventDefault();
        if (isObserve) {
          setCurrentFloor((f) => {
            const maxViewFloor = Math.min(NUM_FLOORS - 1, unlockedFloorsRef.current);
            const next = Math.min(maxViewFloor, f + 1);
            sceneRef.current?.setFloor(next);
            return next;
          });
        } else {
          setTool((t) => ({
            ...t,
            offsetY: Math.min(2.0, Math.round((t.offsetY + 0.05) * 100) / 100),
          }));
        }
      } else if (e.code === 'PageDown') {
        e.preventDefault();
        if (isObserve) {
          setCurrentFloor((f) => {
            const next = Math.max(0, f - 1);
            sceneRef.current?.setFloor(next);
            return next;
          });
        } else {
          setTool((t) => ({
            ...t,
            offsetY: Math.max(0, Math.round((t.offsetY - 0.05) * 100) / 100),
          }));
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        setSpeed((s) => (s === 0 ? 1 : 0));
      } else if (e.code === 'KeyR') {
        if (isObserve) {
          sceneRef.current?.adjustCameraHeight(0.8);
        } else {
          manualRotRef.current = true;
          setTool((t) => {
            if (t.id === 'roof' && (t.roofStyle === 'gable' || t.roofStyle === 'sawtooth')) {
              const mod = t.roofStyle === 'gable' ? 2 : 4;
              const step = e.shiftKey ? -1 : 1;
              return { ...t, roofRot: ((Math.round(t.roofRot) + step) % mod + mod) % mod };
            }
            if (t.category === 'furniture') {
              const nextRot = e.altKey
                ? (Math.round(t.rot) + 1) % 4
                : e.shiftKey
                ? ((t.rot - 15 / 90) % 4 + 4) % 4
                : (t.rot + 15 / 90) % 4;
              return { ...t, rot: nextRot };
            }
            return { ...t, rot: (Math.round(t.rot) + 1) % 4 };
          });
        }
      } else if (e.code === 'KeyF') {
        if (isObserve) {
          sceneRef.current?.adjustCameraHeight(-0.8);
        } else {
          setTool((t) => ({ ...t, flip: !t.flip }));
        }
      } else if (e.code === 'KeyV') {
        if (!isObserve) {
          setTool((t) => ({ ...t, flipZ: !t.flipZ }));
        }
      } else if (
        e.code === 'ArrowRight' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown'
      ) {
        const axes = sceneRef.current?.getScreenCardinalAxes() ?? {
          right: [1, 0],
          up: [0, -1],
        };
        const [dx, dz] =
          e.code === 'ArrowRight'
            ? axes.right
            : e.code === 'ArrowLeft'
            ? [-axes.right[0], -axes.right[1]]
            : e.code === 'ArrowUp'
            ? axes.up
            : [-axes.up[0], -axes.up[1]];

        if (isObserve && areaSelectionRef.current.keys.size > 0) {
          e.preventDefault();
          moveSelectedArea(areaSelectionRef.current.floor, dx, dz);
          return;
        }

        if (!isObserve) {
          e.preventDefault();
          const clampOff = (v: number) =>
            Math.max(-0.5, Math.min(0.5, Math.round(v * 100) / 100));

          setTool((t) =>
            t.category === 'furniture'
              ? {
                  ...t,
                  furnitureOffsetX: clampOff(t.furnitureOffsetX + dx * 0.05),
                  furnitureOffset: clampOff(t.furnitureOffset + dz * 0.05),
                }
              : {
                  ...t,
                  wallOffset: clampOff(
                    t.wallOffset + (dx !== 0 ? dx : dz) * 0.05
                  ),
                }
          );
        }
      } else if (e.code === 'KeyG') {
        setShowGhostFloors((prev) => {
          const next = !prev;
          sceneRef.current?.setShowGhostFloors(next);
          return next;
        });
      } else if (e.code === 'Digit1') {
        setCameraMode('topdown');
        sceneRef.current?.setCameraMode('topdown');
      } else if (e.code === 'Digit2') {
        setCameraMode('isometric');
        sceneRef.current?.setCameraMode('isometric');
      } else if (e.code === 'Digit3') {
        setCameraMode('firstperson');
        sceneRef.current?.setCameraMode('firstperson');
      } else if (e.code === 'Digit4') {
        setCameraMode('exterior');
        sceneRef.current?.setCameraMode('exterior');
      } else if (e.code === 'Delete') {
        if (isObserve) return;
        e.preventDefault();
        const seg = selectedSegmentRef.current;
        const ctx = simRef.current;
        const sc = sceneRef.current;
        if (seg && ctx && sc) {
          const segCell = ctx.grid[seg.floor]?.[seg.z]?.[seg.x];
          if (segCell && isWallTile(segCell.tile)) {
            pushUndo([segCell]);
            segCell.wallRemovedArms = { ...(segCell.wallRemovedArms ?? {}), [seg.seg]: true };
            setTool((prev) => ({
              ...prev,
              wallRemovedArms: { ...(segCell.wallRemovedArms ?? {}) },
            }));
            sc.rebuildTileAndNeighbors(ctx.grid, seg.floor, seg.x, seg.z);
            setSelectedSegment(null);
            sc.setSelectedWallSegment(null);
            setHudTick((t) => t + 1);
            return;
          }
        }
        const hc = hoverCoordRef.current;
        if (hc && ctx && sc) {
          const cell = ctx.grid[hc.floor][hc.z][hc.x];
          const defaultFloor = hc.floor === 0 ? 'concrete' : 'empty';
          const hasContent =
            cell.furniture !== 'none' ||
            (cell.furnitureList && cell.furnitureList.length > 0) ||
            cell.zone !== 'none' ||
            cell.tile !== defaultFloor ||
            cell.floorTile !== defaultFloor;
          if (hasContent) {
            if (cell.furniture !== 'none' || (cell.furnitureList && cell.furnitureList.length > 0)) {
              cell.furniture = 'none';
              cell.furnitureList = undefined;
              cell.lightIntensity = undefined;
            } else if (cell.tile !== cell.floorTile) {
              cell.zone = 'none';
              cell.securityZone = undefined;
              cell.tile = cell.floorTile;
              cell.wallMaterial = undefined;
              cell.wallColor = undefined;
              cell.wallKind = undefined;
              cell.wallThickness = undefined;
              cell.wallHeight = undefined;
              cell.barbedWire = undefined;
              cell.electrified = undefined;
              cell.wallAutoConnect = undefined;
              cell.wallRemovedArms = undefined;
              cell.windowWidth = undefined;
              cell.windowHeight = undefined;
              cell.windowSill = undefined;
            } else {
              cell.zone = 'none';
              cell.securityZone = undefined;
              cell.floorTile = defaultFloor;
              cell.tile = defaultFloor;
              cell.autoFloor = undefined;
              cell.floorColor = undefined;
            }
            const upperChanged = syncAutoFloorsFromFloor(ctx.grid, hc.floor);
            for (const uc of upperChanged) {
              sc.rebuildTile(ctx.grid[hc.floor + 1][uc.z][uc.x]);
            }
            sc.rebuildTileAndNeighbors(ctx.grid, hc.floor, hc.x, hc.z);
            setHudTick((t) => t + 1);
            return;
          }
        }
        setTool((t) => ({
          ...t,
          category: 'structure',
          id: 'demolish',
          demolishTarget: t.id === 'demolish' ? t.demolishTarget : lastBuildTargetRef.current,
        }));
      } else if (e.code === 'Escape') {
        if (rulesOpenRef.current) {
          setRulesOpen(false);
        } else if (createOpenRef.current) {
          if (hasLaunchedRef.current) setCreateOpen(false);
        } else if (
          clipboardRef.current.length > 0 ||
          wireSourceRef.current !== null ||
          areaSelectionRef.current.keys.size > 0 ||
          editingTileRef.current !== null ||
          toolRef.current.category !== 'inspect' ||
          selectedRef.current !== null ||
          selectedCellRef.current !== null ||
          followIdRef.current !== null ||
          eyedropperRef.current
        ) {
          clipboardRef.current = [];
          sceneRef.current?.setClipboardCoords(null);
          wireSourceRef.current = null;
          if (simRef.current) {
            sceneRef.current?.refreshWireOverlay(simRef.current.wireLinks, null);
          }
          areaSelectionRef.current.keys.clear();
          sceneRef.current?.setAreaSelection(0, areaSelectionRef.current.keys);
          setEditingTile(null);
          setEyedropperActive(false);
          setFollowId(null);
          sceneRef.current?.setFollowEntity(null);
          setSelectedEntity(null);
          setSelectedCellCoord(null);
          setTool((prev) => ({ ...prev, category: 'inspect', id: 'select' }));
        } else {
          setCreateOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const ctx = simRef.current!;
  const { hour, timeStr } = formatGameTime(ctx.gameMinutes);
  const currentRegime = ctx.rules.regime[hour] ?? 'FREETIME';
  const stats = useMemo(() => computeStats(ctx), [ctx, hudTick]);

  const selectedInmate =
    selectedEntity?.type === 'inmate'
      ? ctx.inmates.find((i) => i.id === selectedEntity.id) ?? null
      : null;
  const selectedStaff =
    selectedEntity?.type === 'staff'
      ? ctx.staff.find((s) => s.id === selectedEntity.id) ?? null
      : null;
  const hoverRoom = hoverCoord
    ? evaluateRoomAt(ctx.grid, hoverCoord.floor, hoverCoord.x, hoverCoord.z, ctx.inmates)
    : null;
  const applyDoorLockMode = useCallback(
    (coord: GridCoord, kind: 'controller' | 'door', mode: DoorLockMode) => {
      const ctx = simRef.current;
      const sc = sceneRef.current;
      if (!ctx || !sc) return;
      const cell = ctx.grid[coord.floor]?.[coord.z]?.[coord.x];
      if (!cell) return;
      pushUndo([cell]);
      cell.doorLockMode = mode;
      const modeLabel =
        mode === 'locked_shut'
          ? 'LOCKED SHUT'
          : mode === 'locked_open'
          ? 'HOLD OPEN'
          : 'AUTO GUARD';

      if (kind === 'controller') {
        cell.controllerOn = mode === 'locked_open';
        const net = computeUtilityNetworks(ctx.grid);
        const gridW = ctx.grid[0]?.[0]?.length ?? 32;
        const powered = isTilePowered(net, coord.floor, coord.x, coord.z, gridW);
        let linked = 0;
        for (const link of ctx.wireLinks) {
          if (
            link.kind === 'door' &&
            link.controller.floor === coord.floor &&
            link.controller.x === coord.x &&
            link.controller.z === coord.z
          ) {
            linked++;
            const dc = ctx.grid[link.target.floor]?.[link.target.z]?.[link.target.x];
            if (dc && isDoorTile(dc.tile) && powered) {
              if (mode === 'locked_open') dc.doorOpen = true;
              else if (mode === 'locked_shut') dc.doorOpen = false;
              sc.rebuildTile(dc);
            }
          }
        }
        sc.rebuildTile(cell);
        pushNotification(
          ctx,
          `Door Controller: REMOTE ${modeLabel} (${linked} linked door${linked === 1 ? '' : 's'}${powered ? '' : ', NO POWER'})`,
          mode === 'locked_shut' ? 'warning' : 'info'
        );
      } else {
        if (mode === 'locked_open') cell.doorOpen = true;
        else if (mode === 'locked_shut') cell.doorOpen = false;
        sc.rebuildTile(cell);
        const doorName =
          cell.tile === 'door_jail'
            ? 'Jail Door'
            : cell.tile === 'door_fence'
            ? 'Fence Gate'
            : 'Room Door';
        pushNotification(
          ctx,
          `${doorName}: ${modeLabel}`,
          mode === 'locked_shut' ? 'warning' : 'info'
        );
      }
      setHudTick((t) => t + 1);
    },
    [pushUndo]
  );

  const selectedDoorControl: DoorControlSelection | null = useMemo(() => {
    if (selectedEntity || !selectedCellCoord) return null;
    const c = ctx.grid[selectedCellCoord.floor]?.[selectedCellCoord.z]?.[selectedCellCoord.x];
    if (!c) return null;
    const isCtrl =
      c.furniture === 'door_controller' ||
      Boolean(c.furnitureList?.some((i) => i.type === 'door_controller'));
    if (isCtrl) {
      const net = computeUtilityNetworks(ctx.grid);
      const gridW = ctx.grid[0]?.[0]?.length ?? 32;
      const linkedDoorCount = ctx.wireLinks.filter(
        (w) =>
          w.kind === 'door' &&
          w.controller.floor === selectedCellCoord.floor &&
          w.controller.x === selectedCellCoord.x &&
          w.controller.z === selectedCellCoord.z
      ).length;
      return {
        kind: 'controller',
        coord: selectedCellCoord,
        label: 'Door Controller',
        lockMode: getControllerDoorMode(c),
        powered: isTilePowered(net, selectedCellCoord.floor, selectedCellCoord.x, selectedCellCoord.z, gridW),
        linkedDoorCount,
      };
    }
    if (isDoorTile(c.tile)) {
      const link = isDoorWiredToController(ctx.wireLinks, selectedCellCoord);
      const ctrl = link
        ? ctx.grid[link.controller.floor]?.[link.controller.z]?.[link.controller.x]
        : undefined;
      return {
        kind: 'door',
        coord: selectedCellCoord,
        label:
          c.tile === 'door_jail'
            ? 'Jail Door'
            : c.tile === 'door_fence'
            ? 'Fence Gate'
            : 'Room Door',
        lockMode: c.doorLockMode ?? 'auto',
        doorOpen: Boolean(c.doorOpen),
        wiredToController: Boolean(link),
        controllerMode: ctrl ? getControllerDoorMode(ctrl) : undefined,
      };
    }
    return null;
  }, [ctx, selectedEntity, selectedCellCoord, hudTick]);

  const selectedRoom =
    !selectedEntity && !selectedDoorControl && selectedCellCoord
      ? evaluateRoomAt(
          ctx.grid,
          selectedCellCoord.floor,
          selectedCellCoord.x,
          selectedCellCoord.z,
          ctx.inmates
        )
      : null;
  const selectedCellInmates = selectedRoom?.cell
    ? ctx.inmates.filter((i) => selectedRoom.cell!.inmateIds.includes(i.id))
    : [];
  const profileInmate = profileInmateId
    ? ctx.inmates.find((i) => i.id === profileInmateId) ?? null
    : null;
  const profileInmateCellRoom = profileInmate?.assignedCell
    ? evaluateCellRoomAt(
        ctx.grid,
        profileInmate.assignedCell.floor,
        profileInmate.assignedCell.x,
        profileInmate.assignedCell.z,
        ctx.inmates
      )
    : null;

  const essentialsReport = useMemo(
    () => evaluatePrisonEssentials(ctx.grid, ctx.staff, ctx.inmates),
    [hudTick, hasLaunched]
  );

  const handleChecklistQuickAction = useCallback((action: ChecklistQuickAction) => {
    setTool((prev) => ({
      ...prev,
      category: action.category,
      id: action.id,
    }));
    if (action.utilityView) {
      setUtilityView(action.utilityView);
      sceneRef.current?.setUtilityView(
        action.utilityView,
        computeUtilityNetworks(simRef.current!.grid)
      );
    }
  }, []);

  const handleEnterPlayMode = useCallback(
    (mode: 'fp_guard' | 'fp_inmate', preferredId?: string | null) => {
      const c = simRef.current;
      const sc = sceneRef.current;
      if (!c || !sc) return;
      const ctrl = enterFirstPersonMode(c, mode, preferredId);
      if (!ctrl) return;
      const ent =
        ctrl.mode === 'fp_guard'
          ? c.staff.find((s) => s.id === ctrl.entityId)
          : c.inmates.find((i) => i.id === ctrl.entityId);
      setPlayMode(mode);
      playModeRef.current = mode;
      setCameraMode('firstperson');
      setSelectedEntity(null);
      setSelectedCellCoord(null);
      setFollowId(null);
      setRulesOpen(false);
      setDirectoryOpen(false);
      setStaffDirectoryOpen(false);
      setProfileInmateId(null);
      sc.setFollowEntity(null);
      sc.setCameraMode('firstperson');
      sc.setFirstPersonControl(true, ctrl.entityId);
      if (ent) {
        setCurrentFloor(ent.floor);
        sc.setFloor(ent.floor);
        sc.setFirstPersonPose(
          ent.x * 2,
          ent.floor * FLOOR_HEIGHT + 1.62,
          ent.z * 2,
          ent.facing - Math.PI,
          -0.04
        );
      }
      if (speedRef.current === 0) setSpeed(1);
      setHudTick((t) => t + 1);
    },
    []
  );

  const handleExitPlayMode = useCallback(() => {
    const c = simRef.current;
    const sc = sceneRef.current;
    if (c) exitFirstPersonMode(c);
    setPlayMode('architect');
    playModeRef.current = 'architect';
    setCameraMode('isometric');
    sc?.setFirstPersonControl(false, null);
    sc?.setCameraMode('isometric');
    setHudTick((t) => t + 1);
  }, []);

  const handleFirstPersonAction = useCallback(
    (action: FirstPersonActionType) => {
      const c = simRef.current;
      const sc = sceneRef.current;
      if (!c || !sc || playModeRef.current === 'architect') return;
      const res = performFirstPersonAction(
        c,
        action,
        sc.getFirstPersonInput().yaw,
        applyInfraction
      );
      if (res.floorChanged !== undefined) {
        setCurrentFloor(res.floorChanged);
        sc.setFloor(res.floorChanged);
      }
      setHudTick((t) => t + 1);
    },
    []
  );

  const handleSetFloor = (f: number) => {
    setCurrentFloor(f);
    sceneRef.current?.setFloor(f);
  };

  const handleSetCameraMode = (m: CameraMode) => {
    setCameraMode(m);
    sceneRef.current?.setCameraMode(m);
  };

  const handleToggleFollow = () => {
    if (!selectedEntity) return;
    if (followId === selectedEntity.id) {
      setFollowId(null);
      sceneRef.current?.setFollowEntity(null);
    } else {
      setFollowId(selectedEntity.id);
      sceneRef.current?.setFollowEntity(selectedEntity.id);
    }
  };

  const handleUpdateRules = (next: PrisonRules) => {
    ctx.rules = next;
    syncJobQuotas(ctx);
    sceneRef.current?.setRules(next);
    const { hour: curHour } = formatGameTime(ctx.gameMinutes);
    sceneRef.current?.updateLighting(curHour, next.lightsOutAtNight, next.lightSchedule);
    setHudTick((t) => t + 1);
  };

  const handleAssignInmateJob = useCallback((id: string, job: InmateJob) => {
    const c = simRef.current;
    if (!c) return;
    const inm = c.inmates.find((i) => i.id === id);
    if (!inm) return;
    inm.assignedJob = job;
    inm.cookStage = 'idle';
    inm.cookCarryMeals = 0;
    pushNotification(
      c,
      `Assigned ${inm.name} (${inm.code}) to ${getJobMeta(job).label}`,
      'info'
    );
    setHudTick((t) => t + 1);
  }, []);

  const handleSearchInmate = (id: string) => {
    const inm = ctx.inmates.find((i) => i.id === id);
    if (!inm) return;
    if (inm.contraband) {
      const item = inm.contraband;
      inm.contraband = null;
      inm.misbehaviorCount += 1;
      inm.punishmentType = 'lockdown';
      inm.punishmentTimer = ctx.rules.punishmentLockdownHours * 60;
      cuffInmateForPunishment(inm, 'Contraband found — cuffed for lockup escort');
      inm.infractionLog = [
        ...(inm.infractionLog ?? []),
        {
          timeStr: formatGameTime(ctx.gameMinutes).timeStr,
          reason: `Manual search: ${item}`,
          punishment: 'lockdown',
          hours: ctx.rules.punishmentLockdownHours,
        },
      ];
      pushNotification(ctx, `Manual search found ${item} on ${inm.name}!`, 'alert');
    } else {
      pushNotification(ctx, `Searched ${inm.name}: Clean.`, 'info');
    }
    setHudTick((t) => t + 1);
  };

  const handlePunishInmate = (id: string, hours: number, punishmentType = 'lockdown') => {
    const inm = ctx.inmates.find((i) => i.id === id);
    if (!inm) return;
    inm.punishmentType = hours > 0 && punishmentType !== 'none' ? punishmentType : undefined;
    inm.punishmentTimer = hours > 0 && punishmentType !== 'none' ? hours * 60 : 0;
    inm.path = [];
    inm.actionTimer = 0;
    if (hours > 0 && punishmentType !== 'none') {
      cuffInmateForPunishment(inm, 'Disciplinary order — awaiting guard escort');
      inm.misbehaviorCount += 1;
      inm.infractionLog = [
        ...(inm.infractionLog ?? []),
        {
          timeStr: formatGameTime(ctx.gameMinutes).timeStr,
          reason: 'Disciplinary order',
          punishment: punishmentType,
          hours,
        },
      ];
    } else {
      inm.handcuffed = false;
      inm.escortGuardId = null;
      if (inm.status === 'handcuffed' || inm.status === 'escorted') {
        inm.status = 'idle';
      }
    }
    pushNotification(
      ctx,
      hours > 0 && punishmentType !== 'none'
        ? `${inm.name} sentenced to ${hours}h (${punishmentType}).`
        : `${inm.name}'s punishment cleared.`,
      'warning'
    );
    setHudTick((t) => t + 1);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#111317]">
      {/* 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* HUD Overlay */}
      {playMode !== 'architect' && ctx.playerControl ? (
        <FirstPersonHud
          control={ctx.playerControl}
          inmate={
            ctx.playerControl.mode === 'fp_inmate'
              ? ctx.inmates.find((i) => i.id === ctx.playerControl!.entityId) ?? null
              : null
          }
          guard={
            ctx.playerControl.mode === 'fp_guard'
              ? ctx.staff.find((s) => s.id === ctx.playerControl!.entityId) ?? null
              : null
          }
          timeStr={timeStr}
          currentRegime={currentRegime}
          prompt={
            sceneRef.current
              ? getFirstPersonPrompt(ctx, sceneRef.current.getFirstPersonInput().yaw)
              : { key: '', label: '', kind: 'none' }
          }
          emergencyLockdown={ctx.rules.emergencyLockdown}
          waitingDoorCount={ctx.inmates.filter((i) => Boolean(i.waitingDoor)).length}
          fightingCount={ctx.inmates.filter((i) => i.status === 'fighting').length}
          onAction={handleFirstPersonAction}
          onExit={handleExitPlayMode}
        />
      ) : (
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
        {/* Top Bar */}
        <TopBar
          timeStr={timeStr}
          currentRegime={currentRegime}
          speed={speed}
          onSetSpeed={setSpeed}
          stats={stats}
          rendererBackend={rendererBackend}
          fps={fps}
          currentFloor={currentFloor}
          onSetFloor={handleSetFloor}
          unlockedFloors={unlockedFloors}
          onEnterPlayMode={(m) => handleEnterPlayMode(m)}
          onAddFloor={() => {
            setUnlockedFloors((prev) => {
              const nextCount = Math.min(NUM_FLOORS, prev + 1);
              const newFloorIdx = nextCount - 1;
              setCurrentFloor(newFloorIdx);
              sceneRef.current?.setFloor(newFloorIdx);
              return nextCount;
            });
          }}
          showGhostFloors={showGhostFloors}
          onToggleGhostFloors={() => {
            setShowGhostFloors((prev) => {
              const next = !prev;
              sceneRef.current?.setShowGhostFloors(next);
              return next;
            });
          }}
          showZones={showZones}
          onToggleZones={() => {
            setShowZones((prev) => {
              const next = !prev;
              sceneRef.current?.setShowZones(next);
              return next;
            });
          }}
          cameraMode={cameraMode}
          onSetCameraMode={handleSetCameraMode}
          utilityView={utilityView}
          onSetUtilityView={(v) => {
            setUtilityView(v);
            sceneRef.current?.setUtilityView(v, computeUtilityNetworks(ctx.grid));
          }}
          onRotateCamera={(d) => sceneRef.current?.rotateCameraStep(d)}
          rules={ctx.rules}
          onToggleEmergencyLockdown={() => {
            const turningOn = !ctx.rules.emergencyLockdown;
            if (turningOn && sceneRef.current) {
              const gridH = ctx.grid[0]?.length ?? 0;
              const gridW = ctx.grid[0]?.[0]?.length ?? 0;
              for (let f = 0; f < NUM_FLOORS; f++) {
                const fGrid = ctx.grid[f];
                if (!fGrid) continue;
                for (let z = 0; z < gridH; z++) {
                  for (let x = 0; x < gridW; x++) {
                    const c = fGrid[z]?.[x];
                    if (
                      c &&
                      (c.tile === 'door_jail' || c.tile === 'door_fence') &&
                      c.doorLockMode !== 'locked_open' &&
                      c.doorOpen
                    ) {
                      c.doorOpen = false;
                      sceneRef.current.rebuildTile(c);
                    }
                  }
                }
              }
            }
            handleUpdateRules({
              ...ctx.rules,
              emergencyLockdown: turningOn,
            });
          }}
          onOpenRules={() => setRulesOpen(true)}
          onOpenDirectory={() => setDirectoryOpen(true)}
          onOpenStaffDirectory={() => setStaffDirectoryOpen(true)}
          onIntakeInmate={() => {
            spawnInmateIntake(ctx);
            setHudTick((t) => t + 1);
          }}
          checklistOpen={checklistOpen}
          onToggleChecklist={() => setChecklistOpen((o) => !o)}
          checklistSummary={{
            done: essentialsReport.essentialsDone,
            total: essentialsReport.essentialsTotal,
          }}
          onOpenCreateMenu={() => setCreateOpen(true)}
          onSavePrison={() => {
            const json = serializePrisonFile(ctx, unlockedFloors);
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const slug = (ctx.config.name || 'prison')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '');
            a.href = url;
            a.download = `${slug || 'prison'}.cellmaster`;
            a.click();
            URL.revokeObjectURL(url);
            pushNotification(ctx, `Saved ${a.download}`, 'good');
            setHudTick((t) => t + 1);
          }}
          onImportPrison={async (file) => {
            try {
              const text = await file.text();
              const loaded = deserializePrisonFile(text);
              simRef.current = loaded.sim;
              setSpeed(0);
              setUnlockedFloors(loaded.unlockedFloors);
              setCurrentFloor(0);
              setSelectedEntity(null);
              setSelectedCellCoord(null);
              setFollowId(null);
              setProfileInmateId(null);
              sceneRef.current?.setFloor(0);
              sceneRef.current?.setFollowEntity(null);
              clipboardRef.current = [];
              wireSourceRef.current = null;
              lastBuildTargetRef.current = 'all';
              sceneRef.current?.setClipboardCoords(null);
              sceneRef.current?.setRules(loaded.sim.rules);
              sceneRef.current?.setRoofOptions(
                loaded.sim.rules.roofStyle ?? 'hip',
                loaded.sim.rules.roofColor ?? '#475569'
              );
              sceneRef.current?.setShowZones(showZones);
              sceneRef.current?.rebuildAll(loaded.sim.grid);
              sceneRef.current?.refreshFloorLines(loaded.sim.floorLines);
              sceneRef.current?.refreshWireOverlay(loaded.sim.wireLinks, null);
              setHasLaunched(true);
              setCreateOpen(false);
              setHudTick((t) => t + 1);
            } catch (err) {
              pushNotification(
                ctx,
                err instanceof Error ? err.message : 'Failed to import .cellmaster file',
                'alert'
              );
              setHudTick((t) => t + 1);
            }
          }}
          prisonName={ctx.config.name}
        />

        {/* Middle Row: Notifications & Checklist (Left) + Inspector (Right) */}
        <div className="flex items-start justify-between px-3 py-3 flex-1 min-h-0">
          <div className="flex flex-col items-start gap-2 min-h-0">
            <NotificationFeed notifications={ctx.notifications} />
            <EssentialsChecklist
              report={essentialsReport}
              open={checklistOpen}
              onClose={() => setChecklistOpen(false)}
              onQuickAction={handleChecklistQuickAction}
            />
          </div>

          <InspectorPanel
            inmate={selectedInmate}
            staff={selectedStaff}
            room={selectedRoom}
            cellInmates={selectedCellInmates}
            selectedDoorControl={selectedDoorControl}
            rules={ctx.rules}
            isFollowing={followId !== null && followId === selectedEntity?.id}
            onToggleFollow={handleToggleFollow}
            onClose={() => {
              setSelectedEntity(null);
              setSelectedCellCoord(null);
              setFollowId(null);
              sceneRef.current?.setFollowEntity(null);
            }}
            onSearchInmate={handleSearchInmate}
            onPunishInmate={handlePunishInmate}
            onAssignJob={handleAssignInmateJob}
            onPossessEntity={(type, id) =>
              handleEnterPlayMode(type === 'guard' ? 'fp_guard' : 'fp_inmate', id)
            }
            onOpenProfile={(id) => setProfileInmateId(id)}
            onSelectInmate={(id) => {
              setSelectedCellCoord(null);
              setSelectedEntity({ type: 'inmate', id });
            }}
            onSetDoorLockMode={applyDoorLockMode}
            onStartWireController={(coord) => {
              wireSourceRef.current = { ...coord };
              setTool((prev) => ({
                ...prev,
                category: 'utilities',
                id: 'wire_link',
              }));
              setUtilityView('wiring');
              sceneRef.current?.setUtilityView('wiring', computeUtilityNetworks(ctx.grid));
              sceneRef.current?.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
              pushNotification(ctx, 'Click a Door to link it to this Door Controller', 'info');
              setHudTick((t) => t + 1);
            }}
          />
        </div>

        {/* Bottom Build Dock */}
        <div className="pb-3 flex justify-center">
          <BuildDock
            tool={tool}
            onSelectTool={(nextTool) => {
              if (editingTileRef.current && nextTool.id !== tool.id) {
                setEditingTile(null);
              }
              const enteringDemolish =
                nextTool.category === 'structure' &&
                nextTool.id === 'demolish' &&
                !(tool.category === 'structure' && tool.id === 'demolish');
              const resolvedTool = enteringDemolish
                ? { ...nextTool, demolishTarget: lastBuildTargetRef.current }
                : nextTool;
              setTool(resolvedTool);
              if (nextTool.category === 'utilities') {
                if (nextTool.id === 'power_generator' || nextTool.id === 'power_cable') {
                  setUtilityView('power');
                  sceneRef.current?.setUtilityView('power', computeUtilityNetworks(ctx.grid));
                } else if (nextTool.id === 'water_pump' || nextTool.id === 'water_pipe') {
                  setUtilityView('water');
                  sceneRef.current?.setUtilityView('water', computeUtilityNetworks(ctx.grid));
                } else if (
                  nextTool.id === 'remote_wire' ||
                  nextTool.id === 'door_controller' ||
                  nextTool.id === 'light_controller'
                ) {
                  setUtilityView('wiring');
                  sceneRef.current?.refreshWireOverlay(ctx.wireLinks, wireSourceRef.current);
                  sceneRef.current?.setUtilityView('wiring', computeUtilityNetworks(ctx.grid));
                }
              } else if (nextTool.category === 'zones') {
                if (nextTool.id === 'set_access' || nextTool.zoneSecurity !== 'shared') {
                  setUtilityView('security');
                  sceneRef.current?.setUtilityView('security', computeUtilityNetworks(ctx.grid));
                }
              } else if (tool.category === 'utilities' || (tool.category === 'zones' && utilityView === 'security')) {
                wireSourceRef.current = null;
                setUtilityView('none');
                sceneRef.current?.setUtilityView('none');
              }
            }}
            onClearFloorLines={() => {
              const count = ctx.floorLines.filter((l) => l.floor === currentFloor).length;
              if (count === 0) return;
              pushUndo([], true);
              ctx.floorLines = ctx.floorLines.filter((l) => l.floor !== currentFloor);
              sceneRef.current?.refreshFloorLines(ctx.floorLines);
              pushNotification(ctx, `Cleared ${count} floor lines on F${currentFloor + 1}.`, 'info');
              setHudTick((t) => t + 1);
            }}
            stats={stats}
            rules={ctx.rules}
            hoverCoord={hoverCoord}
            hoverAccess={
              hoverCoord
                ? getEffectiveCellAccess(ctx.grid[hoverCoord.floor][hoverCoord.z][hoverCoord.x])
                : undefined
            }
            hoverRoom={hoverRoom}
            eyedropperActive={eyedropperActive}
            onToggleEyedropper={() => setEyedropperActive((e) => !e)}
            furnitureGroup={furnitureGroup}
            onSelectFurnitureGroup={(g) => {
              manualGroupRef.current = true;
              setEditingTile(null);
              setFurnitureGroup(g);
              const first = FURNITURE_TOOLS.find((f) => f.groups?.includes(g));
              if (first) {
                setTool((prev) => ({ ...prev, id: first.id }));
              }
            }}
            editingCoord={editingTile}
            onExitEdit={() => {
              setEditingTile(null);
              setTool((prev) => ({ ...prev, category: 'inspect', id: 'select' }));
            }}
          />
        </div>
      </div>
      )}

      {/* Rules & Regime Modal */}
      <RulesModal
        open={rulesOpen}
        rules={ctx.rules}
        onUpdateRules={handleUpdateRules}
        onClose={() => setRulesOpen(false)}
      />

      {/* Inmate Profile Modal */}
      <InmateProfileModal
        inmate={profileInmate}
        rules={ctx.rules}
        assignedCellInfo={profileInmateCellRoom}
        isFollowing={followId !== null && followId === profileInmateId}
        onToggleFollow={() => {
          if (!profileInmateId) return;
          if (followId === profileInmateId) {
            setFollowId(null);
            sceneRef.current?.setFollowEntity(null);
          } else {
            setFollowId(profileInmateId);
            sceneRef.current?.setFollowEntity(profileInmateId);
          }
        }}
        onSearchInmate={handleSearchInmate}
        onPunishInmate={handlePunishInmate}
        onBackToDirectory={() => {
          setProfileInmateId(null);
          setDirectoryOpen(true);
        }}
        onClose={() => setProfileInmateId(null)}
      />

      {/* Inmate Directory Modal */}
      <InmateDirectoryModal
        open={directoryOpen}
        inmates={ctx.inmates}
        rules={ctx.rules}
        onSelectInmate={(id) => {
          setDirectoryOpen(false);
          setProfileInmateId(id);
          setSelectedEntity({ type: 'inmate', id });
        }}
        onAssignJob={handleAssignInmateJob}
        onClose={() => setDirectoryOpen(false)}
      />

      {/* Staff Directory Modal */}
      <StaffDirectoryModal
        open={staffDirectoryOpen}
        staff={ctx.staff}
        onSelectStaff={(id) => {
          setStaffDirectoryOpen(false);
          setSelectedEntity({ type: 'staff', id });
          setFollowId(id);
          sceneRef.current?.setFollowEntity(id);
        }}
        onClose={() => setStaffDirectoryOpen(false)}
      />

      {/* Start / Create Prison Menu */}
      <CreatePrisonModal
        open={createOpen}
        hasActivePrison={hasLaunched}
        onResume={() => setCreateOpen(false)}
        onImportPrison={async (file) => {
          try {
            const text = await file.text();
            const loaded = deserializePrisonFile(text);
            simRef.current = loaded.sim;
            setSpeed(0);
            setUnlockedFloors(loaded.unlockedFloors);
            setCurrentFloor(0);
            setSelectedEntity(null);
            setSelectedCellCoord(null);
            setFollowId(null);
            setProfileInmateId(null);
            sceneRef.current?.setFloor(0);
            sceneRef.current?.setFollowEntity(null);
            clipboardRef.current = [];
            wireSourceRef.current = null;
            lastBuildTargetRef.current = 'all';
            sceneRef.current?.setClipboardCoords(null);
            sceneRef.current?.setRules(loaded.sim.rules);
            sceneRef.current?.rebuildAll(loaded.sim.grid);
            sceneRef.current?.refreshFloorLines(loaded.sim.floorLines);
            sceneRef.current?.refreshWireOverlay(loaded.sim.wireLinks, null);
            setHasLaunched(true);
            setCreateOpen(false);
            setHudTick((t) => t + 1);
          } catch (err) {
            pushNotification(
              ctx,
              err instanceof Error ? err.message : 'Failed to import .cellmaster file',
              'alert'
            );
            setHudTick((t) => t + 1);
          }
        }}
        onCreatePrison={(cfg) => {
          const fresh = createStarterPrison(cfg);
          simRef.current = {
            grid: fresh.grid,
            inmates: fresh.inmates,
            staff: fresh.staff,
            rules: fresh.rules,
            config: cfg,
            gameMinutes: 7 * 60,
            budget: cfg.startingMoney,
            incidentsToday: 0,
            notifications: [
              {
                id: 'notif-start',
                timeStr: 'Day 1 · 07:00',
                message: `Created ${cfg.name} (${cfg.lotSize}×${cfg.lotSize}) — Simulation paused.`,
                severity: 'good',
              },
            ],
            nextIdCounter: 100,
            floorLines: [],
            wireLinks: [],
            dirtyTiles: [],
          };
          setSpeed(0);
          setUnlockedFloors(1);
          setCurrentFloor(0);
          setSelectedEntity(null);
          setSelectedCellCoord(null);
          setFollowId(null);
          sceneRef.current?.setFloor(0);
          sceneRef.current?.setFollowEntity(null);
          clipboardRef.current = [];
          wireSourceRef.current = null;
          lastBuildTargetRef.current = 'all';
          sceneRef.current?.setClipboardCoords(null);
          sceneRef.current?.setRules(fresh.rules);
          sceneRef.current?.setRoofOptions(
            fresh.rules.roofStyle ?? 'hip',
            fresh.rules.roofColor ?? '#475569'
          );
          sceneRef.current?.setShowZones(showZones);
          sceneRef.current?.rebuildAll(fresh.grid);
          sceneRef.current?.refreshFloorLines([]);
          sceneRef.current?.refreshWireOverlay([], null);
          setHasLaunched(true);
          setCreateOpen(false);
          setChecklistOpen(!cfg.generateRandom);
          setHudTick((t) => t + 1);
        }}
      />
    </div>
  );
}

export default App;
