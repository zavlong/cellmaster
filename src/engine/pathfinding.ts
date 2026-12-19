import {
  CellData,
  GridCoord,
  NUM_FLOORS,
} from '../types/prison';
import { isWalkableTile } from './catalog';

interface Node {
  floor: number;
  x: number;
  z: number;
  g: number;
  f: number;
  parent: number; // index in closed/pool
}

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Multi-floor A* pathfinder supporting stairs_up and stairs_down.
 * Returns array of GridCoords from start (exclusive) to goal (inclusive),
 * or empty array if unreachable.
 */
let cachedTotalCells = 0;
let cachedGScore = new Float32Array(0);
let cachedGStamp = new Uint32Array(0);
let cachedClosedStamp = new Uint32Array(0);
let pathStamp = 1;

export function findPath(
  grid: CellData[][][],
  start: GridCoord,
  goal: GridCoord,
  maxSteps = 1200,
  canEnter?: (cell: CellData) => boolean
): GridCoord[] {
  const gridH = grid[0]?.length ?? 32;
  const gridW = grid[0]?.[0]?.length ?? 32;
  const keyOf = (f: number, x: number, z: number) => (f * gridH + z) * gridW + x;

  if (
    start.floor === goal.floor &&
    start.x === goal.x &&
    start.z === goal.z
  ) {
    return [];
  }

  if (
    goal.floor < 0 ||
    goal.floor >= NUM_FLOORS ||
    goal.x < 0 ||
    goal.x >= gridW ||
    goal.z < 0 ||
    goal.z >= gridH
  ) {
    return [];
  }

  const goalCell = grid[goal.floor][goal.z][goal.x];
  if (!isWalkableTile(goalCell.tile)) {
    return [];
  }

  const totalCells = NUM_FLOORS * gridH * gridW;
  if (cachedTotalCells !== totalCells) {
    cachedTotalCells = totalCells;
    cachedGScore = new Float32Array(totalCells);
    cachedGStamp = new Uint32Array(totalCells);
    cachedClosedStamp = new Uint32Array(totalCells);
    pathStamp = 1;
  } else {
    pathStamp++;
    if (pathStamp >= 0xffffffff) {
      cachedGStamp.fill(0);
      cachedClosedStamp.fill(0);
      pathStamp = 1;
    }
  }
  const stamp = pathStamp;
  const gScore = cachedGScore;
  const gStamp = cachedGStamp;
  const closedStamp = cachedClosedStamp;

  const pool: Node[] = [];
  const open: number[] = [];

  const heuristic = (f: number, x: number, z: number) =>
    Math.abs(x - goal.x) + Math.abs(z - goal.z) + Math.abs(f - goal.floor) * 4;

  const startKey = keyOf(start.floor, start.x, start.z);
  gScore[startKey] = 0;
  gStamp[startKey] = stamp;
  pool.push({
    floor: start.floor,
    x: start.x,
    z: start.z,
    g: 0,
    f: heuristic(start.floor, start.x, start.z),
    parent: -1,
  });
  open.push(0);

  let steps = 0;

  while (open.length > 0 && steps < maxSteps) {
    steps++;
    // Pop lowest f
    let bestIdx = 0;
    let bestF = pool[open[0]].f;
    for (let i = 1; i < open.length; i++) {
      const f = pool[open[i]].f;
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }
    const currPoolIdx = open[bestIdx];
    open[bestIdx] = open[open.length - 1];
    open.pop();

    const curr = pool[currPoolIdx];
    const currKey = keyOf(curr.floor, curr.x, curr.z);
    if (closedStamp[currKey] === stamp) continue;
    closedStamp[currKey] = stamp;

    if (curr.floor === goal.floor && curr.x === goal.x && curr.z === goal.z) {
      // Reconstruct path
      const path: GridCoord[] = [];
      let p = currPoolIdx;
      while (p !== -1) {
        const n = pool[p];
        if (n.parent !== -1) {
          path.push({ floor: n.floor, x: n.x, z: n.z });
        }
        p = n.parent;
      }
      path.reverse();
      return path;
    }

    const currCell = grid[curr.floor][curr.z][curr.x];
    const currAllowed = !canEnter || canEnter(currCell);
    const isGoal = (f: number, x: number, z: number) =>
      f === goal.floor && x === goal.x && z === goal.z;

    const neighbors: GridCoord[] = [];
    for (const [dx, dz] of DIRS) {
      const nx = curr.x + dx;
      const nz = curr.z + dz;
      if (nx >= 0 && nx < gridW && nz >= 0 && nz < gridH) {
        const cell = grid[curr.floor][nz][nx];
        if (
          isWalkableTile(cell.tile) &&
          (!canEnter || !currAllowed || canEnter(cell) || isGoal(curr.floor, nx, nz))
        ) {
          neighbors.push({ floor: curr.floor, x: nx, z: nz });
        }
      }
    }

    // Check vertical stair connections
    if (currCell.tile === 'stairs_up' && curr.floor + 1 < NUM_FLOORS) {
      const above = grid[curr.floor + 1][curr.z][curr.x];
      if (
        isWalkableTile(above.tile) &&
        (!canEnter || !currAllowed || canEnter(above) || isGoal(curr.floor + 1, curr.x, curr.z))
      ) {
        neighbors.push({ floor: curr.floor + 1, x: curr.x, z: curr.z });
      }
    }
    if (currCell.tile === 'stairs_down' && curr.floor - 1 >= 0) {
      const below = grid[curr.floor - 1][curr.z][curr.x];
      if (
        isWalkableTile(below.tile) &&
        (!canEnter || !currAllowed || canEnter(below) || isGoal(curr.floor - 1, curr.x, curr.z))
      ) {
        neighbors.push({ floor: curr.floor - 1, x: curr.x, z: curr.z });
      }
    }
    if (currCell.tile === 'elevator') {
      for (let f = 0; f < NUM_FLOORS; f++) {
        if (f === curr.floor) continue;
        const stop = grid[f][curr.z][curr.x];
        if (
          stop.tile === 'elevator' &&
          (!canEnter || !currAllowed || canEnter(stop) || isGoal(f, curr.x, curr.z))
        ) {
          neighbors.push({ floor: f, x: curr.x, z: curr.z });
        }
      }
    }

    for (const nb of neighbors) {
      const nKey = keyOf(nb.floor, nb.x, nb.z);
      if (closedStamp[nKey] === stamp) continue;

      const stepCost = nb.floor !== curr.floor ? 2 : 1;
      const tentativeG = curr.g + stepCost;

      if (gStamp[nKey] !== stamp || tentativeG < gScore[nKey]) {
        gScore[nKey] = tentativeG;
        gStamp[nKey] = stamp;
        const newIdx = pool.length;
        pool.push({
          floor: nb.floor,
          x: nb.x,
          z: nb.z,
          g: tentativeG,
          f: tentativeG + heuristic(nb.floor, nb.x, nb.z),
          parent: currPoolIdx,
        });
        open.push(newIdx);
      }
    }
  }

  return [];
}
