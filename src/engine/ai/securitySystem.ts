import { GridCoord, Inmate, StaffMember } from '../../types/prison';
import { isWalkableTile } from '../catalog';
import { findPath } from '../pathfinding';
import { canInmateEnterCell, getEffectiveCellAccess } from '../securityAccess';
import { isRoomBarrier } from '../cellRooms';
import { isTilePowered } from '../utilities';
import { FacilityIndex, findNearestFromList } from './spatialIndex';
import {
  forceCloseDoor,
  getEffectiveDoorLockMode,
  tryOpenDoorForEntity,
} from './securityDoors';
import {
  completeIntakeStageAction,
  getNextIntakeStep,
  hasAnyIntakeStation,
  isInmateInIntake,
  performBasicReceptionCheck,
} from './intakePipeline';
import type { SimContext } from '../simulation';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function computeInmateSuppression(
  ctx: SimContext,
  inm: Inmate,
  index: FacilityIndex
): number {
  let score = 0;

  // Nearby guards on same floor
  const guardBonus = ctx.rules.armedGuards ? 42 : 28;
  for (const s of ctx.staff) {
    if (s.role !== 'guard' || s.floor !== inm.floor) continue;
    if (Math.hypot(s.x - inm.x, s.z - inm.z) < 6) {
      score += guardBonus;
      break;
    }
  }

  // Manned guard towers
  for (const tower of index.guardTowers) {
    if (tower.floor !== inm.floor) continue;
    if (Math.hypot(tower.x - inm.x, tower.z - inm.z) >= 14) continue;
    const manned = ctx.staff.some(
      (s) =>
        s.role === 'guard' &&
        s.floor === tower.floor &&
        Math.hypot(s.x - tower.x, s.z - tower.z) < 2.2
    );
    if (manned) {
      score += 40;
      break;
    }
  }

  // Powered CCTV cameras
  for (const cam of index.cctvCameras) {
    if (cam.floor !== inm.floor) continue;
    if (Math.hypot(cam.x - inm.x, cam.z - inm.z) >= 7) continue;
    if (isTilePowered(index.utilNet, cam.floor, cam.x, cam.z, index.gridW)) {
      score += 22;
      break;
    }
  }

  // Perimeter deterrence (outer walls/fences, barbed wire, powered electric fences on floor 0)
  if (inm.floor === 0 && ctx.grid[0]) {
    const ix = Math.round(inm.x);
    const iz = Math.round(inm.z);
    let bestPerim = 0;
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        const nx = ix + dx;
        const nz = iz + dz;
        const c = ctx.grid[0][nz]?.[nx];
        if (!c) continue;
        if (c.wallKind === 'outer' || c.tile === 'door_fence') {
          const elecOn =
            Boolean(c.electrified) &&
            isTilePowered(index.utilNet, 0, nx, nz, index.gridW);
          const bonus = c.barbedWire || elecOn ? 25 : 15;
          if (bonus > bestPerim) bestPerim = bonus;
        }
      }
    }
    score += bestPerim;
  }

  return Math.min(100, score);
}

export function cuffInmateForPunishment(inm: Inmate, reasonThought?: string) {
  inm.handcuffed = true;
  inm.status = 'handcuffed';
  inm.path = [];
  inm.actionTimer = 0;
  inm.escortGuardId = null;
  inm.waitingDoor = null;
  inm.thought = reasonThought ?? 'Handcuffed — awaiting guard escort';
}

