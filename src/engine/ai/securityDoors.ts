import {
  CellData,
  GridCoord,
  Inmate,
  RegimeActivity,
  RemoteWireLink,
} from '../../types/prison';
import { isDoorTile } from '../catalog';
import { canInmateEnterCell } from '../securityAccess';
import { isTilePowered, UtilityNetworkState } from '../utilities';
import type { SimContext } from '../simulation';

const DOOR_CLOSE_GRACE_MIN = 2.5;

export function doorKey(c: GridCoord): string {
  return `${c.floor},${c.x},${c.z}`;
}

export function isDoorWiredToController(
  wireLinks: RemoteWireLink[],
  coord: GridCoord
): RemoteWireLink | undefined {
  return wireLinks.find(
    (w) =>
      w.kind === 'door' &&
      w.target.floor === coord.floor &&
      w.target.x === coord.x &&
      w.target.z === coord.z
  );
}

export function canInmatePathThrough(
  inmate: Inmate,
  cell: CellData,
  isEscorted: boolean
): boolean {
  if (isEscorted) return true;
  if (!canInmateEnterCell(inmate, cell)) return false;
  if (cell.tile === 'door_fence') {
    return cell.doorOpen === true;
  }
  return true;
}

function markDoorDirty(ctx: SimContext, coord: GridCoord) {
  if (!ctx.dirtyTiles) ctx.dirtyTiles = [];
  ctx.dirtyTiles.push({ floor: coord.floor, x: coord.x, z: coord.z });
}

function openDoor(ctx: SimContext, cell: CellData, coord: GridCoord): boolean {
  if (!ctx.doorCloseTimers) ctx.doorCloseTimers = {};
  const key = doorKey(coord);
  ctx.doorCloseTimers[key] = DOOR_CLOSE_GRACE_MIN;
  if (!cell.doorOpen) {
    cell.doorOpen = true;
    markDoorDirty(ctx, coord);
  }
  return true;
}

function isControllerOpeningForInmate(
  ctx: SimContext,
  link: RemoteWireLink,
  inmate: Inmate,
  utilNet: UtilityNetworkState
): boolean {
  const gridW = ctx.grid[0]?.[0]?.length ?? 32;
  const ctrl = ctx.grid[link.controller.floor]?.[link.controller.z]?.[link.controller.x];
  if (!ctrl) return false;
  if (!isTilePowered(utilNet, link.controller.floor, link.controller.x, link.controller.z, gridW)) {
    return false;
  }
  if (ctrl.controllerOn === true) return true;
  const hasGuardNearby = ctx.staff.some(
    (s) =>
      s.role === 'guard' &&
      s.floor === link.controller.floor &&
      Math.hypot(s.x - link.controller.x, s.z - link.controller.z) < 2.6
  );
  if (!hasGuardNearby) return false;
  return (
    !ctx.rules.emergencyLockdown &&
    inmate.punishmentTimer <= 0 &&
    !inmate.handcuffed
  );
}

