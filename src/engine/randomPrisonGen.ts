import {
  CellData,
  FloorTileType,
  FurnitureType,
  PlacedFurniture,
  PrisonConfig,
  TileType,
  WallMaterial,
  ZoneType,
} from '../types/prison';

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

interface PaletteChoice {
  outerWallMat: WallMaterial;
  outerWallColor: string;
  innerWallMat: WallMaterial;
  innerWallColor: string;
  corridorFloor: FloorTileType;
  cellFloor: FloorTileType;
  bunkBeds: boolean;
}

const PALETTES: PaletteChoice[] = [
  {
    outerWallMat: 'brick',
    outerWallColor: '#993d2d',
    innerWallMat: 'concrete',
    innerWallColor: '#94a3b8',
    corridorFloor: 'concrete',
    cellFloor: 'floor_tile',
    bunkBeds: false,
  },
  {
    outerWallMat: 'concrete',
    outerWallColor: '#64748b',
    innerWallMat: 'concrete',
    innerWallColor: '#cbd5e1',
    corridorFloor: 'floor_tile',
    cellFloor: 'concrete',
    bunkBeds: true,
  },
  {
    outerWallMat: 'stone_brick',
    outerWallColor: '#78716c',
    innerWallMat: 'brick',
    innerWallColor: '#8c4438',
    corridorFloor: 'concrete',
    cellFloor: 'floor_wood',
    bunkBeds: false,
  },
  {
    outerWallMat: 'metal',
    outerWallColor: '#475569',
    innerWallMat: 'metal',
    innerWallColor: '#64748b',
    corridorFloor: 'concrete',
    cellFloor: 'floor_tile',
    bunkBeds: true,
  },
];

function setFloor(grid: CellData[][][], x: number, z: number, floorTile: FloorTileType, zone?: ZoneType) {
  const cell = grid[0]?.[z]?.[x];
  if (!cell) return;
  cell.floorTile = floorTile;
  if (cell.tile === 'concrete' || cell.tile === 'empty' || cell.tile === 'grass' || cell.tile.startsWith('floor_')) {
    cell.tile = floorTile;
  }
  if (zone !== undefined) cell.zone = zone;
}

function setWall(
  grid: CellData[][][],
  x: number,
  z: number,
  mat: WallMaterial,
  color: string,
  tile: TileType = mat === 'iron_bars' || mat === 'fence' ? 'wall_bars' : 'wall_brick',
  wallKind: 'inner' | 'outer' = 'inner'
) {
  const cell = grid[0]?.[z]?.[x];
  if (!cell) return;
  cell.tile = tile;
  cell.zone = 'none';
  cell.wallMaterial = mat;
  cell.wallColor = color;
  cell.wallKind = wallKind;
  cell.wallThickness = mat === 'fence' || mat === 'iron_bars' ? 0.35 : 0.85;
  if (wallKind === 'outer') {
    cell.wallHeight = mat === 'fence' ? 3.2 : 4.0;
    cell.barbedWire = true;
  }
}

function setDoor(
  grid: CellData[][][],
  x: number,
  z: number,
  tile: 'door_jail' | 'door_wooden' | 'door_fence',
  rot = 0,
  wallMat?: WallMaterial,
  wallColor?: string
) {
  const cell = grid[0]?.[z]?.[x];
  if (!cell) return;
  cell.tile = tile;
  cell.zone = 'none';
  cell.rot = rot;
  if (wallMat) cell.wallMaterial = wallMat;
  if (wallColor) cell.wallColor = wallColor;
}

function setWindow(
  grid: CellData[][][],
  x: number,
  z: number,
  wallMat: WallMaterial,
  wallColor: string,
  rot = 0
) {
  const cell = grid[0]?.[z]?.[x];
  if (!cell) return;
  cell.tile = 'window';
  cell.zone = 'none';
  cell.rot = rot;
  cell.wallMaterial = wallMat;
  cell.wallColor = wallColor;
  cell.windowMaterial = 'iron_bars';
}

