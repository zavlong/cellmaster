import {
  CellData,
  FloorLine,
  FurnitureType,
  GameNotification,
  GridCoord,
  Inmate,
  NUM_FLOORS,
  PlayerControlState,
  PrisonConfig,
  PrisonRules,
  PrisonStats,
  RegimeActivity,
  RemoteWireLink,
  SectorAccess,
  SecurityLevel,
  StaffMember,
  ZoneType,
} from '../types/prison';
import { findPath } from './pathfinding';
import { isBareGroundTile, isDoorTile, isWalkableTile, requiresBareGround } from './catalog';
import {
  canInmateBeAssignedCell,
  canInmateEnterCell,
  getEffectiveCellAccess,
} from './securityAccess';
import {
  computeValidIndoorZoneMask,
  evaluateCellRoomAt,
  isOutdoorZone,
  isRoomBarrier,
} from './cellRooms';
import {
  computeUtilityNetworks,
  getFurnitureUtilityNeed,
  isTilePowered,
  isTileWatered,
  UtilityNetworkState,
} from './utilities';
import { getFacilityIndex } from './ai/spatialIndex';
import {
  canInmatePathThrough,
  getControllerDoorMode,
  getEffectiveDoorLockMode,
  stepDoorTimers,
  tryOpenDoorForEntity,
} from './ai/securityDoors';
import { initNewIntakeInmate, isInmateInIntake } from './ai/intakePipeline';
import {
  computeInmateSuppression,
  cuffInmateForPunishment,
  stepGuardAI,
} from './ai/securitySystem';
import {
  assignInmateEatGoal,
  countCanteenMeals,
  stepCookAI,
  stepInmateKitchenJob,
} from './ai/kitchenSystem';
import { stepFacilityDirt, stepMaintenanceWorker } from './ai/maintenanceSystem';
import {
  getJobTargetsFilter,
  resolveEffectiveWorkJob,
  syncJobQuotas,
} from './ai/inmateJobs';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface SimContext {
  grid: CellData[][][];
  inmates: Inmate[];
  staff: StaffMember[];
  rules: PrisonRules;
  config: PrisonConfig;
  gameMinutes: number; // total minutes since Day 1 00:00 (starts at 7*60 = 420)
  budget: number;
  incidentsToday: number;
  notifications: GameNotification[];
  nextIdCounter: number;
  floorLines: FloorLine[];
  wireLinks: RemoteWireLink[];
  dirtyTiles?: GridCoord[];
  doorCloseTimers?: Record<string, number>;
  intakeTipShown?: boolean;
  noGuardWarningCooldown?: number;
  utilityAlertCooldown?: number;
  canteenAlertCooldown?: number;
  playerControl?: PlayerControlState | null;
}

export function formatGameTime(totalMinutes: number): {
  day: number;
  hour: number;
  minute: number;
  timeStr: string;
} {
  const m = Math.floor(totalMinutes);
  const day = Math.floor(m / 1440) + 1;
  const dayMin = m % 1440;
  const hour = Math.floor(dayMin / 60);
  const minute = dayMin % 60;
  const hh = hour.toString().padStart(2, '0');
  const mm = minute.toString().padStart(2, '0');
  return { day, hour, minute, timeStr: `Day ${day} · ${hh}:${mm}` };
}

export function pushNotification(
  ctx: SimContext,
  message: string,
  severity: GameNotification['severity'] = 'info'
) {
  const { timeStr } = formatGameTime(ctx.gameMinutes);
  ctx.notifications.unshift({
    id: `notif-${++ctx.nextIdCounter}`,
    timeStr,
    message,
    severity,
  });
  if (ctx.notifications.length > 35) {
    ctx.notifications.length = 35;
  }
}

function isCellWorkFunctional(cell: CellData): boolean {
  if (cell.furnitureList && cell.furnitureList.length > 0) {
    for (const item of cell.furnitureList) {
      if (requiresBareGround(item.type)) {
        return cell.floor === 0 && isBareGroundTile(cell.floorTile);
      }
    }
  } else if (requiresBareGround(cell.furniture)) {
    return cell.floor === 0 && isBareGroundTile(cell.floorTile);
  }
  return true;
}

function isCellUtilityReady(
  cell: CellData,
  net: UtilityNetworkState,
  gridW: number
): boolean {
  const powered = isTilePowered(net, cell.floor, cell.x, cell.z, gridW);
  const watered = isTileWatered(net, cell.floor, cell.x, cell.z, gridW);

  if (cell.zone === 'kitchen' || cell.zone === 'laundry') {
    if (!powered || !watered) return false;
  } else if (cell.zone === 'shower') {
    if (!watered) return false;
  }

  const checkItem = (t: FurnitureType) => {
    const need = getFurnitureUtilityNeed(t);
    if (need === 'both') return powered && watered;
    if (need === 'power') return powered;
    if (need === 'water') return watered;
    return true;
  };

  if (cell.furnitureList && cell.furnitureList.length > 0) {
    return cell.furnitureList.every((item) => checkItem(item.type));
  }
  return checkItem(cell.furniture);
}

export function buildValidZoneMasks(grid: CellData[][][]): Uint8Array[] {
  const masks: Uint8Array[] = [];
  for (let f = 0; f < NUM_FLOORS; f++) {
    masks.push(grid[f] ? computeValidIndoorZoneMask(grid[f]) : new Uint8Array(0));
  }
  return masks;
}

export function findNearestTargets(
  grid: CellData[][][],
  from: GridCoord,
  opts: {
    furniture?: FurnitureType[];
    zone?: ZoneType[];
    sector?: SectorAccess[];
    canEnter?: (cell: CellData) => boolean;
    validMasks?: Uint8Array[];
    requireBoth?: boolean;
    avoidOccupiedBy?: Inmate[];
  }
): GridCoord[] {
  const gridH = grid[0]?.length ?? 32;
  const gridW = grid[0]?.[0]?.length ?? 32;
  const matches: Array<{ coord: GridCoord; dist: number }> = [];
  for (let f = 0; f < NUM_FLOORS; f++) {
    const fMask = opts.validMasks?.[f];
    for (let z = 0; z < gridH; z++) {
      for (let x = 0; x < gridW; x++) {
        const c = grid[f][z][x];
        if (!isWalkableTile(c.tile)) continue;
        if (opts.canEnter && !opts.canEnter(c)) continue;
        if (opts.sector && !opts.sector.includes(getEffectiveCellAccess(c))) continue;
        const furnMatch =
          opts.furniture &&
          (opts.furniture.includes(c.furniture) ||
            Boolean(c.furnitureList?.some((fl) => opts.furniture!.includes(fl.type))));
        const zoneMatch =
          opts.zone &&
          c.zone !== 'none' &&
          !isRoomBarrier(c) &&
          opts.zone.includes(c.zone) &&
          (isOutdoorZone(c.zone) || !fMask || fMask[z * gridW + x] === 1);
        const typeMatch =
          opts.furniture && opts.zone && opts.requireBoth
            ? Boolean(furnMatch && zoneMatch)
            : opts.furniture || opts.zone
            ? Boolean(furnMatch || zoneMatch)
            : Boolean(opts.sector);
        if (typeMatch) {
          let occPenalty = 0;
          if (opts.avoidOccupiedBy) {
            for (const o of opts.avoidOccupiedBy) {
              if (o.floor === f && Math.round(o.x) === x && Math.round(o.z) === z) {
                occPenalty += 18;
              }
            }
          }
          const dist =
            Math.abs(x - from.x) +
            Math.abs(z - from.z) +
            Math.abs(f - from.floor) * 8 +
            occPenalty;
          matches.push({ coord: { floor: f, x, z }, dist });
        }
      }
    }
  }
  matches.sort((a, b) => a.dist - b.dist);
  return matches.slice(0, 6).map((m) => m.coord);
}

function countBedsOnCell(c: CellData): number {
  if (c.furnitureList && c.furnitureList.length > 0) {
    let beds = 0;
    for (const item of c.furnitureList) {
      if (item.type === 'bed') {
        beds += item.style === 'bunk' ? 2 : 1;
      }
    }
    return beds;
  }
  if (c.furniture === 'bed') {
    return c.furnitureStyle === 'bunk' ? 2 : 1;
  }
  return 0;
}

