import {
  CellData,
  FurnitureType,
  GridCoord,
  NUM_FLOORS,
  ZoneType,
} from '../../types/prison';
import { computeValidIndoorZoneMask } from '../cellRooms';
import { computeUtilityNetworks, UtilityNetworkState } from '../utilities';

export interface FacilityIndex {
  validMasks: Uint8Array[];
  utilNet: UtilityNetworkState;
  gridW: number;
  gridH: number;
  intakeDesks: GridCoord[];
  scannerStations: GridCoord[];
  uniformRacks: GridCoord[];
  guardTowers: GridCoord[];
  cctvCameras: GridCoord[];
  doorControllers: GridCoord[];
  lightControllers: GridCoord[];
  metalDetectors: GridCoord[];
}

export function hasFurniture(cell: CellData, types: FurnitureType[]): boolean {
  if (types.includes(cell.furniture)) return true;
  if (cell.furnitureList && cell.furnitureList.length > 0) {
    for (const item of cell.furnitureList) {
      if (types.includes(item.type)) return true;
    }
  }
  return false;
}

interface CacheEntry {
  index: FacilityIndex;
  ticksSinceRefresh: number;
  gridW: number;
  gridH: number;
}

const indexCache = new WeakMap<CellData[][][], CacheEntry>();
const REFRESH_INTERVAL_TICKS = 20;

export function getFacilityIndex(
  grid: CellData[][][],
  forceRefresh = false
): FacilityIndex {
  const gridH = grid[0]?.length ?? 32;
  const gridW = grid[0]?.[0]?.length ?? 32;
  const cached = indexCache.get(grid);
  if (
    cached &&
    !forceRefresh &&
    cached.gridW === gridW &&
    cached.gridH === gridH &&
    cached.ticksSinceRefresh < REFRESH_INTERVAL_TICKS
  ) {
    cached.ticksSinceRefresh++;
    return cached.index;
  }

  const validMasks: Uint8Array[] = [];
  const intakeDesks: GridCoord[] = [];
  const scannerStations: GridCoord[] = [];
  const uniformRacks: GridCoord[] = [];
  const guardTowers: GridCoord[] = [];
  const cctvCameras: GridCoord[] = [];
  const doorControllers: GridCoord[] = [];
  const lightControllers: GridCoord[] = [];
  const metalDetectors: GridCoord[] = [];

  for (let f = 0; f < NUM_FLOORS; f++) {
    const fGrid = grid[f];
    validMasks.push(fGrid ? computeValidIndoorZoneMask(fGrid) : new Uint8Array(0));
    if (!fGrid) continue;
    for (let z = 0; z < gridH; z++) {
      const row = fGrid[z];
      if (!row) continue;
      for (let x = 0; x < gridW; x++) {
        const c = row[x];
        if (!c) continue;
        if (c.furniture === 'none' && (!c.furnitureList || c.furnitureList.length === 0)) {
          continue;
        }
        const record = (t: FurnitureType) => {
          const coord: GridCoord = { floor: f, x, z };
          switch (t) {
            case 'intake_desk':
              intakeDesks.push(coord);
              break;
            case 'scanner_station':
              scannerStations.push(coord);
              break;
            case 'uniform_rack':
              uniformRacks.push(coord);
              break;
            case 'guard_tower':
              guardTowers.push(coord);
              break;
            case 'cctv':
              cctvCameras.push(coord);
              break;
            case 'door_controller':
              doorControllers.push(coord);
              break;
            case 'light_controller':
              lightControllers.push(coord);
              break;
            case 'metal_detector':
              metalDetectors.push(coord);
              break;
            default:
              break;
          }
        };
        if (c.furniture !== 'none') record(c.furniture);
        if (c.furnitureList && c.furnitureList.length > 0) {
          for (const item of c.furnitureList) {
            if (item.type !== c.furniture) record(item.type);
          }
        }
      }
    }
  }

  const index: FacilityIndex = {
    validMasks,
    utilNet: computeUtilityNetworks(grid),
    gridW,
    gridH,
    intakeDesks,
    scannerStations,
    uniformRacks,
    guardTowers,
    cctvCameras,
    doorControllers,
    lightControllers,
    metalDetectors,
  };

  indexCache.set(grid, { index, ticksSinceRefresh: 0, gridW, gridH });
  return index;
}

export function findNearestFromList(
  list: GridCoord[],
  from: GridCoord,
  preferZone?: ZoneType,
  grid?: CellData[][][]
): GridCoord[] {
  if (list.length === 0) return [];
  return [...list].sort((a, b) => {
    const aPref =
      preferZone && grid && grid[a.floor]?.[a.z]?.[a.x]?.zone === preferZone ? 0 : 1;
    const bPref =
      preferZone && grid && grid[b.floor]?.[b.z]?.[b.x]?.zone === preferZone ? 0 : 1;
    if (aPref !== bPref) return aPref - bPref;
    const da =
      Math.abs(a.x - from.x) + Math.abs(a.z - from.z) + Math.abs(a.floor - from.floor) * 8;
    const db =
      Math.abs(b.x - from.x) + Math.abs(b.z - from.z) + Math.abs(b.floor - from.floor) * 8;
    return da - db;
  });
}