function putFurniture(
  grid: CellData[][][],
  x: number,
  z: number,
  type: FurnitureType,
  rot = 0,
  extra?: Partial<PlacedFurniture>
) {
  const cell = grid[0]?.[z]?.[x];
  if (!cell || type === 'none') return;
  const item: PlacedFurniture = { type, rot, ...extra };
  if (cell.furniture === 'none') {
    cell.furniture = type;
    cell.rot = rot;
    cell.furnitureStyle = extra?.style;
    cell.furnitureMaterial = extra?.material;
    cell.furnitureColor = extra?.color;
    cell.furnitureBase = extra?.base;
  } else {
    if (!cell.furnitureList) {
      cell.furnitureList = [
        {
          type: cell.furniture,
          rot: cell.rot,
          style: cell.furnitureStyle,
          material: cell.furnitureMaterial,
          color: cell.furnitureColor,
          base: cell.furnitureBase,
        },
      ];
    }
    cell.furnitureList.push(item);
  }
}

function fillRectFloor(
  grid: CellData[][][],
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  floorTile: FloorTileType,
  zone: ZoneType
) {
  for (let z = z1; z <= z2; z++) {
    for (let x = x1; x <= x2; x++) {
      setFloor(grid, x, z, floorTile, zone);
    }
  }
}

function drawWallBox(
  grid: CellData[][][],
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  mat: WallMaterial,
  color: string,
  wallKind: 'inner' | 'outer' = 'inner'
) {
  const tile: TileType = mat === 'iron_bars' || mat === 'fence' ? 'wall_bars' : 'wall_brick';
  for (let x = x1; x <= x2; x++) {
    setWall(grid, x, z1, mat, color, tile, wallKind);
    setWall(grid, x, z2, mat, color, tile, wallKind);
  }
  for (let z = z1; z <= z2; z++) {
    setWall(grid, x1, z, mat, color, tile, wallKind);
    setWall(grid, x2, z, mat, color, tile, wallKind);
  }
}

/**
 * Populates floor 0 of `grid` with a procedurally varied empty prison layout
 * scaled to `lotSize` and respecting the user's chosen `PrisonConfig` options.
 */
