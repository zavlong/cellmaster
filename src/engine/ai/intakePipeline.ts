import {
  GridCoord,
  Inmate,
  IntakeStage,
  StaffMember,
} from '../../types/prison';
import { isTilePowered } from '../utilities';
import { findNearestFromList, FacilityIndex } from './spatialIndex';
import type { SimContext } from '../simulation';

export function isInmateInIntake(inm: Inmate): boolean {
  return Boolean(inm.intakeStage && inm.intakeStage !== 'done');
}

export function initNewIntakeInmate(inm: Inmate) {
  inm.intakeStage = 'arriving';
  inm.civilianClothes = true;
  inm.handcuffed = true;
  inm.escortGuardId = null;
  inm.waitingDoor = null;
  inm.health = 100;
  inm.suppression = 0;
  inm.status = 'intake';
  inm.thought = 'Arrived at reception — awaiting guard escort';
}

export function hasAnyIntakeStation(index: FacilityIndex): boolean {
  return (
    index.intakeDesks.length > 0 ||
    index.scannerStations.length > 0 ||
    index.uniformRacks.length > 0
  );
}

export function getNextIntakeStep(
  ctx: SimContext,
  inm: Inmate,
  index: FacilityIndex
): { stage: IntakeStage; target: GridCoord | null; label: string } {
  const from: GridCoord = {
    floor: inm.floor,
    x: Math.round(inm.x),
    z: Math.round(inm.z),
  };
  const stage = inm.intakeStage ?? 'done';

  const nextDesk = () =>
    findNearestFromList(index.intakeDesks, from, 'intake', ctx.grid)[0] ?? null;
  const nextScanner = () =>
    findNearestFromList(index.scannerStations, from, 'intake', ctx.grid)[0] ?? null;
  const nextUniform = () =>
    findNearestFromList(index.uniformRacks, from, 'intake', ctx.grid)[0] ?? null;

  if (stage === 'arriving') {
    const desk = nextDesk();
    if (desk) return { stage: 'to_desk', target: desk, label: 'Intake Desk' };
    const scanner = nextScanner();
    if (scanner) return { stage: 'to_scanner', target: scanner, label: 'Booking Station' };
    const rack = nextUniform();
    if (rack) return { stage: 'to_uniform', target: rack, label: 'Uniform Rack' };
    return { stage: 'to_cell', target: inm.assignedCell, label: 'Assigned Cell' };
  }

  if (stage === 'to_desk') {
    const scanner = nextScanner();
    if (scanner) return { stage: 'to_scanner', target: scanner, label: 'Booking Station' };
    const rack = nextUniform();
    if (rack) return { stage: 'to_uniform', target: rack, label: 'Uniform Rack' };
    return { stage: 'to_cell', target: inm.assignedCell, label: 'Assigned Cell' };
  }

  if (stage === 'to_scanner') {
    const rack = nextUniform();
    if (rack) return { stage: 'to_uniform', target: rack, label: 'Uniform Rack' };
    return { stage: 'to_cell', target: inm.assignedCell, label: 'Assigned Cell' };
  }

  if (stage === 'to_uniform') {
    return { stage: 'to_cell', target: inm.assignedCell, label: 'Assigned Cell' };
  }

  return { stage: 'done', target: null, label: 'Done' };
}

function notifyIntake(
  ctx: SimContext,
  message: string,
  severity: 'info' | 'good' | 'warning' | 'alert' = 'info'
) {
  const m = Math.floor(ctx.gameMinutes);
  const day = Math.floor(m / 1440) + 1;
  const dayMin = m % 1440;
  const hh = Math.floor(dayMin / 60)
    .toString()
    .padStart(2, '0');
  const mm = (dayMin % 60).toString().padStart(2, '0');
  ctx.notifications.unshift({
    id: `notif-${++ctx.nextIdCounter}`,
    timeStr: `Day ${day} · ${hh}:${mm}`,
    message,
    severity,
  });
  if (ctx.notifications.length > 35) {
    ctx.notifications.length = 35;
  }
}

export function performBasicReceptionCheck(
  ctx: SimContext,
  guard: StaffMember,
  inm: Inmate
) {
  if (inm.contraband && Math.random() < 0.6) {
    const item = inm.contraband;
    inm.contraband = null;
    notifyIntake(
      ctx,
      `Reception frisk by ${guard.name} confiscated ${item} from ${inm.name}`,
      'good'
    );
  }
  inm.civilianClothes = false;
  inm.thought = 'Cleared reception — escorted to cell';
  if (!ctx.intakeTipShown) {
    ctx.intakeTipShown = true;
    notifyIntake(
      ctx,
      'Tip: Build an Intake Room (Intake Desk, Booking Station, Uniform Rack) for thorough contraband screening!',
      'info'
    );
  }
}

export function completeIntakeStageAction(
  ctx: SimContext,
  guard: StaffMember,
  inm: Inmate,
  completedStage: IntakeStage,
  index: FacilityIndex
) {
  if (completedStage === 'to_desk') {
    if (inm.contraband && Math.random() < 0.85) {
      const item = inm.contraband;
      inm.contraband = null;
      notifyIntake(
        ctx,
        `Intake booking confiscated ${item} from ${inm.name} (${inm.code})`,
        'good'
      );
    }
    inm.thought = 'Booked at Intake Desk';
    guard.thought = `Booked ${inm.code} at Intake Desk`;
    return;
  }

  if (completedStage === 'to_scanner') {
    const powered =
      isTilePowered(
        index.utilNet,
        inm.floor,
        Math.round(inm.x),
        Math.round(inm.z),
        index.gridW
      ) ||
      isTilePowered(
        index.utilNet,
        guard.floor,
        Math.round(guard.x),
        Math.round(guard.z),
        index.gridW
      );
    if (inm.contraband && Math.random() < (powered ? 0.95 : 0.4)) {
      const item = inm.contraband;
      inm.contraband = null;
      notifyIntake(
        ctx,
        `Intake booking confiscated ${item} from ${inm.name} (${inm.code})`,
        'good'
      );
    }
    inm.thought = powered
      ? 'Mugshot & fingerprints logged'
      : 'Booking Station unpowered — manual check';
    guard.thought = powered
      ? `Logged biometrics for ${inm.code}`
      : `Manual screening for ${inm.code} (no power)`;
    return;
  }

  if (completedStage === 'to_uniform') {
    inm.civilianClothes = false;
    inm.thought = 'Issued prison uniform';
    guard.thought = `Issued uniform to ${inm.code}`;
    return;
  }

  if (completedStage === 'to_cell') {
    inm.civilianClothes = false;
    inm.handcuffed = false;
    inm.intakeStage = 'done';
    inm.escortGuardId = null;
    inm.status = 'idle';
    inm.thought = 'Settling into cell';
    guard.escortInmateId = null;
    guard.state = 'patrolling';
    guard.thought = 'Intake escort complete';
    notifyIntake(ctx, `${guard.name} escorted ${inm.name} (${inm.code}) to cell`, 'good');
  }
}
