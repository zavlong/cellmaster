import {
  CellData,
  Inmate,
  PrisonRules,
  SectorAccess,
  SecurityLevel,
} from '../types/prison';

export interface SectorOption {
  id: SectorAccess;
  label: string;
  shortLabel: string;
  color: string;
  kind: 'general' | 'security' | 'punishment';
}

export const BUILT_IN_SECTORS: SectorOption[] = [
  { id: 'shared', label: 'Shared', shortLabel: 'SHARED', color: '#94a3b8', kind: 'general' },
  { id: 'min', label: 'Min Sec', shortLabel: 'MIN SEC', color: '#16a34a', kind: 'security' },
  { id: 'med', label: 'Med Sec', shortLabel: 'MED SEC', color: '#d97706', kind: 'security' },
  { id: 'max', label: 'Max Sec', shortLabel: 'MAX SEC', color: '#dc2626', kind: 'security' },
  { id: 'staff_only', label: 'Staff Only', shortLabel: 'STAFF ONLY', color: '#1e293b', kind: 'security' },
  { id: 'solitary', label: 'Solitary', shortLabel: 'SOLITARY', color: '#64748b', kind: 'punishment' },
  { id: 'lockdown', label: 'Lockdown', shortLabel: 'LOCKDOWN', color: '#991b1b', kind: 'punishment' },
  { id: 'restricted', label: 'Restricted', shortLabel: 'RESTRICTED', color: '#9333ea', kind: 'punishment' },
];

export function getAllSectorOptions(rules?: PrisonRules): SectorOption[] {
  const custom = (rules?.customPunishments ?? []).map((cp) => ({
    id: cp.id as SectorAccess,
    label: cp.label,
    shortLabel: cp.label.toUpperCase(),
    color: cp.color || '#7c3aed',
    kind: 'punishment' as const,
  }));
  return [...BUILT_IN_SECTORS, ...custom];
}

export function getSectorMeta(
  access: SectorAccess | undefined,
  rules?: PrisonRules
): SectorOption {
  const resolved = access || 'shared';
  const all = getAllSectorOptions(rules);
  const found = all.find((s) => s.id === resolved);
  if (found) return found;
  return {
    id: resolved,
    label: resolved,
    shortLabel: resolved.toUpperCase(),
    color: '#7c3aed',
    kind: 'punishment',
  };
}

export function getEffectiveCellAccess(cell: CellData): SectorAccess {
  if (cell.securityZone && cell.securityZone !== 'shared') {
    return cell.securityZone;
  }
  if (cell.zone === 'solitary') {
    return 'solitary';
  }
  return 'shared';
}

export function isPunishmentSector(access: SectorAccess): boolean {
  return (
    access !== 'shared' &&
    access !== 'min' &&
    access !== 'med' &&
    access !== 'max' &&
    access !== 'staff_only'
  );
}

export function canInmateEnterCell(inmate: Inmate, cell: CellData): boolean {
  const access = getEffectiveCellAccess(cell);
  if (access === 'shared') return true;
  if (access === 'staff_only') return false;
  if (access === 'min' || access === 'med' || access === 'max') {
    return inmate.security === access;
  }
  // Punishment sectors (solitary, lockdown, restricted, or custom punishment blocks)
  return inmate.punishmentTimer > 0 && inmate.punishmentType === access;
}

export function canInmateBeAssignedCell(
  inmateSecurity: SecurityLevel,
  cell: CellData
): boolean {
  if (cell.zone !== 'cell') return false;
  const access = getEffectiveCellAccess(cell);
  return access === 'shared' || access === inmateSecurity;
}
