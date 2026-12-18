import {
  CellData,
  FurnitureType,
  GridCoord,
  Inmate,
  SectorAccess,
} from '../types/prison';
import { isDoorTile, isWallTile } from './catalog';
import { getEffectiveCellAccess } from './securityAccess';

export interface CellRoomInfo {
  floor: number;
  anchor: GridCoord;
  tileCount: number;
  singleBeds: number;
  bunkBeds: number;
  capacity: number;
  occupied: number;
  inmateIds: string[];
  sector: SectorAccess;
  quality: number;
  gradeLabel: string;
  bonuses: string[];
  tips: string[];
  tilesPerInmate: number;
}

const SEATING_TYPES = new Set<FurnitureType>([
  'desk',
  'simple_desk',
  'table',
  'chair',
  'stool',
  'bench',
]);

const STORAGE_TYPES = new Set<FurnitureType>([
  'cabinet',
  'shelf',
  'bookshelf',
  'reading_table',
]);

const COMFORT_TYPES = new Set<FurnitureType>([
  'tv',
  'phone',
  'weight_bench',
  'planter_box',
  'vending_machine',
]);

function isCellRoomTile(c: CellData | undefined): c is CellData {
  return Boolean(c && c.zone === 'cell' && !isWallTile(c.tile) && !isDoorTile(c.tile));
}

