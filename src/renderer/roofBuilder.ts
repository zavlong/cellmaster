import * as THREE from 'three';
import { CellData, NUM_FLOORS, RoofStyle, WallMaterial } from '../types/prison';
import { PrisonTextures } from './textures';
import { computeEnclosedIndoorMask } from '../engine/autoFloor';
import { isDoorTile, isWallTile } from '../engine/catalog';

const TILE_SIZE = 2;
const FLOOR_HEIGHT = 3.2;

export const ROOF_STYLES: Array<{ id: RoofStyle; label: string }> = [
  { id: 'flat', label: 'Flat' },
  { id: 'parapet', label: 'Parapet' },
  { id: 'gable', label: 'Gable' },
  { id: 'hip', label: 'Hip' },
  { id: 'mansard', label: 'Mansard' },
  { id: 'sawtooth', label: 'Sawtooth' },
];

export const ROOF_COLOR_PRESETS: Array<{ hex: string; label: string }> = [
  { hex: '#475569', label: 'Slate' },
  { hex: '#9c4a36', label: 'Terracotta' },
  { hex: '#334155', label: 'Charcoal' },
  { hex: '#64748b', label: 'Standing Steel' },
  { hex: '#9ca3af', label: 'Concrete' },
  { hex: '#3e6b5e', label: 'Weathered Copper' },
];

interface RoofTextures {
  shingle: THREE.CanvasTexture;
  shingleBump: THREE.CanvasTexture;
  metalSeam: THREE.CanvasTexture;
  metalSeamBump: THREE.CanvasTexture;
  gravel: THREE.CanvasTexture;
  gravelBump: THREE.CanvasTexture;
  ironBars: THREE.CanvasTexture;
  fenceMesh: THREE.CanvasTexture;
}

let cachedTex: RoofTextures | null = null;

function makeRoofTex(
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  bumpContrast = 1.6
): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  draw(ctx, S);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const bc = document.createElement('canvas');
  bc.width = S;
  bc.height = S;
  const bx = bc.getContext('2d')!;
  bx.drawImage(c, 0, 0);
  const img = bx.getImageData(0, 0, S, S);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = Math.max(0, Math.min(255, Math.round(128 + (lum - 128) * bumpContrast)));
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  bx.putImageData(img, 0, 0);

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = 4;
  bump.colorSpace = THREE.NoColorSpace;
  bump.needsUpdate = true;

  return [tex, bump];
}

function getRoofTextures(): RoofTextures {
  if (cachedTex) return cachedTex;

  let seed = 4201;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Shingle / slate tile pattern (neutral high-luminance so any roofColor tints cleanly)
  const [shingle, shingleBump] = makeRoofTex((ctx, S) => {
    ctx.fillStyle = '#e4e6e9';
    ctx.fillRect(0, 0, S, S);
    const rows = 8;
    const rh = S / rows;
    const cols = 4;
    const cw = S / cols;
    for (let r = 0; r < rows; r++) {
      const ox = (r % 2) * (cw / 2);
      for (let c = -1; c <= cols; c++) {
        const lum = 216 + Math.floor(rand() * 24);
        ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
        ctx.fillRect(c * cw + ox + 1, r * rh + 1, cw - 2, rh - 2);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, r * rh, S, 2);
    }
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(rand() * S, rand() * S, 2, 2);
    }
  }, 1.8);

  // Standing-seam metal roof
  const [metalSeam, metalSeamBump] = makeRoofTex((ctx, S) => {
    ctx.fillStyle = '#eaedf0';
    ctx.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 32) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, 0, 3, S);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(x + 3, 0, 2, S);
    }
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(rand() * S, rand() * S, 1.5, 6);
    }
  }, 2.0);

  // Low-contrast flat roof gravel / membrane deck
  const [gravel, gravelBump] = makeRoofTex((ctx, S) => {
    ctx.fillStyle = '#e8eaed';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 2000; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(130,136,144,0.08)';
      ctx.fillRect(rand() * S, rand() * S, 2, 2);
    }
  }, 1.0);

  // Transparent iron bar grille roof texture
  const ibC = document.createElement('canvas');
  ibC.width = 256;
  ibC.height = 256;
  const ibX = ibC.getContext('2d')!;
  ibX.clearRect(0, 0, 256, 256);
  ibX.fillStyle = '#e2e8f0';
  for (let x = 0; x < 256; x += 32) ibX.fillRect(x, 0, 9, 256);
  ibX.fillRect(0, 0, 256, 8);
  ibX.fillRect(0, 124, 256, 8);
  const ironBars = new THREE.CanvasTexture(ibC);
  ironBars.wrapS = THREE.RepeatWrapping;
  ironBars.wrapT = THREE.RepeatWrapping;
  ironBars.anisotropy = 4;
  ironBars.colorSpace = THREE.SRGBColorSpace;
  ironBars.needsUpdate = true;

  // Transparent chain-link diamond mesh roof texture
  const fnC = document.createElement('canvas');
  fnC.width = 256;
  fnC.height = 256;
  const fnX = fnC.getContext('2d')!;
  fnX.clearRect(0, 0, 256, 256);
  fnX.strokeStyle = '#f1f5f9';
  fnX.lineWidth = 5;
  for (let i = -256; i <= 512; i += 32) {
    fnX.beginPath();
    fnX.moveTo(i, 0);
    fnX.lineTo(i + 256, 256);
    fnX.stroke();
    fnX.beginPath();
    fnX.moveTo(i + 256, 0);
    fnX.lineTo(i, 256);
    fnX.stroke();
  }
  const fenceMesh = new THREE.CanvasTexture(fnC);
  fenceMesh.wrapS = THREE.RepeatWrapping;
  fenceMesh.wrapT = THREE.RepeatWrapping;
  fenceMesh.anisotropy = 4;
  fenceMesh.colorSpace = THREE.SRGBColorSpace;
  fenceMesh.needsUpdate = true;

  cachedTex = { shingle, shingleBump, metalSeam, metalSeamBump, gravel, gravelBump, ironBars, fenceMesh };
  return cachedTex;
}

