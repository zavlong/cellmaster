import {
  CellData,
  FurnitureType,
  GridCoord,
  Inmate,
  MealQuality,
  NUM_FLOORS,
  RegimeActivity,
  StaffMember,
} from '../../types/prison';
import { isWalkableTile } from '../catalog';
import { findPath } from '../pathfinding';
import { isTilePowered, isTileWatered } from '../utilities';
import { tryOpenDoorForEntity } from './securityDoors';
import { FacilityIndex, hasFurniture } from './spatialIndex';
import type { SimContext } from '../simulation';

const MAX_SERVING_STOCK = 24;
const COOK_BATCH_SIZE = 4;

function dist3(
  a: { floor: number; x: number; z: number },
  b: { floor: number; x: number; z: number }
): number {
  return Math.abs(a.x - b.x) + Math.abs(a.z - b.z) + Math.abs(a.floor - b.floor) * 8;
}

function sameFloorDist(
  a: { floor: number; x: number; z: number },
  b: { floor: number; x: number; z: number }
): number {
  return a.floor === b.floor ? Math.hypot(a.x - b.x, a.z - b.z) : 999;
}

function collectZoneFurniture(
  grid: CellData[][][],
  validMasks: Uint8Array[],
  zone: CellData['zone'],
  types: FurnitureType[]
): GridCoord[] {
  const out: GridCoord[] = [];
  const gridH = grid[0]?.length ?? 0;
  const gridW = grid[0]?.[0]?.length ?? 0;
  for (let f = 0; f < NUM_FLOORS; f++) {
    const fGrid = grid[f];
    const mask = validMasks[f];
    if (!fGrid || !mask) continue;
    for (let z = 0; z < gridH; z++) {
      for (let x = 0; x < gridW; x++) {
        if (mask[z * gridW + x] !== 1) continue;
        const c = fGrid[z]?.[x];
        if (!c || c.zone !== zone) continue;
        if (hasFurniture(c, types)) {
          out.push({ floor: f, x, z });
        }
      }
    }
  }
  return out;
}

function collectZoneTiles(
  grid: CellData[][][],
  validMasks: Uint8Array[],
  zone: CellData['zone']
): GridCoord[] {
  const out: GridCoord[] = [];
  const gridH = grid[0]?.length ?? 0;
  const gridW = grid[0]?.[0]?.length ?? 0;
  for (let f = 0; f < NUM_FLOORS; f++) {
    const fGrid = grid[f];
    const mask = validMasks[f];
    if (!fGrid || !mask) continue;
    for (let z = 0; z < gridH; z++) {
      for (let x = 0; x < gridW; x++) {
        if (mask[z * gridW + x] !== 1) continue;
        const c = fGrid[z]?.[x];
        if (c && c.zone === zone && isWalkableTile(c.tile)) {
          out.push({ floor: f, x, z });
        }
      }
    }
  }
  return out;
}

export function countCanteenMeals(
  grid: CellData[][][],
  validMasks: Uint8Array[]
): { totalMeals: number; servingTables: GridCoord[] } {
  const servingTables = collectZoneFurniture(grid, validMasks, 'canteen', ['serving_table']);
  let totalMeals = 0;
  for (const s of servingTables) {
    const c = grid[s.floor]?.[s.z]?.[s.x];
    totalMeals += Math.max(0, c?.mealStock ?? 0);
  }
  return { totalMeals, servingTables };
}