export function evaluateCellRoomAt(
  grid: CellData[][][],
  floor: number,
  x: number,
  z: number,
  inmates: Inmate[]
): CellRoomInfo | null {
  const fGrid = grid[floor];
  if (!fGrid) return null;
  const gridH = fGrid.length;
  const gridW = fGrid[0]?.length ?? 0;
  if (x < 0 || x >= gridW || z < 0 || z >= gridH) return null;

  const start = fGrid[z][x];
  if (!isCellRoomTile(start)) return null;

  const visited = new Set<string>([`${x},${z}`]);
  const queue: CellData[] = [start];
  const roomCells: CellData[] = [];
  let anchor: GridCoord = { floor, x, z };

  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    roomCells.push(cur);
    if (cur.z < anchor.z || (cur.z === anchor.z && cur.x < anchor.x)) {
      anchor = { floor, x: cur.x, z: cur.z };
    }
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= gridW || nz < 0 || nz >= gridH) continue;
      const key = `${nx},${nz}`;
      if (visited.has(key)) continue;
      const nb = fGrid[nz][nx];
      if (isCellRoomTile(nb)) {
        visited.add(key);
        queue.push(nb);
      }
    }
  }

  let singleBeds = 0;
  let bunkBeds = 0;
  let sector: SectorAccess = 'shared';
  let hasToilet = false;
  let hasWash = false;
  let hasLight = false;
  let hasWindow = false;
  let hasDeskOrSeating = false;
  let hasStorageOrBooks = false;
  let hasComfort = false;
  let finishedTiles = 0;

  const inspectItem = (
    type: FurnitureType,
    style?: string,
    sinkMount?: string
  ) => {
    if (type === 'none') return;
    if (type === 'bed') {
      if (style === 'bunk') bunkBeds++;
      else singleBeds++;
    } else if (type === 'toilet') {
      hasToilet = true;
    } else if (type === 'sink') {
      hasWash = true;
      if (sinkMount === 'toilet_combo') hasToilet = true;
    } else if (type === 'showerhead' || type === 'shower_stall') {
      hasWash = true;
    } else if (type === 'light') {
      hasLight = true;
    }
    if (SEATING_TYPES.has(type)) hasDeskOrSeating = true;
    if (STORAGE_TYPES.has(type)) hasStorageOrBooks = true;
    if (COMFORT_TYPES.has(type)) hasComfort = true;
  };

  for (const c of roomCells) {
    if (sector === 'shared') {
      const acc = getEffectiveCellAccess(c);
      if (acc !== 'shared') sector = acc;
    }
    if (c.floorTile === 'floor_wood' || c.floorTile === 'floor_tile') {
      finishedTiles++;
    }
    if (!hasWindow) {
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nb = fGrid[c.z + dz]?.[c.x + dx];
        if (nb && nb.tile === 'window') {
          hasWindow = true;
          break;
        }
      }
    }
    if (c.furnitureList && c.furnitureList.length > 0) {
      for (const item of c.furnitureList) {
        inspectItem(item.type, item.style, item.sinkMount);
      }
    } else if (c.furniture !== 'none') {
      inspectItem(c.furniture, c.furnitureStyle, c.furnitureSinkMount);
    }
  }

  const tileCount = roomCells.length;
  const capacity = singleBeds + bunkBeds * 2;
  const inmateIds: string[] = [];
  for (const inm of inmates) {
    if (
      inm.assignedCell &&
      inm.assignedCell.floor === floor &&
      visited.has(`${inm.assignedCell.x},${inm.assignedCell.z}`)
    ) {
      inmateIds.push(inm.id);
    }
  }

  const bonuses: string[] = [];
  const tips: string[] = [];
  let score = 0;

  if (capacity === 0) {
    return {
      floor,
      anchor,
      tileCount,
      singleBeds,
      bunkBeds,
      capacity: 0,
      occupied: inmateIds.length,
      inmateIds,
      sector,
      quality: 0,
      gradeLabel: 'No Beds',
      bonuses,
      tips: ['Place a Bed (+1) or Bunk Bed (+2) to add capacity'],
      tilesPerInmate: 0,
    };
  }

  const tilesPerInmate = tileCount / capacity;
  if (tilesPerInmate >= 6) {
    score += 2;
    bonuses.push(`Spacious (${tilesPerInmate.toFixed(1)} tiles/bed)`);
  } else if (tilesPerInmate >= 3) {
    score += 1;
    bonuses.push(`Adequate space (${tilesPerInmate.toFixed(1)} tiles/bed)`);
  } else {
    tips.push('Expand cell size for more space per bed');
  }

  if (capacity === 1) {
    score += 1;
    bonuses.push('Private single cell');
  }

  if (hasToilet) {
    score += 1;
    bonuses.push('In-cell toilet');
  } else {
    tips.push('Add a Toilet or Toilet-Sink Combo');
  }

  if (hasWash) {
    score += 1;
    bonuses.push('Sink / shower');
  } else {
    tips.push('Add a Sink or Showerhead');
  }

  if (hasWindow) {
    score += 1;
    bonuses.push('Window (daylight)');
  } else {
    tips.push('Add a Window on a perimeter wall');
  }

  if (hasLight) {
    score += 1;
    bonuses.push('Dedicated lighting');
  } else {
    tips.push('Add a Light fixture');
  }

  if (hasDeskOrSeating) {
    score += 1;
    bonuses.push('Desk / seating');
  } else {
    tips.push('Add a Desk, Chair, or Stool');
  }

  if (hasStorageOrBooks) {
    score += 1;
    bonuses.push('Storage / bookshelf');
  } else {
    tips.push('Add a Cabinet, Shelf, or Bookshelf');
  }

  if (hasComfort) {
    score += 1;
    bonuses.push('TV / recreation');
  } else {
    tips.push('Add a TV, Phone, or Planter Box');
  }

  const hasFinishedFloor = finishedTiles * 2 >= tileCount;
  if (hasFinishedFloor) {
    score += 1;
    bonuses.push('Finished floor (wood/tile)');
  } else {
    tips.push('Upgrade floor to Wood or Tile');
  }

  const quality = Math.min(10, score);
  const gradeLabel =
    quality === 0
      ? 'Unfurnished'
      : quality <= 2
      ? 'Spartan'
      : quality <= 4
      ? 'Basic'
      : quality <= 6
      ? 'Standard'
      : quality <= 8
      ? 'Comfortable'
      : 'Superior';

  return {
    floor,
    anchor,
    tileCount,
    singleBeds,
    bunkBeds,
    capacity,
    occupied: inmateIds.length,
    inmateIds,
    sector,
    quality,
    gradeLabel,
    bonuses,
    tips,
    tilesPerInmate,
  };
}
