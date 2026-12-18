import {
  CellData,
  FurnitureType,
  GridCoord,
  Inmate,
  SectorAccess,
  ZoneType,
} from '../types/prison';
import { isDoorTile, isWallTile } from './catalog';
import { getEffectiveCellAccess } from './securityAccess';

export const OUTDOOR_ZONES = new Set<ZoneType>(['yard', 'mines', 'farm', 'garden']);

export function isOutdoorZone(zone: ZoneType): boolean {
  return OUTDOOR_ZONES.has(zone);
}

export function isRoomBarrier(cell: CellData | undefined): boolean {
  return Boolean(cell && (isWallTile(cell.tile) || isDoorTile(cell.tile)));
}

export const ZONE_LABELS: Record<ZoneType, string> = {
  none: 'Unzoned',
  cell: 'Cell',
  solitary: 'Solitary',
  canteen: 'Canteen',
  kitchen: 'Kitchen',
  shower: 'Shower',
  yard: 'Yard',
  common: 'Common Room',
  visitation: 'Visitation',
  intake: 'Intake',
  library: 'Library',
  laundry: 'Laundry',
  workshop: 'Workshop',
  mines: 'Mines',
  farm: 'Farm',
  garden: 'Garden',
  classroom: 'Classroom',
  infirmary: 'Infirmary',
};

export interface CellRoomInfo {
  floor: number;
  anchor: GridCoord;
  tileCount: number;
  singleBeds: number;
  bunkBeds: number;
  bedCapacity: number;
  capacity: number;
  occupied: number;
  inmateIds: string[];
  sector: SectorAccess;
  quality: number;
  gradeLabel: string;
  bonuses: string[];
  tips: string[];
  tilesPerInmate: number;
  enclosed: boolean;
  openEdgeCount: number;
  touchingZones: ZoneType[];
}

export interface RoomInfo {
  zone: ZoneType;
  label: string;
  floor: number;
  anchor: GridCoord;
  tileCount: number;
  sector: SectorAccess;
  isOutdoor: boolean;
  enclosed: boolean;
  openEdgeCount: number;
  touchingZones: ZoneType[];
  cell?: CellRoomInfo;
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

interface RoomComponent {
  zone: ZoneType;
  anchor: GridCoord;
  roomCells: CellData[];
  visited: Set<string>;
  openEdgeCount: number;
  touchingZones: ZoneType[];
  isOutdoor: boolean;
  enclosed: boolean;
}

const CARDINAL_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function collectRoomComponent(
  fGrid: CellData[][],
  floor: number,
  startX: number,
  startZ: number
): RoomComponent | null {
  const gridH = fGrid.length;
  const gridW = fGrid[0]?.length ?? 0;
  if (startX < 0 || startX >= gridW || startZ < 0 || startZ >= gridH) return null;

  const start = fGrid[startZ][startX];
  if (!start || start.zone === 'none' || isRoomBarrier(start)) return null;

  const zone = start.zone;
  const visited = new Set<string>([`${startX},${startZ}`]);
  const queue: CellData[] = [start];
  const roomCells: CellData[] = [];
  let anchor: GridCoord = { floor, x: startX, z: startZ };
  let openEdgeCount = 0;
  const touchingZonesSet = new Set<ZoneType>();

  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    roomCells.push(cur);
    if (cur.z < anchor.z || (cur.z === anchor.z && cur.x < anchor.x)) {
      anchor = { floor, x: cur.x, z: cur.z };
    }
    for (const [dx, dz] of CARDINAL_DIRS) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= gridW || nz < 0 || nz >= gridH) {
        openEdgeCount++;
        continue;
      }
      const nb = fGrid[nz][nx];
      if (isRoomBarrier(nb)) {
        continue;
      }
      if (nb.zone === zone) {
        const key = `${nx},${nz}`;
        if (!visited.has(key)) {
          visited.add(key);
          queue.push(nb);
        }
      } else {
        openEdgeCount++;
        if (nb.zone !== 'none') {
          touchingZonesSet.add(nb.zone);
        }
      }
    }
  }

  const isOutdoor = isOutdoorZone(zone);
  const enclosed = isOutdoor || openEdgeCount === 0;
  return {
    zone,
    anchor,
    roomCells,
    visited,
    openEdgeCount,
    touchingZones: Array.from(touchingZonesSet),
    isOutdoor,
    enclosed,
  };
}

/**
 * Computes a fast per-floor validity mask (O(W*H)) marking non-barrier tiles
 * that are valid active rooms: outdoor zones OR wall/door-enclosed indoor rooms.
 */
export function computeValidIndoorZoneMask(fGrid: CellData[][]): Uint8Array {
  const gridH = fGrid.length;
  const gridW = fGrid[0]?.length ?? 0;
  const mask = new Uint8Array(gridW * gridH);
  const seen = new Uint8Array(gridW * gridH);

  for (let z = 0; z < gridH; z++) {
    for (let x = 0; x < gridW; x++) {
      const idx = z * gridW + x;
      if (seen[idx]) continue;
      seen[idx] = 1;
      const start = fGrid[z][x];
      if (!start || start.zone === 'none' || isRoomBarrier(start)) continue;

      const zone = start.zone;
      if (isOutdoorZone(zone)) {
        mask[idx] = 1;
        continue;
      }

      const compIndices: number[] = [idx];
      let openEdges = 0;
      for (let head = 0; head < compIndices.length; head++) {
        const cIdx = compIndices[head];
        const cx = cIdx % gridW;
        const cz = (cIdx - cx) / gridW;
        for (const [dx, dz] of CARDINAL_DIRS) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nx >= gridW || nz < 0 || nz >= gridH) {
            openEdges++;
            continue;
          }
          const nb = fGrid[nz][nx];
          if (isRoomBarrier(nb)) continue;
          if (nb.zone === zone) {
            const nIdx = nz * gridW + nx;
            if (!seen[nIdx]) {
              seen[nIdx] = 1;
              compIndices.push(nIdx);
            }
          } else {
            openEdges++;
          }
        }
      }

      if (openEdges === 0) {
        for (const cIdx of compIndices) {
          mask[cIdx] = 1;
        }
      }
    }
  }
  return mask;
}

