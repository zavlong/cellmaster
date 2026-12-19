import {
  CellData,
  GridCoord,
  Inmate,
  NUM_FLOORS,
  PlayerControlState,
  RegimeActivity,
  StaffMember,
} from '../types/prison';
import { isDoorTile, isWalkableTile } from './catalog';
import { getFacilityIndex } from './ai/spatialIndex';
import {
  getControllerDoorMode,
  getEffectiveDoorLockMode,
  tryOpenDoorForEntity,
} from './ai/securityDoors';
import {
  completeIntakeStageAction,
  isInmateInIntake,
} from './ai/intakePipeline';
import {
  cuffInmateForPunishment,
  findFreePunishmentCell,
} from './ai/securitySystem';
import { hasFurniture } from './ai/spatialIndex';
import type { SimContext } from './simulation';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface FirstPersonPrompt {
  key: string;
  label: string;
  sublabel?: string;
  kind: 'door' | 'controller' | 'inmate' | 'stairs' | 'fixture' | 'none';
}

export interface FirstPersonInput {
  forward: number;
  right: number;
  sprint: boolean;
  yaw: number;
}

export type FirstPersonActionType = 'interact' | 'slot1' | 'slot2' | 'slot3' | 'slot4';

type ApplyInfractionFn = (
  ctx: SimContext,
  inm: Inmate,
  infractionId: string,
  reason: string
) => void;

const PRY_TOOLS = new Set([
  'Steel File',
  'Wrench',
  'Pickaxe Head',
  'Kitchen Knife',
  'Spoon Shiv',
  'Iron Spike',
  'Pocket Lighter',
]);

function lookDir(yaw: number): { fx: number; fz: number; rx: number; rz: number } {
  return {
    fx: -Math.sin(yaw),
    fz: -Math.cos(yaw),
    rx: Math.cos(yaw),
    rz: -Math.sin(yaw),
  };
}

function getControlledEntity(
  ctx: SimContext
): { kind: 'guard'; entity: StaffMember } | { kind: 'inmate'; entity: Inmate } | null {
  const pc = ctx.playerControl;
  if (!pc) return null;
  if (pc.mode === 'fp_guard') {
    const g = ctx.staff.find((s) => s.id === pc.entityId);
    return g ? { kind: 'guard', entity: g } : null;
  }
  const inm = ctx.inmates.find((i) => i.id === pc.entityId);
  return inm ? { kind: 'inmate', entity: inm } : null;
}

function findSpawnTile(grid: CellData[][][]): GridCoord {
  const gridH = grid[0]?.length ?? 32;
  const gridW = grid[0]?.[0]?.length ?? 32;
  const cx = Math.floor(gridW / 2);
  const cz = Math.min(gridH - 3, Math.max(2, gridH - 4));
  for (let r = 0; r < 10; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        const z = cz + dz;
        const c = grid[0]?.[z]?.[x];
        if (c && isWalkableTile(c.tile) && !isDoorTile(c.tile)) {
          return { floor: 0, x, z };
        }
      }
    }
  }
  return { floor: 0, x: cx, z: cz };
}