class GeoBuilder {
  positions: number[] = [];
  uvs: number[] = [];

  pushTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    uvScale = 0.5
  ) {
    this.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    // Planar-like UVs: use dominant normal axis for clean crisp tiling
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = Math.abs(uy * vz - uz * vy);
    const ny = Math.abs(uz * vx - ux * vz);
    const nz = Math.abs(ux * vy - uy * vx);
    if (ny >= nx && ny >= nz) {
      this.uvs.push(ax * uvScale, az * uvScale, bx * uvScale, bz * uvScale, cx * uvScale, cz * uvScale);
    } else if (nx >= nz) {
      this.uvs.push(az * uvScale, ay * uvScale, bz * uvScale, by * uvScale, cz * uvScale, cy * uvScale);
    } else {
      this.uvs.push(ax * uvScale, ay * uvScale, bx * uvScale, by * uvScale, cx * uvScale, cy * uvScale);
    }
  }

  pushQuad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    uvScale = 0.5
  ) {
    this.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, uvScale);
    this.pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, uvScale);
  }

  pushBox(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, uvScale = 0.5) {
    const x0 = cx - sx * 0.5, x1 = cx + sx * 0.5;
    const y0 = cy - sy * 0.5, y1 = cy + sy * 0.5;
    const z0 = cz - sz * 0.5, z1 = cz + sz * 0.5;
    // +Y top
    this.pushQuad(x0, y1, z0, x0, y1, z1, x1, y1, z1, x1, y1, z0, uvScale);
    // -Y bottom
    this.pushQuad(x0, y0, z1, x0, y0, z0, x1, y0, z0, x1, y0, z1, uvScale);
    // +Z front
    this.pushQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, uvScale);
    // -Z back
    this.pushQuad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, uvScale);
    // +X right
    this.pushQuad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, uvScale);
    // -X left
    this.pushQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, uvScale);
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.positions.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.computeVertexNormals();
    return g;
  }
}

/** Ensures quad faces upward (+Y normal) by checking triangle winding */
function pushTopQuad(
  gb: GeoBuilder,
  x0: number, y00: number, z0: number,
  x1: number, y10: number, z1: number,
  y11: number, y01: number,
  uvScale = 0.45
) {
  // Choose crease-preserving diagonal: connect the two vertices with closer height
  const dA = Math.abs(y00 - y11);
  const dB = Math.abs(y10 - y01);
  if (dA <= dB) {
    // (00, 01, 11) and (00, 11, 10) -> CCW viewed from +Y
    gb.pushTri(x0, y00, z0, x0, y01, z1, x1, y11, z1, uvScale);
    gb.pushTri(x0, y00, z0, x1, y11, z1, x1, y10, z0, uvScale);
  } else {
    // (00, 01, 10) and (01, 11, 10) -> CCW viewed from +Y
    gb.pushTri(x0, y00, z0, x0, y01, z1, x1, y10, z0, uvScale);
    gb.pushTri(x0, y01, z1, x1, y11, z1, x1, y10, z0, uvScale);
  }
}

function computeExposedRoofMasks(grid: CellData[][][]): { w: number; h: number; exposed: Uint8Array[] } {
  const h = grid[0]?.length ?? 0;
  const w = grid[0]?.[0]?.length ?? 0;
  const masks: Uint8Array[] = [];
  for (let f = 0; f < NUM_FLOORS; f++) {
    masks.push(grid[f] ? computeEnclosedIndoorMask(grid[f]) : new Uint8Array(w * h));
  }

  const exposed: Uint8Array[] = [];
  for (let f = 0; f < NUM_FLOORS; f++) {
    const out = new Uint8Array(w * h);
    const m = masks[f];
    for (let z = 0; z < h; z++) {
      for (let x = 0; x < w; x++) {
        const idx = z * w + x;
        if (m[idx] !== 1) continue;
        if (f + 1 >= NUM_FLOORS || !grid[f + 1]) {
          out[idx] = 1;
          continue;
        }
        const upper = grid[f + 1][z][x];
        const upHasBuilding =
          masks[f + 1][idx] === 1 ||
          isWallTile(upper.tile) ||
          isDoorTile(upper.tile) ||
          upper.tile === 'elevator' ||
          upper.tile === 'stairs_up' ||
          upper.furniture !== 'none' ||
          Boolean(upper.furnitureList && upper.furnitureList.length > 0) ||
          (upper.floorTile !== 'empty' && !upper.autoFloor);
        if (!upHasBuilding) out[idx] = 1;
      }
    }
    exposed.push(out);
  }
  return { w, h, exposed };
}