export function populateRandomPrison(
  grid: CellData[][][],
  lotSize: number,
  config?: PrisonConfig
): void {
  const palette = pickRandom(PALETTES);
  const useBunk =
    config?.securityRange === 'max' ? false : palette.bunkBeds || Math.random() < 0.45;
  const maxFencePerimeter = config?.securityRange === 'min';

  // Clamp building footprint cleanly within the lot
  const margin = lotSize >= 64 ? randInt(4, 7) : 2;
  const bWidth = Math.min(lotSize - margin * 2, randInt(26, Math.min(54, lotSize - margin * 2)));
  const bHeight = Math.min(lotSize - margin * 2, randInt(24, Math.min(46, lotSize - margin * 2)));

  const x0 = Math.floor((lotSize - bWidth) / 2);
  const z0 = Math.floor((lotSize - bHeight) / 2);
  const x1 = x0 + bWidth - 1;
  const z1 = z0 + bHeight - 1;

  // Outer grass apron around compound
  for (let z = 0; z < lotSize; z++) {
    for (let x = 0; x < lotSize; x++) {
      if (x < x0 - 1 || x > x1 + 1 || z < z0 - 1 || z > z1 + 1) {
        setFloor(grid, x, z, 'grass', 'none');
      } else {
        setFloor(grid, x, z, palette.corridorFloor, 'none');
      }
    }
  }

  // Outer security fence / perimeter wall with main gate at south center
  const perimMat: WallMaterial = maxFencePerimeter ? 'fence' : palette.outerWallMat;
  const perimColor = maxFencePerimeter ? '#64748b' : palette.outerWallColor;
  drawWallBox(grid, x0, z0, x1, z1, perimMat, perimColor, 'outer');

  const midX = Math.floor((x0 + x1) / 2);
  setDoor(
    grid,
    midX,
    z1,
    maxFencePerimeter ? 'door_fence' : 'door_jail',
    0,
    perimMat,
    perimColor
  );
  setDoor(
    grid,
    midX + 1,
    z1,
    maxFencePerimeter ? 'door_fence' : 'door_jail',
    0,
    perimMat,
    perimColor
  );

  // Interior layout: randomized top/bottom or left/right wing flip
  const mirrorWings = Math.random() < 0.5;
  const hallZ = z0 + Math.floor(bHeight * 0.48);

  // 1. Cell Block along the north side of the main corridor
  const cellW = 3;
  const cellD = 4;
  const maxCells = Math.max(4, Math.floor((bWidth - 4) / cellW));
  const numCells = Math.min(maxCells, randInt(Math.max(4, Math.floor(maxCells * 0.65)), maxCells));
  const cellsStartX = x0 + 1;

  for (let i = 0; i < numCells; i++) {
    const cx0 = cellsStartX + i * cellW;
    const cx1 = cx0 + cellW;
    const cz0 = z0 + 1;
    const cz1 = cz0 + cellD;
    if (cx1 >= x1 || cz1 >= hallZ - 1) break;

    drawWallBox(grid, cx0, cz0, cx1, cz1, palette.innerWallMat, palette.innerWallColor);
    fillRectFloor(grid, cx0 + 1, cz0 + 1, cx1 - 1, cz1 - 1, palette.cellFloor, 'cell');

    // Cell door facing south corridor
    setDoor(grid, cx0 + 1, cz1, 'door_jail', 0, palette.innerWallMat, palette.innerWallColor);
    if (Math.random() < 0.6) {
      setWindow(grid, cx0 + 2, cz0, palette.outerWallMat, palette.outerWallColor, 0);
    }

    putFurniture(grid, cx0 + 1, cz0 + 1, 'bed', 0, {
      style: useBunk ? 'bunk' : 'single',
      material: 'metal',
      base: 'metal',
    });
    putFurniture(grid, cx0 + 2, cz0 + 1, 'toilet', 0);
    putFurniture(grid, cx0 + 2, cz0 + 2, 'sink', Math.PI);
    if (cellW >= 3 && Math.random() < 0.5) {
      putFurniture(grid, cx0 + 1, cz0 + 3, 'stool', 0);
    }
  }

  // 2. Solitary Cells on the upper-right if space permits
  const solStartX = cellsStartX + numCells * cellW + 1;
  if (solStartX + 4 < x1) {
    const solCount = Math.min(3, Math.floor((x1 - solStartX - 1) / 3));
    for (let s = 0; s < solCount; s++) {
      const sx0 = solStartX + s * 3;
      const sx1 = sx0 + 3;
      const sz0 = z0 + 1;
      const sz1 = sz0 + 3;
      if (sx1 >= x1) break;
      drawWallBox(grid, sx0, sz0, sx1, sz1, palette.outerWallMat, palette.outerWallColor);
      fillRectFloor(grid, sx0 + 1, sz0 + 1, sx1 - 1, sz1 - 1, 'concrete', 'solitary');
      setDoor(grid, sx0 + 1, sz1, 'door_jail', 0, palette.outerWallMat, palette.outerWallColor);
      putFurniture(grid, sx0 + 2, sz0 + 1, 'toilet', 0);
    }
  }

  // 3. Lower half: Canteen + Kitchen, Shower, Common/Class, Intake & Visitation, Yard
  const lowerTop = hallZ + 1;
  const lowerBot = z1 - 1;
  const midSplitX = mirrorWings ? x0 + Math.floor(bWidth * 0.45) : x0 + Math.floor(bWidth * 0.55);

  // Left wing: Canteen + Kitchen + Shower
  const canX0 = x0 + 1;
  const canX1 = Math.max(canX0 + 7, midSplitX - 1);
  const canZ0 = lowerTop;
  const canZ1 = Math.min(lowerBot - 5, canZ0 + Math.floor((lowerBot - lowerTop) * 0.55));

  if (canX1 > canX0 + 4 && canZ1 > canZ0 + 3) {
    drawWallBox(grid, canX0, canZ0, canX1, canZ1, palette.innerWallMat, palette.innerWallColor);
    fillRectFloor(grid, canX0 + 1, canZ0 + 1, canX1 - 1, canZ1 - 1, 'floor_tile', 'canteen');
    setDoor(grid, canX0 + 2, canZ0, 'door_wooden', 0, palette.innerWallMat, palette.innerWallColor);
    setDoor(grid, canX1, canZ0 + 2, 'door_wooden', Math.PI / 2, palette.innerWallMat, palette.innerWallColor);

    // Tables & benches
    for (let tx = canX0 + 2; tx <= canX1 - 2; tx += 3) {
      putFurniture(grid, tx, canZ0 + 2, 'table', 0);
      putFurniture(grid, tx, canZ0 + 3, 'bench', 0);
    }
    putFurniture(grid, canX0 + 1, canZ1 - 1, 'serving_table', 0);
    grid[0][canZ1 - 1][canX0 + 1].mealStock = 10;
    putFurniture(grid, canX1 - 1, canZ0 + 1, 'vending_machine', Math.PI);

    // Kitchen right below Canteen
    const kitZ0 = canZ1;
    const kitZ1 = lowerBot;
    if (kitZ1 - kitZ0 >= 3) {
      drawWallBox(grid, canX0, kitZ0, canX0 + Math.min(7, canX1 - canX0), kitZ1, palette.innerWallMat, palette.innerWallColor);
      const kx1 = canX0 + Math.min(7, canX1 - canX0);
      fillRectFloor(grid, canX0 + 1, kitZ0 + 1, kx1 - 1, kitZ1 - 1, 'floor_tile', 'kitchen');
      setDoor(grid, canX0 + 2, kitZ0, 'door_wooden', 0, palette.innerWallMat, palette.innerWallColor);
      putFurniture(grid, canX0 + 1, kitZ0 + 1, 'stove', 0);
      putFurniture(grid, canX0 + 2, kitZ0 + 1, 'stove', 0);
      putFurniture(grid, canX0 + 3, kitZ0 + 1, 'fridge', 0);
      putFurniture(grid, canX0 + 4, kitZ0 + 1, 'sink', 0);

      // Shower room next to Kitchen if space
      if (canX1 - kx1 >= 4) {
        drawWallBox(grid, kx1, kitZ0, canX1, kitZ1, palette.innerWallMat, palette.innerWallColor);
        fillRectFloor(grid, kx1 + 1, kitZ0 + 1, canX1 - 1, kitZ1 - 1, 'floor_tile', 'shower');
        setDoor(grid, kx1 + 1, kitZ0, 'door_wooden', 0, palette.innerWallMat, palette.innerWallColor);
        putFurniture(grid, kx1 + 1, kitZ0 + 1, 'drain', 0);
        for (let sx = kx1 + 1; sx <= canX1 - 1; sx += 2) {
          putFurniture(grid, sx, kitZ1 - 1, 'showerhead', Math.PI);
        }
      }
    }
  }

  // Right wing: Yard + Common/Class + Intake/Visitation near south gate
  const rX0 = midSplitX + 1;
  const rX1 = x1 - 1;
  if (rX1 - rX0 >= 6) {
    const yardZ0 = lowerTop;
    const yardZ1 = Math.min(lowerBot - 5, yardZ0 + Math.floor((lowerBot - lowerTop) * 0.55));
    if (yardZ1 > yardZ0 + 3) {
      drawWallBox(grid, rX0, yardZ0, rX1, yardZ1, 'fence', '#64748b', 'outer');
      fillRectFloor(grid, rX0 + 1, yardZ0 + 1, rX1 - 1, yardZ1 - 1, 'floor_yard', 'yard');
      setDoor(grid, rX0, yardZ0 + 2, 'door_fence', Math.PI / 2, 'fence', '#64748b');
      putFurniture(grid, rX0 + 2, yardZ0 + 2, 'weight_bench', 0);
      putFurniture(grid, rX1 - 2, yardZ0 + 2, 'weight_bench', 0);
      putFurniture(grid, Math.floor((rX0 + rX1) / 2), yardZ1 - 1, 'bench', 0);
      if (lotSize >= 48) {
        putFurniture(grid, rX1 - 1, yardZ0 + 1, 'guard_tower', 0);
      }

      // Common / Classroom & Intake below Yard
      const recZ0 = yardZ1 + 1;
      const recZ1 = lowerBot;
      if (recZ1 - recZ0 >= 3) {
        const splitRecX = Math.floor((rX0 + rX1) / 2);
        // Common / Classroom
        drawWallBox(grid, rX0, recZ0, splitRecX, recZ1, palette.innerWallMat, palette.innerWallColor);
        fillRectFloor(grid, rX0 + 1, recZ0 + 1, splitRecX - 1, recZ1 - 1, 'floor_wood', 'common');
        setDoor(grid, rX0 + 1, recZ0, 'door_wooden', 0, palette.innerWallMat, palette.innerWallColor);
        putFurniture(grid, rX0 + 1, recZ0 + 1, 'bookshelf', 0);
        putFurniture(grid, rX0 + 2, recZ0 + 1, 'tv', 0);
        if (splitRecX - rX0 >= 4) {
          putFurniture(grid, splitRecX - 1, recZ1 - 1, 'simple_desk', Math.PI);
        }

        // Intake & Visitation
        if (rX1 - splitRecX >= 4) {
          drawWallBox(grid, splitRecX, recZ0, rX1, recZ1, palette.innerWallMat, palette.innerWallColor);
          fillRectFloor(grid, splitRecX + 1, recZ0 + 1, rX1 - 1, recZ1 - 1, 'floor_tile', 'intake');
          setDoor(grid, splitRecX + 1, recZ0, 'door_wooden', 0, palette.innerWallMat, palette.innerWallColor);
          putFurniture(grid, splitRecX + 1, recZ1 - 1, 'intake_desk', Math.PI);
          putFurniture(grid, rX1 - 1, recZ0 + 1, 'metal_detector', 0);
          if (rX1 - splitRecX >= 5) {
            putFurniture(grid, rX1 - 1, recZ1 - 1, 'phone', Math.PI);
          }
        }
      }
    }
  }

  // Starter Utilities: Power Station + Water Pump + main corridor spine conduits
  const utilX = x0 + 2;
  const utilZ = Math.max(z0 + 6, hallZ - 1);
  if (grid[0]?.[utilZ]?.[utilX] && grid[0]?.[utilZ]?.[utilX + 1]) {
    const genCell = grid[0][utilZ][utilX];
    if (genCell.tile === palette.corridorFloor || genCell.tile === 'concrete') {
      putFurniture(grid, utilX, utilZ, 'power_generator', 0);
      genCell.powerCable = true;
    }
    const pumpCell = grid[0][utilZ][utilX + 1];
    if (pumpCell.tile === palette.corridorFloor || pumpCell.tile === 'concrete') {
      putFurniture(grid, utilX + 1, utilZ, 'water_pump', 0);
      pumpCell.waterPipe = true;
    }
    // Lay main corridor power & water spine
    for (let cx = utilX; cx <= x1 - 2; cx++) {
      const c = grid[0]?.[utilZ]?.[cx];
      if (c) {
        c.powerCable = true;
        c.waterPipe = true;
      }
    }
    // Branch north into cells & south into kitchen/showers
    for (let cz = z0 + 2; cz <= z1 - 2; cz++) {
      const cLeft = grid[0]?.[cz]?.[x0 + 3];
      if (cLeft) {
        cLeft.powerCable = true;
        cLeft.waterPipe = true;
      }
      const cMid = grid[0]?.[cz]?.[midSplitX];
      if (cMid) {
        cMid.powerCable = true;
        cMid.waterPipe = true;
      }
    }
  }
}
