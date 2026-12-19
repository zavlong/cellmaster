import { CellData, GridCoord, Inmate, NUM_FLOORS, StaffMember } from '../../types/prison';
import { isWalkableTile } from '../catalog';
import { findPath } from '../pathfinding';
import { tryOpenDoorForEntity } from './securityDoors';
import { FacilityIndex, hasFurniture } from './spatialIndex';
import type { SimContext } from '../simulation';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function hasDrainNear(grid: CellData[][][], floor: number, x: number, z: number): boolean {
  const fGrid = grid[floor];
  if (!fGrid) return false;
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const c = fGrid[z + dz]?.[x + dx];
      if (!c) continue;
      if (hasFurniture(c, ['drain', 'shower_stall'])) return true;
    }
  }
  return false;
}

export function stepFacilityDirt(ctx: SimContext, dtGameMin: number) {
  const gridH = ctx.grid[0]?.length ?? 0;
  const gridW = ctx.grid[0]?.[0]?.length ?? 0;
  if (gridW === 0 || gridH === 0) return;

  for (const inm of ctx.inmates) {
    const gx = clamp(Math.round(inm.x), 0, gridW - 1);
    const gz = clamp(Math.round(inm.z), 0, gridH - 1);
    const cell = ctx.grid[inm.floor]?.[gz]?.[gx];
    if (!cell || !isWalkableTile(cell.tile)) continue;

    let rate = 0;
    if (inm.status === 'walking' || inm.status === 'escorted') rate = 0.04;
    else if (inm.status === 'eating') rate = 0.18;
    else if (inm.status === 'showering') {
      rate = hasDrainNear(ctx.grid, inm.floor, gx, gz) ? 0.07 : 0.35;
    } else if (inm.status === 'working') {
      rate = 0.06;
    }
    if (rate > 0) {
      cell.dirt = Math.min(100, (cell.dirt ?? 0) + rate * dtGameMin);
    }

    if ((cell.dirt ?? 0) >= 35 && inm.status !== 'showering') {
      inm.needs.hygiene = clamp(inm.needs.hygiene - dtGameMin * 0.06, 0, 100);
    }
  }
}

export function countDirtyTiles(grid: CellData[][][]): number {
  const gridH = grid[0]?.length ?? 0;
  const gridW = grid[0]?.[0]?.length ?? 0;
  let count = 0;
  for (let f = 0; f < NUM_FLOORS; f++) {
    const fGrid = grid[f];
    if (!fGrid) continue;
    for (let z = 0; z < gridH; z++) {
      for (let x = 0; x < gridW; x++) {
        const c = fGrid[z]?.[x];
        if (c && isWalkableTile(c.tile) && (c.dirt ?? 0) >= 20) {
          count++;
        }
      }
    }
  }
  return count;
}

function sameFloorDist(
  a: { floor: number; x: number; z: number },
  b: { floor: number; x: number; z: number }
): number {
  return a.floor === b.floor ? Math.hypot(a.x - b.x, a.z - b.z) : 999;
}

function cleanArea(grid: CellData[][][], coord: GridCoord) {
  const fGrid = grid[coord.floor];
  if (!fGrid) return;
  const center = fGrid[coord.z]?.[coord.x];
  if (center) center.dirt = 0;
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nb = fGrid[coord.z + dz]?.[coord.x + dx];
    if (nb && nb.dirt) {
      nb.dirt = Math.max(0, nb.dirt - 45);
    }
  }
}