function computeVertexChebyshevDist(mask: Uint8Array, w: number, h: number, maxDist: number): Float32Array {
  const vw = w + 1;
  const vh = h + 1;
  const INF = 1e6;
  const dist = new Float32Array(vw * vh);
  dist.fill(INF);

  const isTile = (x: number, z: number) =>
    x >= 0 && x < w && z >= 0 && z < h && mask[z * w + x] === 1;

  for (let vz = 0; vz < vh; vz++) {
    for (let vx = 0; vx < vw; vx++) {
      // A vertex is on the boundary if any of its 4 incident tiles is outside the roof
      if (!isTile(vx - 1, vz - 1) || !isTile(vx, vz - 1) || !isTile(vx - 1, vz) || !isTile(vx, vz)) {
        dist[vz * vw + vx] = 0;
      }
    }
  }

  // Forward-backward 2-pass Chebyshev (L∞) distance transform
  for (let vz = 0; vz < vh; vz++) {
    for (let vx = 0; vx < vw; vx++) {
      const i = vz * vw + vx;
      let d = dist[i];
      if (vx > 0) d = Math.min(d, dist[i - 1] + 1);
      if (vz > 0) d = Math.min(d, dist[i - vw] + 1);
      if (vx > 0 && vz > 0) d = Math.min(d, dist[i - vw - 1] + 1);
      if (vx < vw - 1 && vz > 0) d = Math.min(d, dist[i - vw + 1] + 1);
      dist[i] = d;
    }
  }
  for (let vz = vh - 1; vz >= 0; vz--) {
    for (let vx = vw - 1; vx >= 0; vx--) {
      const i = vz * vw + vx;
      let d = dist[i];
      if (vx < vw - 1) d = Math.min(d, dist[i + 1] + 1);
      if (vz < vh - 1) d = Math.min(d, dist[i + vw] + 1);
      if (vx < vw - 1 && vz < vh - 1) d = Math.min(d, dist[i + vw + 1] + 1);
      if (vx > 0 && vz < vh - 1) d = Math.min(d, dist[i + vw - 1] + 1);
      dist[i] = Math.min(d, maxDist);
    }
  }
  return dist;
}

