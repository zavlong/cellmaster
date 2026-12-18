import {
  CellData,
  GRID_H,
  GRID_W,
  Inmate,
  NUM_FLOORS,
  PrisonConfig,
  PrisonRules,
  RegimeActivity,
  StaffMember,
  UniformConfig,
} from '../types/prison';
import { populateRandomPrison } from './randomPrisonGen';
import { syncAutoFloorsFromFloor } from './autoFloor';

export function createDefaultUniform(
  topColor: string,
  pattern: 'solid' | 'stripes' = 'solid'
): UniformConfig {
  return {
    style: 'jumpsuit',
    pattern,
    topColor,
    bottomColor: topColor,
    stripeColor: '#f8fafc',
    sleeveLength: 0.45,
    bottomLength: 1.0,
    footwear: 'shoes',
    footwearColor: '#1e293b',
    text: 'DOC',
    textColor: '#ffffff',
    textPlacement: 'back',
    textSize: 48,
    textFont: 'Inter',
    textStyle: 'bold',
    handcuffs: false,
    handcuffPose: 'front',
    legcuffs: false,
    idCard: false,
    wristband: false,
    wristbandColor: '#ef4444',
    undershirt: false,
    undershirtColor: '#f8fafc',
    leggings: false,
    leggingsColor: '#334155',
    pillboxHat: false,
    pillboxHatColor: topColor,
  };
}

export function createDefaultRules(): PrisonRules {
  const regime: RegimeActivity[] = [
    'SLEEP', // 00
    'SLEEP', // 01
    'SLEEP', // 02
    'SLEEP', // 03
    'SLEEP', // 04
    'SLEEP', // 05
    'SHOWER', // 06
    'EAT', // 07
    'YARD', // 08
    'YARD', // 09
    'FREETIME', // 10
    'WORK', // 11
    'EAT', // 12
    'CLASS', // 13
    'FREETIME', // 14
    'YARD', // 15
    'FREETIME', // 16
    'EAT', // 17
    'SHOWER', // 18
    'FREETIME', // 19
    'LOCKUP', // 20
    'LOCKUP', // 21
    'SLEEP', // 22
    'SLEEP', // 23
  ];

  return {
    regime,
    mealQuality: 'medium',
    searchPolicy: 'random',
    punishmentLockdownHours: 3,
    punishmentSolitaryHours: 6,
    allowVisitation: true,
    lightsOutAtNight: true,
    armedGuards: false,
    emergencyLockdown: false,
    securityRules: {
      min: {
        regime: [...regime],
        uniformColor: '#f59e0b',
        uniform: createDefaultUniform('#f59e0b', 'solid'),
        mealQuality: 'medium',
        searchPolicy: 'none',
        punishmentLockdownHours: 2,
        punishmentSolitaryHours: 3,
        allowVisitation: true,
        maxHairLength: 1.0,
      },
      med: {
        regime: [...regime],
        uniformColor: '#ea580c',
        uniform: createDefaultUniform('#ea580c', 'solid'),
        mealQuality: 'medium',
        searchPolicy: 'random',
        punishmentLockdownHours: 4,
        punishmentSolitaryHours: 6,
        allowVisitation: true,
        maxHairLength: 0.65,
      },
      max: {
        regime: regime.map((r) => (r === 'FREETIME' ? 'LOCKUP' : r)),
        uniformColor: '#dc2626',
        uniform: createDefaultUniform('#dc2626', 'stripes'),
        mealQuality: 'low',
        searchPolicy: 'strict',
        punishmentLockdownHours: 6,
        punishmentSolitaryHours: 12,
        allowVisitation: false,
        maxHairLength: 0.25,
      },
    },
    punishmentRegimes: {
      lockdown: [
        'SLEEP', 'SLEEP', 'SLEEP', 'SLEEP', 'SLEEP', 'SLEEP',
        'LOCKUP', 'EAT', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP',
        'EAT', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'EAT',
        'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'SLEEP', 'SLEEP',
      ],
      solitary: [
        'SLEEP', 'SLEEP', 'SLEEP', 'SLEEP', 'SLEEP', 'SLEEP',
        'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP',
        'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP',
        'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'SLEEP', 'SLEEP',
      ],
      restricted: [
        'SLEEP', 'SLEEP', 'SLEEP', 'SLEEP', 'SLEEP', 'SLEEP',
        'SHOWER', 'EAT', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP',
        'EAT', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'EAT',
        'LOCKUP', 'LOCKUP', 'LOCKUP', 'LOCKUP', 'SLEEP', 'SLEEP',
      ],
    },
    infractions: {
      contraband: {
        id: 'contraband',
        label: 'Contraband Possession',
        punishment: 'lockdown',
        hours: 4,
      },
      fighting: {
        id: 'fighting',
        label: 'Inmate Fighting',
        punishment: 'solitary',
        hours: 6,
      },
      assault_staff: {
        id: 'assault_staff',
        label: 'Assault on Staff',
        punishment: 'solitary',
        hours: 12,
      },
      escape_attempt: {
        id: 'escape_attempt',
        label: 'Escape Attempt',
        punishment: 'solitary',
        hours: 24,
      },
      destruction: {
        id: 'destruction',
        label: 'Property Destruction',
        punishment: 'restricted',
        hours: 6,
      },
      disobedience: {
        id: 'disobedience',
        label: 'Refusal / Disobedience',
        punishment: 'lockdown',
        hours: 2,
      },
    },
    rollCallHours: [6, 12, 20],
    lightSchedule: Array.from({ length: 24 }, (_, h) => h >= 6 && h < 22),
  };
}

export function createEmptyGrid(width = GRID_W, height = GRID_H): CellData[][][] {
  const grid: CellData[][][] = [];
  for (let f = 0; f < NUM_FLOORS; f++) {
    const floorRows: CellData[][] = [];
    for (let z = 0; z < height; z++) {
      const row: CellData[] = [];
      for (let x = 0; x < width; x++) {
        row.push({
          floor: f,
          x,
          z,
          floorTile: f === 0 ? 'concrete' : 'empty',
          tile: f === 0 ? 'concrete' : 'empty',
          zone: 'none',
          furniture: 'none',
          rot: 0,
        });
      }
      floorRows.push(row);
    }
    grid.push(floorRows);
  }
  return grid;
}

export function createStarterPrison(config?: PrisonConfig): {
  grid: CellData[][][];
  inmates: Inmate[];
  staff: StaffMember[];
  rules: PrisonRules;
} {
  const size = config?.lotSize ?? GRID_W;
  const grid = createEmptyGrid(size, size);

  if (config?.generateRandom) {
    populateRandomPrison(grid, size, config);
    syncAutoFloorsFromFloor(grid, 0);
  }

  return {
    grid,
    inmates: [],
    staff: [],
    rules: createDefaultRules(),
  };
}