export function stepCookAI(
  ctx: SimContext,
  cook: StaffMember,
  index: FacilityIndex,
  dtRealSec: number,
  dtGameMin: number,
  speedMultiplier: number,
  currentRegime: RegimeActivity,
  moveAlongPath: (
    entity: { floor: number; x: number; z: number; facing: number; path: GridCoord[] },
    speedTilesPerSec: number,
    dtSec: number,
    beforeStep?: (next: GridCoord) => boolean
  ) => boolean
) {
  const openDoorStep = (next: GridCoord) =>
    tryOpenDoorForEntity(ctx, next, { kind: 'staff' }, index.utilNet);

  if (cook.path.length > 0) {
    moveAlongPath(cook, 2.5 * speedMultiplier, dtRealSec, openDoorStep);
    return;
  }
  if (cook.actionTimer > 0) {
    cook.actionTimer -= dtGameMin;
    if (cook.actionTimer > 0) return;
  }

  const here: GridCoord = {
    floor: cook.floor,
    x: Math.round(cook.x),
    z: Math.round(cook.z),
  };

  const allStoves = collectZoneFurniture(ctx.grid, index.validMasks, 'kitchen', ['stove']);
  if (allStoves.length === 0) {
    cook.state = 'idle';
    cook.cookStage = 'idle';
    cook.thought = 'Need an enclosed Kitchen with a Stove!';
    cook.actionTimer = 8;
    return;
  }

  const activeStoves = allStoves.filter(
    (s) =>
      isTilePowered(index.utilNet, s.floor, s.x, s.z, index.gridW) &&
      isTileWatered(index.utilNet, s.floor, s.x, s.z, index.gridW)
  );
  if (activeStoves.length === 0) {
    cook.state = 'idle';
    cook.cookStage = 'idle';
    cook.thought = 'Kitchen needs Power & Water!';
    cook.actionTimer = 8;
    return;
  }

  const { totalMeals, servingTables } = countCanteenMeals(ctx.grid, index.validMasks);
  if (servingTables.length === 0) {
    cook.state = 'idle';
    cook.cookStage = 'idle';
    cook.thought = 'Need a Serving Table in an enclosed Canteen!';
    cook.actionTimer = 8;
    return;
  }

  const activeFridges = collectZoneFurniture(ctx.grid, index.validMasks, 'kitchen', [
    'fridge',
  ]).filter(
    (s) =>
      isTilePowered(index.utilNet, s.floor, s.x, s.z, index.gridW) &&
      isTileWatered(index.utilNet, s.floor, s.x, s.z, index.gridW)
  );
  const hasFridge = activeFridges.length > 0;
  const targetStock = Math.max(ctx.inmates.length * 2, 8);
  const carrying = cook.cookCarryMeals ?? 0;

  // Deposit carried batch at the lowest-stock serving table
  if (cook.cookStage === 'to_serving' && carrying > 0) {
    const sortedTables = [...servingTables].sort((a, b) => {
      const sa = ctx.grid[a.floor]?.[a.z]?.[a.x]?.mealStock ?? 0;
      const sb = ctx.grid[b.floor]?.[b.z]?.[b.x]?.mealStock ?? 0;
      return sa !== sb ? sa - sb : dist3(here, a) - dist3(here, b);
    });
    const dest = sortedTables[0];
    if (sameFloorDist(cook, dest) <= 1.4) {
      const cell = ctx.grid[dest.floor][dest.z][dest.x];
      const added = Math.min(carrying, MAX_SERVING_STOCK - (cell.mealStock ?? 0));
      cell.mealStock = Math.min(MAX_SERVING_STOCK, (cell.mealStock ?? 0) + carrying);
      cook.cookCarryMeals = 0;
      cook.cookStage = 'idle';
      cook.state = 'cooking';
      cook.thought = `Stocked Serving Table (+${added > 0 ? added : carrying} meals)`;
      cook.actionTimer = 4;
      return;
    }
    cook.path = findPath(ctx.grid, here, dest);
    cook.state = 'cooking';
    cook.thought = `Carrying ${carrying} meals to Canteen`;
    return;
  }

  // Finished cooking on stove -> carry batch to canteen
  if (cook.cookStage === 'to_stove' && carrying > 0) {
    cook.cookStage = 'to_serving';
    const sortedTables = [...servingTables].sort((a, b) => {
      const sa = ctx.grid[a.floor]?.[a.z]?.[a.x]?.mealStock ?? 0;
      const sb = ctx.grid[b.floor]?.[b.z]?.[b.x]?.mealStock ?? 0;
      return sa !== sb ? sa - sb : dist3(here, a) - dist3(here, b);
    });
    cook.path = findPath(ctx.grid, here, sortedTables[0]);
    cook.state = 'cooking';
    cook.thought = `Carrying ${carrying} meals to Canteen`;
    return;
  }

  // Need to cook more meals?
  if (totalMeals < targetStock || cook.cookStage === 'to_fridge' || cook.cookStage === 'to_stove') {
    if (!cook.cookStage || cook.cookStage === 'idle') {
      if (hasFridge) {
        cook.cookStage = 'to_fridge';
        const fridge = [...activeFridges].sort((a, b) => dist3(here, a) - dist3(here, b))[0];
        if (sameFloorDist(cook, fridge) > 1.4) {
          cook.path = findPath(ctx.grid, here, fridge);
        }
        cook.state = 'cooking';
        cook.thought = 'Fetching ingredients from Fridge';
        cook.actionTimer = 4;
        return;
      }
      cook.cookStage = 'to_stove';
    }

    if (cook.cookStage === 'to_fridge') {
      cook.cookStage = 'to_stove';
    }

    if (cook.cookStage === 'to_stove') {
      const stove = [...activeStoves].sort((a, b) => dist3(here, a) - dist3(here, b))[0];
      if (sameFloorDist(cook, stove) <= 1.4) {
        cook.cookCarryMeals = COOK_BATCH_SIZE;
        cook.state = 'cooking';
        cook.thought = hasFridge
          ? 'Cooking hot meals on Stove'
          : 'Cooking slowly (add powered Fridge!)';
        cook.actionTimer = hasFridge ? 7 : 14;
        return;
      }
      cook.path = findPath(ctx.grid, here, stove);
      cook.state = 'cooking';
      cook.thought = 'Heading to Stove to cook';
      return;
    }
  }

  // Canteen is stocked: tidy/prep in kitchen
  const prepSpots = [...activeStoves, ...activeFridges];
  if (prepSpots.length > 0) {
    const pick = prepSpots[Math.floor(Math.random() * prepSpots.length)];
    cook.path = findPath(ctx.grid, here, pick);
    cook.state = 'cooking';
    cook.thought =
      currentRegime === 'EAT'
        ? `Canteen stocked (${totalMeals} meals) — monitoring`
        : 'Kitchen stocked — prepping next shift';
    cook.actionTimer = 12;
  }
}