export function buildExteriorRoofGroup(
  grid: CellData[][][],
  defaultStyle: RoofStyle,
  defaultColor: string,
  maxFloor = NUM_FLOORS - 1,
  wallTextures?: PrisonTextures
): THREE.Group {
  const root = new THREE.Group();
  const { w, h, exposed } = computeExposedRoofMasks(grid);
  if (w === 0 || h === 0) return root;

  const tex = getRoofTextures();
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.78,
    metalness: 0.05,
  });
  const hvacMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.52,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.14,
    metalness: 0.15,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });

  const trimGB = new GeoBuilder();
  const hvacGB = new GeoBuilder();
  const glassGB = new GeoBuilder();

  const floorLimit = Math.min(NUM_FLOORS - 1, Math.max(0, maxFloor));
  const styleBuckets = new Map<
    string,
    {
      style: RoofStyle;
      material: WallMaterial | 'default';
      color: string;
      mainGB: GeoBuilder;
      deckGB: GeoBuilder;
    }
  >();
  const getBucket = (
    style: RoofStyle,
    material: WallMaterial | 'default',
    color: string
  ) => {
    const cKey = color.toLowerCase();
    const key = `${style}|${material}|${cKey}`;
    let b = styleBuckets.get(key);
    if (!b) {
      b = { style, material, color: cKey, mainGB: new GeoBuilder(), deckGB: new GeoBuilder() };
      styleBuckets.set(key, b);
    }
    return b;
  };

  for (let f = 0; f <= floorLimit; f++) {
    const fGrid = grid[f];
    if (!fGrid) continue;
    const expMask = exposed[f];
    const baseY = (f + 1) * FLOOR_HEIGHT + 0.02;

    // Partition tiles on this floor by (roofStyle, roofMaterial, roofColor, roofRot)
    const floorPartitions = new Map<
      string,
      { style: RoofStyle; material: WallMaterial | 'default'; color: string; rot: number; mask: Uint8Array }
    >();
    for (let z = 0; z < h; z++) {
      for (let x = 0; x < w; x++) {
        const idx = z * w + x;
        const cell = fGrid[z]?.[x];
        let rStyle: RoofStyle | null = null;
        let rMat: WallMaterial | 'default' = 'default';
        let rColor = defaultColor;
        let rRot = 0;
        if (cell?.roofStyle) {
          rStyle = cell.roofStyle;
          rMat = cell.roofMaterial ?? 'default';
          rColor = cell.roofColor || defaultColor;
          if (rStyle === 'gable') {
            rRot = cell.roofRot !== undefined ? ((Math.round(cell.roofRot) % 2) + 2) % 2 : -1;
          } else if (rStyle === 'sawtooth') {
            rRot = ((Math.round(cell.roofRot ?? 0) % 4) + 4) % 4;
          }
        } else if (expMask[idx] === 1 && !cell?.roofRemoved) {
          rStyle = defaultStyle;
          rMat = 'default';
          rColor = defaultColor;
          rRot = rStyle === 'gable' ? -1 : 0;
        }
        if (!rStyle) continue;
        const key = `${rStyle}|${rMat}|${rColor.toLowerCase()}|${rRot}`;
        let part = floorPartitions.get(key);
        if (!part) {
          part = { style: rStyle, material: rMat, color: rColor, rot: rRot, mask: new Uint8Array(w * h) };
          floorPartitions.set(key, part);
        }
        part.mask[idx] = 1;
      }
    }

    for (const part of floorPartitions.values()) {
      const { style, material, color, mask } = part;
      const { mainGB, deckGB } = getBucket(style, material, color);
      const hasTile = (x: number, z: number) =>
        x >= 0 && x < w && z >= 0 && z < h && mask[z * w + x] === 1;

      if (style === 'flat') {
        for (let z = 0; z < h; z++) {
          for (let x = 0; x < w; x++) {
            if (!hasTile(x, z)) continue;
            const cx = x * TILE_SIZE;
            const cz = z * TILE_SIZE;
            mainGB.pushBox(cx, baseY + 0.05, cz, TILE_SIZE, 0.1, TILE_SIZE, 0.5);
            const o = TILE_SIZE * 0.5;
            if (!hasTile(x, z - 1)) trimGB.pushBox(cx, baseY + 0.06, cz - o - 0.05, TILE_SIZE + 0.12, 0.16, 0.12);
            if (!hasTile(x, z + 1)) trimGB.pushBox(cx, baseY + 0.06, cz + o + 0.05, TILE_SIZE + 0.12, 0.16, 0.12);
            if (!hasTile(x - 1, z)) trimGB.pushBox(cx - o - 0.05, baseY + 0.06, cz, 0.12, 0.16, TILE_SIZE + 0.12);
            if (!hasTile(x + 1, z)) trimGB.pushBox(cx + o + 0.05, baseY + 0.06, cz, 0.12, 0.16, TILE_SIZE + 0.12);
          }
        }
      } else if (style === 'parapet') {
        for (let z = 0; z < h; z++) {
          for (let x = 0; x < w; x++) {
            if (!hasTile(x, z)) continue;
            const cx = x * TILE_SIZE;
            const cz = z * TILE_SIZE;
            mainGB.pushBox(cx, baseY + 0.04, cz, TILE_SIZE, 0.08, TILE_SIZE, 0.5);

            const o = TILE_SIZE * 0.5;
            const pH = 0.55;
            const pT = 0.24;
            const addEdge = (ex: number, ez: number, sx: number, sz: number) => {
              deckGB.pushBox(ex, baseY + pH * 0.5, ez, sx, pH, sz);
              trimGB.pushBox(ex, baseY + pH + 0.04, ez, sx + 0.06, 0.08, sz + 0.06);
            };
            if (!hasTile(x, z - 1)) addEdge(cx, cz - o + pT * 0.5, TILE_SIZE, pT);
            if (!hasTile(x, z + 1)) addEdge(cx, cz + o - pT * 0.5, TILE_SIZE, pT);
            if (!hasTile(x - 1, z)) addEdge(cx - o + pT * 0.5, cz, pT, TILE_SIZE);
            if (!hasTile(x + 1, z)) addEdge(cx + o - pT * 0.5, cz, pT, TILE_SIZE);

            const isInterior =
              hasTile(x - 1, z - 1) && hasTile(x, z - 1) && hasTile(x + 1, z - 1) &&
              hasTile(x - 1, z) && hasTile(x + 1, z) &&
              hasTile(x - 1, z + 1) && hasTile(x, z + 1) && hasTile(x + 1, z + 1);
            if (isInterior) {
              const hh = ((x * 73856093) ^ (z * 19349663) ^ (f * 83492791)) >>> 0;
              if (hh % 23 === 0) {
                hvacGB.pushBox(cx, baseY + 0.42, cz, 1.35, 0.72, 1.15);
                trimGB.pushBox(cx, baseY + 0.82, cz, 0.65, 0.08, 0.65);
              } else if (hh % 19 === 1) {
                hvacGB.pushBox(cx + 0.3, baseY + 0.35, cz - 0.25, 0.34, 0.6, 0.34);
                trimGB.pushBox(cx + 0.3, baseY + 0.68, cz - 0.25, 0.42, 0.06, 0.42);
              }
            }
          }
        }
      } else if (style === 'hip') {
        const dist = computeVertexChebyshevDist(mask, w, h, 4);
        const vw = w + 1;
        const pitch = 0.58;
        for (let z = 0; z < h; z++) {
          for (let x = 0; x < w; x++) {
            if (!hasTile(x, z)) continue;
            const x0 = x * TILE_SIZE - 1;
            const x1 = x * TILE_SIZE + 1;
            const z0 = z * TILE_SIZE - 1;
            const z1 = z * TILE_SIZE + 1;
            const y00 = baseY + dist[z * vw + x] * pitch;
            const y10 = baseY + dist[z * vw + x + 1] * pitch;
            const y01 = baseY + dist[(z + 1) * vw + x] * pitch;
            const y11 = baseY + dist[(z + 1) * vw + x + 1] * pitch;
            pushTopQuad(mainGB, x0, y00, z0, x1, y10, z1, y11, y01, 0.42);
            const cx = x * TILE_SIZE, cz = z * TILE_SIZE;
            if (!hasTile(x, z - 1)) trimGB.pushBox(cx, baseY - 0.04, z0, TILE_SIZE, 0.14, 0.12);
            if (!hasTile(x, z + 1)) trimGB.pushBox(cx, baseY - 0.04, z1, TILE_SIZE, 0.14, 0.12);
            if (!hasTile(x - 1, z)) trimGB.pushBox(x0, baseY - 0.04, cz, 0.12, 0.14, TILE_SIZE);
            if (!hasTile(x + 1, z)) trimGB.pushBox(x1, baseY - 0.04, cz, 0.12, 0.14, TILE_SIZE);
          }
        }
      } else if (style === 'mansard') {
        const dist = computeVertexChebyshevDist(mask, w, h, 1);
        const vw = w + 1;
        const skirtH = 1.42;
        for (let z = 0; z < h; z++) {
          for (let x = 0; x < w; x++) {
            if (!hasTile(x, z)) continue;
            const x0 = x * TILE_SIZE - 1;
            const x1 = x * TILE_SIZE + 1;
            const z0 = z * TILE_SIZE - 1;
            const z1 = z * TILE_SIZE + 1;
            const d00 = dist[z * vw + x];
            const d10 = dist[z * vw + x + 1];
            const d01 = dist[(z + 1) * vw + x];
            const d11 = dist[(z + 1) * vw + x + 1];
            const isTopFlat = d00 >= 1 && d10 >= 1 && d01 >= 1 && d11 >= 1;
            if (isTopFlat) {
              deckGB.pushBox(x * TILE_SIZE, baseY + skirtH - 0.04, z * TILE_SIZE, TILE_SIZE, 0.08, TILE_SIZE, 0.45);
            } else {
              pushTopQuad(
                mainGB,
                x0, baseY + d00 * skirtH, z0,
                x1, baseY + d10 * skirtH, z1,
                baseY + d11 * skirtH, baseY + d01 * skirtH,
                0.42
              );
              if (d00 >= 1 && d10 >= 1) trimGB.pushBox(x * TILE_SIZE, baseY + skirtH + 0.04, z0, TILE_SIZE, 0.1, 0.14);
              if (d01 >= 1 && d11 >= 1) trimGB.pushBox(x * TILE_SIZE, baseY + skirtH + 0.04, z1, TILE_SIZE, 0.1, 0.14);
              if (d00 >= 1 && d01 >= 1) trimGB.pushBox(x0, baseY + skirtH + 0.04, z * TILE_SIZE, 0.14, 0.1, TILE_SIZE);
              if (d10 >= 1 && d11 >= 1) trimGB.pushBox(x1, baseY + skirtH + 0.04, z * TILE_SIZE, 0.14, 0.1, TILE_SIZE);
            }
            const cx = x * TILE_SIZE, cz = z * TILE_SIZE;
            if (!hasTile(x, z - 1)) trimGB.pushBox(cx, baseY - 0.04, z0, TILE_SIZE, 0.14, 0.12);
            if (!hasTile(x, z + 1)) trimGB.pushBox(cx, baseY - 0.04, z1, TILE_SIZE, 0.14, 0.12);
            if (!hasTile(x - 1, z)) trimGB.pushBox(x0, baseY - 0.04, cz, 0.12, 0.14, TILE_SIZE);
            if (!hasTile(x + 1, z)) trimGB.pushBox(x1, baseY - 0.04, cz, 0.12, 0.14, TILE_SIZE);
          }
        }
      } else if (style === 'gable') {
        const visited = new Uint8Array(w * h);
        const pitch = 0.62;
        const maxSteps = 4;
        for (let sz = 0; sz < h; sz++) {
          for (let sx = 0; sx < w; sx++) {
            const sIdx = sz * w + sx;
            if (!hasTile(sx, sz) || visited[sIdx]) continue;
            const comp: Array<{ x: number; z: number }> = [];
            const q: number[] = [sIdx];
            visited[sIdx] = 1;
            let minX = sx, maxX = sx, minZ = sz, maxZ = sz;
            while (q.length > 0) {
              const idx = q.pop()!;
              const cx = idx % w;
              const cz = (idx - cx) / w;
              comp.push({ x: cx, z: cz });
              if (cx < minX) minX = cx;
              if (cx > maxX) maxX = cx;
              if (cz < minZ) minZ = cz;
              if (cz > maxZ) maxZ = cz;
              for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = cx + dx, nz = cz + dz;
                if (hasTile(nx, nz) && !visited[nz * w + nx]) {
                  visited[nz * w + nx] = 1;
                  q.push(nz * w + nx);
                }
              }
            }
            const ridgeAlongX =
              part.rot === 0 ? true : part.rot === 1 ? false : maxX - minX >= maxZ - minZ;
            const compSet = new Set(comp.map((c) => c.z * w + c.x));
            const inComp = (tx: number, tz: number) =>
              tx >= 0 && tx < w && tz >= 0 && tz < h && compSet.has(tz * w + tx);
            const vHeight = (vx: number, vz: number) => {
              if (ridgeAlongX) {
                let dN = 0;
                while (dN < maxSteps && (inComp(vx - 1, vz - 1 - dN) || inComp(vx, vz - 1 - dN))) dN++;
                let dS = 0;
                while (dS < maxSteps && (inComp(vx - 1, vz + dS) || inComp(vx, vz + dS))) dS++;
                return baseY + Math.min(dN, dS, maxSteps) * pitch;
              } else {
                let dW = 0;
                while (dW < maxSteps && (inComp(vx - 1 - dW, vz - 1) || inComp(vx - 1 - dW, vz))) dW++;
                let dE = 0;
                while (dE < maxSteps && (inComp(vx + dE, vz - 1) || inComp(vx + dE, vz))) dE++;
                return baseY + Math.min(dW, dE, maxSteps) * pitch;
              }
            };
            for (const { x, z } of comp) {
              const x0 = x * TILE_SIZE - 1;
              const x1 = x * TILE_SIZE + 1;
              const z0 = z * TILE_SIZE - 1;
              const z1 = z * TILE_SIZE + 1;
              if (ridgeAlongX && !inComp(x, z - 1) && !inComp(x, z + 1)) {
                const zm = (z0 + z1) * 0.5;
                const yMid = baseY + pitch * 0.5;
                pushTopQuad(mainGB, x0, baseY, z0, x1, baseY, zm, yMid, yMid, 0.42);
                pushTopQuad(mainGB, x0, yMid, zm, x1, yMid, z1, baseY, baseY, 0.42);
                if (!inComp(x - 1, z)) {
                  deckGB.pushTri(x0, baseY, z0, x0, baseY, z1, x0, yMid, zm);
                }
                if (!inComp(x + 1, z)) {
                  deckGB.pushTri(x1, baseY, z1, x1, baseY, z0, x1, yMid, zm);
                }
                continue;
              }
              if (!ridgeAlongX && !inComp(x - 1, z) && !inComp(x + 1, z)) {
                const xm = (x0 + x1) * 0.5;
                const yMid = baseY + pitch * 0.5;
                pushTopQuad(mainGB, x0, baseY, z0, xm, yMid, z1, yMid, baseY, 0.42);
                pushTopQuad(mainGB, xm, yMid, z0, x1, baseY, z1, baseY, yMid, 0.42);
                if (!inComp(x, z - 1)) {
                  deckGB.pushTri(x1, baseY, z0, x0, baseY, z0, xm, yMid, z0);
                }
                if (!inComp(x, z + 1)) {
                  deckGB.pushTri(x0, baseY, z1, x1, baseY, z1, xm, yMid, z1);
                }
                continue;
              }
              const y00 = vHeight(x, z);
              const y10 = vHeight(x + 1, z);
              const y01 = vHeight(x, z + 1);
              const y11 = vHeight(x + 1, z + 1);
              pushTopQuad(mainGB, x0, y00, z0, x1, y10, z1, y11, y01, 0.42);
              if (ridgeAlongX) {
                if (!inComp(x - 1, z) && (y00 > baseY || y01 > baseY)) {
                  deckGB.pushQuad(x0, baseY, z0, x0, baseY, z1, x0, y01, z1, x0, y00, z0);
                }
                if (!inComp(x + 1, z) && (y10 > baseY || y11 > baseY)) {
                  deckGB.pushQuad(x1, baseY, z1, x1, baseY, z0, x1, y10, z0, x1, y11, z1);
                }
              } else {
                if (!inComp(x, z - 1) && (y00 > baseY || y10 > baseY)) {
                  deckGB.pushQuad(x1, baseY, z0, x0, baseY, z0, x0, y00, z0, x1, y10, z0);
                }
                if (!inComp(x, z + 1) && (y01 > baseY || y11 > baseY)) {
                  deckGB.pushQuad(x0, baseY, z1, x1, baseY, z1, x1, y11, z1, x0, y01, z1);
                }
              }
            }
          }
        }
      } else if (style === 'sawtooth') {
        const bayRise = 1.4;
        const rot = ((part.rot % 4) + 4) % 4;
        for (let z = 0; z < h; z++) {
          for (let x = 0; x < w; x++) {
            if (!hasTile(x, z)) continue;
            const x0 = x * TILE_SIZE - 1;
            const x1 = x * TILE_SIZE + 1;
            const z0 = z * TILE_SIZE - 1;
            const z1 = z * TILE_SIZE + 1;
            if (rot === 0) {
              const bayPos = ((z % 2) + 2) % 2;
              const yLow = baseY + bayPos * bayRise * 0.5;
              const yHigh = baseY + (bayPos + 1) * bayRise * 0.5;
              pushTopQuad(mainGB, x0, yLow, z0, x1, yLow, z1, yHigh, yHigh, 0.5);
              if (bayPos === 1 || !hasTile(x, z + 1)) {
                glassGB.pushQuad(x0, baseY, z1, x1, baseY, z1, x1, yHigh, z1, x0, yHigh, z1);
                trimGB.pushBox(x * TILE_SIZE, yHigh, z1, TILE_SIZE, 0.08, 0.08);
              }
              if (!hasTile(x - 1, z)) {
                deckGB.pushQuad(x0, baseY, z0, x0, baseY, z1, x0, yHigh, z1, x0, yLow, z0);
              }
              if (!hasTile(x + 1, z)) {
                deckGB.pushQuad(x1, baseY, z1, x1, baseY, z0, x1, yLow, z0, x1, yHigh, z1);
              }
              if (!hasTile(x, z - 1) && yLow > baseY) {
                deckGB.pushQuad(x1, baseY, z0, x0, baseY, z0, x0, yLow, z0, x1, yLow, z0);
              }
            } else if (rot === 1) {
              const bayPos = ((x % 2) + 2) % 2;
              const yLow = baseY + bayPos * bayRise * 0.5;
              const yHigh = baseY + (bayPos + 1) * bayRise * 0.5;
              pushTopQuad(mainGB, x0, yLow, z0, x1, yHigh, z1, yHigh, yLow, 0.5);
              if (bayPos === 1 || !hasTile(x + 1, z)) {
                glassGB.pushQuad(x1, baseY, z1, x1, baseY, z0, x1, yHigh, z0, x1, yHigh, z1);
                trimGB.pushBox(x1, yHigh, z * TILE_SIZE, 0.08, 0.08, TILE_SIZE);
              }
              if (!hasTile(x, z - 1)) {
                deckGB.pushQuad(x1, baseY, z0, x0, baseY, z0, x0, yLow, z0, x1, yHigh, z0);
              }
              if (!hasTile(x, z + 1)) {
                deckGB.pushQuad(x0, baseY, z1, x1, baseY, z1, x1, yHigh, z1, x0, yLow, z1);
              }
              if (!hasTile(x - 1, z) && yLow > baseY) {
                deckGB.pushQuad(x0, baseY, z0, x0, baseY, z1, x0, yLow, z1, x0, yLow, z0);
              }
            } else if (rot === 2) {
              const bayPos = 1 - (((z % 2) + 2) % 2);
              const yLow = baseY + bayPos * bayRise * 0.5;
              const yHigh = baseY + (bayPos + 1) * bayRise * 0.5;
              pushTopQuad(mainGB, x0, yHigh, z0, x1, yHigh, z1, yLow, yLow, 0.5);
              if (bayPos === 1 || !hasTile(x, z - 1)) {
                glassGB.pushQuad(x1, baseY, z0, x0, baseY, z0, x0, yHigh, z0, x1, yHigh, z0);
                trimGB.pushBox(x * TILE_SIZE, yHigh, z0, TILE_SIZE, 0.08, 0.08);
              }
              if (!hasTile(x - 1, z)) {
                deckGB.pushQuad(x0, baseY, z0, x0, baseY, z1, x0, yLow, z1, x0, yHigh, z0);
              }
              if (!hasTile(x + 1, z)) {
                deckGB.pushQuad(x1, baseY, z1, x1, baseY, z0, x1, yHigh, z0, x1, yLow, z1);
              }
              if (!hasTile(x, z + 1) && yLow > baseY) {
                deckGB.pushQuad(x0, baseY, z1, x1, baseY, z1, x1, yLow, z1, x0, yLow, z1);
              }
            } else {
              const bayPos = 1 - (((x % 2) + 2) % 2);
              const yLow = baseY + bayPos * bayRise * 0.5;
              const yHigh = baseY + (bayPos + 1) * bayRise * 0.5;
              pushTopQuad(mainGB, x0, yHigh, z0, x1, yLow, z1, yLow, yHigh, 0.5);
              if (bayPos === 1 || !hasTile(x - 1, z)) {
                glassGB.pushQuad(x0, baseY, z0, x0, baseY, z1, x0, yHigh, z1, x0, yHigh, z0);
                trimGB.pushBox(x0, yHigh, z * TILE_SIZE, 0.08, 0.08, TILE_SIZE);
              }
              if (!hasTile(x, z - 1)) {
                deckGB.pushQuad(x1, baseY, z0, x0, baseY, z0, x0, yHigh, z0, x1, yLow, z0);
              }
              if (!hasTile(x, z + 1)) {
                deckGB.pushQuad(x0, baseY, z1, x1, baseY, z1, x1, yLow, z1, x0, yHigh, z1);
              }
              if (!hasTile(x + 1, z) && yLow > baseY) {
                deckGB.pushQuad(x1, baseY, z1, x1, baseY, z0, x1, yLow, z0, x1, yLow, z1);
              }
            }
          }
        }
      }
    }
  }

  const addLayer = (gb: GeoBuilder, mat: THREE.Material, cast = true) => {
    const g = gb.toGeometry();
    if (!g) return;
    const m = new THREE.Mesh(g, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    root.add(m);
  };

  for (const b of styleBuckets.values()) {
    const isMetalStyle = b.style === 'sawtooth';
    const isFlatStyle = b.style === 'flat' || b.style === 'parapet';
    const wm = b.material;
    let mainMat: THREE.MeshStandardMaterial;
    let cast = true;

    if (wm === 'glass') {
      mainMat = new THREE.MeshStandardMaterial({
        color: b.color,
        transparent: true,
        opacity: 0.42,
        roughness: 0.08,
        metalness: 0.15,
        side: THREE.DoubleSide,
      });
      cast = false;
    } else if (wm === 'iron_bars') {
      mainMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: tex.ironBars,
        transparent: true,
        alphaTest: 0.2,
        roughness: 0.34,
        metalness: 0.78,
        side: THREE.DoubleSide,
      });
    } else if (wm === 'fence') {
      mainMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: tex.fenceMesh,
        transparent: true,
        alphaTest: 0.2,
        roughness: 0.4,
        metalness: 0.65,
        side: THREE.DoubleSide,
      });
    } else if (wm === 'brick' && wallTextures) {
      mainMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: wallTextures.brick,
        bumpMap: wallTextures.brickBump,
        bumpScale: 0.055,
        roughness: 0.84,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
    } else if (wm === 'stone_brick' && wallTextures) {
      mainMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: wallTextures.stoneBrick,
        bumpMap: wallTextures.stoneBrickBump,
        bumpScale: 0.06,
        roughness: 0.85,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
    } else if (wm === 'concrete' && wallTextures) {
      mainMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: wallTextures.concreteWall,
        bumpMap: wallTextures.concreteWallBump,
        bumpScale: 0.022,
        roughness: 0.86,
        metalness: 0.03,
        side: THREE.DoubleSide,
      });
    } else if (wm === 'wood' && wallTextures) {
      mainMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: wallTextures.wood,
        bumpMap: wallTextures.woodBump,
        bumpScale: 0.038,
        roughness: 0.78,
        metalness: 0.03,
        side: THREE.DoubleSide,
      });
    } else if (wm === 'metal') {
      mainMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: tex.metalSeam,
        bumpMap: tex.metalSeamBump,
        bumpScale: 0.035,
        roughness: 0.34,
        metalness: 0.65,
        side: THREE.DoubleSide,
      });
    } else {
      mainMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: isMetalStyle ? tex.metalSeam : isFlatStyle ? tex.gravel : tex.shingle,
        bumpMap: isMetalStyle ? tex.metalSeamBump : isFlatStyle ? tex.gravelBump : tex.shingleBump,
        bumpScale: isFlatStyle ? 0.015 : 0.035,
        roughness: isMetalStyle ? 0.38 : 0.78,
        metalness: isMetalStyle ? 0.55 : 0.06,
        side: THREE.DoubleSide,
      });
    }

    const deckMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(b.color).multiplyScalar(0.76),
      map: tex.gravel,
      bumpMap: tex.gravelBump,
      bumpScale: 0.012,
      roughness: 0.88,
    });
    addLayer(b.mainGB, mainMat, cast);
    addLayer(b.deckGB, deckMat, cast);
  }

  addLayer(trimGB, trimMat, true);
  addLayer(hvacGB, hvacMat, true);
  addLayer(glassGB, glassMat, false);

  return root;
}