export function enterFirstPersonMode(
  ctx: SimContext,
  mode: 'fp_guard' | 'fp_inmate',
  preferredEntityId?: string | null
): PlayerControlState | null {
  if (mode === 'fp_guard') {
    let guard =
      (preferredEntityId
        ? ctx.staff.find((s) => s.id === preferredEntityId && s.role === 'guard')
        : undefined) ?? ctx.staff.find((s) => s.role === 'guard');
    if (!guard) {
      const sp = findSpawnTile(ctx.grid);
      const id = `staff-fp-${++ctx.nextIdCounter}`;
      guard = {
        id,
        name: 'Officer You',
        role: 'guard',
        floor: sp.floor,
        x: sp.x,
        z: sp.z,
        facing: Math.PI,
        path: [],
        state: 'patrolling',
        thought: 'On manual patrol',
        actionTimer: 0,
      };
      ctx.staff.push(guard);
    }
    guard.path = [];
    guard.actionTimer = 0;
    guard.thought = 'Under player control';
    const state: PlayerControlState = {
      mode: 'fp_guard',
      entityId: guard.id,
      escaped: false,
      lastActionMsg: `Officer Mode — Playing as ${guard.name}`,
      lastActionTime: Date.now(),
    };
    ctx.playerControl = state;
    return state;
  }

  let inmate =
    (preferredEntityId
      ? ctx.inmates.find((i) => i.id === preferredEntityId)
      : undefined) ?? ctx.inmates[0];
  if (!inmate) {
    const sp = findSpawnTile(ctx.grid);
    const id = `inmate-fp-${++ctx.nextIdCounter}`;
    inmate = {
      id,
      code: `#${200 + ctx.nextIdCounter}`,
      name: 'Player Inmate',
      gender: 'male',
      age: 28,
      heightCm: 178,
      security: 'med',
      crime: 'Grand Larceny',
      sentenceDays: 30,
      servedDays: 0,
      traits: ['Sneaky'],
      needs: {
        hunger: 72,
        sleep: 78,
        hygiene: 74,
        freedom: 60,
        recreation: 65,
        bladder: 76,
      },
      mood: 71,
      status: 'idle',
      thought: 'Under player control',
      floor: sp.floor,
      x: sp.x,
      z: sp.z,
      facing: Math.PI,
      path: [],
      assignedCell: null,
      targetNeed: null,
      actionTimer: 0,
      punishmentTimer: 0,
      contraband: null,
      misbehaviorCount: 0,
      intakeStage: 'done',
      civilianClothes: false,
      handcuffed: false,
      health: 100,
      suppression: 0,
      skinTone: '#d9a077',
      hairColor: '#27272a',
    };
    ctx.inmates.push(inmate);
  }
  inmate.path = [];
  inmate.actionTimer = 0;
  inmate.thought = 'Under player control';
  const state: PlayerControlState = {
    mode: 'fp_inmate',
    entityId: inmate.id,
    escaped: false,
    lastActionMsg: `Inmate Mode — Playing as ${inmate.name} (${inmate.code})`,
    lastActionTime: Date.now(),
  };
  ctx.playerControl = state;
  return state;
}

export function exitFirstPersonMode(ctx: SimContext) {
  const ctrl = getControlledEntity(ctx);
  if (ctrl) {
    ctrl.entity.path = [];
    ctrl.entity.actionTimer = 0;
    ctrl.entity.thought =
      ctrl.kind === 'guard' ? 'Resuming AI patrol' : 'Resuming daily regime';
  }
  ctx.playerControl = null;
}

function getFrontTile(
  grid: CellData[][][],
  floor: number,
  x: number,
  z: number,
  yaw: number,
  maxDist = 1.9
): GridCoord | null {
  const gridH = grid[0]?.length ?? 32;
  const gridW = grid[0]?.[0]?.length ?? 32;
  const { fx, fz } = lookDir(yaw);
  for (let d = 0.6; d <= maxDist; d += 0.35) {
    const tx = Math.round(x + fx * d);
    const tz = Math.round(z + fz * d);
    if (tx < 0 || tx >= gridW || tz < 0 || tz >= gridH) continue;
    const c = grid[floor]?.[tz]?.[tx];
    if (!c) continue;
    if (isDoorTile(c.tile) || c.furniture !== 'none' || (c.furnitureList && c.furnitureList.length > 0)) {
      return { floor, x: tx, z: tz };
    }
  }
  return null;
}

function findNearbyInmate(
  ctx: SimContext,
  floor: number,
  x: number,
  z: number,
  yaw: number,
  maxDist = 2.6,
  excludeId?: string
): Inmate | null {
  const { fx, fz } = lookDir(yaw);
  let best: Inmate | null = null;
  let bestScore = Infinity;
  for (const inm of ctx.inmates) {
    if (inm.id === excludeId || inm.floor !== floor) continue;
    const dx = inm.x - x;
    const dz = inm.z - z;
    const d = Math.hypot(dx, dz);
    if (d > maxDist) continue;
    const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
    const score = d - dot * 0.8;
    if (score < bestScore) {
      bestScore = score;
      best = inm;
    }
  }
  return best;
}

function canStandAt(
  ctx: SimContext,
  floor: number,
  wx: number,
  wz: number,
  ctrl: { kind: 'guard'; entity: StaffMember } | { kind: 'inmate'; entity: Inmate },
  utilNet: ReturnType<typeof getFacilityIndex>['utilNet'],
  regime: RegimeActivity
): boolean {
  const gridH = ctx.grid[0]?.length ?? 32;
  const gridW = ctx.grid[0]?.[0]?.length ?? 32;
  const r = 0.26;
  const checks = [
    [wx - r, wz - r],
    [wx + r, wz - r],
    [wx - r, wz + r],
    [wx + r, wz + r],
  ];
  for (const [px, pz] of checks) {
    const tx = Math.round(px);
    const tz = Math.round(pz);
    if (tx < 0 || tx >= gridW || tz < 0 || tz >= gridH) return false;
    const cell = ctx.grid[floor]?.[tz]?.[tx];
    if (!cell || !isWalkableTile(cell.tile)) return false;
    if (isDoorTile(cell.tile)) {
      const ok =
        ctrl.kind === 'guard'
          ? tryOpenDoorForEntity(ctx, { floor, x: tx, z: tz }, { kind: 'staff' }, utilNet)
          : tryOpenDoorForEntity(
              ctx,
              { floor, x: tx, z: tz },
              { kind: 'inmate', inmate: ctrl.entity, regime },
              utilNet
            );
      if (!ok) return false;
    }
  }
  return true;
}

