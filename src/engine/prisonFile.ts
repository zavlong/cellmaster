import {
  CellData,
  FloorLine,
  Inmate,
  NUM_FLOORS,
  PrisonConfig,
  PrisonRules,
  RemoteWireLink,
  StaffMember,
} from '../types/prison';
import { createDefaultRules, createEmptyGrid } from './initialPrison';
import { SimContext } from './simulation';

export const CELLMASTER_FORMAT = 'cellmaster-prison';
export const CELLMASTER_VERSION = 1;

export interface CellmasterSaveFile {
  format: typeof CELLMASTER_FORMAT;
  version: number;
  savedAt: string;
  config: PrisonConfig;
  rules: PrisonRules;
  gameMinutes: number;
  budget: number;
  incidentsToday: number;
  unlockedFloors: number;
  nextIdCounter: number;
  inmates: Inmate[];
  staff: StaffMember[];
  /** Sparse list of non-default cells */
  cells: CellData[];
  floorLines?: FloorLine[];
  wireLinks?: RemoteWireLink[];
}

function isDefaultCell(cell: CellData): boolean {
  const defaultFloor = cell.floor === 0 ? 'concrete' : 'empty';
  return (
    cell.floorTile === defaultFloor &&
    cell.tile === defaultFloor &&
    !cell.floorColor &&
    !cell.autoFloor &&
    cell.zone === 'none' &&
    (!cell.securityZone || cell.securityZone === 'shared') &&
    cell.furniture === 'none' &&
    (!cell.furnitureList || cell.furnitureList.length === 0) &&
    cell.rot === 0 &&
    !cell.flip &&
    !cell.flipZ &&
    !cell.offsetY &&
    !cell.wallMaterial &&
    !cell.wallColor &&
    !cell.wallKind &&
    !cell.wallThickness &&
    !cell.wallHeight &&
    !cell.barbedWire &&
    !cell.electrified &&
    cell.wallAutoConnect === undefined &&
    !cell.wallRemovedArms &&
    !cell.wallOffset &&
    !cell.windowWidth &&
    !cell.doorMaterial &&
    !cell.lightMode &&
    cell.controllerOn === undefined &&
    !cell.powerCable &&
    !cell.waterPipe
  );
}

export function serializePrisonFile(
  ctx: SimContext,
  unlockedFloors: number
): string {
  const cells: CellData[] = [];
  for (let f = 0; f < ctx.grid.length; f++) {
    for (let z = 0; z < ctx.grid[f].length; z++) {
      for (let x = 0; x < ctx.grid[f][z].length; x++) {
        const c = ctx.grid[f][z][x];
        if (!isDefaultCell(c)) {
          cells.push(c);
        }
      }
    }
  }

  const payload: CellmasterSaveFile = {
    format: CELLMASTER_FORMAT,
    version: CELLMASTER_VERSION,
    savedAt: new Date().toISOString(),
    config: ctx.config,
    rules: ctx.rules,
    gameMinutes: ctx.gameMinutes,
    budget: ctx.budget,
    incidentsToday: ctx.incidentsToday,
    unlockedFloors,
    nextIdCounter: ctx.nextIdCounter,
    inmates: ctx.inmates,
    staff: ctx.staff,
    cells,
    floorLines: ctx.floorLines,
    wireLinks: ctx.wireLinks,
  };

  return JSON.stringify(payload, null, 2);
}

export function deserializePrisonFile(raw: string): {
  sim: SimContext;
  unlockedFloors: number;
} {
  const parsed = JSON.parse(raw) as Partial<CellmasterSaveFile>;
  if (parsed.format !== CELLMASTER_FORMAT || !parsed.config) {
    throw new Error('Invalid .cellmaster prison file.');
  }

  const lotSize = Math.max(32, Math.min(256, parsed.config.lotSize || 64));
  const grid = createEmptyGrid(lotSize, lotSize);

  if (Array.isArray(parsed.cells)) {
    for (const c of parsed.cells) {
      if (
        c &&
        typeof c.floor === 'number' &&
        typeof c.x === 'number' &&
        typeof c.z === 'number' &&
        c.floor >= 0 &&
        c.floor < NUM_FLOORS &&
        c.z >= 0 &&
        c.z < lotSize &&
        c.x >= 0 &&
        c.x < lotSize
      ) {
        grid[c.floor][c.z][c.x] = { ...c };
      }
    }
  }

  const defaultRules = createDefaultRules();
  const rules: PrisonRules = {
    ...defaultRules,
    ...(parsed.rules ?? {}),
    securityRules: {
      ...defaultRules.securityRules,
      ...(parsed.rules?.securityRules ?? {}),
    },
    punishmentRegimes: {
      ...defaultRules.punishmentRegimes,
      ...(parsed.rules?.punishmentRegimes ?? {}),
    },
    infractions: {
      ...defaultRules.infractions,
      ...(parsed.rules?.infractions ?? {}),
    },
  };

  const unlockedFloors = Math.max(
    1,
    Math.min(NUM_FLOORS, parsed.unlockedFloors ?? 1)
  );

  const sim: SimContext = {
    grid,
    inmates: Array.isArray(parsed.inmates) ? parsed.inmates : [],
    staff: Array.isArray(parsed.staff) ? parsed.staff : [],
    rules,
    config: { ...parsed.config, lotSize },
    gameMinutes: typeof parsed.gameMinutes === 'number' ? parsed.gameMinutes : 7 * 60,
    budget: typeof parsed.budget === 'number' ? parsed.budget : parsed.config.startingMoney,
    incidentsToday: typeof parsed.incidentsToday === 'number' ? parsed.incidentsToday : 0,
    notifications: [
      {
        id: `notif-import-${Date.now()}`,
        timeStr: 'Imported',
        message: `Imported ${parsed.config.name} (${lotSize}×${lotSize}) from .cellmaster file.`,
        severity: 'good',
      },
    ],
    nextIdCounter: typeof parsed.nextIdCounter === 'number' ? parsed.nextIdCounter : 100,
    floorLines: Array.isArray(parsed.floorLines) ? parsed.floorLines : [],
    wireLinks: Array.isArray(parsed.wireLinks) ? parsed.wireLinks : [],
    dirtyTiles: [],
  };

  return { sim, unlockedFloors };
}