export function countCellCapacity(grid: CellData[][][]): number {
  const gridH = grid[0]?.length ?? 32;
  const gridW = grid[0]?.[0]?.length ?? 32;
  let beds = 0;
  for (let f = 0; f < NUM_FLOORS; f++) {
    const mask = computeValidIndoorZoneMask(grid[f]);
    for (let z = 0; z < gridH; z++) {
      for (let x = 0; x < gridW; x++) {
        if (mask[z * gridW + x] !== 1) continue;
        const c = grid[f][z][x];
        if (c.zone === 'cell') {
          const acc = getEffectiveCellAccess(c);
          if (acc === 'shared' || acc === 'min' || acc === 'med' || acc === 'max') {
            beds += countBedsOnCell(c);
          }
        }
      }
    }
  }
  return beds;
}

function findFreeCellForSecurity(
  ctx: SimContext,
  security: SecurityLevel,
  excludeInmateId?: string,
  validMasks?: Uint8Array[]
): GridCoord | null {
  const gridH = ctx.grid[0]?.length ?? 32;
  const gridW = ctx.grid[0]?.[0]?.length ?? 32;
  const masks = validMasks ?? buildValidZoneMasks(ctx.grid);
  const occupancy = new Map<string, number>();
  for (const inm of ctx.inmates) {
    if (inm.id === excludeInmateId || !inm.assignedCell) continue;
    const key = `${inm.assignedCell.floor},${inm.assignedCell.x},${inm.assignedCell.z}`;
    occupancy.set(key, (occupancy.get(key) ?? 0) + 1);
  }

  let sharedFallback: GridCoord | null = null;
  for (let f = 0; f < NUM_FLOORS; f++) {
    const fMask = masks[f];
    for (let z = 0; z < gridH; z++) {
      for (let x = 0; x < gridW; x++) {
        if (fMask[z * gridW + x] !== 1) continue;
        const c = ctx.grid[f][z][x];
        if (!canInmateBeAssignedCell(security, c)) continue;
        const cap = countBedsOnCell(c);
        if (cap <= 0) continue;
        const occ = occupancy.get(`${f},${x},${z}`) ?? 0;
        if (occ >= cap) continue;
        if (getEffectiveCellAccess(c) === security) {
          return { floor: f, x, z };
        }
        if (!sharedFallback) {
          sharedFallback = { floor: f, x, z };
        }
      }
    }
  }
  return sharedFallback;
}

export function computeStats(ctx: SimContext): PrisonStats {
  const guardCount = ctx.staff.filter((s) => s.role === 'guard').length;
  const cookCount = ctx.staff.filter((s) => s.role === 'cook').length;
  const janitorCount = ctx.staff.filter((s) => s.role === 'janitor').length;
  const doctorCount = ctx.staff.filter((s) => s.role === 'doctor').length;

  const inmateCount = ctx.inmates.length;
  const dailyIncome = inmateCount * 150 + 250; // base state grant + per-inmate
  const mealCostOf = (q: 'low' | 'medium' | 'high') =>
    q === 'high' ? 10 : q === 'medium' ? 5 : 2;
  const totalMealCost = ctx.inmates.reduce((acc, inm) => {
    const q = ctx.rules.securityRules?.[inm.security]?.mealQuality ?? ctx.rules.mealQuality;
    return acc + mealCostOf(q);
  }, 0);
  const dailyExpense =
    guardCount * 120 +
    cookCount * 90 +
    janitorCount * 75 +
    doctorCount * 160 +
    totalMealCost;

  const avgMood =
    inmateCount > 0
      ? Math.round(
          ctx.inmates.reduce((acc, i) => acc + i.mood, 0) / inmateCount
        )
      : 100;

  const utilNet = computeUtilityNetworks(ctx.grid);

  return {
    budget: Math.round(ctx.budget),
    dailyIncome,
    dailyExpense,
    capacity: countCellCapacity(ctx.grid),
    inmateCount,
    guardCount,
    cookCount,
    janitorCount,
    doctorCount,
    avgMood,
    incidentsToday: ctx.incidentsToday,
    powerUsedKw: utilNet.powerUsedKw,
    powerCapKw: utilNet.powerCapKw,
    waterUsed: utilNet.waterUsed,
    waterCap: utilNet.waterCap,
  };
}

export function applyInfraction(
  ctx: SimContext,
  inm: Inmate,
  infractionId: string,
  reason: string
) {
  inm.misbehaviorCount += 1;
  const inf = ctx.rules.infractions?.[infractionId];
  const secRules = ctx.rules.securityRules?.[inm.security];
  let pLabel = 'lockdown';
  let pHours = secRules?.punishmentLockdownHours ?? ctx.rules.punishmentLockdownHours;
  if (inf && inf.punishment !== 'none' && inf.hours > 0) {
    inm.punishmentType = inf.punishment;
    inm.punishmentTimer = inf.hours * 60;
    pLabel = inf.punishment;
    pHours = inf.hours;
  } else if (!inf) {
    const solHrs = secRules?.punishmentSolitaryHours ?? ctx.rules.punishmentSolitaryHours;
    inm.punishmentType = solHrs > 0 ? 'solitary' : 'lockdown';
    pHours = solHrs > 0 ? solHrs : pHours;
    inm.punishmentTimer = pHours * 60;
    pLabel = inm.punishmentType;
  }
  inm.infractionLog = [
    ...(inm.infractionLog ?? []),
    {
      timeStr: formatGameTime(ctx.gameMinutes).timeStr,
      reason,
      punishment: pLabel,
      hours: pHours,
    },
  ];
  ctx.incidentsToday += 1;
}

function moveEntityAlongPath(
  entity: { floor: number; x: number; z: number; facing: number; path: GridCoord[] },
  speedTilesPerSec: number,
  dtSec: number,
  beforeStep?: (next: GridCoord) => boolean
): boolean {
  if (entity.path.length === 0) return true; // arrived

  const next = entity.path[0];
  if (beforeStep && !beforeStep(next)) {
    return false;
  }
  if (next.floor !== entity.floor) {
    // Transition floor at stairs
    entity.floor = next.floor;
    entity.x = next.x;
    entity.z = next.z;
    entity.path.shift();
    return entity.path.length === 0;
  }

  const dx = next.x - entity.x;
  const dz = next.z - entity.z;
  const dist = Math.hypot(dx, dz);
  const step = speedTilesPerSec * dtSec;

  if (dist <= step || dist < 0.02) {
    entity.x = next.x;
    entity.z = next.z;
    entity.path.shift();
  } else {
    entity.x += (dx / dist) * step;
    entity.z += (dz / dist) * step;
    entity.facing = Math.atan2(dx, dz);
  }
  return entity.path.length === 0;
}