function pushNotice(
  ctx: SimContext,
  message: string,
  severity: 'info' | 'warning' | 'alert' | 'good' = 'info'
) {
  const m = Math.floor(ctx.gameMinutes);
  const day = Math.floor(m / 1440) + 1;
  const dayMin = m % 1440;
  const hh = Math.floor(dayMin / 60).toString().padStart(2, '0');
  const mm = (dayMin % 60).toString().padStart(2, '0');
  ctx.notifications.unshift({
    id: `notif-${++ctx.nextIdCounter}`,
    timeStr: `Day ${day} · ${hh}:${mm}`,
    message,
    severity,
  });
  if (ctx.notifications.length > 35) ctx.notifications.length = 35;
}

export function stepFirstPersonPlayer(
  ctx: SimContext,
  input: FirstPersonInput,
  dtRealSec: number
) {
  const ctrl = getControlledEntity(ctx);
  if (!ctrl || !ctx.playerControl) return;

  const index = getFacilityIndex(ctx.grid);
  const { entity } = ctrl;
  const gridH = ctx.grid[0]?.length ?? 32;
  const gridW = ctx.grid[0]?.[0]?.length ?? 32;

  // If player inmate is being escorted by a guard, follow guard escort
  if (ctrl.kind === 'inmate' && ctrl.entity.status === 'escorted') {
    return;
  }

  // Keep escorted inmate trailing smoothly when player is a Guard
  if (ctrl.kind === 'guard' && ctrl.entity.escortInmateId) {
    const escorted = ctx.inmates.find((i) => i.id === ctrl.entity.escortInmateId);
    if (escorted && (isInmateInIntake(escorted) || escorted.handcuffed)) {
      escorted.status = 'escorted';
      escorted.path = [];
      if (escorted.floor !== entity.floor) {
        escorted.floor = entity.floor;
        escorted.x = entity.x;
        escorted.z = entity.z;
      } else {
        const tx = entity.x - Math.sin(entity.facing) * 0.6;
        const tz = entity.z - Math.cos(entity.facing) * 0.6;
        const dx = tx - escorted.x;
        const dz = tz - escorted.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.08) {
          const st = Math.min(d, Math.max(3.0 * dtRealSec, d * 0.25));
          escorted.x += (dx / d) * st;
          escorted.z += (dz / d) * st;
          escorted.facing = Math.atan2(dx, dz);
        }
      }
    } else {
      ctrl.entity.escortInmateId = null;
    }
  }

  const currentHour = Math.floor((ctx.gameMinutes % 1440) / 60);
  const regime: RegimeActivity =
    ctrl.kind === 'inmate'
      ? ctx.rules.securityRules?.[ctrl.entity.security]?.regime[currentHour] ??
        ctx.rules.regime[currentHour] ??
        'FREETIME'
      : 'FREETIME';

  entity.facing = input.yaw + Math.PI;
  if (Math.abs(input.forward) < 0.01 && Math.abs(input.right) < 0.01) {
    return;
  }

  const { fx, fz, rx, rz } = lookDir(input.yaw);
  let vx = fx * input.forward + rx * input.right;
  let vz = fz * input.forward + rz * input.right;
  const len = Math.hypot(vx, vz);
  if (len > 0) {
    vx /= len;
    vz /= len;
  }

  const cuffed = ctrl.kind === 'inmate' && Boolean(ctrl.entity.handcuffed);
  const speed = cuffed ? 1.3 : input.sprint ? 4.2 : 2.8;
  const dx = vx * speed * dtRealSec;
  const dz = vz * speed * dtRealSec;

  const nextX = clamp(entity.x + dx, 0.5, gridW - 1.5);
  if (canStandAt(ctx, entity.floor, nextX, entity.z, ctrl, index.utilNet, regime)) {
    entity.x = nextX;
  }
  const nextZ = clamp(entity.z + dz, 0.5, gridH - 1.5);
  if (canStandAt(ctx, entity.floor, entity.x, nextZ, ctrl, index.utilNet, regime)) {
    entity.z = nextZ;
  }

  // Check prison break / escape for player inmate
  if (
    ctrl.kind === 'inmate' &&
    !ctx.playerControl.escaped &&
    !isInmateInIntake(ctrl.entity) &&
    !ctrl.entity.handcuffed &&
    entity.floor === 0
  ) {
    if (
      entity.x <= 1.2 ||
      entity.x >= gridW - 2.2 ||
      entity.z <= 1.2 ||
      entity.z >= gridH - 2.2
    ) {
      ctx.playerControl.escaped = true;
      ctx.playerControl.lastActionMsg = 'PRISON BREAK! You escaped the facility!';
      ctx.playerControl.lastActionTime = Date.now();
      pushNotice(ctx, `PRISON BREAK: ${ctrl.entity.name} escaped the facility!`, 'alert');
    }
  }
}

