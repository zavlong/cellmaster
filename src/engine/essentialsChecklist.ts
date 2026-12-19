import {
  CellData,
  FurnitureType,
  Inmate,
  NUM_FLOORS,
  StaffMember,
  ToolCategory,
  UtilityViewMode,
} from '../types/prison';
import { computeValidIndoorZoneMask } from './cellRooms';
import { computeUtilityNetworks, isTilePowered, isTileWatered } from './utilities';

export type ChecklistStatus = 'done' | 'partial' | 'missing';

export interface ChecklistQuickAction {
  category: ToolCategory;
  id: string;
  utilityView?: UtilityViewMode;
}

export interface ChecklistItem {
  id: string;
  group: 'essential' | 'recommended';
  label: string;
  status: ChecklistStatus;
  detail: string;
  action: ChecklistQuickAction;
}

export interface EssentialsReport {
  items: ChecklistItem[];
  essentialsDone: number;
  essentialsTotal: number;
  recommendedDone: number;
  recommendedTotal: number;
}

function cellFurnTypes(cell: CellData): FurnitureType[] {
  const out: FurnitureType[] = [];
  if (cell.furniture !== 'none') out.push(cell.furniture);
  if (cell.furnitureList && cell.furnitureList.length > 0) {
    for (const item of cell.furnitureList) {
      if (item.type !== 'none') out.push(item.type);
    }
  }
  return out;
}