function assignInmateGoal(
  ctx: SimContext,
  inmate: Inmate,
  regime: RegimeActivity,
  utilNet: UtilityNetworkState,
  validMasks: Uint8Array[]
) {
  const gridW = ctx.grid[0]?.[0]?.length ?? 32;
  const here: GridCoord = {
    floor: inmate.floor,
    x: Math.round(inmate.x),
    z: Math.round(inmate.z),
  };

  // Punished or emergency lockdown overrides regime
  const secRules = ctx.rules.securityRules?.[inmate.security];
  const solitaryHrs = secRules?.punishmentSolitaryHours ?? ctx.rules.punishmentSolitaryHours;
  const mealQual = secRules?.mealQuality ?? ctx.rules.mealQuality;
  const inmateCanEnter = (c: CellData) => canInmatePathThrough(inmate, c, false, ctx, utilNet);

  // Allow urgent in-cell toilet / sink use during lockup, sleep, or punishment
  const isConfined =
    ctx.rules.emergencyLockdown ||
    inmate.punishmentTimer > 0 ||
    regime === 'LOCKUP' ||
    regime === 'SLEEP';
  if (isConfined) {
    if (inmate.needs.bladder < 35) {
      const localToilets = findNearestTargets(ctx.grid, here, {
        furniture: ['toilet'],
        canEnter: inmateCanEnter,
        avoidOccupiedBy: ctx.inmates,
      }).filter(
        (t) =>
          t.floor === here.floor &&
          Math.abs(t.x - here.x) <= 3 &&
          Math.abs(t.z - here.z) <= 3 &&
          isTileWatered(utilNet, t.floor, t.x, t.z, gridW)
      );
      if (localToilets.length > 0) {
        const t = localToilets[0];
        if (t.x === here.x && t.z === here.z) {
          inmate.status = 'using_toilet';
          inmate.thought = 'Using cell toilet';
          inmate.actionTimer = 8;
          return;
        }
        inmate.path = findPath(ctx.grid, here, t, 400, inmateCanEnter);
        inmate.status = 'walking';
        inmate.thought = 'Heading to cell toilet';
        return;
      }
    }
    if (inmate.needs.hygiene < 30 && regime === 'LOCKUP' && inmate.punishmentTimer <= 0) {
      const localSinks = findNearestTargets(ctx.grid, here, {
        furniture: ['sink'],
        canEnter: inmateCanEnter,
      }).filter(
        (t) =>
          t.floor === here.floor &&
          Math.abs(t.x - here.x) <= 3 &&
          Math.abs(t.z - here.z) <= 3 &&
          isTileWatered(utilNet, t.floor, t.x, t.z, gridW)
      );
      if (localSinks.length > 0) {
        const s = localSinks[0];
        if (s.x === here.x && s.z === here.z) {
          inmate.status = 'showering';
          inmate.thought = 'Washing up at cell sink';
          inmate.actionTimer = 10;
          return;
        }
        inmate.path = findPath(ctx.grid, here, s, 400, inmateCanEnter);
        inmate.status = 'walking';
        inmate.thought = 'Washing up at cell sink';
        return;
      }
    }
  }

  if (ctx.rules.emergencyLockdown) {
    if (inmate.assignedCell) {
      const c = inmate.assignedCell;
      if (c.floor === here.floor && Math.abs(c.x - here.x) <= 1 && Math.abs(c.z - here.z) <= 1) {
        inmate.status = 'lockdown';
        inmate.thought = 'Emergency Lockdown!';
        return;
      }
      inmate.path = findPath(ctx.grid, here, c, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = 'Returning to cell (Emergency Lockdown)';
      return;
    }
  }

  let effectiveRegime = regime;
  if (inmate.punishmentTimer > 0) {
    const pType = inmate.punishmentType ?? (solitaryHrs > 0 ? 'solitary' : 'lockdown');
    const customPun = ctx.rules.customPunishments?.find((cp) => cp.id === pType);
    const pSchedule =
      pType !== 'none'
        ? customPun?.regime ?? ctx.rules.punishmentRegimes?.[pType]
        : undefined;
    const currentHour = Math.floor((ctx.gameMinutes % 1440) / 60);
    const scheduledAct = pSchedule?.[currentHour] ?? 'LOCKUP';

    if (scheduledAct === 'LOCKUP' || scheduledAct === 'SLEEP') {
      const punSpots = findNearestTargets(ctx.grid, here, {
        sector: [pType],
        canEnter: inmateCanEnter,
        validMasks,
      });
      if (punSpots.length > 0) {
        const preferred =
          punSpots.find((pt) => {
            const cell = ctx.grid[pt.floor][pt.z][pt.x];
            return cell.zone === 'solitary' || cell.zone === 'cell';
          }) ?? punSpots[0];
        if (preferred.floor === here.floor && preferred.x === here.x && preferred.z === here.z) {
          inmate.status =
            pType === 'solitary'
              ? 'solitary'
              : scheduledAct === 'SLEEP'
              ? 'sleeping'
              : 'lockdown';
          inmate.thought = customPun
            ? `Serving ${customPun.label}...`
            : pType === 'solitary'
            ? 'Serving solitary confinement...'
            : pType === 'restricted'
            ? 'Serving restricted confinement...'
            : 'Serving lockdown punishment...';
          return;
        }
        inmate.path = findPath(ctx.grid, here, preferred, 1200, inmateCanEnter);
        inmate.status = 'walking';
        inmate.thought = customPun ? `Escorted to ${customPun.label}` : `Escorted to ${pType}`;
        return;
      }

      if (inmate.assignedCell) {
        const c = inmate.assignedCell;
        if (c.floor === here.floor && Math.abs(c.x - here.x) <= 1 && Math.abs(c.z - here.z) <= 1) {
          inmate.status = scheduledAct === 'SLEEP' ? 'sleeping' : 'lockdown';
          inmate.thought = customPun
            ? `Serving ${customPun.label}`
            : pType === 'restricted'
            ? 'Restricted lockup (privileges revoked)'
            : 'Serving cell lockdown';
          return;
        }
        inmate.path = findPath(ctx.grid, here, c, 1200, inmateCanEnter);
        inmate.status = 'walking';
        inmate.thought = 'Returning to cell (Punishment)';
        return;
      }
    }

    effectiveRegime = scheduledAct;
  }

  // Follow Regime
  if (effectiveRegime === 'SLEEP' || effectiveRegime === 'LOCKUP') {
    if (inmate.assignedCell) {
      const c = inmate.assignedCell;
      if (c.floor === here.floor && Math.abs(c.x - here.x) <= 1 && Math.abs(c.z - here.z) <= 1) {
        inmate.status = effectiveRegime === 'SLEEP' ? 'sleeping' : 'lockdown';
        inmate.thought = effectiveRegime === 'SLEEP' ? 'Sleeping in bunk' : 'In cell for lockup';
        inmate.actionTimer = 25;
        return;
      }
      inmate.path = findPath(ctx.grid, here, c, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = effectiveRegime === 'SLEEP' ? 'Heading to bunk' : 'Heading to cell';
      return;
    }
  }

  if (effectiveRegime === 'EAT') {
    assignInmateEatGoal(ctx, inmate, here, inmateCanEnter, validMasks, mealQual);
    return;
  }

  if (effectiveRegime === 'SHOWER') {
    const allShowers = findNearestTargets(ctx.grid, here, {
      furniture: ['showerhead', 'shower_stall'],
      zone: ['shower'],
      requireBoth: true,
      canEnter: inmateCanEnter,
      validMasks,
      avoidOccupiedBy: ctx.inmates,
    });
    const showers = allShowers.filter((s) =>
      isTileWatered(utilNet, s.floor, s.x, s.z, gridW)
    );
    if (showers.length > 0) {
      const pick = showers[0];
      if (pick.floor === here.floor && pick.x === here.x && pick.z === here.z) {
        inmate.status = 'showering';
        inmate.thought = 'Taking a shower';
        inmate.actionTimer = 18;
        return;
      }
      inmate.path = findPath(ctx.grid, here, pick, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = 'Heading to Showers';
      return;
    }
    inmate.thought =
      allShowers.length > 0
        ? 'Showers have no water — connect Water Pipes!'
        : 'Showers need Water & Showerheads!';
    return;
  }

  if (effectiveRegime === 'YARD') {
    const yardSpots = findNearestTargets(ctx.grid, here, {
      furniture: ['weight_bench', 'bench'],
      zone: ['yard'],
      canEnter: inmateCanEnter,
      validMasks,
      avoidOccupiedBy: ctx.inmates,
    });
    if (yardSpots.length > 0) {
      const pick = yardSpots[Math.floor(Math.random() * Math.min(3, yardSpots.length))];
      if (pick.floor === here.floor && pick.x === here.x && pick.z === here.z) {
        inmate.status = 'exercising';
        inmate.thought =
          ctx.grid[pick.floor][pick.z][pick.x].furniture === 'weight_bench'
            ? 'Lifting weights in the yard'
            : 'Working out in the yard';
        inmate.actionTimer = 25;
        return;
      }
      inmate.path = findPath(ctx.grid, here, pick, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = 'Heading to the Yard';
      return;
    }
  }

  // Injured or distressed inmates seek Infirmary care
  const inmHp = inmate.health ?? 100;
  if (
    inmHp < 60 ||
    ((inmHp < 85 || inmate.mood < 45) &&
      (effectiveRegime === 'FREETIME' || effectiveRegime === 'YARD'))
  ) {
    const medSpots = findNearestTargets(ctx.grid, here, {
      furniture: ['medical_bed', 'exam_table'],
      zone: ['infirmary'],
      requireBoth: true,
      canEnter: inmateCanEnter,
      validMasks,
      avoidOccupiedBy: ctx.inmates,
    });
    if (medSpots.length > 0) {
      const m = medSpots[0];
      if (m.floor === here.floor && m.x === here.x && m.z === here.z) {
        inmate.status = 'relaxing';
        inmate.thought = 'Resting in the Infirmary';
        inmate.actionTimer = 22;
        return;
      }
      inmate.path = findPath(ctx.grid, here, m, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = 'Visiting Infirmary for care';
      return;
    }
  }

  // FREETIME / WORK / Fallback: address lowest need
  const n = inmate.needs;
  if (n.bladder < 35) {
    const toilets = findNearestTargets(ctx.grid, here, {
      furniture: ['toilet', 'sink'],
      canEnter: inmateCanEnter,
    }).filter((s) => isTileWatered(utilNet, s.floor, s.x, s.z, gridW));
    if (toilets.length > 0) {
      const t = toilets[0];
      if (t.floor === here.floor && t.x === here.x && t.z === here.z) {
        inmate.status = 'using_toilet';
        inmate.thought = 'Using the toilet';
        inmate.actionTimer = 8;
        return;
      }
      inmate.path = findPath(ctx.grid, here, t, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = 'Looking for a toilet';
      return;
    }
  }

  if (effectiveRegime === 'WORK') {
    const assignedFilter =
      inmate.assignedJob && inmate.assignedJob !== 'unassigned'
        ? getJobTargetsFilter(inmate.assignedJob)
        : null;
    const allWorkFurniture: FurnitureType[] = [
      'workshop_press',
      'furnace',
      'metal_workbench',
      'sewing_table',
      'table_saw',
      'workbench',
      'washing_machine',
      'dryer',
      'ironing_board',
      'ore_cart',
      'quarry_pit',
      'crop_plot',
      'tree_plot',
      'planter_box',
      'reading_table',
      'stove',
      'serving_table',
    ];
    const allWorkZones: ZoneType[] = [
      'workshop',
      'laundry',
      'library',
      'mines',
      'farm',
      'garden',
      'kitchen',
    ];
    let rawSpots = assignedFilter
      ? findNearestTargets(ctx.grid, here, {
          furniture: assignedFilter.furniture,
          zone: assignedFilter.zone,
          canEnter: inmateCanEnter,
          validMasks,
        })
      : [];
    if (rawSpots.length === 0) {
      rawSpots = findNearestTargets(ctx.grid, here, {
        furniture: allWorkFurniture,
        zone: allWorkZones,
        canEnter: inmateCanEnter,
        validMasks,
      });
    }
    const workSpots = rawSpots.filter((s) => {
      const sc = ctx.grid[s.floor][s.z][s.x];
      return isCellWorkFunctional(sc) && isCellUtilityReady(sc, utilNet, gridW);
    });
    if (workSpots.length > 0) {
      const pick = workSpots[Math.floor(Math.random() * workSpots.length)];
      const destCell = ctx.grid[pick.floor][pick.z][pick.x];
      const workThoughtFor = (c: CellData): string => {
        if (c.furniture === 'quarry_pit') return 'Quarrying stone & ore';
        if (c.furniture === 'furnace') return 'Smelting ore in Furnace';
        if (c.furniture === 'metal_workbench') return 'Fabricating metalwork';
        if (c.furniture === 'sewing_table') return 'Stitching prison textiles';
        if (c.furniture === 'table_saw') return 'Cutting timber on Table Saw';
        if (c.furniture === 'dryer') return 'Running industrial Laundry Dryer';
        if (c.furniture === 'tree_plot') return 'Harvesting orchard/timber trees';
        if (c.zone === 'mines' || c.furniture === 'ore_cart') return 'Excavating ore in Mines';
        if (c.zone === 'workshop' || c.furniture === 'workshop_press' || c.furniture === 'workbench') {
          return 'Operating Workshop equipment';
        }
        if (c.zone === 'laundry' || c.furniture === 'washing_machine' || c.furniture === 'ironing_board') {
          return 'Washing & pressing uniforms';
        }
        if (c.zone === 'farm' || c.furniture === 'crop_plot') return 'Harvesting Farm crops';
        if (c.zone === 'garden' || c.furniture === 'planter_box') return 'Tending therapeutic Garden';
        if (c.zone === 'library' || c.furniture === 'reading_table') return 'Sorting Library books';
        if (c.zone === 'kitchen' || c.furniture === 'stove' || c.furniture === 'serving_table') {
          return 'Assisting in Kitchen';
        }
        return 'Working prison shift';
      };

      if (pick.floor === here.floor && pick.x === here.x && pick.z === here.z) {
        inmate.status = 'working';
        inmate.thought = workThoughtFor(destCell);
        inmate.actionTimer = 25;
        return;
      }
      inmate.path = findPath(ctx.grid, here, pick, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = `Heading to ${destCell.zone !== 'none' ? destCell.zone : 'work'} shift`;
      return;
    }
  }

  if (effectiveRegime === 'CLASS') {
    const classSpots = findNearestTargets(ctx.grid, here, {
      furniture: ['chalkboard', 'reading_table', 'bookshelf', 'simple_desk', 'desk', 'chair'],
      zone: ['classroom', 'library', 'common'],
      canEnter: inmateCanEnter,
      validMasks,
    });
    if (classSpots.length > 0) {
      const pick = classSpots[Math.floor(Math.random() * classSpots.length)];
      if (pick.floor === here.floor && pick.x === here.x && pick.z === here.z) {
        inmate.status = 'studying';
        inmate.thought = 'Attending reform class';
        inmate.actionTimer = 25;
        return;
      }
      inmate.path = findPath(ctx.grid, here, pick, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = 'Heading to Class';
      return;
    }
  }

  if (n.recreation < 55 || effectiveRegime === 'FREETIME') {
    const recSpots = findNearestTargets(ctx.grid, here, {
      furniture: ['tv', 'vending_machine', 'phone', 'bookshelf', 'weight_bench', 'bench'],
      zone: ['common', 'yard'],
      canEnter: inmateCanEnter,
      validMasks,
      avoidOccupiedBy: ctx.inmates,
    });
    if (recSpots.length > 0) {
      const pick = recSpots[Math.floor(Math.random() * Math.min(4, recSpots.length))];
      const destCell = ctx.grid[pick.floor][pick.z][pick.x];
      if (pick.floor === here.floor && pick.x === here.x && pick.z === here.z) {
        inmate.status = 'relaxing';
        if (destCell.furniture === 'phone') {
          inmate.thought = 'Calling family on Payphone';
        } else if (
          (destCell.furniture === 'tv' || destCell.furniture === 'vending_machine') &&
          !isTilePowered(utilNet, pick.floor, pick.x, pick.z, gridW)
        ) {
          inmate.thought = 'TV/Vending needs Power!';
        } else if (destCell.furniture === 'tv') {
          inmate.thought = 'Watching TV in Common Room';
        } else if (destCell.furniture === 'vending_machine') {
          inmate.thought = 'Grabbing a snack';
        } else {
          inmate.thought = 'Hanging out in Common/Yard';
        }
        inmate.actionTimer = 22;
        return;
      }
      inmate.path = findPath(ctx.grid, here, pick, 1200, inmateCanEnter);
      inmate.status = 'walking';
      inmate.thought = 'Heading to Common Room';
      return;
    }
  }

  const gridH = ctx.grid[0]?.length ?? 32;
  // Gentle wander (respecting security/punishment sector boundaries)
  const rx = clamp(here.x + Math.floor(Math.random() * 7) - 3, 2, gridW - 3);
  const rz = clamp(here.z + Math.floor(Math.random() * 7) - 3, 2, gridH - 3);
  const wanderCell = ctx.grid[here.floor][rz][rx];
  if (isWalkableTile(wanderCell.tile) && inmateCanEnter(wanderCell)) {
    inmate.path = findPath(ctx.grid, here, { floor: here.floor, x: rx, z: rz }, 1200, inmateCanEnter);
    inmate.status = 'walking';
    inmate.thought = 'Pacing around';
  }
}

export function stepSimulation(
  ctx: SimContext,
  dtRealSec: number,
  speedMultiplier: number
) {
  if (speedMultiplier <= 0) return;

  // 1x speed = 4 game minutes per real second (1 game hour = 15s)
  const dtGameMin = dtRealSec * 4 * speedMultiplier;
  const prevDay = Math.floor(ctx.gameMinutes / 1440);
  const prevHour = Math.floor((ctx.gameMinutes % 1440) / 60);
  ctx.gameMinutes += dtGameMin;
  const newDay = Math.floor(ctx.gameMinutes / 1440);
  const newHour = Math.floor((ctx.gameMinutes % 1440) / 60);

  const currentRegime = ctx.rules.regime[newHour] ?? 'FREETIME';
  const facilityIndex = getFacilityIndex(ctx.grid);
  const utilNet = facilityIndex.utilNet;
  const validMasks = facilityIndex.validMasks;
  if (ctx.noGuardWarningCooldown && ctx.noGuardWarningCooldown > 0) {
    ctx.noGuardWarningCooldown = Math.max(0, ctx.noGuardWarningCooldown - dtGameMin);
  }
  if (ctx.utilityAlertCooldown && ctx.utilityAlertCooldown > 0) {
    ctx.utilityAlertCooldown = Math.max(0, ctx.utilityAlertCooldown - dtGameMin);
  }
  if (ctx.canteenAlertCooldown && ctx.canteenAlertCooldown > 0) {
    ctx.canteenAlertCooldown = Math.max(0, ctx.canteenAlertCooldown - dtGameMin);
  }
  if (
    (utilNet.powerOverloaded || utilNet.waterOverloaded) &&
    (!ctx.utilityAlertCooldown || ctx.utilityAlertCooldown <= 0)
  ) {
    ctx.utilityAlertCooldown = 60;
    if (utilNet.powerOverloaded) {
      pushNotification(
        ctx,
        `POWER OVERLOAD (${utilNet.powerUsedKw}/${utilNet.powerCapKw} kW): Add another Power Generator!`,
        'alert'
      );
    }
    if (utilNet.waterOverloaded) {
      pushNotification(
        ctx,
        `WATER OVERLOAD (${utilNet.waterUsed}/${utilNet.waterCap}): Add another Water Pump!`,
        'alert'
      );
    }
  }
  const guardCount = ctx.staff.reduce((n, s) => n + (s.role === 'guard' ? 1 : 0), 0);

  // Hourly regime announcement, job quotas & Roll Call / Count check
  if (newHour !== prevHour) {
    syncJobQuotas(ctx);
    pushNotification(ctx, `Regime: ${currentRegime} (${newHour.toString().padStart(2, '0')}:00)`, 'info');
    if (ctx.rules.rollCallHours?.includes(newHour)) {
      pushNotification(
        ctx,
        `ROLL CALL (${newHour.toString().padStart(2, '0')}:00): ${ctx.inmates.length}/${ctx.inmates.length} inmates accounted for.`,
        'good'
      );
      for (const st of ctx.staff) {
        if (st.role === 'guard') {
          st.thought = `Conducting ${newHour.toString().padStart(2, '0')}:00 Roll Call`;
        }
      }
    }
  }

  // Daily economy & sentence progression
  if (newDay !== prevDay) {
    const stats = computeStats(ctx);
    const net = stats.dailyIncome - stats.dailyExpense;
    ctx.budget += net;
    ctx.incidentsToday = 0;
    for (const inm of ctx.inmates) {
      inm.servedDays += 1;
    }
    pushNotification(
      ctx,
      `Day ${newDay + 1} Ledger: +$${stats.dailyIncome} / -$${stats.dailyExpense} (Net ${net >= 0 ? '+' : ''}$${net})`,
      net >= 0 ? 'good' : 'warning'
    );
  }

  // Update facility grime/dirt accumulation
  stepFacilityDirt(ctx, dtGameMin);

  // Cell room quality cache (0..10)
  const maskGridW = ctx.grid[0]?.[0]?.length ?? 32;
  const cellQualityCache = new Map<string, number>();
  const getCellQuality = (coord: GridCoord): number => {
    const key = `${coord.floor},${coord.x},${coord.z}`;
    const hit = cellQualityCache.get(key);
    if (hit !== undefined) return hit;
    const info = evaluateCellRoomAt(ctx.grid, coord.floor, coord.x, coord.z, ctx.inmates);
    const q = info?.quality ?? 2;
    cellQualityCache.set(key, q);
    return q;
  };

  // Update Inmates
  for (const inm of ctx.inmates) {
    const inmSecRules = ctx.rules.securityRules?.[inm.security];
    const inmRegime = inmSecRules?.regime[newHour] ?? currentRegime;
    const inmMealQual = inmSecRules?.mealQuality ?? ctx.rules.mealQuality;
    const inmLockdownHrs = inmSecRules?.punishmentLockdownHours ?? ctx.rules.punishmentLockdownHours;
    const inmSolitaryHrs = inmSecRules?.punishmentSolitaryHours ?? ctx.rules.punishmentSolitaryHours;

    if (inm.assignedCell) {
      const ac = ctx.grid[inm.assignedCell.floor]?.[inm.assignedCell.z]?.[inm.assignedCell.x];
      const cellMaskOk =
        validMasks[inm.assignedCell.floor]?.[inm.assignedCell.z * maskGridW + inm.assignedCell.x] === 1;
      if (!ac || !cellMaskOk || !canInmateBeAssignedCell(inm.security, ac) || countBedsOnCell(ac) <= 0) {
        inm.assignedCell = findFreeCellForSecurity(ctx, inm.security, inm.id, validMasks);
      }
    } else {
      inm.assignedCell = findFreeCellForSecurity(ctx, inm.security, inm.id, validMasks);
    }

    if (inm.health === undefined) inm.health = 100;
    inm.suppression = computeInmateSuppression(ctx, inm, facilityIndex);

    // Clear stale escort link
    if (inm.escortGuardId) {
      const eg = ctx.staff.find((s) => s.id === inm.escortGuardId && s.role === 'guard');
      if (!eg || eg.escortInmateId !== inm.id) {
        inm.escortGuardId = null;
      }
    }

    if (inm.punishmentTimer > 0) {
      inm.punishmentTimer = Math.max(0, inm.punishmentTimer - dtGameMin);
      if (inm.punishmentTimer <= 0) {
        inm.punishmentType = undefined;
      }
    }

    // Need decay
    inm.needs.hunger = clamp(inm.needs.hunger - dtGameMin * 0.14, 0, 100);
    inm.needs.sleep = clamp(inm.needs.sleep - dtGameMin * 0.11, 0, 100);
    inm.needs.hygiene = clamp(inm.needs.hygiene - dtGameMin * 0.09, 0, 100);
    inm.needs.bladder = clamp(inm.needs.bladder - dtGameMin * 0.15, 0, 100);
    inm.needs.recreation = clamp(inm.needs.recreation - dtGameMin * 0.12, 0, 100);
    inm.needs.freedom = clamp(
      inm.needs.freedom -
        dtGameMin * (inm.status === 'lockdown' || inm.status === 'solitary' ? 0.22 : 0.06),
      0,
      100
    );

    const gridH = ctx.grid[0]?.length ?? 32;
    const gridW = ctx.grid[0]?.[0]?.length ?? 32;
    const gx = clamp(Math.round(inm.x), 0, gridW - 1);
    const gz = clamp(Math.round(inm.z), 0, gridH - 1);
    const standingCell = ctx.grid[inm.floor][gz][gx];

    // Apply current activity replenishment & work revenue
    if (inm.assignedCell && (inm.status === 'sleeping' || inm.status === 'lockdown')) {
      const cq = getCellQuality(inm.assignedCell);
      if (cq >= 6) {
        inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 0.03 * (cq - 5), 0, 100);
        if (inm.status === 'sleeping') {
          inm.needs.sleep = clamp(inm.needs.sleep + dtGameMin * 0.04 * (cq - 5), 0, 100);
        }
      } else if (cq <= 1 && inm.status === 'lockdown') {
        inm.needs.freedom = clamp(inm.needs.freedom - dtGameMin * 0.05, 0, 100);
      }
    }

    if (inm.status === 'sleeping') {
      inm.needs.sleep = clamp(inm.needs.sleep + dtGameMin * 0.85, 0, 100);
    } else if (inm.status === 'eating') {
      if (inm.hasMealTray !== false) {
        const mealGain =
          inmMealQual === 'high' ? 2.4 : inmMealQual === 'medium' ? 1.6 : 1.0;
        inm.needs.hunger = clamp(inm.needs.hunger + dtGameMin * mealGain, 0, 100);
      }
    } else if (inm.status === 'showering') {
      if (isTileWatered(utilNet, inm.floor, gx, gz, gridW)) {
        inm.needs.hygiene = clamp(inm.needs.hygiene + dtGameMin * 2.5, 0, 100);
      } else {
        inm.thought = 'Showers have no water!';
      }
    } else if (inm.status === 'using_toilet') {
      if (isTileWatered(utilNet, inm.floor, gx, gz, gridW)) {
        inm.needs.bladder = clamp(inm.needs.bladder + dtGameMin * 5.0, 0, 100);
      } else {
        inm.thought = 'Toilet is dry — no water!';
      }
    } else if (inm.status === 'exercising') {
      const onWeights = standingCell.furniture === 'weight_bench';
      inm.needs.recreation = clamp(inm.needs.recreation + dtGameMin * (onWeights ? 1.8 : 1.4), 0, 100);
      inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * (onWeights ? 1.8 : 1.2), 0, 100);
    } else if (inm.status === 'relaxing') {
      const isPowerItem =
        standingCell.furniture === 'tv' || standingCell.furniture === 'vending_machine';
      const powered = isTilePowered(utilNet, inm.floor, gx, gz, gridW);
      if (isPowerItem && !powered) {
        inm.thought = 'TV/Vending needs Power!';
        inm.needs.recreation = clamp(inm.needs.recreation + dtGameMin * 0.8, 0, 100);
        inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 0.5, 0, 100);
      } else if (standingCell.furniture === 'phone') {
        inm.needs.recreation = clamp(inm.needs.recreation + dtGameMin * 1.4, 0, 100);
        inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 1.5, 0, 100);
      } else {
        inm.needs.recreation = clamp(inm.needs.recreation + dtGameMin * 1.6, 0, 100);
        inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 0.7, 0, 100);
      }
      if (
        standingCell.zone === 'infirmary' &&
        validMasks[inm.floor]?.[gz * gridW + gx] === 1 &&
        (standingCell.furniture === 'medical_bed' ||
          standingCell.furniture === 'exam_table' ||
          standingCell.furnitureList?.some(
            (fl) => fl.type === 'medical_bed' || fl.type === 'exam_table'
          ))
      ) {
        inm.health = clamp((inm.health ?? 100) + dtGameMin * (powered ? 0.7 : 0.35), 0, 100);
      }
    } else if (inm.status === 'working') {
      if (!isCellWorkFunctional(standingCell)) {
        inm.thought = 'Plot needs bare ground (Stone/Dirt/Grass)!';
      } else if (!isCellUtilityReady(standingCell, utilNet, gridW)) {
        inm.thought =
          standingCell.zone === 'kitchen' || standingCell.zone === 'laundry'
            ? 'Kitchen/Laundry needs Power & Water!'
            : 'Workstation unpowered!';
      } else {
        let hourlyPay = 12;
        if (standingCell.furniture === 'quarry_pit' || standingCell.furniture === 'furnace') hourlyPay = 24;
        else if (standingCell.furniture === 'metal_workbench') hourlyPay = 22;
        else if (standingCell.furniture === 'table_saw') hourlyPay = 21;
        else if (standingCell.furniture === 'sewing_table') hourlyPay = 16;
        else if (standingCell.furniture === 'dryer') hourlyPay = 14;
        else if (standingCell.furniture === 'tree_plot') {
          hourlyPay = 16;
          inm.needs.recreation = clamp(inm.needs.recreation + dtGameMin * 0.45, 0, 100);
          inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 0.45, 0, 100);
        } else if (standingCell.zone === 'mines' || standingCell.furniture === 'ore_cart') hourlyPay = 22;
        else if (standingCell.zone === 'workshop' || standingCell.furniture === 'workshop_press') hourlyPay = 18;
        else if (standingCell.zone === 'farm' || standingCell.furniture === 'crop_plot') hourlyPay = 15;
        else if (standingCell.zone === 'garden' || standingCell.furniture === 'planter_box') {
          hourlyPay = 10;
          inm.needs.recreation = clamp(inm.needs.recreation + dtGameMin * 0.9, 0, 100);
          inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 0.7, 0, 100);
        } else if (standingCell.zone === 'library' || standingCell.furniture === 'reading_table') {
          hourlyPay = 10;
          inm.needs.recreation = clamp(inm.needs.recreation + dtGameMin * 1.1, 0, 100);
        }
        ctx.budget += (hourlyPay / 60) * dtGameMin;
      }
    } else if (inm.status === 'studying') {
      inm.needs.recreation = clamp(inm.needs.recreation + dtGameMin * 0.85, 0, 100);
      inm.needs.freedom = clamp(inm.needs.freedom + dtGameMin * 0.6, 0, 100);
    }

    // Compute overall mood
    const avgNeeds =
      (inm.needs.hunger +
        inm.needs.sleep +
        inm.needs.hygiene +
        inm.needs.freedom +
        inm.needs.recreation +
        inm.needs.bladder) /
      6;
    const mealBonus =
      inmMealQual === 'high' ? 6 : inmMealQual === 'low' ? -8 : 0;
    inm.mood = Math.round(clamp(avgNeeds + mealBonus, 0, 100));

    if (inm.status === 'fighting') {
      inm.health = clamp((inm.health ?? 100) - dtGameMin * 0.8, 25, 100);
    }

    // Check metal detector tile under foot (must be powered)
    if (
      standingCell.furniture === 'metal_detector' &&
      inm.contraband &&
      !isInmateInIntake(inm) &&
      !inm.handcuffed &&
      isTilePowered(utilNet, inm.floor, gx, gz, gridW)
    ) {
      const caught = inm.contraband;
      inm.contraband = null;
      applyInfraction(ctx, inm, 'contraband', `Metal detector: ${caught}`);
      cuffInmateForPunishment(inm, `Caught with ${caught} — cuffed`);
      pushNotification(
        ctx,
        `ALERT: Metal detector caught ${inm.name} (${inm.code}) with ${caught}!`,
        'alert'
      );
    }

    // Dynamic inmate incidents (fighting, contraband acquisition, disobedience)
    const suppressionScale = 1 - (inm.suppression ?? 0) / 130;
    if (
      !isInmateInIntake(inm) &&
      !inm.handcuffed &&
      inm.status !== 'escorted' &&
      inm.punishmentTimer <= 0 &&
      inm.status !== 'sleeping' &&
      inm.status !== 'lockdown' &&
      inm.status !== 'solitary'
    ) {
      // Fight trigger when angry/hotheaded near another inmate
      const fightThreshold = inm.traits.includes('Hotheaded') ? 48 : 32;
      if (
        inm.mood < fightThreshold &&
        inm.status !== 'fighting' &&
        Math.random() < dtGameMin * 0.0045 * suppressionScale
      ) {
        const rival = ctx.inmates.find(
          (other) =>
            other.id !== inm.id &&
            other.floor === inm.floor &&
            other.status !== 'sleeping' &&
            other.status !== 'escorted' &&
            !other.handcuffed &&
            !isInmateInIntake(other) &&
            Math.hypot(other.x - inm.x, other.z - inm.z) < 2.5
        );
        if (rival) {
          inm.status = 'fighting';
          inm.thought = `Fighting ${rival.name}!`;
          inm.path = [];
          inm.actionTimer = 18;
          rival.status = 'fighting';
          rival.thought = `Fighting ${inm.name}!`;
          rival.path = [];
          rival.actionTimer = 18;
          pushNotification(ctx, `FIGHT: ${inm.name} started a brawl with ${rival.name}!`, 'alert');
        }
      }

      // Contraband acquisition in risky areas
      const riskyZone =
        standingCell.zone === 'workshop' ||
        standingCell.zone === 'kitchen' ||
        standingCell.zone === 'mines' ||
        standingCell.zone === 'visitation';
      if (
        !inm.contraband &&
        riskyZone &&
        Math.random() < dtGameMin * (inm.traits.includes('Sneaky') ? 0.005 : 0.002) * suppressionScale
      ) {
        const items =
          standingCell.zone === 'mines'
            ? ['Pickaxe Head', 'Iron Spike']
            : standingCell.zone === 'workshop'
            ? ['Steel File', 'Wrench']
            : standingCell.zone === 'kitchen'
            ? ['Kitchen Knife', 'Spoon Shiv']
            : ['Smuggled Phone', 'Contraband Cash'];
        inm.contraband = items[Math.floor(Math.random() * items.length)];
      }
    }

    // Player-controlled inmate: keep needs/health/suppression/metal-detectors ticking, skip AI control
    const isPlayerInmate =
      ctx.playerControl?.mode === 'fp_inmate' && ctx.playerControl.entityId === inm.id;
    if (isPlayerInmate) {
      continue;
    }

    // Hold inmates awaiting intake or escort
    if (inm.status === 'escorted' || inm.handcuffed || isInmateInIntake(inm)) {
      if (guardCount === 0 && !inm.escortGuardId) {
        inm.thought = 'Awaiting Guard (Hire a Guard!)';
        if (!ctx.noGuardWarningCooldown || ctx.noGuardWarningCooldown <= 0) {
          ctx.noGuardWarningCooldown = 45;
          pushNotification(
            ctx,
            'Hire a Guard to escort waiting intake / handcuffed inmates!',
            'warning'
          );
        }
      }
      continue;
    }

    // Re-check locked door if waiting
    if (inm.status === 'waiting_door' && inm.waitingDoor) {
      const opened = tryOpenDoorForEntity(
        ctx,
        inm.waitingDoor,
        { kind: 'inmate', inmate: inm, regime: inmRegime },
        utilNet
      );
      if (opened) {
        inm.waitingDoor = null;
        inm.status = 'walking';
      } else {
        continue;
      }
    }

    // Inmate Kitchen & Maintenance job execution (multi-stop cooking & mopping loops)
    const inmateCanWorkFreely =
      !ctx.rules.emergencyLockdown &&
      inm.punishmentTimer <= 0 &&
      !inm.handcuffed &&
      inm.status !== 'fighting' &&
      !isInmateInIntake(inm) &&
      inm.status !== 'waiting_door';
    if (inmateCanWorkFreely) {
      const inmCanEnterWork = (c: CellData) =>
        canInmatePathThrough(inm, c, false, ctx, utilNet);
      const mustFinishMealDrop = (inm.cookCarryMeals ?? 0) > 0;
      const kitchenPrepDuringEat =
        inmRegime === 'EAT' &&
        inm.assignedJob === 'kitchen' &&
        !inm.hasMealTray &&
        inm.needs.hunger >= 38 &&
        countCanteenMeals(ctx.grid, validMasks).totalMeals < ctx.inmates.length;
      if (mustFinishMealDrop || kitchenPrepDuringEat) {
        if (
          stepInmateKitchenJob(
            ctx,
            inm,
            facilityIndex,
            dtRealSec,
            dtGameMin,
            speedMultiplier,
            inmCanEnterWork,
            moveEntityAlongPath
          )
        ) {
          continue;
        }
      } else if (
        inmRegime === 'WORK' &&
        inm.needs.bladder >= 25 &&
        inm.status !== 'using_toilet'
      ) {
        const effJob = resolveEffectiveWorkJob(ctx, inm, facilityIndex);
        if (effJob === 'kitchen') {
          if (
            stepInmateKitchenJob(
              ctx,
              inm,
              facilityIndex,
              dtRealSec,
              dtGameMin,
              speedMultiplier,
              inmCanEnterWork,
              moveEntityAlongPath
            )
          ) {
            continue;
          }
        } else if (effJob === 'maintenance') {
          if (
            stepMaintenanceWorker(
              ctx,
              inm,
              true,
              facilityIndex,
              dtRealSec,
              dtGameMin,
              speedMultiplier,
              inmCanEnterWork,
              moveEntityAlongPath
            )
          ) {
            continue;
          }
        }
      }
    }

    // Movement or action timer
    if (inm.path.length > 0) {
      const arrived = moveEntityAlongPath(
        inm,
        2.2 * speedMultiplier,
        dtRealSec,
        (next) => {
          const ok = tryOpenDoorForEntity(
            ctx,
            next,
            { kind: 'inmate', inmate: inm, regime: inmRegime },
            utilNet
          );
          if (!ok) {
            if (getEffectiveDoorLockMode(ctx, next, utilNet) === 'locked_shut') {
              inm.waitingDoor = null;
              inm.path = [];
              inm.status = 'idle';
              inm.thought = 'Door locked shut!';
            } else {
              inm.waitingDoor = { floor: next.floor, x: next.x, z: next.z };
              inm.status = 'waiting_door';
              inm.thought = 'Waiting for Guard to open door';
            }
          }
          return ok;
        }
      );
      if (arrived) {
        inm.status = 'idle';
        assignInmateGoal(ctx, inm, inmRegime, utilNet, validMasks);
      }
    } else if (inm.actionTimer > 0) {
      inm.actionTimer -= dtGameMin;
      if (inm.actionTimer <= 0) {
        if (inm.status === 'eating') {
          inm.hasMealTray = false;
        }
        inm.status = 'idle';
      }
    } else {
      assignInmateGoal(ctx, inm, inmRegime, utilNet, validMasks);
    }
  }

  // Update Staff AI
  const currentMinuteOfHour = Math.floor(ctx.gameMinutes) % 60;
  const isRollCallActive =
    Boolean(ctx.rules.rollCallHours?.includes(newHour)) && currentMinuteOfHour < 25;

  for (const st of ctx.staff) {
    if (ctx.playerControl?.mode === 'fp_guard' && ctx.playerControl.entityId === st.id) {
      continue;
    }
    if (st.role === 'guard') {
      stepGuardAI(
        ctx,
        st,
        facilityIndex,
        dtRealSec,
        dtGameMin,
        speedMultiplier,
        newHour,
        isRollCallActive,
        applyInfraction,
        moveEntityAlongPath
      );
      continue;
    }

    if (st.role === 'cook') {
      stepCookAI(
        ctx,
        st,
        facilityIndex,
        dtRealSec,
        dtGameMin,
        speedMultiplier,
        currentRegime,
        moveEntityAlongPath
      );
      continue;
    }

    if (st.role === 'janitor') {
      stepMaintenanceWorker(
        ctx,
        st,
        false,
        facilityIndex,
        dtRealSec,
        dtGameMin,
        speedMultiplier,
        undefined,
        moveEntityAlongPath
      );
      continue;
    }

    if (st.path.length > 0) {
      const moveSpd = st.state === 'responding' ? 3.2 : 2.5;
      moveEntityAlongPath(st, moveSpd * speedMultiplier, dtRealSec, (next) =>
        tryOpenDoorForEntity(ctx, next, { kind: 'staff' }, utilNet)
      );
    } else if (st.actionTimer > 0) {
      st.actionTimer -= dtGameMin;
    } else {
      const here: GridCoord = {
        floor: st.floor,
        x: Math.round(st.x),
        z: Math.round(st.z),
      };

      if (st.role === 'doctor') {
        // Treat distressed, injured, or low-need inmates within reach
        const patient = ctx.inmates.find(
          (i) =>
            i.floor === st.floor &&
            (i.mood < 82 || (i.health ?? 100) < 95) &&
            Math.hypot(i.x - st.x, i.z - st.z) < 2.6
        );
        if (patient) {
          const px = clamp(Math.round(patient.x), 0, maskGridW - 1);
          const pz = clamp(Math.round(patient.z), 0, (ctx.grid[0]?.length ?? 32) - 1);
          const pCell = ctx.grid[patient.floor]?.[pz]?.[px];
          const inInfirmary = Boolean(
            pCell &&
              pCell.zone === 'infirmary' &&
              validMasks[patient.floor]?.[pz * maskGridW + px] === 1 &&
              (pCell.furniture === 'medical_bed' ||
                pCell.furniture === 'exam_table' ||
                pCell.furnitureList?.some(
                  (fl) => fl.type === 'medical_bed' || fl.type === 'exam_table'
                ))
          );
          if (inInfirmary) {
            patient.needs.hygiene = clamp(patient.needs.hygiene + 18, 0, 100);
            patient.needs.sleep = clamp(patient.needs.sleep + 18, 0, 100);
            patient.needs.recreation = clamp(patient.needs.recreation + 18, 0, 100);
            patient.needs.freedom = clamp(patient.needs.freedom + 18, 0, 100);
            patient.health = clamp((patient.health ?? 100) + 45, 0, 100);
            patient.thought = `Treated by ${st.name} in Infirmary`;
            st.state = 'treating';
            st.thought = 'Treating patient in Infirmary';
          } else {
            patient.needs.hygiene = clamp(patient.needs.hygiene + 8, 0, 100);
            patient.needs.sleep = clamp(patient.needs.sleep + 8, 0, 100);
            patient.health = clamp((patient.health ?? 100) + 18, 0, 100);
            const hasClinicBed =
              findNearestTargets(ctx.grid, here, {
                furniture: ['medical_bed', 'exam_table'],
                zone: ['infirmary'],
                requireBoth: true,
                validMasks,
              }).length > 0;
            patient.thought = `Stabilized by ${st.name}`;
            st.state = 'treating';
            st.thought = hasClinicBed
              ? 'Field-stabilizing injured inmate'
              : 'Need Infirmary with Medical Bed for full care';
          }
          st.actionTimer = 10;
          continue;
        }

        const sickInmate = ctx.inmates.find(
          (i) => (i.health ?? 100) < 70 || i.mood < 52
        );
        if (sickInmate) {
          st.path = findPath(ctx.grid, here, {
            floor: sickInmate.floor,
            x: Math.round(sickInmate.x),
            z: Math.round(sickInmate.z),
          });
          st.state = 'treating';
          st.thought = `Attending ${sickInmate.code}`;
          st.actionTimer = 8;
          continue;
        }

        const clinicSpots = findNearestTargets(ctx.grid, here, {
          furniture: ['medical_bed', 'exam_table', 'vitals_monitor', 'medicine_cabinet', 'defibrillator'],
          zone: ['infirmary'],
          validMasks,
        });
        if (clinicSpots.length > 0) {
          const pick = clinicSpots[Math.floor(Math.random() * clinicSpots.length)];
          st.path = findPath(ctx.grid, here, pick);
          st.state = 'patrolling';
          st.thought = 'On duty in Infirmary';
          st.actionTimer = 18;
        } else {
          const gridH = ctx.grid[0]?.length ?? 32;
          const gridW = ctx.grid[0]?.[0]?.length ?? 32;
          const rx = clamp(2 + Math.floor(Math.random() * (gridW - 4)), 1, gridW - 2);
          const rz = clamp(2 + Math.floor(Math.random() * (gridH - 4)), 1, gridH - 2);
          if (isWalkableTile(ctx.grid[0][rz][rx].tile)) {
            st.path = findPath(ctx.grid, here, { floor: 0, x: rx, z: rz });
            st.state = 'patrolling';
            st.thought = 'Making medical rounds';
            st.actionTimer = 12;
          }
        }
      } else {
        // Janitor: clean laundry, showers, gardens, infirmary, canteen & cellblocks
        const cleanSpots = findNearestTargets(ctx.grid, here, {
          furniture: ['washing_machine', 'dryer', 'showerhead', 'shower_stall', 'planter_box', 'toilet', 'exam_table'],
          zone: ['laundry', 'shower', 'garden', 'infirmary', 'canteen', 'cell'],
          validMasks,
        });
        if (cleanSpots.length > 0) {
          const pick = cleanSpots[Math.floor(Math.random() * cleanSpots.length)];
          st.path = findPath(ctx.grid, here, pick);
          st.state = 'patrolling';
          st.thought = 'Cleaning & maintaining facility';
          st.actionTimer = 14;
        } else {
          const gridH = ctx.grid[0]?.length ?? 32;
          const gridW = ctx.grid[0]?.[0]?.length ?? 32;
          const rx = clamp(2 + Math.floor(Math.random() * (gridW - 4)), 1, gridW - 2);
          const rz = clamp(2 + Math.floor(Math.random() * (gridH - 4)), 1, gridH - 2);
          if (isWalkableTile(ctx.grid[0][rz][rx].tile)) {
            st.path = findPath(ctx.grid, here, { floor: 0, x: rx, z: rz });
            st.state = 'patrolling';
            st.thought = 'Cleaning facilities';
            st.actionTimer = 12;
          }
        }
      }
    }
  }

  // Evaluate remote Door & Light Controller wire links
  if (ctx.wireLinks && ctx.wireLinks.length > 0) {
    const netW = ctx.grid[0]?.[0]?.length ?? 32;
    const guards = ctx.staff.filter((s) => s.role === 'guard');
    const markDirty = (coord: GridCoord) => {
      if (!ctx.dirtyTiles) ctx.dirtyTiles = [];
      ctx.dirtyTiles.push(coord);
    };

    for (const link of ctx.wireLinks) {
      const ctrl = ctx.grid[link.controller.floor]?.[link.controller.z]?.[link.controller.x];
      const tgt = ctx.grid[link.target.floor]?.[link.target.z]?.[link.target.x];
      if (!ctrl || !tgt) continue;
      if (!isTilePowered(utilNet, link.controller.floor, link.controller.x, link.controller.z, netW)) {
        continue;
      }

      if (link.kind === 'door' && isDoorTile(tgt.tile)) {
        const ctrlMode = getControllerDoorMode(ctrl);
        const hasGuardNearby = guards.some(
          (g) =>
            g.floor === link.controller.floor &&
            Math.hypot(g.x - link.controller.x, g.z - link.controller.z) < 2.6
        );
        const staffAtDoor = ctx.staff.some(
          (s) =>
            s.floor === link.target.floor &&
            Math.hypot(s.x - link.target.x, s.z - link.target.z) < 1.15
        );

        let desiredOpen: boolean | null = null;
        if (ctrlMode === 'locked_open') {
          desiredOpen = true;
        } else if (ctrlMode === 'locked_shut') {
          desiredOpen = staffAtDoor ? true : false;
        } else if (tgt.doorLockMode === 'locked_open') {
          desiredOpen = true;
        } else if (tgt.doorLockMode === 'locked_shut') {
          desiredOpen = staffAtDoor ? true : false;
        } else if (hasGuardNearby) {
          const staffNearDoor = ctx.staff.some(
            (s) =>
              s.floor === link.target.floor &&
              Math.hypot(s.x - link.target.x, s.z - link.target.z) < 2.4
          );
          const authorizedInmateAtDoor =
            !ctx.rules.emergencyLockdown &&
            ctx.inmates.some(
              (i) =>
                i.floor === link.target.floor &&
                i.punishmentTimer <= 0 &&
                i.status !== 'fighting' &&
                i.status !== 'lockdown' &&
                i.status !== 'solitary' &&
                canInmateEnterCell(i, tgt) &&
                Math.hypot(i.x - link.target.x, i.z - link.target.z) < 2.4
            );
          desiredOpen = staffNearDoor || authorizedInmateAtDoor;
        }

        if (desiredOpen !== null && Boolean(tgt.doorOpen) !== desiredOpen) {
          tgt.doorOpen = desiredOpen;
          markDirty(link.target);
        }
      }
    }
  }

  // Auto-close timers for opened doors
  stepDoorTimers(ctx, dtGameMin, utilNet);
}

const MALE_NAMES = [
  'Julian Mercer', 'Rafael Cruz', 'Bramwell Vance', 'Samir Patel',
  'Trevor "Tank" Hayes', 'Nico Bellini', 'Omar Hassan', 'Gavin Locke',
];
const FEMALE_NAMES = [
  'Elena Rostova', 'Maya Lin', 'Carmen Vega', 'Nadia Okafor',
  'Sloane Mercer', 'Tessa Vance', 'Ruby Alvarez', 'Chloe Bennett',
];
const CRIMES = [
  'Arson', 'Counterfeiting', 'Grand Larceny', 'Cyber Intrusion',
  'Smuggling', 'Assault', 'Heist Conspiracy', 'Forgery',
];
const TRAITS = [
  'Early Bird', 'Hotheaded', 'Loner', 'Charismatic',
  'Gym Rat', 'Heavy Sleeper', 'Sneaky', 'Bookworm',
];

export function spawnInmateIntake(ctx: SimContext): boolean {
  const gridH = ctx.grid[0]?.length ?? 32;
  const gridW = ctx.grid[0]?.[0]?.length ?? 32;
  const cap = countCellCapacity(ctx.grid);
  if (ctx.inmates.length >= cap) {
    pushNotification(ctx, 'Cannot intake inmate: Build more Cells with Beds first!', 'warning');
    return false;
  }

  const idx = ++ctx.nextIdCounter;
  const useFemale =
    ctx.config.inmateGender === 'female' ||
    (ctx.config.inmateGender === 'mixed' && idx % 2 === 0);
  const namePool = useFemale ? FEMALE_NAMES : MALE_NAMES;
  const name = namePool[idx % namePool.length];

  const secPool: SecurityLevel[] =
    ctx.config.securityRange === 'min'
      ? ['min']
      : ctx.config.securityRange === 'min_med'
      ? ['min', 'med']
      : ctx.config.securityRange === 'max'
      ? ['max']
      : ['min', 'med', 'max'];

  let security: SecurityLevel = secPool[idx % secPool.length];
  let freeCell: GridCoord | null = null;
  for (let offset = 0; offset < secPool.length; offset++) {
    const candSec = secPool[(idx + offset) % secPool.length];
    const candCell = findFreeCellForSecurity(ctx, candSec);
    if (candCell) {
      security = candSec;
      freeCell = candCell;
      break;
    }
  }
  if (!freeCell) {
    pushNotification(
      ctx,
      'Cannot intake inmate: No free Beds in matching Security/Shared Cells!',
      'warning'
    );
    return false;
  }

  const newInmate: Inmate = {
    id: `inmate-${idx}`,
    code: `#${200 + idx}`,
    name,
    gender: useFemale ? 'female' : 'male',
    age: 22 + (idx * 7) % 34,
    heightCm: useFemale ? 156 + ((idx * 5) % 24) : 166 + ((idx * 7) % 27),
    security,
    crime: CRIMES[idx % CRIMES.length],
    sentenceDays: 15 + (idx * 11) % 60,
    servedDays: 0,
    traits: [TRAITS[idx % TRAITS.length], TRAITS[(idx + 3) % TRAITS.length]],
    needs: {
      hunger: 75,
      sleep: 80,
      hygiene: 75,
      freedom: 70,
      recreation: 65,
      bladder: 80,
    },
    mood: 75,
    status: 'idle',
    thought: 'Just arrived at Cellmaster...',
    floor: 0,
    x: Math.floor(gridW / 2),
    z: gridH - 2,
    facing: Math.PI,
    path: [],
    assignedCell: freeCell,
    targetNeed: null,
    actionTimer: 0,
    punishmentTimer: 0,
    contraband: Math.random() < 0.25 ? 'Pocket Lighter' : null,
    misbehaviorCount: 0,
    skinTone: ['#f1c9b8', '#d9a077', '#b87a52', '#8d5524'][idx % 4],
    hairColor: ['#111827', '#4b5563', '#78350f', '#27272a'][idx % 4],
  };

  initNewIntakeInmate(newInmate);
  ctx.inmates.push(newInmate);
  pushNotification(ctx, `New intake arrived: ${newInmate.name} (${newInmate.code})`, 'good');
  return true;
}
