import {
  FurnitureType,
  Inmate,
  InmateJob,
  ZoneType,
} from '../../types/prison';
import { isInmateInIntake } from './intakePipeline';
import { countCanteenMeals } from './kitchenSystem';
import { countDirtyTiles } from './maintenanceSystem';
import { FacilityIndex } from './spatialIndex';
import type { SimContext } from '../simulation';

export interface InmateJobMeta {
  id: InmateJob;
  label: string;
  shortLabel: string;
  color: string;
}

export const INMATE_JOBS: InmateJobMeta[] = [
  { id: 'unassigned', label: 'Auto / Any', shortLabel: 'Auto', color: '#94a3b8' },
  { id: 'kitchen', label: 'Kitchen', shortLabel: 'Kitchen', color: '#ef4444' },
  { id: 'maintenance', label: 'Maintenance', shortLabel: 'Maint.', color: '#10b981' },
  { id: 'laundry', label: 'Laundry', shortLabel: 'Laundry', color: '#0ea5e9' },
  { id: 'workshop', label: 'Workshop', shortLabel: 'Workshop', color: '#ea580c' },
  { id: 'library', label: 'Library', shortLabel: 'Library', color: '#8b5cf6' },
  { id: 'mines', label: 'Mines & Quarry', shortLabel: 'Mines', color: '#78716c' },
  { id: 'farm', label: 'Farm & Orchard', shortLabel: 'Farm', color: '#84cc16' },
  { id: 'garden', label: 'Garden', shortLabel: 'Garden', color: '#14b8a6' },
];

export const ASSIGNABLE_JOBS: InmateJobMeta[] = INMATE_JOBS.filter(
  (j) => j.id !== 'unassigned'
);

export function getJobMeta(job?: InmateJob): InmateJobMeta {
  return INMATE_JOBS.find((j) => j.id === (job ?? 'unassigned')) ?? INMATE_JOBS[0];
}

export function syncJobQuotas(ctx: SimContext) {
  const quotas = ctx.rules.jobQuotas;
  if (!quotas) return;

  const secRank = (s: Inmate['security']) => (s === 'min' ? 0 : s === 'med' ? 1 : 2);
  const eligible = () =>
    ctx.inmates
      .filter(
        (i) =>
          (!i.assignedJob || i.assignedJob === 'unassigned') &&
          !isInmateInIntake(i) &&
          i.punishmentTimer <= 0
      )
      .sort((a, b) => secRank(a.security) - secRank(b.security));

  for (const jobMeta of ASSIGNABLE_JOBS) {
    const job = jobMeta.id as Exclude<InmateJob, 'unassigned'>;
    const desired = Math.max(0, Math.floor(quotas[job] ?? 0));
    if (desired <= 0) continue;

    const current = ctx.inmates.filter((i) => i.assignedJob === job).length;
    if (current >= desired) continue;

    const pool = eligible();
    let need = desired - current;
    for (const inm of pool) {
      if (need <= 0) break;
      inm.assignedJob = job;
      need--;
    }
  }
}

export function resolveEffectiveWorkJob(
  ctx: SimContext,
  inmate: Inmate,
  index: FacilityIndex
): Exclude<InmateJob, 'unassigned'> | 'any' {
  if (inmate.assignedJob && inmate.assignedJob !== 'unassigned') {
    return inmate.assignedJob;
  }

  // Smart auto-fill when unassigned inmates work in a facility without hired Cooks/Janitors
  const hasHiredJanitors = ctx.staff.some((s) => s.role === 'janitor');
  const { totalMeals, servingTables } = countCanteenMeals(ctx.grid, index.validMasks);
  if (servingTables.length > 0 && totalMeals < Math.max(ctx.inmates.length, 6)) {
    return 'kitchen';
  }
  if (!hasHiredJanitors && countDirtyTiles(ctx.grid) > 0) {
    return 'maintenance';
  }
  return 'any';
}

export function getJobTargetsFilter(
  job: Exclude<InmateJob, 'unassigned'>
): { furniture: FurnitureType[]; zone: ZoneType[] } | null {
  switch (job) {
    case 'laundry':
      return {
        furniture: ['washing_machine', 'dryer', 'ironing_board'],
        zone: ['laundry'],
      };
    case 'workshop':
      return {
        furniture: [
          'workshop_press',
          'furnace',
          'metal_workbench',
          'sewing_table',
          'table_saw',
          'workbench',
        ],
        zone: ['workshop'],
      };
    case 'library':
      return {
        furniture: ['reading_table', 'bookshelf'],
        zone: ['library'],
      };
    case 'mines':
      return {
        furniture: ['ore_cart', 'quarry_pit'],
        zone: ['mines'],
      };
    case 'farm':
      return {
        furniture: ['crop_plot', 'tree_plot'],
        zone: ['farm'],
      };
    case 'garden':
      return {
        furniture: ['planter_box'],
        zone: ['garden'],
      };
    default:
      return null;
  }
}