function deriveSectorFromCells(roomCells: CellData[]): SectorAccess {
  for (const c of roomCells) {
    const acc = getEffectiveCellAccess(c);
    if (acc !== 'shared') return acc;
  }
  return 'shared';
}

function evaluateCellFromComponent(
  fGrid: CellData[][],
  floor: number,
  comp: RoomComponent,
  inmates: Inmate[],
  sector: SectorAccess
): CellRoomInfo {
  const { roomCells, visited, anchor, enclosed, openEdgeCount, touchingZones } = comp;
  let singleBeds = 0;
  let bunkBeds = 0;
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

  const inspectWallMount = (nb: CellData) => {
    if (nb.furnitureList && nb.furnitureList.length > 0) {
      for (const item of nb.furnitureList) {
        if (item.type === 'light') hasLight = true;
        if (item.type === 'shelf') hasStorageOrBooks = true;
      }
    } else if (nb.furniture === 'light') {
      hasLight = true;
    } else if (nb.furniture === 'shelf') {
      hasStorageOrBooks = true;
    }
  };

  const seenWallNeighbors = new Set<string>();
  for (const c of roomCells) {
    if (c.floorTile === 'floor_wood' || c.floorTile === 'floor_tile') {
      finishedTiles++;
    }
    for (const [dx, dz] of CARDINAL_DIRS) {
      const nx = c.x + dx;
      const nz = c.z + dz;
      const nb = fGrid[nz]?.[nx];
      if (!nb || !isRoomBarrier(nb)) continue;
      if (nb.tile === 'window') hasWindow = true;
      const wKey = `${nx},${nz}`;
      if (!seenWallNeighbors.has(wKey)) {
        seenWallNeighbors.add(wKey);
        inspectWallMount(nb);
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
  const bedCapacity = singleBeds + bunkBeds * 2;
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

  if (!enclosed) {
    tips.push('Enclose with walls & doors — rooms must be separated by walls');
    if (touchingZones.length > 0) {
      tips.push(
        `Add a dividing wall between this Cell and ${touchingZones
          .map((z) => ZONE_LABELS[z])
          .join(', ')}`
      );
    }
    return {
      floor,
      anchor,
      tileCount,
      singleBeds,
      bunkBeds,
      bedCapacity,
      capacity: 0,
      occupied: inmateIds.length,
      inmateIds,
      sector,
      quality: 0,
      gradeLabel: 'Not Enclosed',
      bonuses,
      tips,
      tilesPerInmate: 0,
      enclosed,
      openEdgeCount,
      touchingZones,
    };
  }

  const capacity = bedCapacity;
  if (capacity === 0) {
    return {
      floor,
      anchor,
      tileCount,
      singleBeds,
      bunkBeds,
      bedCapacity,
      capacity: 0,
      occupied: inmateIds.length,
      inmateIds,
      sector,
      quality: 0,
      gradeLabel: 'No Beds',
      bonuses,
      tips: ['Place a Bed (+1) or Bunk Bed (+2) to add capacity'],
      tilesPerInmate: 0,
      enclosed,
      openEdgeCount,
      touchingZones,
    };
  }

  let score = 0;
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
    bedCapacity,
    capacity,
    occupied: inmateIds.length,
    inmateIds,
    sector,
    quality,
    gradeLabel,
    bonuses,
    tips,
    tilesPerInmate,
    enclosed,
    openEdgeCount,
    touchingZones,
  };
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
  const comp = collectRoomComponent(fGrid, floor, x, z);
  if (!comp || comp.zone !== 'cell') return null;
  const sector = deriveSectorFromCells(comp.roomCells);
  return evaluateCellFromComponent(fGrid, floor, comp, inmates, sector);
}

export function evaluateRoomAt(
  grid: CellData[][][],
  floor: number,
  x: number,
  z: number,
  inmates: Inmate[]
): RoomInfo | null {
  const fGrid = grid[floor];
  if (!fGrid) return null;
  const comp = collectRoomComponent(fGrid, floor, x, z);
  if (!comp) return null;
  const sector = deriveSectorFromCells(comp.roomCells);
  const cell =
    comp.zone === 'cell'
      ? evaluateCellFromComponent(fGrid, floor, comp, inmates, sector)
      : undefined;
  return {
    zone: comp.zone,
    label: ZONE_LABELS[comp.zone],
    floor,
    anchor: comp.anchor,
    tileCount: comp.roomCells.length,
    sector,
    isOutdoor: comp.isOutdoor,
    enclosed: comp.enclosed,
    openEdgeCount: comp.openEdgeCount,
    touchingZones: comp.touchingZones,
    cell,
  };
}