export function findFreePunishmentCell(
  ctx: SimContext,
  inm: Inmate,
  pType: string,
  validMasks: Uint8Array[]
): GridCoord | null {
  const gridH = ctx.grid[0]?.length ?? 32;
  const gridW = ctx.grid[0]?.[0]?.length ?? 32;
  const claimed = new Set<string>();
  for (const other of ctx.inmates) {
    if (other.id === inm.id) continue;
    if (other.status === 'solitary' || other.status === 'lockdown') {
      claimed.add(`${other.floor},${Math.round(other.x)},${Math.round(other.z)}`);
    }
  }
  for (const st of ctx.staff) {
    if (st.role === 'guard' && st.escortInmateId && st.escortInmateId !== inm.id) {
      const dest = st.path[st.path.length - 1];
      if (dest) claimed.add(`${dest.floor},${dest.x},${dest.z}`);
    }
  }

  const candidates: Array<{ coord: GridCoord; score: number }> = [];
  for (let f = 0; f < ctx.grid.length; f++) {
    const fGrid = ctx.grid[f];
    const mask = validMasks[f];
    if (!fGrid) continue;
    for (let z = 0; z < gridH; z++) {
      for (let x = 0; x < gridW; x++) {
        const c = fGrid[z]?.[x];
        if (!c || !isWalkableTile(c.tile) || isRoomBarrier(c)) continue;
        if (getEffectiveCellAccess(c) !== pType) continue;
        if (!canInmateEnterCell(inm, c)) continue;
        if (mask && mask.length > 0 && mask[z * gridW + x] !== 1) continue;
        if (claimed.has(`${f},${x},${z}`)) continue;
        const zoneBonus = c.zone === 'solitary' ? 0 : c.zone === 'cell' ? 5 : 20;
        const dist =
          Math.abs(x - Math.round(inm.x)) +
          Math.abs(z - Math.round(inm.z)) +
          Math.abs(f - inm.floor) * 8;
        candidates.push({ coord: { floor: f, x, z }, score: zoneBonus + dist });
      }
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0]?.coord ?? inm.assignedCell ?? null;
}

function sameCoord(a: GridCoord | null | undefined, b: GridCoord | null | undefined): boolean {
  return Boolean(a && b && a.floor === b.floor && a.x === b.x && a.z === b.z);
}

function dist3(a: { floor: number; x: number; z: number }, b: { floor: number; x: number; z: number }): number {
  return a.floor === b.floor ? Math.hypot(a.x - b.x, a.z - b.z) : 999;
}

function notifyGuard(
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

function closeNearbyDoorBehind(ctx: SimContext, cellCoord: GridCoord) {
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dz] of dirs) {
    const nx = cellCoord.x + dx;
    const nz = cellCoord.z + dz;
    const nb = ctx.grid[cellCoord.floor]?.[nz]?.[nx];
    if (nb && (nb.tile === 'door_jail' || nb.tile === 'door_wooden' || nb.tile === 'door_fence')) {
      forceCloseDoor(ctx, { floor: cellCoord.floor, x: nx, z: nz });
    }
  }
}

function leadEscortedInmate(guard: StaffMember, inm: Inmate, dtRealSec: number, speedMultiplier: number) {
  inm.status = 'escorted';
  inm.path = [];
  if (inm.floor !== guard.floor) {
    inm.floor = guard.floor;
    inm.x = guard.x;
    inm.z = guard.z;
    inm.facing = guard.facing;
    return;
  }
  const trailX = guard.x - Math.sin(guard.facing) * 0.55;
  const trailZ = guard.z - Math.cos(guard.facing) * 0.55;
  const dx = trailX - inm.x;
  const dz = trailZ - inm.z;
  const d = Math.hypot(dx, dz);
  if (d > 0.08) {
    const step = Math.min(d, Math.max(2.6 * speedMultiplier * dtRealSec, d * 0.25));
    inm.x += (dx / d) * step;
    inm.z += (dz / d) * step;
    inm.facing = Math.atan2(dx, dz);
  }
}