export function stepMaintenanceWorker(
  ctx: SimContext,
  worker: Inmate | StaffMember,
  isInmate: boolean,
  index: FacilityIndex,
  dtRealSec: number,
  dtGameMin: number,
  speedMultiplier: number,
  canEnter: ((cell: CellData) => boolean) | undefined,
  moveAlongPath: (
    entity: { floor: number; x: number; z: number; facing: number; path: GridCoord[] },
    speedTilesPerSec: number,
    dtSec: number,
    beforeStep?: (next: GridCoord) => boolean
  ) => boolean
): boolean {
  const here: GridCoord = {
    floor: worker.floor,
    x: Math.round(worker.x),
    z: Math.round(worker.z),
  };

  const beforeStep = (next: GridCoord) => {
    if (!isInmate) {
      return tryOpenDoorForEntity(ctx, next, { kind: 'staff' }, index.utilNet);
    }
    const inm = worker as Inmate;
    const ok = tryOpenDoorForEntity(
      ctx,
      next,
      { kind: 'inmate', inmate: inm, regime: 'WORK' },
      index.utilNet
    );
    if (!ok) {
      inm.waitingDoor = { ...next };
      inm.status = 'waiting_door';
      inm.thought = 'Waiting for Guard to open door';
    }
    return ok;
  };

  if (worker.path.length > 0) {
    moveAlongPath(worker, (isInmate ? 2.2 : 2.5) * speedMultiplier, dtRealSec, beforeStep);
    if (isInmate) {
      const inm = worker as Inmate;
      inm.status = 'working';
      inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 0.25, 0, 100);
      ctx.budget += (8 / 60) * dtGameMin;
    }
    return true;
  }

  // If currently standing on a dirty tile, clean it!
  const standingCell = ctx.grid[here.floor]?.[here.z]?.[here.x];
  if (standingCell && (standingCell.dirt ?? 0) >= 20) {
    cleanArea(ctx.grid, here);
    worker.thought = isInmate
      ? 'Cleaning facility (Maintenance job)'
      : 'Mopping & sanitizing facility';
    worker.actionTimer = 8;
    if (isInmate) {
      const inm = worker as Inmate;
      inm.status = 'working';
      inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 0.35, 0, 100);
      ctx.budget += (8 / 60) * dtGameMin;
    } else {
      (worker as StaffMember).state = 'patrolling';
    }
    return true;
  }

  if (worker.actionTimer > 0) {
    worker.actionTimer -= dtGameMin;
    if (isInmate) {
      const inm = worker as Inmate;
      inm.status = 'working';
      inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 0.35, 0, 100);
      ctx.budget += (8 / 60) * dtGameMin;
    }
    return true;
  }

  // Collect claimed tiles to avoid multiple janitors/maintenance inmates mopping the same spot
  const claimed = new Set<string>();
  for (const s of ctx.staff) {
    if (s.role === 'janitor' && s.id !== worker.id && s.path.length > 0) {
      const d = s.path[s.path.length - 1];
      claimed.add(`${d.floor},${d.x},${d.z}`);
    }
  }
  for (const i of ctx.inmates) {
    if (i.id !== worker.id && i.status === 'working' && i.path.length > 0) {
      const d = i.path[i.path.length - 1];
      claimed.add(`${d.floor},${d.x},${d.z}`);
    }
  }

  // Find dirtiest reachable tile (>= 20)
  const candidates: Array<{ coord: GridCoord; score: number }> = [];
  for (let f = 0; f < NUM_FLOORS; f++) {
    const fGrid = ctx.grid[f];
    if (!fGrid) continue;
    for (let z = 0; z < index.gridH; z++) {
      for (let x = 0; x < index.gridW; x++) {
        const c = fGrid[z]?.[x];
        if (!c || !isWalkableTile(c.tile)) continue;
        const d = c.dirt ?? 0;
        if (d < 20) continue;
        if (claimed.has(`${f},${x},${z}`)) continue;
        if (canEnter && !canEnter(c)) continue;
        const dist =
          Math.abs(x - here.x) + Math.abs(z - here.z) + Math.abs(f - here.floor) * 8;
        candidates.push({ coord: { floor: f, x, z }, score: d - dist * 0.8 });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  if (candidates.length > 0) {
    const dest = candidates[0].coord;
    if (sameFloorDist(here, dest) <= 0.8) {
      cleanArea(ctx.grid, dest);
      worker.thought = isInmate
        ? 'Cleaning facility (Maintenance job)'
        : 'Mopping & sanitizing facility';
      worker.actionTimer = 8;
    } else {
      worker.path = findPath(ctx.grid, here, dest, 1200, canEnter);
      worker.thought = isInmate
        ? 'Heading to mop (Maintenance job)'
        : 'Heading to mop dirty area';
    }
    if (isInmate) (worker as Inmate).status = 'working';
    else (worker as StaffMember).state = 'patrolling';
    return true;
  }

  // No dirty tiles: routine upkeep patrol at key fixtures
  const upkeepTypes = [
    'washing_machine',
    'dryer',
    'ironing_board',
    'drain',
    'showerhead',
    'shower_stall',
    'planter_box',
    'toilet',
  ] as const;
  const upkeepSpots: GridCoord[] = [];
  for (let f = 0; f < NUM_FLOORS; f++) {
    const fGrid = ctx.grid[f];
    if (!fGrid) continue;
    for (let z = 0; z < index.gridH; z++) {
      for (let x = 0; x < index.gridW; x++) {
        const c = fGrid[z]?.[x];
        if (!c || !isWalkableTile(c.tile)) continue;
        if (canEnter && !canEnter(c)) continue;
        if (hasFurniture(c, upkeepTypes as unknown as Parameters<typeof hasFurniture>[1])) {
          upkeepSpots.push({ floor: f, x, z });
        }
      }
    }
  }

  if (upkeepSpots.length > 0) {
    const pick = upkeepSpots[Math.floor(Math.random() * upkeepSpots.length)];
    worker.path = findPath(ctx.grid, here, pick, 1200, canEnter);
    worker.thought = isInmate
      ? 'Facility clean — routine maintenance'
      : 'Facility spotless — upkeep patrol';
    worker.actionTimer = 10;
    if (isInmate) (worker as Inmate).status = 'working';
    else (worker as StaffMember).state = 'patrolling';
    return true;
  }

  return false;
}
