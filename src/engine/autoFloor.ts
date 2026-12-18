import { CellData, NUM_FLOORS } from '../types/prison';
import { isDoorTile, isWallTile } from './catalog';

export function computeEnclosedIndoorMask(
  fGrid: CellData[][]
): Uint8Array {
  const h = fGrid.length;
  const w = fGrid[0]?.length ?? 0;
  const total = w * h;
  const mask = new Uint8Array(total);
  if (w === 0 || h === 0) return mask;

  const isEnclosingWall = (x: number, z: number) => {
    const c = fGrid[z][x];
    return c.wallKind !== 'outer' && (isWallTile(c.tile) || isDoorTile(c.tile));
  };

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const enqueue = (x: number, z: number) => {
    const idx = z * w + x;
    if (visited[idx] || isEnclosingWall(x, z)) return;
    visited[idx] = 1;
    queue[qTail++] = idx;
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let z = 0; z < h; z++) {
    enqueue(0, z);
    enqueue(w - 1, z);
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w;
    const z = (idx - x) / w;
    if (x > 0) enqueue(x - 1, z);
    if (x < w - 1) enqueue(x + 1, z);
    if (z > 0) enqueue(x, z - 1);
    if (z < h - 1) enqueue(x, z + 1);
  }

  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const idx = z * w + x;
      if (!isEnclosingWall(x, z)) {
        if (!visited[idx]) mask[idx] = 1;
      } else {
        let touchesIndoor = false;
        for (let dz = -1; dz <= 1 && !touchesIndoor; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dz === 0) continue;
            const nx = x + dx;
            const nz = z + dz;
            if (
              nx >= 0 &&
              nx < w &&
              nz >= 0 &&
              nz < h &&
              !isEnclosingWall(nx, nz) &&
              !visited[nz * w + nx]
            ) {
              touchesIndoor = true;
              break;
            }
          }
        }
        if (touchesIndoor) mask[idx] = 1;
      }
    }
  }

  return mask;
}

/**
 * Syncs layer `floor + 1`'s auto-generated floor tiles with enclosed rooms on `floor`.
 * Returns changed `{ x, z }` coordinates on `floor + 1`.
 */
export function syncAutoFloorsFromFloor(
  grid: CellData[][][],
  floor: number
): Array<{ x: number; z: number }> {
  const nextFloor = floor + 1;
  if (nextFloor >= NUM_FLOORS) return [];
  const fGrid = grid[floor];
  const upperGrid = grid[nextFloor];
  if (!fGrid || !upperGrid) return [];

  const h = fGrid.length;
  const w = fGrid[0]?.length ?? 0;
  const mask = computeEnclosedIndoorMask(fGrid);
  const changed: Array<{ x: number; z: number }> = [];

  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const enclosed = mask[z * w + x] === 1;
      const up = upperGrid[z][x];
      if (enclosed && up.floorTile === 'empty') {
        up.floorTile = 'concrete';
        if (up.tile === 'empty') up.tile = 'concrete';
        up.autoFloor = true;
        changed.push({ x, z });
      } else if (
        !enclosed &&
        up.autoFloor &&
        up.furniture === 'none' &&
        (!up.furnitureList || up.furnitureList.length === 0) &&
        up.zone === 'none' &&
        (up.tile === up.floorTile || up.tile === 'concrete')
      ) {
        up.floorTile = 'empty';
        up.tile = 'empty';
        up.autoFloor = undefined;
        changed.push({ x, z });
      }
    }
  }

  return changed;
}