export function stepGuardAI(
  ctx: SimContext,
  guard: StaffMember,
  index: FacilityIndex,
  dtRealSec: number,
  dtGameMin: number,
  speedMultiplier: number,
  newHour: number,
  isRollCallActive: boolean,
  applyInfraction: (ctx: SimContext, inm: Inmate, infractionId: string, reason: string) => void,
  moveAlongPath: (
    entity: { floor: number; x: number; z: number; facing: number; path: GridCoord[] },
    speedTilesPerSec: number,
    dtSec: number,
    beforeStep?: (next: GridCoord) => boolean
  ) => boolean
) {
  const here: GridCoord = {
    floor: guard.floor,
    x: Math.round(guard.x),
    z: Math.round(guard.z),
  };
  const openDoorStep = (next: GridCoord) =>
    tryOpenDoorForEntity(ctx, next, { kind: 'staff' }, index.utilNet);

  // Clean up stale escort/target links
  let escortedInm: Inmate | undefined;
  if (guard.escortInmateId) {
    escortedInm = ctx.inmates.find((i) => i.id === guard.escortInmateId);
    if (!escortedInm || (!isInmateInIntake(escortedInm) && !escortedInm.handcuffed)) {
      if (escortedInm && escortedInm.escortGuardId === guard.id) {
        escortedInm.escortGuardId = null;
      }
      guard.escortInmateId = null;
      escortedInm = undefined;
    }
  }
  if (guard.targetInmateId) {
    const tf = ctx.inmates.find((i) => i.id === guard.targetInmateId && i.status === 'fighting');
    if (!tf) guard.targetInmateId = null;
  }

  // Priority 1: Active Escort (Intake pipeline OR Punishment escort)
  if (escortedInm) {
    escortedInm.escortGuardId = guard.id;
    guard.state = 'escorting';
    guard.targetDoor = null;
    guard.assignedPost = null;

    if (dist3(guard, escortedInm) > 1.45) {
      const targetPos: GridCoord = {
        floor: escortedInm.floor,
        x: Math.round(escortedInm.x),
        z: Math.round(escortedInm.z),
      };
      if (guard.path.length === 0 || !sameCoord(guard.path[guard.path.length - 1], targetPos)) {
        guard.path = findPath(ctx.grid, here, targetPos);
      }
      guard.thought = `Going to escort ${escortedInm.code}`;
      moveAlongPath(guard, 3.0 * speedMultiplier, dtRealSec, openDoorStep);
      return;
    }

    // Beside inmate — lead them smoothly
    leadEscortedInmate(guard, escortedInm, dtRealSec, speedMultiplier);

    if (guard.path.length > 0) {
      moveAlongPath(guard, 2.2 * speedMultiplier, dtRealSec, openDoorStep);
      return;
    }

    if (guard.actionTimer > 0) {
      guard.actionTimer -= dtGameMin;
      if (guard.actionTimer > 0) return;
      // Station pause finished
      if (isInmateInIntake(escortedInm)) {
        if (escortedInm.intakeStage === 'arriving') {
          performBasicReceptionCheck(ctx, guard, escortedInm);
          escortedInm.intakeStage = 'to_cell';
        } else if (escortedInm.intakeStage) {
          completeIntakeStageAction(ctx, guard, escortedInm, escortedInm.intakeStage, index);
          if (escortedInm.intakeStage === 'done') return;
        }
      }
    }

    if (isInmateInIntake(escortedInm)) {
      const stage = escortedInm.intakeStage ?? 'arriving';
      if (stage === 'arriving' && !hasAnyIntakeStation(index)) {
        guard.thought = `Screening ${escortedInm.code} at reception`;
        escortedInm.thought = 'Reception screening...';
        guard.actionTimer = 6;
        return;
      }

      const destCell = escortedInm.assignedCell;
      if (stage === 'to_cell' && destCell) {
        if (dist3(guard, destCell) <= 1.2) {
          completeIntakeStageAction(ctx, guard, escortedInm, 'to_cell', index);
          return;
        }
        guard.path = findPath(ctx.grid, here, destCell);
        guard.thought = `Escorting ${escortedInm.code} to cell`;
        escortedInm.thought = `Escorted to cell by ${guard.name}`;
        guard.actionTimer = 2;
        return;
      }

      const nextStep = getNextIntakeStep(ctx, escortedInm, index);
      if (nextStep.stage === 'done' || !nextStep.target) {
        completeIntakeStageAction(ctx, guard, escortedInm, 'to_cell', index);
        return;
      }
      escortedInm.intakeStage = nextStep.stage;
      if (dist3(guard, nextStep.target) <= 1.2) {
        guard.thought = `Processing ${escortedInm.code} at ${nextStep.label}`;
        escortedInm.thought = `At ${nextStep.label}...`;
        guard.actionTimer = 6;
        return;
      }
      guard.path = findPath(ctx.grid, here, nextStep.target);
      guard.thought = `Escorting ${escortedInm.code} to ${nextStep.label}`;
      escortedInm.thought = `Escorted to ${nextStep.label}`;
      guard.actionTimer = nextStep.stage === 'to_cell' ? 1 : 6;
      return;
    }

    // Punishment escort
    const pType = escortedInm.punishmentType ?? 'lockdown';
    const dest =
      findFreePunishmentCell(ctx, escortedInm, pType, index.validMasks) ??
      escortedInm.assignedCell;
    if (!dest) {
      escortedInm.handcuffed = false;
      escortedInm.escortGuardId = null;
      escortedInm.status = pType === 'solitary' ? 'solitary' : 'lockdown';
      guard.escortInmateId = null;
      guard.state = 'patrolling';
      return;
    }
    if (dist3(guard, dest) <= 1.2) {
      escortedInm.handcuffed = false;
      escortedInm.escortGuardId = null;
      escortedInm.x = dest.x;
      escortedInm.z = dest.z;
      escortedInm.floor = dest.floor;
      escortedInm.status = pType === 'solitary' ? 'solitary' : 'lockdown';
      escortedInm.thought =
        pType === 'solitary' ? 'Serving solitary confinement' : 'Serving lockdown punishment';
      guard.escortInmateId = null;
      guard.state = 'patrolling';
      guard.thought = `Secured ${escortedInm.code} in ${pType}`;
      guard.actionTimer = 3;
      closeNearbyDoorBehind(ctx, dest);
      return;
    }
    guard.path = findPath(ctx.grid, here, dest);
    guard.thought = `Escorting ${escortedInm.code} to ${pType}`;
    escortedInm.thought = `Escorted to ${pType} by ${guard.name}`;
    return;
  }

  // Priority 2: Break up active fight (even while moving)
  const nearbyFighter = ctx.inmates.find(
    (i) => i.status === 'fighting' && dist3(guard, i) < 2.0
  );
  if (nearbyFighter) {
    applyInfraction(ctx, nearbyFighter, 'fighting', 'Fight broken up by guard');
    cuffInmateForPunishment(nearbyFighter, 'Subdued & cuffed — awaiting solitary/lockup escort');
    nearbyFighter.escortGuardId = guard.id;
    guard.escortInmateId = nearbyFighter.id;
    guard.targetInmateId = null;
    guard.targetDoor = null;
    guard.assignedPost = null;
    guard.state = 'escorting';
    guard.thought = `Subdued ${nearbyFighter.code} — escorting`;
    guard.actionTimer = 2;
    guard.path = [];
    notifyGuard(ctx, `${guard.name} broke up a fight involving ${nearbyFighter.name}!`, 'warning');
    return;
  }

  // Sprint toward a fighting inmate (at most 2 guards per fighter)
  if (guard.state !== 'responding' || guard.path.length === 0) {
    const fighter = ctx.inmates.find((i) => {
      if (i.status !== 'fighting') return false;
      const assigned = ctx.staff.filter(
        (s) => s.role === 'guard' && s.id !== guard.id && s.targetInmateId === i.id
      ).length;
      return assigned < 2;
    });
    if (fighter) {
      guard.targetInmateId = fighter.id;
      guard.targetDoor = null;
      guard.assignedPost = null;
      guard.path = findPath(ctx.grid, here, {
        floor: fighter.floor,
        x: Math.round(fighter.x),
        z: Math.round(fighter.z),
      });
      guard.state = 'responding';
      guard.thought = `Responding to fight (${fighter.code})!`;
      moveAlongPath(guard, 3.2 * speedMultiplier, dtRealSec, openDoorStep);
      return;
    }
  }

  // Finish active movement or action pause before claiming lower-priority jobs
  if (guard.path.length > 0) {
    const moveSpd = guard.state === 'responding' ? 3.2 : 2.5;
    const arrived = moveAlongPath(guard, moveSpd * speedMultiplier, dtRealSec, openDoorStep);
    if (arrived && guard.state === 'opening_door' && guard.targetDoor) {
      tryOpenDoorForEntity(ctx, guard.targetDoor, { kind: 'staff' }, index.utilNet);
      guard.targetDoor = null;
      guard.state = 'patrolling';
      guard.actionTimer = 2;
    }
    return;
  }
  if (guard.state === 'opening_door' && guard.targetDoor) {
    if (dist3(guard, guard.targetDoor) <= 1.6) {
      tryOpenDoorForEntity(ctx, guard.targetDoor, { kind: 'staff' }, index.utilNet);
    }
    guard.targetDoor = null;
    guard.state = 'patrolling';
  }
  if (guard.actionTimer > 0) {
    const hasUrgentWaiter =
      guard.state === 'patrolling' &&
      ctx.inmates.some(
        (i) =>
          isInmateInIntake(i) ||
          (i.handcuffed === true && !isInmateInIntake(i)) ||
          Boolean(
            i.waitingDoor &&
              !ctx.rules.emergencyLockdown &&
              getEffectiveDoorLockMode(ctx, i.waitingDoor, index.utilNet) !== 'locked_shut'
          )
      );
    if (!hasUrgentWaiter) {
      guard.actionTimer -= dtGameMin;
      return;
    }
    guard.actionTimer = 0;
  }

  // Priority 3: Claim waiting intake arrival
  const intakeWaiting = ctx.inmates
    .filter(
      (i) =>
        isInmateInIntake(i) &&
        !ctx.staff.some(
          (s) => s.role === 'guard' && s.id !== guard.id && s.escortInmateId === i.id
        )
    )
    .sort((a, b) => dist3(guard, a) - dist3(guard, b))[0];
  if (intakeWaiting) {
    guard.escortInmateId = intakeWaiting.id;
    guard.assignedPost = null;
    guard.targetDoor = null;
    intakeWaiting.escortGuardId = guard.id;
    guard.state = 'escorting';
    guard.thought = `Escorting new intake ${intakeWaiting.code}`;
    guard.path = findPath(ctx.grid, here, {
      floor: intakeWaiting.floor,
      x: Math.round(intakeWaiting.x),
      z: Math.round(intakeWaiting.z),
    });
    return;
  }

  // Priority 4: Claim handcuffed inmate awaiting punishment escort
  const cuffedWaiting = ctx.inmates
    .filter(
      (i) =>
        i.handcuffed === true &&
        !isInmateInIntake(i) &&
        !ctx.staff.some(
          (s) => s.role === 'guard' && s.id !== guard.id && s.escortInmateId === i.id
        )
    )
    .sort((a, b) => dist3(guard, a) - dist3(guard, b))[0];
  if (cuffedWaiting) {
    guard.escortInmateId = cuffedWaiting.id;
    guard.assignedPost = null;
    guard.targetDoor = null;
    cuffedWaiting.escortGuardId = guard.id;
    guard.state = 'escorting';
    guard.thought = `Escorting cuffed inmate ${cuffedWaiting.code}`;
    guard.path = findPath(ctx.grid, here, {
      floor: cuffedWaiting.floor,
      x: Math.round(cuffedWaiting.x),
      z: Math.round(cuffedWaiting.z),
    });
    return;
  }

  // Priority 5: Door duty (nearest free guard responds across any floor to unlock authorized doors)
  const navDist = (a: { floor: number; x: number; z: number }, b: GridCoord) =>
    Math.abs(a.x - b.x) + Math.abs(a.z - b.z) + Math.abs(a.floor - b.floor) * 10;
  const waitingInm = ctx.inmates
    .filter((i) => {
      if (!i.waitingDoor) return false;
      if (ctx.rules.emergencyLockdown || i.punishmentTimer > 0 || i.handcuffed) {
        return false;
      }
      if (getEffectiveDoorLockMode(ctx, i.waitingDoor, index.utilNet) === 'locked_shut') {
        return false;
      }
      const doorCell = ctx.grid[i.waitingDoor.floor]?.[i.waitingDoor.z]?.[i.waitingDoor.x];
      if (!doorCell || !canInmateEnterCell(i, doorCell)) {
        return false;
      }
      return !ctx.staff.some(
        (s) => s.role === 'guard' && s.id !== guard.id && sameCoord(s.targetDoor, i.waitingDoor)
      );
    })
    .sort((a, b) => navDist(guard, a.waitingDoor!) - navDist(guard, b.waitingDoor!))[0];
  if (waitingInm && waitingInm.waitingDoor) {
    const dCoord = waitingInm.waitingDoor;
    if (dist3(guard, dCoord) <= 1.6) {
      tryOpenDoorForEntity(ctx, dCoord, { kind: 'staff' }, index.utilNet);
      guard.targetDoor = null;
      guard.thought = 'Unlocked door for inmate';
      guard.actionTimer = 2;
      return;
    }
    guard.targetDoor = { ...dCoord };
    guard.assignedPost = null;
    guard.state = 'opening_door';
    guard.thought = `Unlocking door for ${waitingInm.code}`;
    guard.path = findPath(ctx.grid, here, dCoord);
    return;
  }

  // Priority 7a (quick opportunistic): Search policy check
  const nearbyInmate = ctx.inmates.find(
    (i) =>
      i.floor === guard.floor &&
      !isInmateInIntake(i) &&
      !i.handcuffed &&
      Math.hypot(i.x - guard.x, i.z - guard.z) < 2.2 &&
      i.contraband !== null
  );
  if (nearbyInmate) {
    const policy =
      ctx.rules.securityRules?.[nearbyInmate.security]?.searchPolicy ?? ctx.rules.searchPolicy;
    const chance = policy === 'strict' ? 0.25 : policy === 'random' ? 0.08 : 0;
    if (chance > 0 && Math.random() < chance) {
      const item = nearbyInmate.contraband;
      nearbyInmate.contraband = null;
      applyInfraction(ctx, nearbyInmate, 'contraband', `Guard search: ${item}`);
      cuffInmateForPunishment(nearbyInmate, `Caught with ${item} — awaiting escort`);
      nearbyInmate.escortGuardId = guard.id;
      guard.escortInmateId = nearbyInmate.id;
      guard.state = 'searching';
      guard.thought = `Confiscated ${item} from ${nearbyInmate.code}`;
      guard.actionTimer = 5;
      notifyGuard(
        ctx,
        `${guard.name} searched ${nearbyInmate.name} and confiscated ${item}!`,
        'warning'
      );
      return;
    }
  }

  // Priority 7b: Roll Call sweep
  if (isRollCallActive && ctx.inmates.length > 0) {
    const checkInm = ctx.inmates[Math.floor(Math.random() * ctx.inmates.length)];
    guard.assignedPost = null;
    guard.path = findPath(ctx.grid, here, {
      floor: checkInm.floor,
      x: Math.round(checkInm.x),
      z: Math.round(checkInm.z),
    });
    guard.state = 'patrolling';
    guard.thought = `Roll Call count (${newHour.toString().padStart(2, '0')}:00)`;
    guard.actionTimer = 6;
    return;
  }

  // Priority 6: Unstaffed key security posts (no stacking)
  const postTaken = (coord: GridCoord) =>
    ctx.staff.some(
      (s) =>
        s.role === 'guard' &&
        s.id !== guard.id &&
        (sameCoord(s.assignedPost, coord) ||
          (s.floor === coord.floor && Math.hypot(s.x - coord.x, s.z - coord.z) < 2.2))
    );

  const postCandidates: Array<{ coord: GridCoord; label: string }> = [];
  for (const c of findNearestFromList(index.doorControllers, here)) {
    if (isTilePowered(index.utilNet, c.floor, c.x, c.z, index.gridW) && !postTaken(c)) {
      postCandidates.push({ coord: c, label: 'Door Controller' });
    }
  }
  for (const c of findNearestFromList(index.guardTowers, here)) {
    if (!postTaken(c)) postCandidates.push({ coord: c, label: 'Guard Tower' });
  }
  for (const c of findNearestFromList(index.lightControllers, here)) {
    if (isTilePowered(index.utilNet, c.floor, c.x, c.z, index.gridW) && !postTaken(c)) {
      postCandidates.push({ coord: c, label: 'Light Controller' });
    }
  }
  for (const c of findNearestFromList(index.intakeDesks, here, 'intake', ctx.grid)) {
    if (!postTaken(c)) postCandidates.push({ coord: c, label: 'Intake Desk' });
  }

  if (postCandidates.length > 0) {
    const post = postCandidates[0];
    guard.assignedPost = { ...post.coord };
    guard.state = 'guarding_post';
    if (dist3(guard, post.coord) <= 1.2) {
      guard.thought = `Staffing ${post.label}`;
      guard.actionTimer = 28;
    } else {
      guard.path = findPath(ctx.grid, here, post.coord);
      guard.thought = `Heading to ${post.label}`;
      guard.actionTimer = 28;
    }
    return;
  }

  // Priority 7c: Patrol facility
  guard.assignedPost = null;
  const gridH = index.gridH;
  const gridW = index.gridW;
  const rx = clamp(2 + Math.floor(Math.random() * (gridW - 4)), 1, gridW - 2);
  const rz = clamp(2 + Math.floor(Math.random() * (gridH - 4)), 1, gridH - 2);
  if (isWalkableTile(ctx.grid[0][rz][rx].tile)) {
    guard.path = findPath(ctx.grid, here, { floor: 0, x: rx, z: rz });
    guard.state = 'patrolling';
    guard.thought = 'Patrolling Prison';
    guard.actionTimer = 8;
  }
}