export function assignInmateEatGoal(
  ctx: SimContext,
  inmate: Inmate,
  here: GridCoord,
  inmateCanEnter: (cell: CellData) => boolean,
  validMasks: Uint8Array[],
  mealQual: MealQuality
): boolean {
  const servingTables = collectZoneFurniture(ctx.grid, validMasks, 'canteen', [
    'serving_table',
  ]).filter((s) => {
    const c = ctx.grid[s.floor]?.[s.z]?.[s.x];
    return Boolean(c && isWalkableTile(c.tile) && inmateCanEnter(c));
  });

  // Step 1: Acquire a hot meal tray from a stocked Serving Table
  if (!inmate.hasMealTray) {
    if (servingTables.length === 0) {
      const anyCanteen = collectZoneTiles(ctx.grid, validMasks, 'canteen').filter((t) =>
        inmateCanEnter(ctx.grid[t.floor][t.z][t.x])
      );
      if (anyCanteen.length > 0 && sameFloorDist(here, anyCanteen[0]) > 2) {
        inmate.path = findPath(ctx.grid, here, anyCanteen[0], 1200, inmateCanEnter);
        inmate.status = 'walking';
      }
      inmate.thought = 'No Serving Table in Canteen!';
      return true;
    }

    const stocked = servingTables
      .filter((s) => (ctx.grid[s.floor]?.[s.z]?.[s.x]?.mealStock ?? 0) > 0)
      .sort((a, b) => dist3(here, a) - dist3(here, b));

    if (stocked.length === 0) {
      const nearestTable = [...servingTables].sort((a, b) => dist3(here, a) - dist3(here, b))[0];
      if (sameFloorDist(here, nearestTable) > 1.5) {
        inmate.path = findPath(ctx.grid, here, nearestTable, 1200, inmateCanEnter);
        inmate.status = 'walking';
      }
      inmate.thought = 'No food stocked — Kitchen & Cook needed!';
      return true;
    }

    const pick = stocked[0];
    if (sameFloorDist(here, pick) <= 1.2) {
      const cell = ctx.grid[pick.floor][pick.z][pick.x];
      cell.mealStock = Math.max(0, (cell.mealStock ?? 0) - 1);
      inmate.hasMealTray = true;
      // Fall through to Step 2 immediately to find a seat
    } else {
      inmate.path = findPath(ctx.grid, here, pick, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = 'Getting a tray at Serving Table';
      return true;
    }
  }

  // Step 2: Carry meal tray to least-crowded Table/Bench in an enclosed Canteen
  const seats = collectZoneFurniture(ctx.grid, validMasks, 'canteen', ['table', 'bench']).filter(
    (s) => {
      const c = ctx.grid[s.floor]?.[s.z]?.[s.x];
      return Boolean(c && isWalkableTile(c.tile) && inmateCanEnter(c));
    }
  );

  if (seats.length === 0) {
    inmate.status = 'eating';
    inmate.thought = 'Eating standing up — add Tables/Benches!';
    inmate.actionTimer = 20;
    return true;
  }

  const scoredSeats = seats
    .map((s) => {
      const occupants = ctx.inmates.filter(
        (other) =>
          other.id !== inmate.id &&
          other.floor === s.floor &&
          Math.abs(Math.round(other.x) - s.x) === 0 &&
          Math.abs(Math.round(other.z) - s.z) === 0
      ).length;
      return { coord: s, score: occupants * 12 + dist3(here, s) };
    })
    .sort((a, b) => a.score - b.score);

  const seat = scoredSeats[0].coord;
  if (sameFloorDist(here, seat) <= 1.2) {
    inmate.status = 'eating';
    inmate.thought =
      mealQual === 'high'
        ? 'Enjoying a hot meal'
        : mealQual === 'low'
        ? 'Picking at mystery slop...'
        : 'Eating prison food';
    inmate.actionTimer = 20;
    return true;
  }

  inmate.path = findPath(ctx.grid, here, seat, 1200, inmateCanEnter);
  inmate.status = 'walking';
  inmate.thought = 'Carrying meal tray to table';
  return true;
}

export function stepInmateKitchenJob(
  ctx: SimContext,
  inmate: Inmate,
  index: FacilityIndex,
  dtRealSec: number,
  dtGameMin: number,
  speedMultiplier: number,
  inmateCanEnter: (cell: CellData) => boolean,
  moveAlongPath: (
    entity: { floor: number; x: number; z: number; facing: number; path: GridCoord[] },
    speedTilesPerSec: number,
    dtSec: number,
    beforeStep?: (next: GridCoord) => boolean
  ) => boolean
): boolean {
  const BATCH = 3;
  const beforeStep = (next: GridCoord) => {
    const ok = tryOpenDoorForEntity(
      ctx,
      next,
      { kind: 'inmate', inmate, regime: 'WORK' },
      index.utilNet
    );
    if (!ok) {
      inmate.waitingDoor = { ...next };
      inmate.status = 'waiting_door';
      inmate.thought = 'Waiting for Guard to open door';
    }
    return ok;
  };

  if (inmate.path.length > 0) {
    moveAlongPath(inmate, 2.2 * speedMultiplier, dtRealSec, beforeStep);
    inmate.status = 'working';
    ctx.budget += (10 / 60) * dtGameMin;
    return true;
  }
  if (inmate.actionTimer > 0) {
    inmate.actionTimer -= dtGameMin;
    inmate.status = 'working';
    ctx.budget += (10 / 60) * dtGameMin;
    if (inmate.actionTimer > 0) return true;
  }

  const here: GridCoord = {
    floor: inmate.floor,
    x: Math.round(inmate.x),
    z: Math.round(inmate.z),
  };

  const allStoves = collectZoneFurniture(ctx.grid, index.validMasks, 'kitchen', ['stove']).filter(
    (s) => inmateCanEnter(ctx.grid[s.floor][s.z][s.x])
  );
  if (allStoves.length === 0) {
    inmate.thought = 'Kitchen job: Need enclosed Kitchen with Stove!';
    inmate.cookStage = 'idle';
    return false;
  }

  const activeStoves = allStoves.filter(
    (s) =>
      isTilePowered(index.utilNet, s.floor, s.x, s.z, index.gridW) &&
      isTileWatered(index.utilNet, s.floor, s.x, s.z, index.gridW)
  );
  if (activeStoves.length === 0) {
    inmate.thought = 'Kitchen needs Power & Water!';
    inmate.cookStage = 'idle';
    return false;
  }

  const { totalMeals, servingTables } = countCanteenMeals(ctx.grid, index.validMasks);
  const reachableTables = servingTables.filter((s) =>
    inmateCanEnter(ctx.grid[s.floor][s.z][s.x])
  );
  if (reachableTables.length === 0) {
    inmate.thought = 'Need a Serving Table in an enclosed Canteen!';
    inmate.cookStage = 'idle';
    return false;
  }

  const activeFridges = collectZoneFurniture(ctx.grid, index.validMasks, 'kitchen', [
    'fridge',
  ]).filter(
    (s) =>
      inmateCanEnter(ctx.grid[s.floor][s.z][s.x]) &&
      isTilePowered(index.utilNet, s.floor, s.x, s.z, index.gridW) &&
      isTileWatered(index.utilNet, s.floor, s.x, s.z, index.gridW)
  );
  const hasFridge = activeFridges.length > 0;
  const targetStock = Math.max(ctx.inmates.length * 2, 8);
  const carrying = inmate.cookCarryMeals ?? 0;

  if (inmate.cookStage === 'to_serving' && carrying > 0) {
    const sorted = [...reachableTables].sort((a, b) => {
      const sa = ctx.grid[a.floor]?.[a.z]?.[a.x]?.mealStock ?? 0;
      const sb = ctx.grid[b.floor]?.[b.z]?.[b.x]?.mealStock ?? 0;
      return sa !== sb ? sa - sb : dist3(here, a) - dist3(here, b);
    });
    const dest = sorted[0];
    if (sameFloorDist(inmate, dest) <= 1.4) {
      const cell = ctx.grid[dest.floor][dest.z][dest.x];
      const added = Math.min(carrying, MAX_SERVING_STOCK - (cell.mealStock ?? 0));
      cell.mealStock = Math.min(MAX_SERVING_STOCK, (cell.mealStock ?? 0) + carrying);
      inmate.cookCarryMeals = 0;
      inmate.cookStage = 'idle';
      inmate.status = 'working';
      inmate.thought = `Stocked Serving Table (+${added > 0 ? added : carrying} meals)`;
      inmate.actionTimer = 4;
      return true;
    }
    inmate.path = findPath(ctx.grid, here, dest, 1200, inmateCanEnter);
    inmate.status = 'working';
    inmate.thought = `Carrying ${carrying} meals to Canteen`;
    return true;
  }

  if (inmate.cookStage === 'to_stove' && carrying > 0) {
    inmate.cookStage = 'to_serving';
    const sorted = [...reachableTables].sort((a, b) => {
      const sa = ctx.grid[a.floor]?.[a.z]?.[a.x]?.mealStock ?? 0;
      const sb = ctx.grid[b.floor]?.[b.z]?.[b.x]?.mealStock ?? 0;
      return sa !== sb ? sa - sb : dist3(here, a) - dist3(here, b);
    });
    inmate.path = findPath(ctx.grid, here, sorted[0], 1200, inmateCanEnter);
    inmate.status = 'working';
    inmate.thought = `Carrying ${carrying} meals to Canteen`;
    return true;
  }

  if (totalMeals < targetStock || inmate.cookStage === 'to_fridge' || inmate.cookStage === 'to_stove') {
    if (!inmate.cookStage || inmate.cookStage === 'idle') {
      if (hasFridge) {
        inmate.cookStage = 'to_fridge';
        const fridge = [...activeFridges].sort((a, b) => dist3(here, a) - dist3(here, b))[0];
        if (sameFloorDist(inmate, fridge) > 1.4) {
          inmate.path = findPath(ctx.grid, here, fridge, 1200, inmateCanEnter);
        }
        inmate.status = 'working';
        inmate.thought = 'Fetching ingredients (Kitchen job)';
        inmate.actionTimer = 4;
        return true;
      }
      inmate.cookStage = 'to_stove';
    }

    if (inmate.cookStage === 'to_fridge') {
      inmate.cookStage = 'to_stove';
    }

    if (inmate.cookStage === 'to_stove') {
      const stove = [...activeStoves].sort((a, b) => dist3(here, a) - dist3(here, b))[0];
      if (sameFloorDist(inmate, stove) <= 1.4) {
        inmate.cookCarryMeals = BATCH;
        inmate.status = 'working';
        inmate.thought = hasFridge
          ? 'Cooking hot meals (Kitchen job)'
          : 'Cooking slowly — add Fridge (Kitchen job)';
        inmate.actionTimer = hasFridge ? 8 : 14;
        return true;
      }
      inmate.path = findPath(ctx.grid, here, stove, 1200, inmateCanEnter);
      inmate.status = 'working';
      inmate.thought = 'Heading to Stove (Kitchen job)';
      return true;
    }
  }

  // Kitchen already stocked: tidy prep area
  const prepSpots = [...activeStoves, ...activeFridges];
  if (prepSpots.length > 0) {
    const pick = prepSpots[Math.floor(Math.random() * prepSpots.length)];
    inmate.path = findPath(ctx.grid, here, pick, 1200, inmateCanEnter);
    inmate.status = 'working';
    inmate.thought = 'Prepping & tidying Kitchen (Kitchen job)';
    inmate.actionTimer = 10;
    return true;
  }

  return false;
}