export function evaluatePrisonEssentials(
  grid: CellData[][][],
  staff: StaffMember[],
  inmates: Inmate[]
): EssentialsReport {
  const utilNet = computeUtilityNetworks(grid);
  const gridH = grid[0]?.length ?? 0;
  const gridW = grid[0]?.[0]?.length ?? 0;

  const guardCount = staff.filter((s) => s.role === 'guard').length;
  const cookCount = staff.filter((s) => s.role === 'cook').length;
  const doctorCount = staff.filter((s) => s.role === 'doctor').length;
  const kitchenInmates = inmates.filter((i) => i.assignedJob === 'kitchen').length;
  const maintenanceInmates = inmates.filter((i) => i.assignedJob === 'maintenance').length;

  let anyCellZone = false;
  let enclosedCellTiles = 0;
  let cellBedCap = 0;
  let cellToilets = 0;

  let anyIntakeZone = false;
  let enclosedIntake = false;
  let anyIntakeFurn = false;
  let intakeDeskEnclosed = false;
  let hasIntakeDesk = false;
  let hasScanner = false;
  let hasUniformRack = false;

  let anyKitchenZone = false;
  let enclosedKitchen = false;
  let kitchenStove = false;
  let kitchenStoveReady = false;
  let kitchenFridge = false;
  let kitchenFridgeReady = false;

  let anyCanteenZone = false;
  let enclosedCanteen = false;
  let canteenServing = false;
  let canteenSeating = false;

  let anyShowerZone = false;
  let enclosedShower = false;
  let showerFixture = false;
  let showerWatered = false;

  let anyYardZone = false;
  let anyCommonZone = false;
  let enclosedCommon = false;

  let anySolitaryZone = false;
  let enclosedSolitary = false;

  let anyInfirmaryZone = false;
  let enclosedInfirmary = false;
  let infirmaryBed = false;

  let hasOuterWall = false;
  let hasGuardTower = false;
  let hasPoweredSecurity = false;
  let hasUnpoweredSecurity = false;

  for (let f = 0; f < NUM_FLOORS; f++) {
    const fGrid = grid[f];
    if (!fGrid) continue;
    const mask = computeValidIndoorZoneMask(fGrid);

    for (let z = 0; z < gridH; z++) {
      const row = fGrid[z];
      if (!row) continue;
      for (let x = 0; x < gridW; x++) {
        const cell = row[x];
        if (!cell) continue;
        const enclosed = mask[z * gridW + x] === 1;
        const powered = isTilePowered(utilNet, f, x, z, gridW);
        const watered = isTileWatered(utilNet, f, x, z, gridW);
        const furn = cellFurnTypes(cell);

        if (cell.wallKind === 'outer' || cell.tile === 'door_fence') {
          hasOuterWall = true;
        }

        // Global security & intake furniture checks
        for (const t of furn) {
          if (t === 'intake_desk') {
            hasIntakeDesk = true;
            anyIntakeFurn = true;
            if (enclosed && cell.zone === 'intake') intakeDeskEnclosed = true;
          } else if (t === 'scanner_station') {
            hasScanner = true;
            anyIntakeFurn = true;
          } else if (t === 'uniform_rack') {
            hasUniformRack = true;
            anyIntakeFurn = true;
          } else if (t === 'guard_tower') {
            hasGuardTower = true;
          } else if (t === 'cctv' || t === 'metal_detector') {
            if (powered) hasPoweredSecurity = true;
            else hasUnpoweredSecurity = true;
          }
        }

        // Zone-specific checks
        switch (cell.zone) {
          case 'cell':
            anyCellZone = true;
            if (enclosed) {
              enclosedCellTiles++;
              if (cell.furnitureList && cell.furnitureList.length > 0) {
                for (const item of cell.furnitureList) {
                  if (item.type === 'bed') {
                    cellBedCap += item.style === 'bunk' ? 2 : 1;
                  } else if (item.type === 'toilet') {
                    cellToilets++;
                  }
                }
              } else if (cell.furniture === 'bed') {
                cellBedCap += cell.furnitureStyle === 'bunk' ? 2 : 1;
              } else if (cell.furniture === 'toilet') {
                cellToilets++;
              }
            }
            break;

          case 'intake':
            anyIntakeZone = true;
            if (enclosed) enclosedIntake = true;
            break;

          case 'kitchen':
            anyKitchenZone = true;
            if (enclosed) {
              enclosedKitchen = true;
              if (furn.includes('stove')) {
                kitchenStove = true;
                if (powered && watered) kitchenStoveReady = true;
              }
              if (furn.includes('fridge')) {
                kitchenFridge = true;
                if (powered && watered) kitchenFridgeReady = true;
              }
            }
            break;

          case 'canteen':
            anyCanteenZone = true;
            if (enclosed) {
              enclosedCanteen = true;
              if (furn.includes('serving_table')) canteenServing = true;
              if (furn.includes('table') || furn.includes('bench')) canteenSeating = true;
            }
            break;

          case 'shower':
            anyShowerZone = true;
            if (enclosed) {
              enclosedShower = true;
              if (furn.includes('showerhead') || furn.includes('shower_stall')) {
                showerFixture = true;
                if (watered) showerWatered = true;
              }
            }
            break;

          case 'yard':
            anyYardZone = true;
            break;

          case 'common':
            anyCommonZone = true;
            if (enclosed) enclosedCommon = true;
            break;

          case 'solitary':
            anySolitaryZone = true;
            if (enclosed) enclosedSolitary = true;
            break;

          case 'infirmary':
            anyInfirmaryZone = true;
            if (enclosed) {
              enclosedInfirmary = true;
              if (furn.includes('medical_bed') || furn.includes('exam_table')) {
                infirmaryBed = true;
              }
            }
            break;

          default:
            break;
        }
      }
    }
  }

  const items: ChecklistItem[] = [];

  // 1. Power Grid
  items.push({
    id: 'power',
    group: 'essential',
    label: 'Power Grid',
    status:
      utilNet.powerCapKw <= 0
        ? 'missing'
        : utilNet.powerUsedKw <= utilNet.powerCapKw
        ? 'done'
        : 'partial',
    detail:
      utilNet.powerCapKw <= 0
        ? 'Place a Power Generator'
        : utilNet.powerUsedKw <= utilNet.powerCapKw
        ? `${utilNet.powerUsedKw}/${utilNet.powerCapKw} kW`
        : `Overloaded: ${utilNet.powerUsedKw}/${utilNet.powerCapKw} kW`,
    action: { category: 'utilities', id: 'power_generator', utilityView: 'power' },
  });

  // 2. Water Supply
  items.push({
    id: 'water',
    group: 'essential',
    label: 'Water Supply',
    status:
      utilNet.waterCap <= 0
        ? 'missing'
        : utilNet.waterUsed <= utilNet.waterCap
        ? 'done'
        : 'partial',
    detail:
      utilNet.waterCap <= 0
        ? 'Place a Water Pump'
        : utilNet.waterUsed <= utilNet.waterCap
        ? `${utilNet.waterUsed}/${utilNet.waterCap} units`
        : `Overloaded: ${utilNet.waterUsed}/${utilNet.waterCap} units`,
    action: { category: 'utilities', id: 'water_pump', utilityView: 'water' },
  });

  // 3. Security Guards
  items.push({
    id: 'guards',
    group: 'essential',
    label: 'Security Guards',
    status: guardCount >= 1 ? 'done' : 'missing',
    detail:
      guardCount >= 1
        ? `${guardCount} on duty`
        : 'Hire at least 1 Guard for escorts & doors',
    action: { category: 'staff', id: 'guard' },
  });

  // 4. Enclosed Cells
  items.push({
    id: 'cells',
    group: 'essential',
    label: 'Enclosed Cells',
    status:
      cellBedCap >= 1 ? 'done' : anyCellZone || enclosedCellTiles > 0 ? 'partial' : 'missing',
    detail:
      cellBedCap >= 1
        ? `${cellBedCap} bed${cellBedCap === 1 ? '' : 's'} ready${cellToilets === 0 ? ', add toilet' : ''}`
        : anyCellZone
        ? 'Enclose walls/door & place a Bed'
        : 'Zone an enclosed Cell with a Bed',
    action: { category: 'zones', id: 'cell' },
  });

  // 5. Intake Room
  const intakeStations =
    (hasIntakeDesk ? 1 : 0) + (hasScanner ? 1 : 0) + (hasUniformRack ? 1 : 0);
  items.push({
    id: 'intake',
    group: 'essential',
    label: 'Intake Room',
    status:
      enclosedIntake && intakeDeskEnclosed
        ? 'done'
        : anyIntakeZone || anyIntakeFurn
        ? 'partial'
        : 'missing',
    detail:
      enclosedIntake && intakeDeskEnclosed
        ? `${intakeStations}/3 stations · Ready`
        : anyIntakeZone || anyIntakeFurn
        ? 'Enclose Intake Room & add Intake Desk'
        : 'Build Intake Room with Desk, Scanner & Rack',
    action: { category: 'zones', id: 'intake' },
  });

  // 6. Kitchen & Cook / Inmate Labor
  let kitchenDetail = 'Zone Kitchen with Stove, Fridge & Cook/Inmate';
  let kitchenStatus: ChecklistStatus = 'missing';
  const hasKitchenStaff = cookCount >= 1 || kitchenInmates >= 1;
  if (
    enclosedKitchen &&
    kitchenStoveReady &&
    kitchenFridgeReady &&
    hasKitchenStaff
  ) {
    kitchenStatus = 'done';
    const parts: string[] = [];
    if (cookCount >= 1) parts.push(`${cookCount} Cook${cookCount === 1 ? '' : 's'}`);
    if (kitchenInmates >= 1)
      parts.push(`${kitchenInmates} Inmate${kitchenInmates === 1 ? '' : 's'}`);
    if (maintenanceInmates >= 1) parts.push(`${maintenanceInmates} Maint.`);
    kitchenDetail = `${parts.join(' · ')} · Powered & Watered`;
  } else if (anyKitchenZone || hasKitchenStaff) {
    kitchenStatus = 'partial';
    if (!anyKitchenZone) kitchenDetail = 'Zone a Kitchen room';
    else if (!enclosedKitchen) kitchenDetail = 'Enclose Kitchen walls';
    else if (!kitchenStove || !kitchenFridge) kitchenDetail = 'Add Stove & Fridge';
    else if (!kitchenStoveReady || !kitchenFridgeReady) kitchenDetail = 'Connect Power & Water';
    else kitchenDetail = 'Hire a Cook or assign a Kitchen Inmate';
  }
  items.push({
    id: 'kitchen',
    group: 'essential',
    label: 'Kitchen & Cooks / Inmate Labor',
    status: kitchenStatus,
    detail: kitchenDetail,
    action: { category: 'zones', id: 'kitchen' },
  });

  // 7. Canteen
  let canteenDetail = 'Zone Canteen with Serving Table & seating';
  let canteenStatus: ChecklistStatus = 'missing';
  if (enclosedCanteen && canteenServing && canteenSeating) {
    canteenStatus = 'done';
    canteenDetail = 'Serving Table & seating ready';
  } else if (anyCanteenZone) {
    canteenStatus = 'partial';
    if (!enclosedCanteen) canteenDetail = 'Enclose Canteen walls';
    else if (!canteenServing && !canteenSeating) canteenDetail = 'Add Serving Table & Bench/Table';
    else if (!canteenServing) canteenDetail = 'Add a Serving Table';
    else canteenDetail = 'Add Dining Table or Bench';
  }
  items.push({
    id: 'canteen',
    group: 'essential',
    label: 'Canteen',
    status: canteenStatus,
    detail: canteenDetail,
    action: { category: 'zones', id: 'canteen' },
  });

  // 8. Showers
  let showerDetail = 'Zone Shower Room with watered Showerheads';
  let showerStatus: ChecklistStatus = 'missing';
  if (enclosedShower && showerWatered) {
    showerStatus = 'done';
    showerDetail = 'Watered & ready';
  } else if (anyShowerZone) {
    showerStatus = 'partial';
    if (!enclosedShower) showerDetail = 'Enclose Shower Room walls';
    else if (!showerFixture) showerDetail = 'Place a Showerhead or Shower Box';
    else showerDetail = 'Connect Water pipes to Showers';
  }
  items.push({
    id: 'showers',
    group: 'essential',
    label: 'Showers',
    status: showerStatus,
    detail: showerDetail,
    action: { category: 'zones', id: 'shower' },
  });

  // 9. Yard or Common Room
  items.push({
    id: 'yard',
    group: 'essential',
    label: 'Yard or Common Room',
    status:
      anyYardZone || enclosedCommon ? 'done' : anyCommonZone ? 'partial' : 'missing',
    detail:
      anyYardZone && enclosedCommon
        ? 'Yard & Common Room ready'
        : anyYardZone
        ? 'Outdoor Yard ready'
        : enclosedCommon
        ? 'Common Room ready'
        : anyCommonZone
        ? 'Enclose Common Room walls'
        : 'Zone an outdoor Yard or Common Room',
    action: { category: 'zones', id: 'yard' },
  });

  // Recommended safeguards
  items.push({
    id: 'solitary',
    group: 'recommended',
    label: 'Solitary Cell',
    status: enclosedSolitary ? 'done' : anySolitaryZone ? 'partial' : 'missing',
    detail: enclosedSolitary
      ? 'Ready for disciplinary detention'
      : anySolitaryZone
      ? 'Enclose Solitary walls & door'
      : 'Zone enclosed Solitary for rulebreakers',
    action: { category: 'zones', id: 'solitary' },
  });

  let infStatus: ChecklistStatus = 'missing';
  let infDetail = 'Zone Infirmary with Medical Bed & Doctor';
  if (enclosedInfirmary && infirmaryBed && doctorCount >= 1) {
    infStatus = 'done';
    infDetail = `${doctorCount} Doctor on duty`;
  } else if (anyInfirmaryZone || doctorCount >= 1) {
    infStatus = 'partial';
    if (!anyInfirmaryZone) infDetail = 'Zone an Infirmary room';
    else if (!enclosedInfirmary) infDetail = 'Enclose Infirmary walls';
    else if (!infirmaryBed) infDetail = 'Add Medical Bed or Exam Table';
    else infDetail = 'Hire a Doctor';
  }
  items.push({
    id: 'infirmary',
    group: 'recommended',
    label: 'Infirmary & Doctor',
    status: infStatus,
    detail: infDetail,
    action: { category: 'zones', id: 'infirmary' },
  });

  const secDone = hasOuterWall || hasGuardTower || hasPoweredSecurity;
  items.push({
    id: 'security',
    group: 'recommended',
    label: 'Perimeter & Surveillance',
    status: secDone ? 'done' : hasUnpoweredSecurity ? 'partial' : 'missing',
    detail: secDone
      ? [
          hasOuterWall ? 'Fence' : '',
          hasGuardTower ? 'Tower' : '',
          hasPoweredSecurity ? 'CCTV/Detector' : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : hasUnpoweredSecurity
      ? 'Connect Power to CCTV / Metal Detector'
      : 'Add Outer Fence, Guard Tower, CCTV or Detector',
    action: { category: 'structure', id: 'wall_outer' },
  });

  const essentials = items.filter((i) => i.group === 'essential');
  const recommended = items.filter((i) => i.group === 'recommended');

  return {
    items,
    essentialsDone: essentials.filter((i) => i.status === 'done').length,
    essentialsTotal: essentials.length,
    recommendedDone: recommended.filter((i) => i.status === 'done').length,
    recommendedTotal: recommended.length,
  };
}