export function tryOpenDoorForEntity(
  ctx: SimContext,
  coord: GridCoord,
  entity: { kind: 'staff' } | { kind: 'inmate'; inmate: Inmate; regime: RegimeActivity },
  utilNet: UtilityNetworkState
): boolean {
  const cell = ctx.grid[coord.floor]?.[coord.z]?.[coord.x];
  if (!cell || !isDoorTile(cell.tile)) return true;

  if (cell.doorOpen) {
    if (!ctx.doorCloseTimers) ctx.doorCloseTimers = {};
    ctx.doorCloseTimers[doorKey(coord)] = DOOR_CLOSE_GRACE_MIN;
    return true;
  }

  if (entity.kind === 'staff') {
    return openDoor(ctx, cell, coord);
  }

  const { inmate, regime } = entity;
  if (cell.tile === 'door_wooden') {
    if (canInmateEnterCell(inmate, cell)) {
      return openDoor(ctx, cell, coord);
    }
    return false;
  }

  const link = isDoorWiredToController(ctx.wireLinks ?? [], coord);

  if (cell.tile === 'door_fence') {
    if (
      link &&
      !ctx.rules.emergencyLockdown &&
      inmate.punishmentTimer <= 0 &&
      canInmateEnterCell(inmate, cell) &&
      isControllerOpeningForInmate(ctx, link, inmate, utilNet)
    ) {
      return openDoor(ctx, cell, coord);
    }
    return false;
  }

  // Jail door
  if (link) {
    if (
      !ctx.rules.emergencyLockdown &&
      inmate.punishmentTimer <= 0 &&
      !inmate.handcuffed &&
      canInmateEnterCell(inmate, cell) &&
      isControllerOpeningForInmate(ctx, link, inmate, utilNet)
    ) {
      return openDoor(ctx, cell, coord);
    }
    return false;
  }

  if (
    ctx.rules.emergencyLockdown ||
    inmate.handcuffed ||
    inmate.punishmentTimer > 0 ||
    !canInmateEnterCell(inmate, cell)
  ) {
    return false;
  }

  if (regime === 'SLEEP' || regime === 'LOCKUP') {
    // Allow unescorted inmate to pass inward to return to their assigned cell, not leave it
    if (inmate.assignedCell) {
      const c = inmate.assignedCell;
      const inmDist =
        Math.hypot(inmate.x - c.x, inmate.z - c.z) +
        Math.abs(inmate.floor - c.floor) * 10;
      const doorDist =
        Math.hypot(coord.x - c.x, coord.z - c.z) +
        Math.abs(coord.floor - c.floor) * 10;
      if (doorDist < inmDist) {
        return openDoor(ctx, cell, coord);
      }
    }
    return false;
  }

  return openDoor(ctx, cell, coord);
}

export function forceCloseDoor(ctx: SimContext, coord: GridCoord) {
  const cell = ctx.grid[coord.floor]?.[coord.z]?.[coord.x];
  if (!cell || !isDoorTile(cell.tile)) return;
  if (cell.doorOpen) {
    cell.doorOpen = false;
    markDoorDirty(ctx, coord);
  }
  if (ctx.doorCloseTimers) {
    delete ctx.doorCloseTimers[doorKey(coord)];
  }
}

export function stepDoorTimers(
  ctx: SimContext,
  dtGameMin: number,
  utilNet: UtilityNetworkState
) {
  const timers = ctx.doorCloseTimers;
  if (!timers) return;
  const gridW = ctx.grid[0]?.[0]?.length ?? 32;

  for (const key of Object.keys(timers)) {
    const remaining = timers[key] - dtGameMin;
    if (remaining > 0) {
      timers[key] = remaining;
      continue;
    }

    const [fs, xs, zs] = key.split(',');
    const floor = Number(fs);
    const x = Number(xs);
    const z = Number(zs);
    const cell = ctx.grid[floor]?.[z]?.[x];
    if (!cell || !isDoorTile(cell.tile) || !cell.doorOpen) {
      delete timers[key];
      continue;
    }

    // Keep open if a powered door controller is latched ON
    const link = isDoorWiredToController(ctx.wireLinks ?? [], { floor, x, z });
    if (link) {
      const ctrl =
        ctx.grid[link.controller.floor]?.[link.controller.z]?.[link.controller.x];
      if (
        ctrl?.controllerOn === true &&
        isTilePowered(
          utilNet,
          link.controller.floor,
          link.controller.x,
          link.controller.z,
          gridW
        )
      ) {
        timers[key] = 1.0;
        continue;
      }
    }

    // Keep open while anyone is standing in the doorway
    const occupied =
      ctx.staff.some(
        (s) => s.floor === floor && Math.hypot(s.x - x, s.z - z) < 1.3
      ) ||
      ctx.inmates.some(
        (i) => i.floor === floor && Math.hypot(i.x - x, i.z - z) < 1.3
      );
    if (occupied) {
      timers[key] = 0.8;
      continue;
    }

    cell.doorOpen = false;
    markDoorDirty(ctx, { floor, x, z });
    delete timers[key];
  }
}
