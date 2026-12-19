import { CellData, FurnitureType, NUM_FLOORS } from '../types/prison';

export const POWER_CONSUMERS: Partial<Record<FurnitureType, number>> = {
  light: 2,
  tv: 3,
  stove: 5,
  fridge: 4,
  serving_table: 2,
  metal_detector: 4,
  cctv: 2,
  washing_machine: 5,
  dryer: 5,
  ironing_board: 2,
  workshop_press: 6,
  furnace: 6,
  metal_workbench: 4,
  sewing_table: 2,
  table_saw: 5,
  door_controller: 4,
  light_controller: 2,
  medical_bed: 2,
  vitals_monitor: 3,
  defibrillator: 3,
  vending_machine: 3,
  scanner_station: 3,
};

export const WATER_CONSUMERS: Partial<Record<FurnitureType, number>> = {
  toilet: 2,
  sink: 2,
  showerhead: 3,
  shower_stall: 3,
  stove: 2,
  fridge: 1,
  serving_table: 1,
  washing_machine: 4,
  ironing_board: 1,
  crop_plot: 2,
  tree_plot: 1,
  planter_box: 1,
};

export function isTilePowered(
  net: UtilityNetworkState | null | undefined,
  floor: number,
  x: number,
  z: number,
  gridW: number
): boolean {
  if (!net) return false;
  return net.poweredMask[floor]?.[z * gridW + x] === 1;
}

export function isTileWatered(
  net: UtilityNetworkState | null | undefined,
  floor: number,
  x: number,
  z: number,
  gridW: number
): boolean {
  if (!net) return false;
  return net.wateredMask[floor]?.[z * gridW + x] === 1;
}

export function getFurnitureUtilityNeed(
  type: FurnitureType
): 'none' | 'power' | 'water' | 'both' {
  switch (type) {
    case 'stove':
    case 'fridge':
    case 'serving_table':
    case 'washing_machine':
    case 'ironing_board':
      return 'both';
    case 'toilet':
    case 'sink':
    case 'showerhead':
    case 'shower_stall':
      return 'water';
    case 'light':
    case 'tv':
    case 'cctv':
    case 'metal_detector':
    case 'vending_machine':
    case 'scanner_station':
    case 'workshop_press':
    case 'furnace':
    case 'metal_workbench':
    case 'sewing_table':
    case 'table_saw':
    case 'dryer':
    case 'door_controller':
    case 'light_controller':
    case 'medical_bed':
    case 'vitals_monitor':
    case 'defibrillator':
      return 'power';
    default:
      return 'none';
  }
}

export interface UtilityNetworkState {
  poweredMask: Uint8Array[];
  wateredMask: Uint8Array[];
  powerCapKw: number;
  powerUsedKw: number;
  waterCap: number;
  waterUsed: number;
  hasPowerGrid: boolean;
  hasWaterGrid: boolean;
  powerOverloaded: boolean;
  waterOverloaded: boolean;
}

function cellHasFurniture(cell: CellData, target: FurnitureType): boolean {
  if (cell.furniture === target) return true;
  if (cell.furnitureList) {
    return cell.furnitureList.some((item) => item.type === target);
  }
  return false;
}

export function getCellPowerDemand(cell: CellData): number {
  let demand = cell.electrified ? 4 : 0;
  if (cell.furnitureList && cell.furnitureList.length > 0) {
    for (const item of cell.furnitureList) {
      demand += POWER_CONSUMERS[item.type] ?? 0;
    }
  } else if (cell.furniture !== 'none') {
    demand += POWER_CONSUMERS[cell.furniture] ?? 0;
  }
  return demand;
}

export function getCellWaterDemand(cell: CellData): number {
  let demand = 0;
  if (cell.furnitureList && cell.furnitureList.length > 0) {
    for (const item of cell.furnitureList) {
      demand += WATER_CONSUMERS[item.type] ?? 0;
    }
  } else if (cell.furniture !== 'none') {
    demand += WATER_CONSUMERS[cell.furniture] ?? 0;
  }
  return demand;
}