export function buildRoofPreviewMesh(
  style: RoofStyle,
  color: string,
  rot: number
): THREE.Group | null {
  if (style !== 'gable' && style !== 'sawtooth') return null;
  const grp = new THREE.Group();
  const baseY = 0.02;
  const mainGB = new GeoBuilder();
  const trimGB = new GeoBuilder();
  const glassGB = new GeoBuilder();

  if (style === 'gable') {
    const ridgeAlongX = ((Math.round(rot) % 2) + 2) % 2 === 0;
    const peakY = baseY + 0.65;
    if (ridgeAlongX) {
      pushTopQuad(mainGB, -1, baseY, -1, 1, baseY, 0, peakY, peakY, 0.5);
      pushTopQuad(mainGB, -1, peakY, 0, 1, peakY, 1, baseY, baseY, 0.5);
      mainGB.pushTri(-1, baseY, -1, -1, baseY, 1, -1, peakY, 0);
      mainGB.pushTri(1, baseY, 1, 1, baseY, -1, 1, peakY, 0);
      trimGB.pushBox(0, peakY + 0.02, 0, 2.04, 0.08, 0.1);
    } else {
      pushTopQuad(mainGB, -1, baseY, -1, 0, peakY, 1, peakY, baseY, 0.5);
      pushTopQuad(mainGB, 0, peakY, -1, 1, baseY, 1, baseY, peakY, 0.5);
      mainGB.pushTri(1, baseY, -1, -1, baseY, -1, 0, peakY, -1);
      mainGB.pushTri(-1, baseY, 1, 1, baseY, 1, 0, peakY, 1);
      trimGB.pushBox(0, peakY + 0.02, 0, 0.1, 0.08, 2.04);
    }
  } else {
    const r = ((Math.round(rot) % 4) + 4) % 4;
    const yHigh = 0.92;
    if (r === 0) {
      pushTopQuad(mainGB, -1, baseY, -1, 1, baseY, 1, yHigh, yHigh, 0.5);
      glassGB.pushQuad(-1, baseY, 1, 1, baseY, 1, 1, yHigh, 1, -1, yHigh, 1);
      trimGB.pushBox(0, yHigh, 1, 2.04, 0.08, 0.08);
      mainGB.pushTri(-1, baseY, -1, -1, baseY, 1, -1, yHigh, 1);
      mainGB.pushTri(1, baseY, 1, 1, baseY, -1, 1, yHigh, 1);
    } else if (r === 1) {
      pushTopQuad(mainGB, -1, baseY, -1, 1, yHigh, 1, yHigh, baseY, 0.5);
      glassGB.pushQuad(1, baseY, 1, 1, baseY, -1, 1, yHigh, -1, 1, yHigh, 1);
      trimGB.pushBox(1, yHigh, 0, 0.08, 0.08, 2.04);
      mainGB.pushTri(1, baseY, -1, -1, baseY, -1, 1, yHigh, -1);
      mainGB.pushTri(-1, baseY, 1, 1, baseY, 1, 1, yHigh, 1);
    } else if (r === 2) {
      pushTopQuad(mainGB, -1, yHigh, -1, 1, yHigh, 1, baseY, baseY, 0.5);
      glassGB.pushQuad(1, baseY, -1, -1, baseY, -1, -1, yHigh, -1, 1, yHigh, -1);
      trimGB.pushBox(0, yHigh, -1, 2.04, 0.08, 0.08);
      mainGB.pushTri(-1, baseY, -1, -1, baseY, 1, -1, yHigh, -1);
      mainGB.pushTri(1, baseY, 1, 1, baseY, -1, 1, yHigh, -1);
    } else {
      pushTopQuad(mainGB, -1, yHigh, -1, 1, baseY, 1, baseY, yHigh, 0.5);
      glassGB.pushQuad(-1, baseY, -1, -1, baseY, 1, -1, yHigh, 1, -1, yHigh, -1);
      trimGB.pushBox(-1, yHigh, 0, 0.08, 0.08, 2.04);
      mainGB.pushTri(1, baseY, -1, -1, baseY, -1, -1, yHigh, -1);
      mainGB.pushTri(-1, baseY, 1, 1, baseY, 1, -1, yHigh, 1);
    }
  }

  const add = (gb: GeoBuilder, mat: THREE.Material) => {
    const g = gb.toGeometry();
    if (!g) return;
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 2;
    grp.add(m);
  };

  add(
    mainGB,
    new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      roughness: 0.65,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  add(
    trimGB,
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.85,
      roughness: 0.45,
      metalness: 0.2,
      depthWrite: false,
    })
  );
  add(
    glassGB,
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.7,
      roughness: 0.12,
      metalness: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  return grp;
}

export function disposeRoofGroup(grp: THREE.Group) {
  const mats = new Set<THREE.Material>();
  grp.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((m) => mats.add(m));
    } else if (mesh.material) {
      mats.add(mesh.material);
    }
  });
  mats.forEach((m) => m.dispose());
}