export function getFirstPersonPrompt(
  ctx: SimContext,
  yaw: number
): FirstPersonPrompt {
  const ctrl = getControlledEntity(ctx);
  if (!ctrl) return { key: '', label: '', kind: 'none' };

  const { entity } = ctrl;
  const hereX = Math.round(entity.x);
  const hereZ = Math.round(entity.z);
  const hereCell = ctx.grid[entity.floor]?.[hereZ]?.[hereX];

  if (hereCell && (hereCell.tile === 'stairs_up' || hereCell.tile === 'stairs_down' || hereCell.tile === 'elevator')) {
    return {
      key: 'F',
      label:
        hereCell.tile === 'elevator'
          ? 'Use Elevator (Up/Down Floor)'
          : hereCell.tile === 'stairs_up'
          ? 'Take Stairs Up'
          : 'Take Stairs Down',
      kind: 'stairs',
    };
  }

  const index = getFacilityIndex(ctx.grid);
  const front = getFrontTile(ctx.grid, entity.floor, entity.x, entity.z, yaw, 2.1);
  const frontCell = front ? ctx.grid[front.floor]?.[front.z]?.[front.x] : null;

  if (ctrl.kind === 'guard') {
    const fighter = ctx.inmates.find(
      (i) => i.status === 'fighting' && i.floor === entity.floor && Math.hypot(i.x - entity.x, i.z - entity.z) < 2.5
    );
    if (fighter) {
      return { key: 'F', label: `Subdue & Cuff ${fighter.name}`, kind: 'inmate' };
    }
    if (ctrl.entity.escortInmateId) {
      const esc = ctx.inmates.find((i) => i.id === ctrl.entity.escortInmateId);
      if (esc) {
        return {
          key: 'F',
          label: isInmateInIntake(esc) ? `Process / Release ${esc.name}` : `Release ${esc.name} Here`,
          sublabel: 'Escorting',
          kind: 'inmate',
        };
      }
    }
    const nearInm = findNearbyInmate(ctx, entity.floor, entity.x, entity.z, yaw, 2.4);
    if (nearInm) {
      if (nearInm.handcuffed || isInmateInIntake(nearInm)) {
        return { key: 'F', label: `Lead Escort ${nearInm.name}`, kind: 'inmate' };
      }
      return {
        key: 'F',
        label: `Search ${nearInm.name}`,
        sublabel: '[2] Cuff & Escort',
        kind: 'inmate',
      };
    }
    if (frontCell && hasFurniture(frontCell, ['door_controller'])) {
      const m = getControllerDoorMode(frontCell);
      return {
        key: 'F',
        label: `Cycle Door Controller (${m.replace('_', ' ').toUpperCase()})`,
        kind: 'controller',
      };
    }
    if (frontCell && isDoorTile(frontCell.tile) && front) {
      const lock = getEffectiveDoorLockMode(ctx, front, index.utilNet);
      return {
        key: 'F',
        label: `${frontCell.doorOpen ? 'Close' : 'Open'} Door`,
        sublabel: `[3] ${lock === 'locked_shut' ? 'Unlock Deadbolt' : 'Lock Shut'}`,
        kind: 'door',
      };
    }
    return { key: '', label: '', kind: 'none' };
  }

  // Inmate prompts
  const inm = ctrl.entity;
  if (frontCell && isDoorTile(frontCell.tile) && front) {
    const lock = getEffectiveDoorLockMode(ctx, front, index.utilNet);
    const hasTool = Boolean(inm.contraband && PRY_TOOLS.has(inm.contraband));
    if (!frontCell.doorOpen) {
      return {
        key: 'F',
        label: lock === 'locked_shut' ? 'Door Locked Shut' : 'Call Guard to Open Door',
        sublabel: hasTool ? `[2] Pry Open (${inm.contraband})` : undefined,
        kind: 'door',
      };
    }
  }

  const checkCell = frontCell ?? hereCell;
  if (checkCell) {
    if (hasFurniture(checkCell, ['serving_table'])) {
      return {
        key: 'F',
        label: (checkCell.mealStock ?? 0) > 0 ? `Take Meal Tray (${checkCell.mealStock} left)` : 'Serving Table Empty',
        kind: 'fixture',
      };
    }
    if (inm.hasMealTray && hasFurniture(checkCell, ['table', 'bench'])) {
      return { key: 'F', label: 'Eat Hot Meal', kind: 'fixture' };
    }
    if (hasFurniture(checkCell, ['bed'])) {
      return { key: 'F', label: 'Sleep / Rest in Bed', kind: 'fixture' };
    }
    if (hasFurniture(checkCell, ['toilet'])) {
      return { key: 'F', label: 'Use Toilet', kind: 'fixture' };
    }
    if (hasFurniture(checkCell, ['showerhead', 'shower_stall', 'sink'])) {
      return { key: 'F', label: 'Shower / Wash Up', kind: 'fixture' };
    }
    if (hasFurniture(checkCell, ['tv', 'bookshelf', 'phone', 'weight_bench', 'vending_machine'])) {
      return { key: 'F', label: `Use ${checkCell.furniture.replace('_', ' ')}`, kind: 'fixture' };
    }
    if (hasFurniture(checkCell, ['stove']) && checkCell.zone === 'kitchen') {
      return { key: 'F', label: 'Cook Meal Batch (+3 meals)', kind: 'fixture' };
    }
    if ((hereCell?.dirt ?? 0) >= 20) {
      return { key: 'F', label: 'Mop Dirty Floor', kind: 'fixture' };
    }
  }

  if (
    hereCell &&
    (hereCell.zone === 'workshop' ||
      hereCell.zone === 'kitchen' ||
      hereCell.zone === 'mines' ||
      hereCell.zone === 'visitation')
  ) {
    return { key: '3', label: `Scavenge Contraband (${hereCell.zone})`, kind: 'fixture' };
  }

  return { key: '', label: '', kind: 'none' };
}