function propagateUtility(
  grid: CellData[][][],
  gridW: number,
  gridH: number,
  hasConduit: (c: CellData) => boolean,
  isSource: (c: CellData) => boolean
): { reachMask: Uint8Array[]; sourcesCount: number } {
  const floors = Math.min(NUM_FLOORS, grid.length);
  const visitedConduit = Array.from({ length: floors }, () => new Uint8Array(gridW * gridH));
  const reachMask = Array.from({ length: floors }, () => new Uint8Array(gridW * gridH));
  const queue: number[] = [];
  let sourcesCount = 0;

  for (let f = 0; f < floors; f++) {
    for (let z = 0; z < gridH; z++) {
      for (let x = 0; x < gridW; x++) {
        const c = grid[f][z][x];
        if (isSource(c)) {
          sourcesCount++;
          const idx = z * gridW + x;
          if (!visitedConduit[f][idx]) {
            visitedConduit[f][idx] = 1;
            queue.push((f << 16) | idx);
          }
        }
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const packed = queue[head++];
    const f = packed >>> 16;
    const idx = packed & 0xffff;
    const x = idx % gridW;
    const z = (idx - x) / gridW;

    // Radiate supply within Manhattan radius 2 of energized conduits/sources
    for (let dz = -2; dz <= 2; dz++) {
      const rem = 2 - Math.abs(dz);
      for (let dx = -rem; dx <= rem; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx >= 0 && nx < gridW && nz >= 0 && nz < gridH) {
          reachMask[f][nz * gridW + nx] = 1;
        }
      }
    }

    // 8-neighbor conduit propagation on same floor (supports diagonal pipes/cables)
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ];
    for (const [dx, dz] of dirs) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nx >= gridW || nz < 0 || nz >= gridH) continue;
      const nIdx = nz * gridW + nx;
      if (visitedConduit[f][nIdx]) continue;
      const nb = grid[f][nz][nx];
      if (hasConduit(nb) || isSource(nb)) {
        visitedConduit[f][nIdx] = 1;
        queue.push((f << 16) | nIdx);
      }
    }

    // Vertical riser propagation at same (x, z)
    for (const df of [-1, 1]) {
      const nf = f + df;
      if (nf < 0 || nf >= floors) continue;
      if (visitedConduit[nf][idx]) continue;
      const nb = grid[nf][z][x];
      if (hasConduit(nb) || isSource(nb)) {
        visitedConduit[nf][idx] = 1;
        queue.push((nf << 16) | idx);
      }
    }
  }

  return { reachMask, sourcesCount };
}

export function computeUtilityNetworks(grid: CellData[][][]): UtilityNetworkState {
  const gridH = grid[0]?.length ?? 32;
  const gridW = grid[0]?.[0]?.length ?? 32;

  const powerProp = propagateUtility(
    grid,
    gridW,
    gridH,
    (c) => Boolean(c.powerCable),
    (c) => cellHasFurniture(c, 'power_generator')
  );

  const waterProp = propagateUtility(
    grid,
    gridW,
    gridH,
    (c) => Boolean(c.waterPipe),
    (c) => cellHasFurniture(c, 'water_pump')
  );

  let powerUsedKw = 0;
  let waterUsed = 0;
  const floors = Math.min(NUM_FLOORS, grid.length);
  for (let f = 0; f < floors; f++) {
    for (let z = 0; z < gridH; z++) {
      for (let x = 0; x < gridW; x++) {
        const c = grid[f][z][x];
        powerUsedKw += getCellPowerDemand(c);
        waterUsed += getCellWaterDemand(c);
      }
    }
  }

  const powerCapKw = powerProp.sourcesCount * 50;
  const waterCap = waterProp.sourcesCount * 50;
  const powerOverloaded = powerProp.sourcesCount > 0 && powerUsedKw > powerCapKw;
  const waterOverloaded = waterProp.sourcesCount > 0 && waterUsed > waterCap;

  if (powerOverloaded) {
    for (const mask of powerProp.reachMask) mask.fill(0);
  }
  if (waterOverloaded) {
    for (const mask of waterProp.reachMask) mask.fill(0);
  }

  return {
    poweredMask: powerProp.reachMask,
    wateredMask: waterProp.reachMask,
    powerCapKw,
    powerUsedKw,
    waterCap,
    waterUsed,
    hasPowerGrid: powerProp.sourcesCount > 0,
    hasWaterGrid: waterProp.sourcesCount > 0,
    powerOverloaded,
    waterOverloaded,
  };
}