export function performFirstPersonAction(
  ctx: SimContext,
  action: FirstPersonActionType,
  yaw: number,
  applyInfraction: ApplyInfractionFn
): { message: string; floorChanged?: number } {
  const ctrl = getControlledEntity(ctx);
  if (!ctrl || !ctx.playerControl) return { message: '' };

  const index = getFacilityIndex(ctx.grid);
  const { entity } = ctrl;
  const hereX = Math.round(entity.x);
  const hereZ = Math.round(entity.z);
  const hereCell = ctx.grid[entity.floor]?.[hereZ]?.[hereX];
  const front = getFrontTile(ctx.grid, entity.floor, entity.x, entity.z, yaw, 2.2);
  const frontCell = front ? ctx.grid[front.floor]?.[front.z]?.[front.x] : null;
  const markDirty = (c: GridCoord) => {
    if (!ctx.dirtyTiles) ctx.dirtyTiles = [];
    ctx.dirtyTiles.push({ ...c });
  };
  const setMsg = (msg: string, floorChanged?: number) => {
    if (ctx.playerControl) {
      ctx.playerControl.lastActionMsg = msg;
      ctx.playerControl.lastActionTime = Date.now();
    }
    return { message: msg, floorChanged };
  };

  // Floor transitions via stairs/elevator
  if (
    action === 'interact' &&
    hereCell &&
    (hereCell.tile === 'stairs_up' || hereCell.tile === 'stairs_down' || hereCell.tile === 'elevator')
  ) {
    if (hereCell.tile === 'stairs_up' && entity.floor + 1 < NUM_FLOORS) {
      entity.floor += 1;
      return setMsg(`Moved up to Floor ${entity.floor + 1}`, entity.floor);
    }
    if (hereCell.tile === 'stairs_down' && entity.floor - 1 >= 0) {
      entity.floor -= 1;
      return setMsg(`Moved down to Floor ${entity.floor + 1}`, entity.floor);
    }
    if (hereCell.tile === 'elevator') {
      for (let df = 1; df < NUM_FLOORS; df++) {
        const nf = (entity.floor + df) % NUM_FLOORS;
        if (ctx.grid[nf]?.[hereZ]?.[hereX]?.tile === 'elevator') {
          entity.floor = nf;
          return setMsg(`Elevator arrived at Floor ${nf + 1}`, nf);
        }
      }
    }
  }

  // GUARD ACTIONS
  if (ctrl.kind === 'guard') {
    const guard = ctrl.entity;

    if (action === 'slot4') {
      ctx.rules.emergencyLockdown = !ctx.rules.emergencyLockdown;
      pushNotice(
        ctx,
        ctx.rules.emergencyLockdown
          ? 'EMERGENCY LOCKDOWN initiated!'
          : 'Emergency Lockdown lifted.',
        ctx.rules.emergencyLockdown ? 'alert' : 'good'
      );
      return setMsg(
        ctx.rules.emergencyLockdown ? 'EMERGENCY LOCKDOWN ON' : 'Lockdown Lifted'
      );
    }

    if (action === 'slot3') {
      if (frontCell && isDoorTile(frontCell.tile) && front) {
        const nextMode =
          (frontCell.doorLockMode ?? 'auto') === 'locked_shut' ? 'auto' : 'locked_shut';
        frontCell.doorLockMode = nextMode;
        if (nextMode === 'locked_shut') frontCell.doorOpen = false;
        markDirty(front);
        return setMsg(nextMode === 'locked_shut' ? 'Door LOCKED SHUT' : 'Door set to AUTO');
      }
      return setMsg('Look at a door to lock/unlock');
    }

    if (action === 'slot1') {
      const target = findNearbyInmate(ctx, entity.floor, entity.x, entity.z, yaw, 2.8);
      if (!target) return setMsg('No inmate close enough to search');
      if (target.contraband) {
        const item = target.contraband;
        target.contraband = null;
        applyInfraction(ctx, target, 'contraband', `Officer search: ${item}`);
        cuffInmateForPunishment(target, `Caught with ${item} — cuffed`);
        pushNotice(ctx, `${guard.name} confiscated ${item} from ${target.name}!`, 'warning');
        return setMsg(`Found ${item} on ${target.name} — Cuffed!`);
      }
      return setMsg(`Searched ${target.name} — clean`);
    }

    if (action === 'slot2') {
      if (guard.escortInmateId) {
        const esc = ctx.inmates.find((i) => i.id === guard.escortInmateId);
        guard.escortInmateId = null;
        if (esc) {
          esc.escortGuardId = null;
          esc.handcuffed = false;
          if (isInmateInIntake(esc)) {
            esc.civilianClothes = false;
            esc.intakeStage = 'done';
          }
          esc.status = esc.punishmentTimer > 0 ? 'lockdown' : 'idle';
          return setMsg(`Released ${esc.name}`);
        }
      }
      const target = findNearbyInmate(ctx, entity.floor, entity.x, entity.z, yaw, 2.8);
      if (!target) return setMsg('No inmate nearby to cuff/escort');
      target.handcuffed = true;
      target.escortGuardId = guard.id;
      target.status = 'escorted';
      guard.escortInmateId = target.id;
      return setMsg(`Cuffed & escorting ${target.name}`);
    }

    // Interact (F)
    const fighter = ctx.inmates.find(
      (i) => i.status === 'fighting' && i.floor === entity.floor && Math.hypot(i.x - entity.x, i.z - entity.z) < 2.6
    );
    if (fighter) {
      applyInfraction(ctx, fighter, 'fighting', 'Subdued by Officer');
      cuffInmateForPunishment(fighter, 'Subdued & cuffed');
      fighter.escortGuardId = guard.id;
      guard.escortInmateId = fighter.id;
      return setMsg(`Subdued & cuffed ${fighter.name}`);
    }

    if (guard.escortInmateId) {
      const esc = ctx.inmates.find((i) => i.id === guard.escortInmateId);
      if (esc) {
        if (isInmateInIntake(esc) && frontCell) {
          if (hasFurniture(frontCell, ['intake_desk'])) {
            completeIntakeStageAction(ctx, guard, esc, 'to_desk', index);
            return setMsg(`Booked ${esc.name} at Intake Desk`);
          }
          if (hasFurniture(frontCell, ['scanner_station'])) {
            completeIntakeStageAction(ctx, guard, esc, 'to_scanner', index);
            return setMsg(`Scanned ${esc.name} at Booking Station`);
          }
          if (hasFurniture(frontCell, ['uniform_rack'])) {
            completeIntakeStageAction(ctx, guard, esc, 'to_uniform', index);
            return setMsg(`Issued uniform to ${esc.name}`);
          }
        }
        guard.escortInmateId = null;
        esc.escortGuardId = null;
        esc.handcuffed = false;
        if (isInmateInIntake(esc)) {
          esc.civilianClothes = false;
          esc.intakeStage = 'done';
        }
        const pDest =
          esc.punishmentTimer > 0
            ? findFreePunishmentCell(ctx, esc, esc.punishmentType ?? 'lockdown', index.validMasks)
            : null;
        esc.status =
          esc.punishmentTimer > 0 && (pDest || hereCell?.zone === 'solitary')
            ? esc.punishmentType === 'solitary'
              ? 'solitary'
              : 'lockdown'
            : 'idle';
        return setMsg(`Released ${esc.name}`);
      }
    }

    const nearInm = findNearbyInmate(ctx, entity.floor, entity.x, entity.z, yaw, 2.5);
    if (nearInm) {
      if (nearInm.handcuffed || isInmateInIntake(nearInm)) {
        nearInm.escortGuardId = guard.id;
        nearInm.status = 'escorted';
        guard.escortInmateId = nearInm.id;
        return setMsg(`Escorting ${nearInm.name}`);
      }
      if (nearInm.contraband) {
        const item = nearInm.contraband;
        nearInm.contraband = null;
        applyInfraction(ctx, nearInm, 'contraband', `Officer frisk: ${item}`);
        cuffInmateForPunishment(nearInm, `Caught with ${item} — cuffed`);
        return setMsg(`Confiscated ${item} from ${nearInm.name}!`);
      }
      return setMsg(`Frisked ${nearInm.name} — no contraband`);
    }

    if (frontCell && hasFurniture(frontCell, ['door_controller']) && front) {
      const cur = getControllerDoorMode(frontCell);
      const next =
        cur === 'auto' ? 'locked_shut' : cur === 'locked_shut' ? 'locked_open' : 'auto';
      frontCell.doorLockMode = next;
      frontCell.controllerOn = next === 'locked_open';
      markDirty(front);
      return setMsg(`Door Controller → ${next.replace('_', ' ').toUpperCase()}`);
    }

    if (frontCell && isDoorTile(frontCell.tile) && front) {
      frontCell.doorOpen = !frontCell.doorOpen;
      markDirty(front);
      return setMsg(frontCell.doorOpen ? 'Opened door' : 'Closed door');
    }

    return setMsg('Nothing to interact with');
  }

  // INMATE ACTIONS
  const inm = ctrl.entity;

  if (action === 'slot1') {
    if (frontCell && isDoorTile(frontCell.tile) && front) {
      inm.waitingDoor = { ...front };
      return setMsg('Called a Guard to open this door');
    }
    return setMsg('Called for a Guard');
  }

  if (action === 'slot2') {
    if (!frontCell || !isDoorTile(frontCell.tile) || !front) {
      return setMsg('Face a closed door to pry it open');
    }
    if (!inm.contraband || !PRY_TOOLS.has(inm.contraband)) {
      return setMsg('Need a contraband tool! (Press [3] in Workshop/Kitchen/Mines)');
    }
    const caught =
      ctx.staff.some(
        (s) => s.role === 'guard' && s.floor === entity.floor && Math.hypot(s.x - entity.x, s.z - entity.z) < 5.5
      ) || (inm.suppression ?? 0) >= 60;
    if (caught) {
      const item = inm.contraband;
      inm.contraband = null;
      applyInfraction(ctx, inm, 'escape_attempt', `Caught prying door with ${item}`);
      cuffInmateForPunishment(inm, 'Caught picking lock — cuffed!');
      pushNotice(ctx, `SECURITY ALERT: ${inm.name} caught prying a door with ${item}!`, 'alert');
      return setMsg(`Caught prying with ${item}! Handcuffed!`);
    }
    frontCell.doorOpen = true;
    markDirty(front);
    return setMsg(`Pried door open with ${inm.contraband}!`);
  }

  if (action === 'slot3') {
    const zone = hereCell?.zone ?? 'none';
    const pool =
      zone === 'mines'
        ? ['Pickaxe Head', 'Iron Spike']
        : zone === 'workshop'
        ? ['Steel File', 'Wrench']
        : zone === 'kitchen'
        ? ['Kitchen Knife', 'Spoon Shiv']
        : zone === 'visitation'
        ? ['Smuggled Phone', 'Steel File']
        : null;
    if (!pool) return setMsg('Scavenge inside Workshop, Kitchen, Mines, or Visitation');
    const guardClose = ctx.staff.some(
      (s) => s.role === 'guard' && s.floor === entity.floor && Math.hypot(s.x - entity.x, s.z - entity.z) < 4
    );
    if (guardClose) {
      applyInfraction(ctx, inm, 'contraband', 'Caught scavenging contraband');
      cuffInmateForPunishment(inm, 'Caught scavenging — cuffed!');
      return setMsg('Caught by a nearby Guard! Handcuffed!');
    }
    const found = pool[Math.floor(Math.random() * pool.length)];
    inm.contraband = found;
    return setMsg(`Found contraband: ${found}!`);
  }

  if (action === 'slot4') {
    const rival = findNearbyInmate(ctx, entity.floor, entity.x, entity.z, yaw, 2.5, inm.id);
    if (!rival) return setMsg('No inmate close enough to shove');
    inm.status = 'fighting';
    rival.status = 'fighting';
    rival.health = clamp((rival.health ?? 100) - 18, 25, 100);
    pushNotice(ctx, `FIGHT: ${inm.name} started a brawl with ${rival.name}!`, 'alert');
    return setMsg(`Shoved ${rival.name} — Brawl started!`);
  }

  // Interact (F) for Inmate
  if (frontCell && isDoorTile(frontCell.tile) && front && !frontCell.doorOpen) {
    if (getEffectiveDoorLockMode(ctx, front, index.utilNet) === 'locked_shut') {
      return setMsg('Door is deadbolted shut!');
    }
    inm.waitingDoor = { ...front };
    return setMsg('Knocked — waiting for a Guard to open door');
  }

  const checkCell = frontCell ?? hereCell;
  if (checkCell) {
    if (hasFurniture(checkCell, ['serving_table'])) {
      if ((checkCell.mealStock ?? 0) > 0) {
        checkCell.mealStock = Math.max(0, (checkCell.mealStock ?? 0) - 1);
        inm.hasMealTray = true;
        return setMsg('Grabbed a hot meal tray! Carry it to a table');
      }
      return setMsg('Serving table is empty! Cook meals in Kitchen');
    }
    if (inm.hasMealTray && hasFurniture(checkCell, ['table', 'bench'])) {
      inm.hasMealTray = false;
      inm.needs.hunger = clamp(inm.needs.hunger + 45, 0, 100);
      return setMsg('Ate hot meal (+45 Hunger)');
    }
    if (hasFurniture(checkCell, ['bed'])) {
      inm.needs.sleep = clamp(inm.needs.sleep + 35, 0, 100);
      return setMsg('Rested in bed (+35 Sleep)');
    }
    if (hasFurniture(checkCell, ['toilet'])) {
      inm.needs.bladder = clamp(inm.needs.bladder + 55, 0, 100);
      return setMsg('Used toilet (+55 Bladder)');
    }
    if (hasFurniture(checkCell, ['showerhead', 'shower_stall', 'sink'])) {
      inm.needs.hygiene = clamp(inm.needs.hygiene + 45, 0, 100);
      return setMsg('Washed up (+45 Hygiene)');
    }
    if (hasFurniture(checkCell, ['tv', 'bookshelf', 'phone', 'weight_bench', 'vending_machine'])) {
      inm.needs.recreation = clamp(inm.needs.recreation + 28, 0, 100);
      inm.needs.freedom = clamp(inm.needs.freedom + 22, 0, 100);
      return setMsg('Relaxed & boosted mood!');
    }
    if (hasFurniture(checkCell, ['stove']) && checkCell.zone === 'kitchen') {
      const sTables = ctx.grid[entity.floor]
        ?.flat()
        .filter((c) => c.zone === 'canteen' && hasFurniture(c, ['serving_table']));
      if (sTables && sTables.length > 0) {
        sTables[0].mealStock = Math.min(24, (sTables[0].mealStock ?? 0) + 3);
        ctx.budget += 5;
        return setMsg('Cooked 3 meals & stocked Canteen (+$5)!');
      }
      return setMsg('Build a Serving Table in an enclosed Canteen first');
    }
  }
  if (hereCell && (hereCell.dirt ?? 0) >= 20) {
    hereCell.dirt = 0;
    ctx.budget += 3;
    return setMsg('Mopped floor spotless (+$3)!');
  }

  return setMsg('Nothing to interact with');
}
