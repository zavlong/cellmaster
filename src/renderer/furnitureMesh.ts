import * as THREE from 'three';
import { BedBase, BedMaterial, BedMount, BedStyle, DoorLockMode, FurnitureType, LightStyle, SinkMount } from '../types/prison';
import { getModelTextures } from './modelTextures';
import {
  buildArticulatedArm,
  buildArticulatedLeg,
  buildSculptedHead,
  buildTorsoMesh,
  createClothMaterial,
  createHairMaterial,
  createLeatherMaterial,
  createSkinMaterial,
  hashString,
  HumanGender,
  pickEyeColor,
} from './humanAnatomy';

const MT = getModelTextures();

const matMetal = new THREE.MeshStandardMaterial({
  color: 0xb8c4d0,
  map: MT.brushedMetal,
  bumpMap: MT.brushedMetalBump,
  bumpScale: 0.025,
  roughness: 0.28,
  metalness: 0.8,
});
const matChrome = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  map: MT.brushedMetal,
  bumpMap: MT.brushedMetalBump,
  bumpScale: 0.014,
  roughness: 0.18,
  metalness: 0.9,
});
const matDarkMetal = new THREE.MeshStandardMaterial({
  color: 0x334155,
  map: MT.paintedMetal,
  bumpMap: MT.paintedMetalBump,
  bumpScale: 0.028,
  roughness: 0.42,
  metalness: 0.68,
});
const matBlack = new THREE.MeshStandardMaterial({
  color: 0x0f172a,
  map: MT.polymer,
  bumpMap: MT.polymerBump,
  bumpScale: 0.02,
  roughness: 0.6,
  metalness: 0.2,
});
const matWood = new THREE.MeshStandardMaterial({
  color: 0x8b5a3c,
  map: MT.woodGrain,
  bumpMap: MT.woodGrainBump,
  bumpScale: 0.04,
  roughness: 0.72,
});
const matWhite = new THREE.MeshStandardMaterial({
  color: 0xf8fafc,
  map: MT.ceramic,
  bumpMap: MT.ceramicBump,
  bumpScale: 0.016,
  roughness: 0.45,
});
const matMattress = new THREE.MeshStandardMaterial({
  color: 0xf8fafc,
  map: MT.mattressTicking,
  bumpMap: MT.mattressTickingBump,
  bumpScale: 0.036,
  roughness: 0.86,
});
const matPillow = new THREE.MeshStandardMaterial({
  color: 0xf8fafc,
  map: MT.fabricWeave,
  bumpMap: MT.fabricWeaveBump,
  bumpScale: 0.034,
  roughness: 0.88,
});
const matConcreteSlab = new THREE.MeshStandardMaterial({
  color: 0x94a3b8,
  map: MT.concreteSlab,
  bumpMap: MT.concreteSlabBump,
  bumpScale: 0.045,
  roughness: 0.88,
});
const matPlasticFrame = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  map: MT.polymer,
  bumpMap: MT.polymerBump,
  bumpScale: 0.02,
  roughness: 0.45,
});
const matWater = new THREE.MeshStandardMaterial({
  color: 0x1e3a5f,
  map: MT.waterRipple,
  bumpMap: MT.waterRippleBump,
  bumpScale: 0.022,
  roughness: 0.15,
  metalness: 0.1,
});
const matDryBasin = new THREE.MeshStandardMaterial({
  color: 0x334155,
  map: MT.brushedMetal,
  bumpMap: MT.brushedMetalBump,
  bumpScale: 0.025,
  roughness: 0.78,
  metalness: 0.25,
});
const matOff = new THREE.MeshStandardMaterial({
  color: 0x1e293b,
  map: MT.paintedMetal,
  bumpMap: MT.paintedMetalBump,
  bumpScale: 0.02,
  roughness: 0.7,
});
const matScreen = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x1d4ed8, emissiveIntensity: 0.45 });
const matGlass = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.38, roughness: 0.1 });
const matLeather = new THREE.MeshStandardMaterial({
  color: 0x1e293b,
  map: MT.leather,
  bumpMap: MT.leatherBump,
  bumpScale: 0.032,
  roughness: 0.7,
});

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(
  rt: number,
  rb: number,
  h: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  seg = 24
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export interface FurnitureMeshOpts {
  bedStyle?: BedStyle;
  bedMaterial?: BedMaterial;
  bedColor?: string;
  bedBase?: BedBase;
  bedMount?: BedMount;
  sinkMount?: SinkMount;
  seatingMaterial?: BedMaterial;
  seatingColor?: string;
  cabinetLockers?: number;
  cabinetScale?: number;
  lightIntensity?: number;
  lightStyle?: LightStyle;
  isGhost?: boolean;
  isPowered?: boolean;
  isWatered?: boolean;
  isLit?: boolean;
  controllerOn?: boolean;
  doorLockMode?: DoorLockMode;
}

function defaultSurfaceColor(matKind: BedMaterial): string {
  return matKind === 'metal' ? '#94a3b8' : matKind === 'plastic' ? '#e2e8f0' : '#8b5a3c';
}

function makeSeatingSurfaceMat(matKind: BedMaterial, colorHex?: string): THREE.MeshStandardMaterial {
  const hex = colorHex && colorHex.trim().length > 0 ? colorHex : defaultSurfaceColor(matKind);
  const map =
    matKind === 'metal'
      ? MT.brushedMetal
      : matKind === 'plastic'
      ? MT.polymer
      : MT.woodGrain;
  const bumpMap =
    matKind === 'metal'
      ? MT.brushedMetalBump
      : matKind === 'plastic'
      ? MT.polymerBump
      : MT.woodGrainBump;
  const bumpScale = matKind === 'metal' ? 0.025 : matKind === 'plastic' ? 0.02 : 0.04;
  return new THREE.MeshStandardMaterial({
    color: hex,
    map,
    bumpMap,
    bumpScale,
    roughness: matKind === 'metal' ? 0.28 : matKind === 'plastic' ? 0.36 : 0.74,
    metalness: matKind === 'metal' ? 0.78 : matKind === 'plastic' ? 0.06 : 0.04,
  });
}

export function createFurnitureMesh(
  type: FurnitureType,
  opts?: FurnitureMeshOpts
): THREE.Group {
  const g = new THREE.Group();

  switch (type) {
    case 'bed': {
      const style: BedStyle = opts?.bedStyle ?? 'single';
      const matKind: BedMaterial = opts?.bedMaterial ?? 'metal';
      const baseKind: BedBase = opts?.bedBase ?? 'metal';
      const mountKind: BedMount = opts?.bedMount ?? 'freestanding';
      const blanketColor = opts?.bedColor ?? '#2563eb';

      const frameMat =
        matKind === 'wood'
          ? matWood
          : matKind === 'plastic'
          ? matPlasticFrame
          : matDarkMetal;
      const slabMat = matConcreteSlab;
      const blanketMat = new THREE.MeshStandardMaterial({
        color: blanketColor,
        map: MT.fabricWeave,
        bumpMap: MT.fabricWeaveBump,
        bumpScale: 0.04,
        roughness: 0.85,
      });

      const cx = 1.0;
      const len = 3.55;
      const wid = 1.35;
      const postH = style === 'bunk' ? 2.25 : 0.72;

      if (mountKind === 'wall') {
        // Wall-mounted steel brackets & cantilevered support along -Z side
        const bracketZ = -wid / 2 - 0.04;
        for (const bx of [cx - len / 2 + 0.35, cx + len / 2 - 0.35]) {
          g.add(box(0.14, style === 'bunk' ? 1.85 : 0.55, 0.1, matDarkMetal, bx, style === 'bunk' ? 1.05 : 0.42, bracketZ));
          g.add(box(0.12, 0.08, 0.6, matDarkMetal, bx, 0.28, bracketZ + 0.3));
          if (style === 'bunk') {
            g.add(box(0.12, 0.08, 0.6, matDarkMetal, bx, 1.48, bracketZ + 0.3));
          }
        }
      } else {
        // Freestanding: 4 corner posts (and slab plinth if base === 'slab')
        for (const px of [cx - len / 2 + 0.06, cx + len / 2 - 0.06]) {
          for (const pz of [-wid / 2 + 0.06, wid / 2 - 0.06]) {
            g.add(box(0.1, postH, 0.1, frameMat, px, postH / 2, pz));
          }
        }
        if (baseKind === 'slab') {
          g.add(box(len - 0.1, 0.34, wid - 0.08, slabMat, cx, 0.17, 0));
        }
      }

      // Lower bunk
      g.add(box(len, 0.12, wid, baseKind === 'slab' ? slabMat : frameMat, cx, 0.36, 0));
      g.add(box(len - 0.16, 0.16, wid - 0.16, matMattress, cx, 0.5, 0));
      g.add(box(len - 0.75, 0.18, wid - 0.14, blanketMat, cx + 0.3, 0.52, 0));
      g.add(box(0.45, 0.14, wid - 0.35, matPillow, cx - len / 2 + 0.42, 0.62, 0));

      if (style === 'bunk') {
        const topY = 1.55;
        g.add(box(len, 0.12, wid, baseKind === 'slab' ? slabMat : frameMat, cx, topY, 0));
        g.add(box(len - 0.16, 0.16, wid - 0.16, matMattress, cx, topY + 0.14, 0));
        g.add(box(len - 0.75, 0.18, wid - 0.14, blanketMat, cx + 0.3, topY + 0.16, 0));
        g.add(box(0.45, 0.14, wid - 0.35, matPillow, cx - len / 2 + 0.42, topY + 0.26, 0));
        g.add(box(len - 0.9, 0.08, 0.06, frameMat, cx + 0.1, topY + 0.38, wid / 2 - 0.05));
        const ladX = cx + len / 2 - 0.45;
        const ladZ = wid / 2 + 0.05;
        g.add(box(0.06, 1.85, 0.06, frameMat, ladX - 0.22, 0.95, ladZ));
        g.add(box(0.06, 1.85, 0.06, frameMat, ladX + 0.22, 0.95, ladZ));
        for (const ry of [0.35, 0.7, 1.05, 1.4]) {
          g.add(box(0.44, 0.05, 0.05, frameMat, ladX, ry, ladZ));
        }
      }
      break;
    }

    case 'toilet': {
      // ~0.75m x 0.75m (1.4 x 1.5 world units) stainless steel prison toilet
      g.add(cyl(0.32, 0.42, 0.42, matMetal, 0, 0.21, 0.16, 28));
      const bowl = cyl(0.48, 0.34, 0.24, matMetal, 0, 0.5, 0.2, 28);
      bowl.scale.set(0.95, 1, 1.15);
      g.add(bowl);

      const basinMat = opts?.isWatered === false ? matDryBasin : matWater;
      const basin = cyl(0.35, 0.26, 0.04, basinMat, 0, 0.61, 0.2, 24);
      basin.scale.set(0.92, 1, 1.12);
      g.add(basin);

      const seat = new THREE.Mesh(
        new THREE.TorusGeometry(0.38, 0.07, 20, 36),
        matBlack
      );
      seat.rotation.x = Math.PI / 2;
      seat.scale.set(0.95, 1.14, 1);
      seat.position.set(0, 0.64, 0.2);
      seat.castShadow = true;
      g.add(seat);

      // Rear tank / shroud + flush button
      g.add(box(0.86, 0.92, 0.4, matMetal, 0, 0.46, -0.45));
      g.add(box(0.92, 0.08, 0.44, matChrome, 0, 0.95, -0.45));
      g.add(cyl(0.06, 0.06, 0.06, matChrome, 0, 1.01, -0.45, 20));
      break;
    }

    case 'sink': {
      const mode: SinkMount = opts?.sinkMount ?? 'freestanding';
      const basinMat = opts?.isWatered === false ? matDryBasin : matWater;
      if (mode === 'toilet_combo') {
        // Prison Toilet + Integrated Sink Combo (~0.75m x 0.75m)
        g.add(cyl(0.32, 0.4, 0.4, matMetal, 0, 0.2, 0.22, 28));
        const bowl = cyl(0.45, 0.32, 0.22, matMetal, 0, 0.48, 0.26, 28);
        bowl.scale.set(0.95, 1, 1.12);
        g.add(bowl);
        const basin = cyl(0.32, 0.24, 0.04, basinMat, 0, 0.58, 0.26, 24);
        basin.scale.set(0.92, 1, 1.1);
        g.add(basin);
        const seat = new THREE.Mesh(
          new THREE.TorusGeometry(0.35, 0.065, 18, 34),
          matBlack
        );
        seat.rotation.x = Math.PI / 2;
        seat.scale.set(0.94, 1.1, 1);
        seat.position.set(0, 0.61, 0.26);
        g.add(seat);

        // Tall rear stainless unit with integrated sink basin + faucet + mirror
        g.add(box(0.95, 1.15, 0.55, matMetal, 0, 0.575, -0.38));
        g.add(box(0.88, 0.06, 0.48, matChrome, 0, 1.17, -0.36));
        g.add(box(0.62, 0.06, 0.34, basinMat, 0, 1.18, -0.34));
        // Faucet & backsplash
        g.add(box(0.95, 0.55, 0.08, matMetal, 0, 1.44, -0.62));
        g.add(box(0.62, 0.38, 0.02, matChrome, 0, 1.46, -0.57));
        g.add(cyl(0.035, 0.035, 0.22, matChrome, 0, 1.28, -0.54, 18));
        const spout = cyl(0.025, 0.025, 0.2, matChrome, 0, 1.38, -0.46, 18);
        spout.rotation.x = Math.PI / 2.2;
        g.add(spout);
      } else {
        // Freestanding Stainless Sink (~0.75m x 0.70m = 1.5 x 1.4 world units)
        g.add(box(1.38, 0.16, 1.1, matMetal, 0, 0.96, 0));
        g.add(box(1.44, 0.06, 1.16, matChrome, 0, 1.06, 0));
        g.add(box(1.05, 0.06, 0.75, basinMat, 0, 1.07, 0.06));
        // Pedestal / legs
        g.add(cyl(0.05, 0.05, 0.9, matDarkMetal, -0.56, 0.45, -0.42, 18));
        g.add(cyl(0.05, 0.05, 0.9, matDarkMetal, 0.56, 0.45, -0.42, 18));
        g.add(cyl(0.05, 0.05, 0.9, matDarkMetal, -0.56, 0.45, 0.42, 18));
        g.add(cyl(0.05, 0.05, 0.9, matDarkMetal, 0.56, 0.45, 0.42, 18));
        g.add(cyl(0.14, 0.14, 0.88, matDarkMetal, 0, 0.44, -0.1, 20)); // drain pipe
        // Backsplash + faucet + knobs
        g.add(box(1.44, 0.34, 0.1, matMetal, 0, 1.24, -0.53));
        g.add(cyl(0.04, 0.04, 0.28, matChrome, 0, 1.22, -0.44, 18));
        const spout = cyl(0.03, 0.03, 0.24, matChrome, 0, 1.35, -0.34, 18);
        spout.rotation.x = Math.PI / 2.2;
        g.add(spout);
        g.add(cyl(0.04, 0.04, 0.08, matChrome, -0.22, 1.12, -0.44, 18));
        g.add(cyl(0.04, 0.04, 0.08, matChrome, 0.22, 1.12, -0.44, 10));
      }
      break;
    }

    case 'table': {
      const sMat = opts?.seatingMaterial ?? 'wood';
      const topMat = makeSeatingSurfaceMat(sMat, opts?.seatingColor);

      g.add(box(1.62, 0.1, 1.38, topMat, 0, 0.84, 0));
      g.add(box(1.66, 0.05, 1.42, matDarkMetal, 0, 0.78, 0));
      for (const lx of [-0.66, 0.66]) {
        for (const lz of [-0.52, 0.52]) {
          g.add(cyl(0.05, 0.05, 0.76, matDarkMetal, lx, 0.38, lz, 10));
        }
      }
      g.add(box(1.28, 0.06, 0.08, matDarkMetal, 0, 0.28, 0));
      break;
    }

    case 'bench': {
      const sMat = opts?.seatingMaterial ?? 'wood';
      const seatMat = makeSeatingSurfaceMat(sMat, opts?.seatingColor);

      for (const pz of [-0.24, 0, 0.24]) {
        g.add(box(1.52, 0.06, 0.18, seatMat, 0, 0.52, pz));
      }
      g.add(box(0.1, 0.5, 0.68, matDarkMetal, -0.58, 0.25, 0));
      g.add(box(0.1, 0.5, 0.68, matDarkMetal, 0.58, 0.25, 0));
      break;
    }

    case 'chair': {
      const sMat = opts?.seatingMaterial ?? 'wood';
      const seatMat = makeSeatingSurfaceMat(sMat, opts?.seatingColor);

      // Seat + backrest + 4 legs (~0.55m x 0.55m)
      g.add(box(0.88, 0.08, 0.86, seatMat, 0, 0.58, 0.02));
      g.add(box(0.88, 0.62, 0.08, seatMat, 0, 0.96, -0.37));
      g.add(box(0.07, 0.68, 0.07, matDarkMetal, -0.38, 0.92, -0.38));
      g.add(box(0.07, 0.68, 0.07, matDarkMetal, 0.38, 0.92, -0.38));
      for (const lx of [-0.36, 0.36]) {
        for (const lz of [-0.34, 0.36]) {
          g.add(cyl(0.04, 0.035, 0.56, matDarkMetal, lx, 0.28, lz, 10));
        }
      }
      break;
    }

    case 'stool': {
      const sMat = opts?.seatingMaterial ?? 'metal';
      const seatMat = makeSeatingSurfaceMat(sMat, opts?.seatingColor);

      // Round top + pedestal/4-leg base + footrest ring
      g.add(cyl(0.42, 0.4, 0.1, seatMat, 0, 0.68, 0, 18));
      g.add(cyl(0.07, 0.1, 0.62, matDarkMetal, 0, 0.33, 0, 12));
      g.add(cyl(0.32, 0.36, 0.05, matDarkMetal, 0, 0.03, 0, 16));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 14, 28), matChrome);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.24;
      g.add(ring);
      break;
    }

    case 'desk': {
      // Writing/Office desk (~0.75m x 0.65m) with drawer pedestal & papers
      const topMat = makeSeatingSurfaceMat(opts?.seatingMaterial ?? 'wood', opts?.seatingColor);
      g.add(box(1.56, 0.08, 1.05, topMat, 0, 0.84, 0));
      g.add(box(0.5, 0.78, 0.96, matDarkMetal, 0.48, 0.39, 0));
      g.add(box(0.42, 0.04, 0.06, matChrome, 0.48, 0.62, 0.5));
      g.add(box(0.42, 0.04, 0.06, matChrome, 0.48, 0.36, 0.5));
      g.add(cyl(0.04, 0.04, 0.8, matDarkMetal, -0.66, 0.4, -0.4, 10));
      g.add(cyl(0.04, 0.04, 0.8, matDarkMetal, -0.66, 0.4, 0.4, 10));
      g.add(box(0.32, 0.04, 0.24, matWhite, -0.25, 0.9, 0.1)); // papers
      break;
    }

    case 'simple_desk': {
      // Clean small 4-legged desk with nothing on it (~0.68m x 0.45m)
      const sMat = opts?.seatingMaterial ?? 'wood';
      const topMat = makeSeatingSurfaceMat(sMat, opts?.seatingColor);

      g.add(box(1.36, 0.07, 0.88, topMat, 0, 0.82, 0));
      for (const lx of [-0.58, 0.58]) {
        for (const lz of [-0.34, 0.34]) {
          g.add(cyl(0.04, 0.035, 0.8, matDarkMetal, lx, 0.4, lz, 10));
        }
      }
      break;
    }

    case 'shelf': {
      // Wall-mounted shelf with 2 steel brackets (use ↑/↓ to adjust height)
      const sMat = opts?.seatingMaterial ?? 'wood';
      const plankMat = makeSeatingSurfaceMat(sMat, opts?.seatingColor);

      g.add(box(1.36, 0.07, 0.48, plankMat, 0, 1.35, -0.24));
      for (const bx of [-0.48, 0.48]) {
        g.add(box(0.06, 0.24, 0.06, matDarkMetal, bx, 1.21, -0.45));
        g.add(box(0.06, 0.06, 0.42, matDarkMetal, bx, 1.29, -0.24));
      }
      break;
    }

    case 'cabinet': {
      // Customizable 1..4 locker cabinet, scalable 0.5x..1.5x
      const lockers = Math.max(1, Math.min(4, opts?.cabinetLockers ?? 2));
      const sc = Math.max(0.5, Math.min(1.5, opts?.cabinetScale ?? 1.0));
      const totalW = 0.55 * lockers + 0.12;
      const cabH = 2.05;
      const cabD = 0.92;
      const bodyMat = makeSeatingSurfaceMat(
        opts?.seatingMaterial ?? 'metal',
        opts?.seatingColor || (opts?.seatingMaterial === 'metal' || !opts?.seatingMaterial ? '#b8c4d0' : undefined)
      );

      const cabGrp = new THREE.Group();
      cabGrp.add(box(totalW, cabH, cabD, bodyMat, 0, cabH / 2, 0));
      const doorW = (totalW - 0.1) / lockers - 0.04;
      for (let i = 0; i < lockers; i++) {
        const dx = -totalW / 2 + 0.07 + doorW / 2 + i * (doorW + 0.04);
        cabGrp.add(box(doorW, cabH - 0.14, 0.04, matDarkMetal, dx, cabH / 2, cabD / 2 + 0.01));
        cabGrp.add(box(doorW * 0.6, 0.04, 0.02, matChrome, dx, cabH - 0.28, cabD / 2 + 0.035));
        cabGrp.add(box(doorW * 0.6, 0.04, 0.02, matChrome, dx, cabH - 0.36, cabD / 2 + 0.035));
        cabGrp.add(box(0.04, 0.22, 0.05, matChrome, dx + doorW * 0.32, cabH * 0.52, cabD / 2 + 0.04));
      }
      cabGrp.scale.setScalar(sc);
      g.add(cabGrp);
      break;
    }

    case 'workbench': {
      // Industrial workshop bench with vise & pegboard back
      const topMat = makeSeatingSurfaceMat(opts?.seatingMaterial ?? 'wood', opts?.seatingColor);
      g.add(box(1.68, 0.1, 1.24, topMat, 0, 0.92, 0));
      g.add(box(1.68, 0.88, 0.08, matDarkMetal, 0, 1.4, -0.58));
      for (const lx of [-0.72, 0.72]) {
        for (const lz of [-0.5, 0.5]) {
          g.add(box(0.1, 0.88, 0.1, matDarkMetal, lx, 0.44, lz));
        }
      }
      g.add(box(1.5, 0.06, 1.05, matDarkMetal, 0, 0.28, 0)); // lower shelf
      g.add(box(0.24, 0.18, 0.28, matMetal, 0.55, 1.04, 0.42)); // bench vise
      break;
    }

    case 'serving_table': {
      const bodyMat = makeSeatingSurfaceMat(
        opts?.seatingMaterial ?? 'metal',
        opts?.seatingColor || (opts?.seatingMaterial === 'metal' || !opts?.seatingMaterial ? '#b8c4d0' : undefined)
      );
      g.add(box(1.75, 0.85, 0.86, bodyMat, 0, 0.425, 0));
      g.add(box(1.78, 0.05, 0.9, matChrome, 0, 0.87, 0));
      // 3 food trays
      const trayColors = [0xeab308, 0x22c55e, 0xef4444];
      trayColors.forEach((col, i) => {
        const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 });
        g.add(box(0.45, 0.06, 0.55, m, -0.52 + i * 0.52, 0.91, 0));
      });
      // Sneeze guard
      g.add(cyl(0.025, 0.025, 0.45, matChrome, -0.8, 1.1, -0.32, 8));
      g.add(cyl(0.025, 0.025, 0.45, matChrome, 0.8, 1.1, -0.32, 8));
      g.add(box(1.7, 0.04, 0.45, matGlass, 0, 1.32, -0.12));
      break;
    }

    case 'stove': {
      g.add(box(1.5, 0.98, 1.4, matMetal, 0, 0.49, 0));
      g.add(box(1.5, 0.48, 0.14, matMetal, 0, 1.22, -0.63)); // backguard
      // Oven door & handle
      g.add(box(1.18, 0.54, 0.07, matDarkMetal, 0, 0.42, 0.72));
      g.add(cyl(0.03, 0.03, 0.98, matChrome, 0, 0.64, 0.79, 8));
      const kitchenOn = opts?.isPowered !== false && opts?.isWatered !== false;
      const burnerMat = kitchenOn
        ? new THREE.MeshStandardMaterial({ color: 0x7c2d12, emissive: 0xea580c, emissiveIntensity: 0.45, roughness: 0.5 })
        : matBlack;
      // 4 burners
      for (const bx of [-0.38, 0.38]) {
        for (const bz of [-0.28, 0.28]) {
          g.add(cyl(0.2, 0.22, 0.05, burnerMat, bx, 1.0, bz, 14));
        }
      }
      break;
    }

    case 'fridge': {
      g.add(box(1.48, 2.24, 1.32, matMetal, 0, 1.12, 0));
      g.add(box(1.4, 0.24, 0.05, matDarkMetal, 0, 2.08, 0.67)); // top vent
      g.add(box(0.66, 1.78, 0.05, matChrome, -0.36, 1.02, 0.67));
      g.add(box(0.66, 1.78, 0.05, matChrome, 0.36, 1.02, 0.67));
      g.add(box(0.05, 0.58, 0.07, matDarkMetal, -0.07, 1.15, 0.72));
      g.add(box(0.05, 0.58, 0.07, matDarkMetal, 0.07, 1.15, 0.72));
      break;
    }

    case 'showerhead': {
      g.add(cyl(0.05, 0.05, 2.15, matChrome, 0, 1.075, -0.5, 10));
      const arm = cyl(0.04, 0.04, 0.48, matChrome, 0, 2.12, -0.28, 10);
      arm.rotation.x = Math.PI / 2.6;
      g.add(arm);
      const nozzle = cyl(0.05, 0.2, 0.12, matChrome, 0, 2.05, -0.04, 16);
      nozzle.rotation.x = 0.35;
      g.add(nozzle);
      // Valve
      g.add(cyl(0.08, 0.08, 0.06, matChrome, 0, 1.15, -0.45, 12));
      if (opts?.isWatered !== false) {
        const sprayMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.24,
          roughness: 0.1,
          depthWrite: false,
        });
        g.add(cyl(0.12, 0.42, 1.9, sprayMat, 0, 1.04, 0.06, 12));
      }
      break;
    }

    case 'drain': {
      const customCol = opts?.seatingColor ?? opts?.bedColor;
      const matKind = opts?.seatingMaterial ?? opts?.bedMaterial;
      const grateMat = customCol
        ? makeSeatingSurfaceMat(matKind ?? 'metal', customCol)
        : matKind === 'wood' || matKind === 'plastic'
        ? makeSeatingSurfaceMat(matKind)
        : matChrome;

      // Dark sunken sump well
      g.add(box(0.84, 0.014, 0.84, matBlack, 0, 0.012, 0));

      // Outer 0.90 x 0.90 steel rim frame
      g.add(box(0.90, 0.028, 0.06, grateMat, 0, 0.021, -0.42));
      g.add(box(0.90, 0.028, 0.06, grateMat, 0, 0.021, 0.42));
      g.add(box(0.06, 0.028, 0.78, grateMat, -0.42, 0.021, 0));
      g.add(box(0.06, 0.028, 0.78, grateMat, 0.42, 0.021, 0));

      // 6 parallel slotted grate bars & perpendicular center cross spine
      for (let i = 0; i < 6; i++) {
        const zPos = -0.32 + i * (0.64 / 5);
        g.add(box(0.78, 0.024, 0.052, grateMat, 0, 0.022, zPos));
      }
      g.add(box(0.045, 0.022, 0.78, grateMat, 0, 0.021, 0));

      // 4 corner anchor screws
      for (const sx of [-0.415, 0.415]) {
        for (const sz of [-0.415, 0.415]) {
          g.add(cyl(0.018, 0.018, 0.01, matDarkMetal, sx, 0.036, sz, 8));
        }
      }
      break;
    }

    case 'shower_stall': {
      const customCol = opts?.seatingColor ?? opts?.bedColor;
      const matKind = opts?.seatingMaterial ?? opts?.bedMaterial;
      const wallMat = customCol
        ? makeSeatingSurfaceMat(matKind ?? 'plastic', customCol)
        : matKind === 'metal' || matKind === 'wood'
        ? makeSeatingSurfaceMat(matKind)
        : new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            map: MT.polymer,
            bumpMap: MT.polymerBump,
            bumpScale: 0.02,
            roughness: 0.32,
            metalness: 0.08,
          });

      // Molded shower tray base + raised perimeter curb lip + recessed drain grate
      g.add(box(1.64, 0.12, 1.64, matWhite, 0, 0.06, 0));
      g.add(box(1.64, 0.04, 0.08, matWhite, 0, 0.14, 0.78));
      g.add(box(0.36, 0.02, 0.36, matDarkMetal, 0, 0.125, 0));

      // 3 full-height stall enclosure walls (back, left, right)
      g.add(box(1.64, 2.12, 0.06, wallMat, 0, 1.12, -0.79));
      g.add(box(0.06, 2.12, 1.58, wallMat, -0.79, 1.12, 0));
      g.add(box(0.06, 2.12, 1.58, wallMat, 0.79, 1.12, 0));

      // Chrome corner vertical rails & front top tension rod
      for (const cx of [-0.80, 0.80]) {
        for (const cz of [-0.80, 0.78]) {
          g.add(cyl(0.025, 0.025, 2.16, matChrome, cx, 1.12, cz, 8));
        }
      }
      const frontRod = cyl(0.02, 0.02, 1.60, matChrome, 0, 2.10, 0.76, 10);
      frontRod.rotation.z = Math.PI / 2;
      g.add(frontRod);

      // Partial frosted vinyl privacy curtain pulled to the left side + rings
      const partialCurtainMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        map: MT.fabricWeave,
        bumpMap: MT.fabricWeaveBump,
        bumpScale: 0.035,
        roughness: 0.55,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      });
      g.add(box(0.46, 1.84, 0.03, partialCurtainMat, -0.52, 1.14, 0.75));
      for (let rx = -0.72; rx <= -0.32; rx += 0.13) {
        const ring = cyl(0.026, 0.026, 0.015, matChrome, rx, 2.09, 0.76, 10);
        ring.rotation.z = Math.PI / 2;
        g.add(ring);
      }

      // Built-in chrome riser pipe, angled showerhead nozzle, mixing valve & water spray
      g.add(cyl(0.035, 0.035, 1.05, matChrome, 0, 1.56, -0.72, 10));
      const stallArm = cyl(0.03, 0.03, 0.34, matChrome, 0, 2.02, -0.58, 10);
      stallArm.rotation.x = Math.PI / 2.8;
      g.add(stallArm);
      const stallNozzle = cyl(0.045, 0.16, 0.1, matChrome, 0, 1.94, -0.44, 14);
      stallNozzle.rotation.x = 0.4;
      g.add(stallNozzle);
      g.add(cyl(0.07, 0.07, 0.05, matChrome, 0, 1.18, -0.71, 12));

      if (opts?.isWatered !== false) {
        const sprayMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.24,
          roughness: 0.1,
          depthWrite: false,
        });
        g.add(cyl(0.11, 0.38, 1.72, sprayMat, 0, 1.04, -0.18, 12));
      }
      break;
    }

    case 'shower_curtain': {
      const customCol = opts?.seatingColor ?? opts?.bedColor;
      const matKind = opts?.seatingMaterial ?? opts?.bedMaterial;
      const curtainMat = new THREE.MeshStandardMaterial({
        color: customCol && customCol.trim().length > 0 ? customCol : '#e2e8f0',
        map: matKind === 'metal' ? MT.brushedMetal : MT.fabricWeave,
        bumpMap: matKind === 'metal' ? MT.brushedMetalBump : MT.fabricWeaveBump,
        bumpScale: matKind === 'metal' ? 0.02 : 0.04,
        roughness: matKind === 'metal' ? 0.32 : 0.65,
        metalness: matKind === 'metal' ? 0.25 : 0.02,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      });

      // Horizontal chrome tension rod & wall-mount end flanges
      const rod = cyl(0.022, 0.022, 1.92, matChrome, 0, 2.16, 0, 12);
      rod.rotation.z = Math.PI / 2;
      g.add(rod);
      for (const sx of [-0.94, 0.94]) {
        const flange = cyl(0.05, 0.05, 0.03, matChrome, sx, 2.16, 0, 12);
        flange.rotation.z = Math.PI / 2;
        g.add(flange);
      }

      // 8 chrome curtain rings spaced along the rod
      for (let i = 0; i < 8; i++) {
        const rx = -0.80 + i * (1.60 / 7);
        const ring = cyl(0.032, 0.032, 0.014, matChrome, rx, 2.13, 0, 12);
        ring.rotation.z = Math.PI / 2;
        g.add(ring);
      }

      // 9 accordion-pleated vertical curtain folds softly draped below the rings
      for (let i = 0; i < 9; i++) {
        const px = -0.80 + i * 0.20;
        const zOff = i % 2 === 0 ? 0.035 : -0.035;
        const pleat = box(0.21, 1.88, 0.022, curtainMat, px, 1.16, zOff);
        pleat.rotation.y = i % 2 === 0 ? 0.18 : -0.18;
        g.add(pleat);
      }
      break;
    }

    case 'weight_bench': {
      g.add(box(0.64, 0.14, 1.54, matLeather, 0, 0.52, 0.06));
      g.add(box(0.16, 0.48, 0.16, matDarkMetal, 0, 0.24, 0.62));
      g.add(box(0.16, 0.48, 0.16, matDarkMetal, 0, 0.24, -0.5));
      // Uprights & barbell
      g.add(box(0.1, 1.15, 0.1, matDarkMetal, -0.5, 0.58, -0.52));
      g.add(box(0.1, 1.15, 0.1, matDarkMetal, 0.5, 0.58, -0.52));
      const bar = cyl(0.035, 0.035, 1.76, matChrome, 0, 1.14, -0.52, 10);
      bar.rotation.z = Math.PI / 2;
      g.add(bar);
      for (const side of [-1, 1]) {
        const plate1 = cyl(0.28, 0.28, 0.07, matBlack, side * 0.72, 1.14, -0.52, 16);
        plate1.rotation.z = Math.PI / 2;
        const plate2 = cyl(0.21, 0.21, 0.06, matDarkMetal, side * 0.8, 1.14, -0.52, 16);
        plate2.rotation.z = Math.PI / 2;
        g.add(plate1, plate2);
      }
      break;
    }

    case 'tv': {
      g.add(box(1.52, 0.68, 0.92, matWood, 0, 0.34, 0));
      g.add(box(0.28, 0.2, 0.18, matBlack, 0, 0.76, -0.05));
      g.add(box(1.5, 0.88, 0.1, matBlack, 0, 1.28, -0.04));
      g.add(box(1.38, 0.76, 0.03, opts?.isPowered === false ? matOff : matScreen, 0, 1.28, 0.01));
      break;
    }

    case 'bookshelf': {
      // Open-front bookcase carcass so shelves and colorful books are clearly visible
      const shelfMat = makeSeatingSurfaceMat(opts?.seatingMaterial ?? 'wood', opts?.seatingColor);
      const backCol = shelfMat.color.clone().multiplyScalar(0.76);
      const backPanelMat = new THREE.MeshStandardMaterial({
        color: backCol,
        map: shelfMat.map,
        bumpMap: shelfMat.bumpMap,
        bumpScale: shelfMat.bumpScale,
        roughness: shelfMat.roughness,
        metalness: shelfMat.metalness,
      });
      // Back panel, left & right side walls, top cornice, bottom plinth
      g.add(box(1.54, 2.04, 0.08, backPanelMat, 0, 1.02, -0.32));
      g.add(box(0.08, 2.04, 0.70, shelfMat, -0.73, 1.02, 0));
      g.add(box(0.08, 2.04, 0.70, shelfMat, 0.73, 1.02, 0));
      g.add(box(1.58, 0.08, 0.74, shelfMat, 0, 2.02, 0));
      g.add(box(1.54, 0.12, 0.70, shelfMat, 0, 0.06, 0));

      const bookColors = [0xef4444, 0x3b82f6, 0xeab308, 0x22c55e, 0xa855f7, 0xf97316, 0xec4899];
      for (const sy of [0.14, 0.58, 1.04, 1.50]) {
        g.add(box(1.40, 0.05, 0.62, shelfMat, 0, sy, 0));
        for (let b = 0; b < 7; b++) {
          const bh = 0.27 + ((b * 3 + Math.round(sy * 10)) % 3) * 0.055;
          const bMat = new THREE.MeshStandardMaterial({
            color: bookColors[(b + Math.round(sy * 7)) % bookColors.length],
            map: MT.fabricWeave,
            bumpMap: MT.fabricWeaveBump,
            bumpScale: 0.02,
            roughness: 0.72,
          });
          const book = box(0.14, bh, 0.44, bMat, -0.54 + b * 0.18, sy + 0.025 + bh / 2, 0.08);
          if (b === 6 && sy < 1.2) {
            book.rotation.z = 0.14;
            book.position.x -= 0.02;
          }
          g.add(book);
        }
      }
      break;
    }

    case 'cctv': {
      g.add(cyl(0.05, 0.06, 2.55, matDarkMetal, 0, 1.275, 0, 10));
      const body = box(0.22, 0.18, 0.42, matWhite, 0, 2.52, 0.18);
      g.add(body);
      const lens = cyl(0.06, 0.06, 0.08, matBlack, 0, 2.52, 0.41, 12);
      lens.rotation.x = Math.PI / 2;
      g.add(lens);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.03, 16, 14),
        opts?.isPowered === false
          ? matOff
          : new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9 })
      );
      led.position.set(0.07, 2.57, 0.39);
      g.add(led);
      break;
    }

    case 'metal_detector': {
      g.add(box(0.18, 2.32, 0.46, matDarkMetal, -0.78, 1.16, 0));
      g.add(box(0.18, 2.32, 0.46, matDarkMetal, 0.78, 1.16, 0));
      g.add(box(1.74, 0.24, 0.48, matDarkMetal, 0, 2.3, 0));
      g.add(box(1.4, 0.04, 0.56, matBlack, 0, 0.02, 0));
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.08, 0.5),
        opts?.isPowered === false
          ? matOff
          : new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.8 })
      );
      led.position.set(0, 2.3, 0);
      g.add(led);
      break;
    }

    case 'visitation_booth': {
      // Counter + glass divider + 2 phones + 2 stools
      const counterMat = makeSeatingSurfaceMat(opts?.seatingMaterial ?? 'wood', opts?.seatingColor);
      g.add(box(1.68, 0.92, 0.76, counterMat, 0, 0.46, 0));
      g.add(box(1.68, 1.05, 0.06, matGlass, 0, 1.44, 0));
      g.add(box(0.08, 1.1, 0.1, matDarkMetal, -0.8, 1.46, 0));
      g.add(box(0.08, 1.1, 0.1, matDarkMetal, 0.8, 1.46, 0));
      g.add(box(1.68, 0.08, 0.12, matDarkMetal, 0, 2.0, 0));
      // Visitor & inmate phones
      g.add(box(0.16, 0.26, 0.08, matBlack, -0.45, 1.25, 0.06));
      g.add(box(0.16, 0.26, 0.08, matBlack, 0.45, 1.25, -0.06));
      // 2 Stools
      for (const sz of [-0.68, 0.68]) {
        g.add(cyl(0.28, 0.28, 0.08, matMetal, 0, 0.55, sz, 14));
        g.add(cyl(0.05, 0.07, 0.52, matDarkMetal, 0, 0.26, sz, 10));
      }
      break;
    }

    case 'phone': {
      // Payphone booth/stand with stainless housing, keypad & handset
      g.add(cyl(0.06, 0.08, 1.7, matDarkMetal, 0, 0.85, -0.2, 10));
      g.add(box(0.62, 0.76, 0.46, matMetal, 0, 1.45, 0));
      g.add(box(0.42, 0.54, 0.08, matDarkMetal, 0, 1.45, 0.2));
      g.add(box(0.12, 0.34, 0.1, matBlack, -0.14, 1.48, 0.26)); // handset
      break;
    }

    case 'vending_machine': {
      // Illuminated snack & drink vending machine
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a8a,
        map: MT.paintedMetal,
        bumpMap: MT.paintedMetalBump,
        bumpScale: 0.028,
        roughness: 0.45,
      });
      g.add(box(1.26, 2.18, 0.96, bodyMat, 0, 1.09, 0));
      g.add(box(0.92, 1.28, 0.06, matGlass, -0.08, 1.36, 0.48));
      const snackCols = [0xef4444, 0xeab308, 0x22c55e, 0x38bdf8];
      for (let r = 0; r < 4; r++) {
        g.add(box(0.84, 0.04, 0.3, matMetal, -0.08, 0.85 + r * 0.32, 0.32));
        for (let c = 0; c < 3; c++) {
          const sMat = new THREE.MeshStandardMaterial({ color: snackCols[(r + c) % 4] });
          g.add(box(0.18, 0.2, 0.14, sMat, -0.34 + c * 0.26, 0.97 + r * 0.32, 0.34));
        }
      }
      g.add(box(0.86, 0.26, 0.08, matBlack, -0.08, 0.38, 0.48)); // dispenser flap
      g.add(box(0.18, 0.45, 0.06, matDarkMetal, 0.48, 1.28, 0.48)); // keypad
      break;
    }

    case 'intake_desk': {
      // Processing counter + monitor + mugshot camera
      const counterMat = makeSeatingSurfaceMat(opts?.seatingMaterial ?? 'wood', opts?.seatingColor);
      g.add(box(1.68, 0.94, 0.88, counterMat, 0, 0.47, 0));
      g.add(box(1.74, 0.08, 0.94, matChrome, 0, 0.96, 0));
      g.add(box(0.56, 0.4, 0.06, matBlack, -0.35, 1.26, -0.1));
      g.add(box(0.5, 0.34, 0.03, matScreen, -0.35, 1.26, -0.07));
      g.add(box(0.24, 0.18, 0.24, matDarkMetal, 0.45, 1.1, 0.1)); // scanner
      break;
    }

    case 'scanner_station': {
      // Mugshot height backdrop + biometric fingerprint pedestal
      g.add(box(1.4, 2.35, 0.14, matWhite, 0, 1.175, -0.58));
      for (let h = 0.6; h <= 2.1; h += 0.25) {
        g.add(box(1.2, 0.025, 0.02, matBlack, 0, h, -0.5));
      }
      g.add(cyl(0.12, 0.16, 1.05, matDarkMetal, 0.45, 0.525, 0.25, 12));
      g.add(box(0.32, 0.08, 0.32, matScreen, 0.45, 1.08, 0.25));
      break;
    }

    case 'uniform_rack': {
      // Rolling steel rack with hanging orange/amber jumpsuits
      g.add(box(1.5, 0.06, 0.58, matDarkMetal, 0, 0.1, 0));
      g.add(cyl(0.035, 0.035, 1.65, matChrome, -0.7, 0.92, 0, 10));
      g.add(cyl(0.035, 0.035, 1.65, matChrome, 0.7, 0.92, 0, 10));
      const topBar = cyl(0.035, 0.035, 1.46, matChrome, 0, 1.72, 0, 10);
      topBar.rotation.z = Math.PI / 2;
      g.add(topBar);
      const suitCols = [0xf59e0b, 0xea580c, 0xdc2626, 0xf59e0b];
      for (let i = 0; i < 4; i++) {
        const sMat = new THREE.MeshStandardMaterial({
          color: suitCols[i],
          map: MT.fabricWeave,
          bumpMap: MT.fabricWeaveBump,
          bumpScale: 0.03,
          roughness: 0.75,
        });
        g.add(box(0.16, 0.95, 0.44, sMat, -0.45 + i * 0.3, 1.18, 0));
      }
      break;
    }

    case 'guard_tower': {
      // Tall 2-story steel lattice guard tower + elevated watch booth + spotlight
      const legOffsets = [
        [-0.72, -0.72],
        [0.72, -0.72],
        [-0.72, 0.72],
        [0.72, 0.72],
      ];
      for (const [lx, lz] of legOffsets) {
        g.add(box(0.14, 4.2, 0.14, matDarkMetal, lx, 2.1, lz));
      }
      // Cross braces
      g.add(box(1.5, 0.08, 1.5, matDarkMetal, 0, 1.6, 0));
      g.add(box(1.5, 0.08, 1.5, matDarkMetal, 0, 3.0, 0));
      // Platform & armored booth (y = 4.2 .. 6.4)
      g.add(box(1.92, 0.18, 1.92, matMetal, 0, 4.2, 0));
      g.add(box(1.68, 0.85, 1.68, matDarkMetal, 0, 4.7, 0));
      g.add(box(1.62, 0.95, 1.62, matGlass, 0, 5.6, 0));
      g.add(box(1.96, 0.18, 1.96, matDarkMetal, 0, 6.15, 0));
      // Searchlight
      const lightHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.9 })
      );
      lightHead.position.set(0, 6.38, 0.65);
      g.add(lightHead);
      break;
    }

    case 'light': {
      const lit = opts?.isGhost || (opts?.isPowered !== false && opts?.isLit !== false);
      const lightColorHex = opts?.seatingColor || opts?.bedColor || '#fef08a';
      const intensity = Math.max(0.3, Math.min(3.0, opts?.lightIntensity ?? 1.2));
      const style: LightStyle = opts?.lightStyle ?? 'pendant';
      const bulbMat = lit
        ? new THREE.MeshStandardMaterial({
            color: lightColorHex,
            emissive: lightColorHex,
            emissiveIntensity: 1.45,
            roughness: 0.2,
          })
        : new THREE.MeshStandardMaterial({
            color: 0x475569,
            roughness: 0.55,
          });

      let lightY = 2.38;
      let lightRange = 12;
      let lightMult = 2.2;

      if (style === 'floodlight') {
        // Heavy security dual-head floodlight on a tall stanchion/bracket
        g.add(cyl(0.14, 0.18, 0.08, matDarkMetal, 0, 0.04, 0, 12));
        g.add(cyl(0.045, 0.055, 2.75, matDarkMetal, 0, 1.4, 0, 10));
        g.add(box(0.56, 0.06, 0.08, matDarkMetal, 0, 2.78, 0.04));
        for (const sx of [-0.18, 0.18]) {
          const head = box(0.24, 0.18, 0.16, matDarkMetal, sx, 2.74, 0.12);
          head.rotation.x = 0.38;
          const lens = box(0.2, 0.14, 0.03, bulbMat, sx, 2.71, 0.2);
          lens.rotation.x = 0.38;
          g.add(head, lens);
        }
        lightY = 2.58;
        lightRange = 18;
        lightMult = 3.0;
      } else if (style === 'standing_lamp') {
        // Floor standing lamp with weighted base, slender pole, and drum shade
        g.add(cyl(0.22, 0.24, 0.06, matDarkMetal, 0, 0.03, 0, 14));
        g.add(cyl(0.03, 0.035, 1.58, matChrome, 0, 0.82, 0, 10));
        const shadeMat = new THREE.MeshStandardMaterial({
          color: lit ? 0xf1f5f9 : 0x94a3b8,
          emissive: lightColorHex,
          emissiveIntensity: lit ? 0.35 : 0,
          roughness: 0.75,
        });
        g.add(cyl(0.22, 0.26, 0.36, shadeMat, 0, 1.66, 0, 14));
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 18, 14), bulbMat);
        bulb.position.set(0, 1.6, 0);
        g.add(bulb);
        lightY = 1.62;
        lightRange = 10;
        lightMult = 1.8;
      } else if (style === 'fluoro') {
        // Rectangular ceiling fluorescent troffer with dual glowing tubes
        g.add(box(1.42, 0.08, 0.44, matDarkMetal, 0, 2.92, 0));
        g.add(box(1.36, 0.04, 0.38, matWhite, 0, 2.88, 0));
        g.add(box(1.3, 0.05, 0.08, bulbMat, 0, 2.84, -0.09));
        g.add(box(1.3, 0.05, 0.08, bulbMat, 0, 2.84, 0.09));
        lightY = 2.68;
        lightRange = 14;
        lightMult = 2.5;
      } else {
        // Default: hanging ceiling pendant fixture
        g.add(cyl(0.18, 0.22, 0.08, matDarkMetal, 0, 2.86, 0, 12));
        g.add(cyl(0.03, 0.03, 0.22, matDarkMetal, 0, 2.74, 0, 8));
        g.add(cyl(0.28, 0.14, 0.14, matDarkMetal, 0, 2.62, 0, 14));
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), bulbMat);
        bulb.position.set(0, 2.54, 0);
        g.add(bulb);
      }

      if (lit && !opts?.isGhost) {
        const pt = new THREE.PointLight(lightColorHex, intensity * lightMult, lightRange, 1.6);
        pt.position.set(0, lightY, 0);
        g.add(pt);
      }
      break;
    }

    case 'washing_machine': {
      // Industrial steel washer with front-load drum window & dial panel
      const washerReady = opts?.isPowered !== false && opts?.isWatered !== false;
      g.add(box(1.15, 1.35, 1.05, matWhite, 0, 0.68, 0));
      g.add(box(1.18, 0.22, 0.12, matDarkMetal, 0, 1.24, 0.5));
      const drumRing = cyl(0.36, 0.36, 0.08, matChrome, 0, 0.62, 0.53, 16);
      drumRing.rotation.x = Math.PI / 2;
      const drumGlass = cyl(0.28, 0.28, 0.1, washerReady ? matWater : matDryBasin, 0, 0.62, 0.53, 16);
      drumGlass.rotation.x = Math.PI / 2;
      g.add(drumRing, drumGlass);
      const knob = cyl(0.05, 0.05, 0.06, matChrome, 0.36, 1.24, 0.57, 10);
      knob.rotation.x = Math.PI / 2;
      const statusLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.06, 0.04),
        new THREE.MeshStandardMaterial({
          color: washerReady ? 0x22c55e : 0xef4444,
          emissive: washerReady ? 0x22c55e : 0x991b1b,
          emissiveIntensity: washerReady ? 1.1 : 0.4,
        })
      );
      statusLed.position.set(-0.36, 1.24, 0.57);
      g.add(knob, statusLed);
      break;
    }

    case 'ironing_board': {
      // Folding X-frame legs, padded cloth board, and small iron
      const leg1 = box(0.06, 1.05, 0.06, matMetal, -0.22, 0.45, 0);
      leg1.rotation.z = 0.38;
      const leg2 = box(0.06, 1.05, 0.06, matMetal, 0.22, 0.45, 0);
      leg2.rotation.z = -0.38;
      const padMat = new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        map: MT.fabricWeave,
        bumpMap: MT.fabricWeaveBump,
        bumpScale: 0.035,
        roughness: 0.85,
      });
      g.add(leg1, leg2, box(1.38, 0.07, 0.52, padMat, 0, 0.88, 0));
      g.add(box(0.24, 0.1, 0.14, matChrome, 0.42, 0.96, 0));
      break;
    }

    case 'workshop_press': {
      // Heavy hydraulic press frame (orange/slate) with ram & die table
      const orangeMat = new THREE.MeshStandardMaterial({
        color: 0xea580c,
        map: MT.paintedMetal,
        bumpMap: MT.paintedMetalBump,
        bumpScale: 0.03,
        roughness: 0.4,
        metalness: 0.6,
      });
      g.add(box(1.4, 0.2, 1.15, matDarkMetal, 0, 0.1, 0));
      g.add(box(0.18, 1.85, 0.22, orangeMat, -0.58, 1.02, 0));
      g.add(box(0.18, 1.85, 0.22, orangeMat, 0.58, 1.02, 0));
      g.add(box(1.38, 0.26, 0.34, orangeMat, 0, 1.92, 0));
      g.add(box(0.92, 0.16, 0.78, matMetal, 0, 0.78, 0));
      g.add(cyl(0.1, 0.1, 0.55, matChrome, 0, 1.54, 0, 12));
      g.add(box(0.45, 0.14, 0.45, matDarkMetal, 0, 1.24, 0));
      break;
    }

    case 'ore_cart': {
      // Wooden ties, steel rails, mining cart & rocky ore chunks
      for (const tz of [-0.55, 0, 0.55]) {
        g.add(box(1.4, 0.06, 0.12, matWood, 0, 0.03, tz));
      }
      g.add(box(0.08, 0.08, 1.65, matMetal, -0.44, 0.08, 0));
      g.add(box(0.08, 0.08, 1.65, matMetal, 0.44, 0.08, 0));
      for (const [wx, wz] of [[-0.44, -0.45], [0.44, -0.45], [-0.44, 0.45], [0.44, 0.45]]) {
        const wheel = cyl(0.14, 0.14, 0.07, matDarkMetal, wx, 0.22, wz, 12);
        wheel.rotation.z = Math.PI / 2;
        g.add(wheel);
      }
      g.add(box(0.96, 0.58, 1.25, matDarkMetal, 0, 0.62, 0));
      const oreMat = new THREE.MeshStandardMaterial({
        color: 0x78716c,
        map: MT.concreteSlab,
        bumpMap: MT.concreteSlabBump,
        bumpScale: 0.06,
        roughness: 0.92,
      });
      const goldOreMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.5 });
      g.add(box(0.45, 0.26, 0.48, oreMat, -0.15, 0.96, -0.2));
      g.add(box(0.42, 0.3, 0.46, oreMat, 0.18, 0.98, 0.22));
      g.add(box(0.28, 0.22, 0.28, goldOreMat, 0.02, 1.05, -0.02));
      break;
    }

    case 'crop_plot': {
      // Tilled soil bed with timber border & 3 rows of leafy green crops
      const soilMat = new THREE.MeshStandardMaterial({
        color: 0x452719,
        map: MT.soil,
        bumpMap: MT.soilBump,
        bumpScale: 0.055,
        roughness: 0.95,
      });
      const leafMat = new THREE.MeshStandardMaterial({
        color: 0x4d7c0f,
        map: MT.foliage,
        bumpMap: MT.foliageBump,
        bumpScale: 0.04,
        roughness: 0.8,
      });
      const sproutMat = new THREE.MeshStandardMaterial({
        color: 0x84cc16,
        map: MT.foliage,
        bumpMap: MT.foliageBump,
        bumpScale: 0.035,
        roughness: 0.75,
      });
      g.add(box(1.75, 0.16, 1.75, matWood, 0, 0.08, 0));
      g.add(box(1.56, 0.18, 1.56, soilMat, 0, 0.1, 0));
      for (const rz of [-0.46, 0, 0.46]) {
        for (const cx of [-0.48, 0, 0.48]) {
          g.add(cyl(0.14, 0.08, 0.34, leafMat, cx, 0.34, rz, 7));
          g.add(cyl(0.09, 0.05, 0.18, sproutMat, cx, 0.52, rz, 7));
        }
      }
      break;
    }

    case 'planter_box': {
      // Wood/stone planter box with lush greenery and colorful flowers
      const boxMat = makeSeatingSurfaceMat(opts?.seatingMaterial ?? 'wood', opts?.seatingColor);
      const soilMat = new THREE.MeshStandardMaterial({
        color: 0x3f2314,
        map: MT.soil,
        bumpMap: MT.soilBump,
        bumpScale: 0.05,
        roughness: 0.95,
      });
      const foliageMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        map: MT.foliage,
        bumpMap: MT.foliageBump,
        bumpScale: 0.04,
        roughness: 0.78,
      });
      const flowerColors = [0xf43f5e, 0xfbbf24, 0xc084fc];
      g.add(box(1.5, 0.42, 0.85, boxMat, 0, 0.21, 0));
      g.add(box(1.36, 0.44, 0.72, soilMat, 0, 0.22, 0));
      for (let i = -2; i <= 2; i++) {
        const fx = i * 0.28;
        g.add(cyl(0.16, 0.12, 0.28, foliageMat, fx, 0.54, (i % 2) * 0.12, 8));
        const fMat = new THREE.MeshStandardMaterial({
          color: flowerColors[Math.abs(i) % flowerColors.length],
          roughness: 0.55,
        });
        g.add(cyl(0.09, 0.06, 0.1, fMat, fx, 0.72, (i % 2) * 0.12, 7));
      }
      break;
    }

    case 'reading_table': {
      // Long reading table with green banker's lamps (customizable Wood / Metal / Plastic & Color)
      const surfMat = makeSeatingSurfaceMat(opts?.seatingMaterial ?? 'wood', opts?.seatingColor);
      g.add(box(1.78, 0.1, 1.05, surfMat, 0, 0.82, 0));
      for (const [lx, lz] of [[-0.78, -0.42], [0.78, -0.42], [-0.78, 0.42], [0.78, 0.42]]) {
        g.add(box(0.09, 0.78, 0.09, matDarkMetal, lx, 0.39, lz));
      }
      const lampShadeMat = new THREE.MeshStandardMaterial({
        color: 0x16a34a,
        emissive: 0x15803d,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      });
      for (const lx of [-0.46, 0.46]) {
        g.add(cyl(0.09, 0.11, 0.04, matChrome, lx, 0.89, 0, 10));
        g.add(cyl(0.02, 0.02, 0.26, matChrome, lx, 1.02, 0, 8));
        g.add(box(0.24, 0.1, 0.14, lampShadeMat, lx, 1.15, 0));
      }
      break;
    }

    case 'chalkboard': {
      // Free-standing / classroom chalkboard on customizable frame
      const frameMat = makeSeatingSurfaceMat(opts?.seatingMaterial ?? 'wood', opts?.seatingColor);
      const boardMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.88 });
      g.add(box(0.12, 2.0, 0.14, frameMat, -0.78, 1.0, -0.55));
      g.add(box(0.12, 2.0, 0.14, frameMat, 0.78, 1.0, -0.55));
      g.add(box(1.66, 0.08, 0.45, frameMat, 0, 0.04, -0.55));
      g.add(box(1.7, 1.12, 0.08, frameMat, 0, 1.48, -0.54));
      g.add(box(1.56, 0.98, 0.1, boardMat, 0, 1.48, -0.53));
      g.add(box(1.5, 0.05, 0.16, frameMat, 0, 0.94, -0.45));
      g.add(box(0.14, 0.04, 0.05, matWhite, -0.35, 0.98, -0.43));
      break;
    }

    case 'power_generator': {
      // Industrial diesel-electric power station with exhaust stacks & glowing power beacon
      const yellowMat = new THREE.MeshStandardMaterial({
        color: 0xeab308,
        map: MT.paintedMetal,
        bumpMap: MT.paintedMetalBump,
        bumpScale: 0.03,
        roughness: 0.45,
        metalness: 0.45,
      });
      const activeLed = new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x22c55e,
        emissiveIntensity: 1.4,
      });
      g.add(box(1.72, 0.22, 1.65, matDarkMetal, 0, 0.11, 0));
      g.add(box(1.58, 1.35, 1.45, yellowMat, 0, 0.89, 0));
      g.add(box(1.22, 0.85, 1.48, matDarkMetal, 0, 0.88, 0));
      for (const px of [-0.45, 0.45]) {
        g.add(cyl(0.1, 0.12, 0.72, matMetal, px, 1.92, -0.42, 10));
      }
      g.add(cyl(0.1, 0.1, 0.12, activeLed, 0, 1.62, 0.52, 10));
      break;
    }

    case 'water_pump': {
      // Pressurized water pump tank with pressure gauge & manifold pipes
      const blueMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        map: MT.brushedMetal,
        bumpMap: MT.brushedMetalBump,
        bumpScale: 0.028,
        roughness: 0.35,
        metalness: 0.55,
      });
      const pumpLed = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.2,
      });
      g.add(box(1.62, 0.18, 1.56, matDarkMetal, 0, 0.09, 0));
      g.add(cyl(0.55, 0.58, 1.42, blueMat, -0.18, 0.89, 0, 16));
      g.add(cyl(0.24, 0.26, 0.85, matChrome, 0.48, 0.6, 0.15, 12));
      g.add(box(0.8, 0.14, 0.14, matChrome, 0.15, 1.05, 0.15));
      g.add(cyl(0.11, 0.11, 0.08, pumpLed, -0.18, 1.64, 0, 10));
      break;
    }

    case 'quarry_pit': {
      // Jagged natural rock outcrop with mineral veins & leaning pickaxe
      const rockDark = new THREE.MeshStandardMaterial({
        color: 0x57534e,
        map: MT.concreteSlab,
        bumpMap: MT.concreteSlabBump,
        bumpScale: 0.07,
        roughness: 0.92,
      });
      const rockMid = new THREE.MeshStandardMaterial({
        color: 0x78716c,
        map: MT.concreteSlab,
        bumpMap: MT.concreteSlabBump,
        bumpScale: 0.065,
        roughness: 0.88,
      });
      const veinMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5, metalness: 0.45 });
      g.add(box(1.65, 0.22, 1.55, rockDark, 0, 0.11, 0));
      g.add(box(1.18, 0.65, 1.08, rockMid, -0.18, 0.44, -0.15));
      g.add(box(0.82, 0.95, 0.78, rockDark, 0.26, 0.62, -0.22));
      g.add(box(0.6, 0.48, 0.62, rockMid, -0.42, 0.4, 0.34));
      g.add(box(0.24, 0.18, 0.14, veinMat, 0.22, 0.68, 0.18));
      g.add(box(0.2, 0.16, 0.14, veinMat, -0.22, 0.54, 0.4));
      // Leaning pickaxe
      const handle = cyl(0.035, 0.035, 0.95, matWood, 0.54, 0.52, 0.42, 8);
      handle.rotation.z = 0.42;
      handle.rotation.x = -0.25;
      const head = box(0.46, 0.07, 0.08, matMetal, 0.36, 0.88, 0.31);
      head.rotation.z = 0.42;
      g.add(handle, head);
      break;
    }

    case 'supply_box': {
      // Stacked wooden supply crates with dark steel corner trim
      const crateMat = new THREE.MeshStandardMaterial({
        color: 0xa1623b,
        map: MT.woodGrain,
        bumpMap: MT.woodGrainBump,
        bumpScale: 0.045,
        roughness: 0.78,
      });
      const crateLight = new THREE.MeshStandardMaterial({
        color: 0xb87a4e,
        map: MT.woodGrain,
        bumpMap: MT.woodGrainBump,
        bumpScale: 0.04,
        roughness: 0.75,
      });
      // Bottom larger crate
      g.add(box(1.05, 0.72, 1.02, crateMat, -0.18, 0.36, 0.06));
      g.add(box(1.1, 0.09, 1.06, matDarkMetal, -0.18, 0.68, 0.06));
      g.add(box(1.1, 0.09, 1.06, matDarkMetal, -0.18, 0.06, 0.06));
      // Side smaller crate
      g.add(box(0.58, 0.52, 0.58, crateLight, 0.48, 0.26, -0.24));
      // Top crate stacked on first
      const topCrate = box(0.62, 0.48, 0.62, crateLight, -0.14, 0.96, 0.04);
      topCrate.rotation.y = 0.25;
      g.add(topCrate);
      break;
    }

    case 'tree_plot': {
      // Bare soil border + wooden trunk + layered green foliage canopy
      const soilMat = new THREE.MeshStandardMaterial({
        color: 0x452719,
        map: MT.soil,
        bumpMap: MT.soilBump,
        bumpScale: 0.055,
        roughness: 0.95,
      });
      const barkMat = new THREE.MeshStandardMaterial({
        color: 0x6b4423,
        map: MT.woodGrain,
        bumpMap: MT.woodGrainBump,
        bumpScale: 0.06,
        roughness: 0.9,
      });
      const leafDark = new THREE.MeshStandardMaterial({
        color: 0x15803d,
        map: MT.foliage,
        bumpMap: MT.foliageBump,
        bumpScale: 0.045,
        roughness: 0.82,
      });
      const leafBright = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        map: MT.foliage,
        bumpMap: MT.foliageBump,
        bumpScale: 0.04,
        roughness: 0.78,
      });
      g.add(box(1.68, 0.14, 1.68, matWood, 0, 0.07, 0));
      g.add(box(1.48, 0.16, 1.48, soilMat, 0, 0.08, 0));
      g.add(cyl(0.14, 0.22, 1.35, barkMat, 0, 0.75, 0, 10));
      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), leafDark);
      c1.position.set(0, 1.68, 0);
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 1), leafBright);
      c2.position.set(0.24, 2.08, 0.16);
      c2.castShadow = true;
      const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 1), leafBright);
      c3.position.set(-0.26, 1.94, -0.18);
      c3.castShadow = true;
      g.add(c1, c2, c3);
      break;
    }

    case 'dryer': {
      // Industrial tumble dryer: slate-silver cabinet, warm illuminated drum hatch & vent duct
      const dryerReady = opts?.isGhost || opts?.isPowered !== false;
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        map: MT.brushedMetal,
        bumpMap: MT.brushedMetalBump,
        bumpScale: 0.025,
        roughness: 0.35,
        metalness: 0.35,
      });
      g.add(box(1.15, 1.38, 1.05, bodyMat, 0, 0.69, 0));
      g.add(box(1.18, 0.22, 0.12, matDarkMetal, 0, 1.26, 0.5));
      const bezel = cyl(0.39, 0.39, 0.08, matChrome, 0, 0.64, 0.53, 18);
      bezel.rotation.x = Math.PI / 2;
      const heatMat = dryerReady
        ? new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xea580c, emissiveIntensity: 0.85, roughness: 0.25 })
        : matDryBasin;
      const drumGlass = cyl(0.3, 0.3, 0.1, heatMat, 0, 0.64, 0.53, 18);
      drumGlass.rotation.x = Math.PI / 2;
      // Exhaust duct rising out the back top
      g.add(cyl(0.11, 0.11, 0.9, matMetal, -0.35, 1.78, -0.35, 10));
      const ledMat = new THREE.MeshStandardMaterial({
        color: dryerReady ? 0xf59e0b : 0xef4444,
        emissive: dryerReady ? 0xf59e0b : 0x991b1b,
        emissiveIntensity: dryerReady ? 1.1 : 0.4,
      });
      g.add(bezel, drumGlass, box(0.12, 0.06, 0.04, ledMat, -0.34, 1.26, 0.57));
      const dial = cyl(0.055, 0.055, 0.06, matChrome, 0.34, 1.26, 0.57, 10);
      dial.rotation.x = Math.PI / 2;
      g.add(dial);
      break;
    }

    case 'furnace': {
      // Industrial smelting furnace: refractory brick & iron casing, glowing ember firebox, tall chimney
      const on = opts?.isGhost || opts?.isPowered !== false;
      const brickShell = new THREE.MeshStandardMaterial({
        color: 0x7c2d12,
        map: MT.concreteSlab,
        bumpMap: MT.concreteSlabBump,
        bumpScale: 0.065,
        roughness: 0.85,
      });
      const glowMat = on
        ? new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf97316, emissiveIntensity: 1.5, roughness: 0.2 })
        : new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 });
      g.add(box(1.48, 0.18, 1.38, matDarkMetal, 0, 0.09, 0));
      g.add(box(1.32, 1.42, 1.22, brickShell, 0, 0.88, -0.04));
      g.add(box(1.38, 0.14, 1.28, matDarkMetal, 0, 1.62, -0.04));
      // Glowing hearth chamber & iron bars
      g.add(box(0.76, 0.62, 0.14, glowMat, 0, 0.62, 0.55));
      for (const gx of [-0.24, -0.08, 0.08, 0.24]) {
        g.add(box(0.04, 0.64, 0.05, matBlack, gx, 0.62, 0.63));
      }
      // Ash tray lip & tall exhaust flue
      g.add(box(0.92, 0.08, 0.26, matDarkMetal, 0, 0.24, 0.66));
      g.add(cyl(0.22, 0.26, 1.35, matDarkMetal, 0, 2.28, -0.18, 12));
      break;
    }

    case 'metal_workbench': {
      // Heavy steel fabrication table, corner vise, bench grinder & overhead work lamp
      const on = opts?.isGhost || opts?.isPowered !== false;
      const viseBlue = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.5 });
      for (const [lx, lz] of [[-0.68, -0.42], [0.68, -0.42], [-0.68, 0.42], [0.68, 0.42]]) {
        g.add(box(0.1, 0.88, 0.1, matDarkMetal, lx, 0.44, lz));
      }
      g.add(box(1.54, 0.08, 1.0, matMetal, 0, 0.9, 0));
      // Back pegboard rack & overhead lamp
      g.add(box(1.5, 0.72, 0.06, matDarkMetal, 0, 1.3, -0.46));
      g.add(box(0.92, 0.07, 0.14, matDarkMetal, 0, 1.72, -0.34));
      const lampMat = on
        ? new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 1.3 })
        : matOff;
      g.add(box(0.8, 0.03, 0.08, lampMat, 0, 1.68, -0.34));
      // Heavy vise & bench grinder on top
      g.add(box(0.22, 0.18, 0.26, viseBlue, -0.54, 1.03, 0.34));
      g.add(box(0.28, 0.24, 0.22, matDarkMetal, 0.45, 1.06, -0.18));
      const wheel = cyl(0.13, 0.13, 0.05, matChrome, 0.27, 1.08, -0.18, 14);
      wheel.rotation.z = Math.PI / 2;
      g.add(wheel);
      break;
    }

    case 'sewing_table': {
      // Tailor's workstation: customizable table, sewing head, spool, blue fabric roll
      const on = opts?.isGhost || opts?.isPowered !== false;
      const topMat = makeSeatingSurfaceMat(opts?.seatingMaterial ?? 'wood', opts?.seatingColor);
      const fabricMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.85 });
      const threadMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.6 });
      for (const lx of [-0.62, 0.62]) {
        g.add(box(0.08, 0.78, 0.72, matDarkMetal, lx, 0.39, 0));
      }
      g.add(box(1.42, 0.07, 0.86, topMat, 0, 0.82, 0));
      // Sewing machine L-arm
      g.add(box(0.56, 0.07, 0.26, matWhite, -0.08, 0.88, -0.02));
      g.add(box(0.13, 0.32, 0.18, matWhite, 0.12, 1.06, -0.02));
      g.add(box(0.42, 0.12, 0.14, matWhite, -0.06, 1.18, -0.02));
      g.add(cyl(0.015, 0.008, 0.14, matChrome, -0.22, 1.05, -0.02, 8));
      g.add(cyl(0.045, 0.045, 0.11, threadMat, 0.12, 1.28, -0.02, 10));
      // Rolled fabric bolt & power LED
      const cloth = cyl(0.1, 0.1, 0.42, fabricMat, 0.46, 0.94, 0.08, 12);
      cloth.rotation.x = Math.PI / 2;
      g.add(cloth);
      g.add(
        box(
          0.05,
          0.04,
          0.04,
          new THREE.MeshStandardMaterial({
            color: on ? 0x22c55e : 0x64748b,
            emissive: on ? 0x22c55e : 0x000000,
            emissiveIntensity: 0.9,
          }),
          0.12,
          1.06,
          0.08
        )
      );
      break;
    }

    case 'table_saw': {
      // Cabinet table saw: red/slate cabinet, steel deck, circular blade slot, blade guard & timber board
      const on = opts?.isGhost || opts?.isPowered !== false;
      const redBody = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        map: MT.paintedMetal,
        bumpMap: MT.paintedMetalBump,
        bumpScale: 0.03,
        roughness: 0.5,
        metalness: 0.35,
      });
      g.add(box(0.92, 0.78, 0.88, redBody, 0, 0.39, 0));
      g.add(box(1.38, 0.07, 1.08, matMetal, 0, 0.82, 0));
      // Circular saw blade peeking above table + rip fence
      const blade = cyl(0.22, 0.22, 0.025, matChrome, 0, 0.86, 0, 20);
      blade.rotation.z = Math.PI / 2;
      g.add(blade);
      g.add(box(0.06, 0.08, 1.08, matDarkMetal, 0.28, 0.89, 0));
      g.add(box(0.65, 0.05, 0.18, matWood, -0.32, 0.88, 0.18));
      g.add(
        box(
          0.1,
          0.1,
          0.04,
          new THREE.MeshStandardMaterial({
            color: on ? 0x22c55e : 0x475569,
            emissive: on ? 0x22c55e : 0x000000,
            emissiveIntensity: 0.9,
          }),
          -0.28,
          0.62,
          0.45
        )
      );
      break;
    }

    case 'door_controller': {
      // Guard remote door security console with dual illuminated security monitors & indicator buttons
      const powered = opts?.isGhost || opts?.isPowered !== false;
      const lockMode: DoorLockMode =
        opts?.doorLockMode ?? (opts?.controllerOn ? 'locked_open' : 'auto');
      const ledColor =
        lockMode === 'locked_shut'
          ? 0xef4444
          : lockMode === 'locked_open'
          ? 0x22c55e
          : 0xa855f7;
      g.add(box(1.48, 0.82, 0.86, matDarkMetal, 0, 0.41, 0));
      g.add(box(1.52, 0.08, 0.92, matMetal, 0, 0.86, 0));
      // Angled control panel + button lights
      const btnMat = powered
        ? new THREE.MeshStandardMaterial({
            color: ledColor,
            emissive: ledColor,
            emissiveIntensity: 1.2,
          })
        : matOff;
      g.add(box(1.15, 0.06, 0.36, matBlack, 0, 0.92, 0.16));
      for (let i = -2; i <= 2; i++) {
        g.add(box(0.11, 0.04, 0.11, btnMat, i * 0.2, 0.96, 0.18));
      }
      // Dual upright security displays
      const monMat = powered ? matScreen : matOff;
      for (const mx of [-0.36, 0.36]) {
        g.add(box(0.56, 0.42, 0.06, matBlack, mx, 1.22, -0.24));
        g.add(box(0.48, 0.34, 0.02, monMat, mx, 1.22, -0.2));
      }
      break;
    }

    case 'light_controller': {
      // Wall/floor electrical lighting switchboard panel with circuit breakers & master lever
      const powered = opts?.isGhost || opts?.isPowered !== false;
      const switchOn = opts?.controllerOn !== false;
      g.add(box(0.95, 1.58, 0.46, matDarkMetal, 0, 0.79, 0));
      g.add(box(0.84, 1.18, 0.05, matMetal, 0, 0.86, 0.24));
      const indColor = !powered ? 0x334155 : switchOn ? 0xfacc15 : 0xef4444;
      const indMat = new THREE.MeshStandardMaterial({
        color: indColor,
        emissive: powered ? indColor : 0x000000,
        emissiveIntensity: powered ? 1.2 : 0,
      });
      g.add(box(0.52, 0.12, 0.04, indMat, 0, 1.32, 0.28));
      // Circuit breaker rows
      for (let r = 0; r < 3; r++) {
        g.add(box(0.62, 0.1, 0.05, matBlack, 0, 0.56 + r * 0.22, 0.27));
      }
      // Master lever handle on right side
      const lever = box(0.08, 0.28, 0.08, indMat, 0.5, switchOn ? 1.08 : 0.86, 0.06);
      lever.rotation.x = switchOn ? -0.45 : 0.45;
      g.add(lever);
      break;
    }

    case 'medical_bed': {
      // Hospital bed: wheeled steel frame, raised side rails, blue clinical mattress, pillow & tilted backrest
      const powered = opts?.isGhost || opts?.isPowered !== false;
      const bedSheetMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        map: MT.mattressTicking,
        bumpMap: MT.mattressTickingBump,
        bumpScale: 0.035,
        roughness: 0.78,
      });
      const blanketMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        map: MT.fabricWeave,
        bumpMap: MT.fabricWeaveBump,
        bumpScale: 0.04,
        roughness: 0.8,
      });
      for (const [wx, wz] of [[-0.45, -0.74], [0.45, -0.74], [-0.45, 0.74], [0.45, 0.74]]) {
        const wheel = cyl(0.07, 0.07, 0.05, matBlack, wx, 0.07, wz, 10);
        wheel.rotation.z = Math.PI / 2;
        g.add(wheel);
        g.add(cyl(0.035, 0.035, 0.42, matChrome, wx, 0.3, wz, 8));
      }
      g.add(box(1.04, 0.1, 1.66, matWhite, 0, 0.52, 0));
      g.add(box(0.96, 0.18, 1.54, bedSheetMat, 0, 0.66, 0));
      g.add(box(0.97, 0.19, 0.9, blanketMat, 0, 0.665, 0.3));
      // Inclined backrest + pillow + headboard/footboard + side safety rails
      const backrest = box(0.94, 0.14, 0.55, bedSheetMat, 0, 0.76, -0.52);
      backrest.rotation.x = 0.28;
      g.add(backrest);
      const pillow = box(0.58, 0.12, 0.32, matWhite, 0, 0.88, -0.58);
      pillow.rotation.x = 0.28;
      g.add(pillow);
      g.add(box(1.06, 0.54, 0.08, matWhite, 0, 0.78, -0.82));
      g.add(box(1.06, 0.38, 0.08, matWhite, 0, 0.7, 0.82));
      for (const sx of [-0.51, 0.51]) {
        g.add(box(0.04, 0.05, 0.96, matChrome, sx, 0.88, -0.1));
        g.add(box(0.04, 0.24, 0.04, matChrome, sx, 0.74, -0.52));
        g.add(box(0.04, 0.24, 0.04, matChrome, sx, 0.74, 0.34));
      }
      g.add(
        box(
          0.16,
          0.06,
          0.04,
          new THREE.MeshStandardMaterial({
            color: powered ? 0x22c55e : 0x475569,
            emissive: powered ? 0x22c55e : 0x000000,
            emissiveIntensity: 0.9,
          }),
          0,
          0.52,
          0.86
        )
      );
      break;
    }

    case 'exam_table': {
      // Clinical cabinet base, teal examination pad with tilted headrest, paper roll & step stool
      const padMat = new THREE.MeshStandardMaterial({
        color: 0x0d9488,
        map: MT.leather,
        bumpMap: MT.leatherBump,
        bumpScale: 0.035,
        roughness: 0.55,
      });
      g.add(box(0.84, 0.66, 1.32, matWhite, 0, 0.33, 0.04));
      g.add(box(0.76, 0.24, 0.04, matChrome, 0, 0.48, 0.71));
      g.add(box(0.76, 0.24, 0.04, matChrome, 0, 0.18, 0.71));
      g.add(box(0.92, 0.12, 1.15, padMat, 0, 0.74, 0.16));
      const headPad = box(0.92, 0.12, 0.52, padMat, 0, 0.84, -0.56);
      headPad.rotation.x = 0.24;
      g.add(headPad);
      const paperRoll = cyl(0.07, 0.07, 0.78, matWhite, 0, 0.82, -0.82, 12);
      paperRoll.rotation.z = Math.PI / 2;
      g.add(paperRoll);
      // Small side step stool
      g.add(box(0.46, 0.06, 0.34, matDarkMetal, 0.68, 0.2, 0.25));
      g.add(box(0.42, 0.18, 0.04, matChrome, 0.68, 0.09, 0.1));
      g.add(box(0.42, 0.18, 0.04, matChrome, 0.68, 0.09, 0.4));
      break;
    }

    case 'medicine_cabinet': {
      // Locked pharmacy cabinet with glass upper shelf display & red cross emblem
      const redCrossMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
      const bottleAmber = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 });
      const bottleBlue = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });
      g.add(box(1.18, 0.72, 0.56, matWhite, 0, 0.36, 0));
      g.add(box(1.18, 1.06, 0.52, matWhite, 0, 1.25, -0.02));
      g.add(box(1.22, 0.08, 0.58, matMetal, 0, 0.74, 0));
      // Pill bottles visible inside glass recess
      for (const bx of [-0.34, -0.14, 0.06, 0.26]) {
        g.add(cyl(0.055, 0.055, 0.18, bx < 0 ? bottleAmber : bottleBlue, bx, 1.05, 0.1, 10));
        g.add(cyl(0.055, 0.055, 0.16, bx > 0 ? bottleAmber : matWhite, bx, 1.42, 0.1, 10));
      }
      g.add(box(1.02, 0.88, 0.03, matGlass, 0, 1.26, 0.25));
      // Red Cross emblem on lower door
      g.add(box(0.26, 0.08, 0.04, redCrossMat, 0, 0.4, 0.29));
      g.add(box(0.08, 0.26, 0.04, redCrossMat, 0, 0.4, 0.29));
      break;
    }

    case 'vitals_monitor': {
      // Wheeled telemetry stand with glowing green ECG waveform screen when powered
      const powered = opts?.isGhost || opts?.isPowered !== false;
      g.add(cyl(0.28, 0.32, 0.08, matDarkMetal, 0, 0.06, 0, 12));
      g.add(cyl(0.045, 0.055, 1.18, matChrome, 0, 0.66, 0, 10));
      g.add(box(0.62, 0.06, 0.46, matWhite, 0, 1.02, 0.06));
      g.add(box(0.64, 0.5, 0.28, matWhite, 0, 1.38, 0));
      const scrMat = powered
        ? new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x16a34a, emissiveIntensity: 0.7 })
        : matOff;
      g.add(box(0.54, 0.38, 0.03, scrMat, 0, 1.39, 0.15));
      if (powered) {
        const traceMat = new THREE.MeshStandardMaterial({
          color: 0x4ade80,
          emissive: 0x4ade80,
          emissiveIntensity: 1.4,
        });
        g.add(box(0.42, 0.025, 0.02, traceMat, 0, 1.42, 0.17));
        g.add(box(0.03, 0.16, 0.02, traceMat, 0.04, 1.45, 0.17));
      }
      break;
    }

    case 'iv_stand': {
      // 4-leg wheeled chrome IV pole with suspended translucent saline bag
      for (const [lx, lz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
        const leg = box(0.05, 0.04, 0.32, matChrome, lx * 0.65, 0.08, lz * 0.65);
        leg.rotation.y = Math.atan2(lx, lz);
        g.add(leg);
        g.add(cyl(0.035, 0.035, 0.04, matBlack, lx, 0.035, lz, 8));
      }
      g.add(cyl(0.028, 0.038, 1.95, matChrome, 0, 1.05, 0, 10));
      g.add(box(0.36, 0.03, 0.03, matChrome, 0, 2.02, 0));
      const bagMat = new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.72,
        roughness: 0.15,
      });
      g.add(box(0.16, 0.28, 0.07, bagMat, -0.14, 1.78, 0));
      g.add(box(0.14, 0.24, 0.06, bagMat, 0.14, 1.8, 0));
      break;
    }

    case 'privacy_screen': {
      // 3-panel folding medical partition screen with chrome frame & pale mint curtains
      const fabricMat = new THREE.MeshStandardMaterial({ color: 0xccfbf1, roughness: 0.85 });
      const addPanel = (px: number, pz: number, rotY: number) => {
        const pg = new THREE.Group();
        pg.position.set(px, 0, pz);
        pg.rotation.y = rotY;
        pg.add(box(0.04, 1.72, 0.04, matChrome, -0.27, 0.86, 0));
        pg.add(box(0.04, 1.72, 0.04, matChrome, 0.27, 0.86, 0));
        pg.add(box(0.58, 0.04, 0.04, matChrome, 0, 1.7, 0));
        pg.add(box(0.58, 0.04, 0.04, matChrome, 0, 0.16, 0));
        pg.add(box(0.5, 1.46, 0.025, fabricMat, 0, 0.93, 0));
        g.add(pg);
      };
      addPanel(-0.56, 0.12, 0.42);
      addPanel(0, 0, 0);
      addPanel(0.56, 0.12, -0.42);
      break;
    }

    case 'defibrillator': {
      // Red emergency crash cart + top defibrillator monitor & charging paddles
      const powered = opts?.isGhost || opts?.isPowered !== false;
      const redCart = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        map: MT.paintedMetal,
        bumpMap: MT.paintedMetalBump,
        bumpScale: 0.028,
        roughness: 0.45,
        metalness: 0.25,
      });
      for (const [wx, wz] of [[-0.36, -0.28], [0.36, -0.28], [-0.36, 0.28], [0.36, 0.28]]) {
        g.add(cyl(0.06, 0.06, 0.05, matBlack, wx, 0.06, wz, 10));
      }
      g.add(box(0.9, 0.88, 0.68, redCart, 0, 0.52, 0));
      for (let d = 0; d < 3; d++) {
        g.add(box(0.76, 0.18, 0.04, matWhite, 0, 0.28 + d * 0.24, 0.35));
      }
      // Defib unit on top
      g.add(box(0.56, 0.32, 0.38, matWhite, -0.08, 1.12, 0));
      const defibScr = powered
        ? new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
        : matOff;
      g.add(box(0.32, 0.2, 0.03, defibScr, -0.14, 1.14, 0.2));
      g.add(box(0.14, 0.09, 0.12, redCart, 0.32, 1.02, -0.08));
      g.add(box(0.14, 0.09, 0.12, redCart, 0.32, 1.02, 0.12));
      break;
    }

    default:
      break;
  }

  // Universal material & color finish pass for all remaining furniture & consoles
  const EXPLICIT_FINISH = new Set<FurnitureType>([
    'bed',
    'light',
    'table',
    'bench',
    'chair',
    'stool',
    'desk',
    'simple_desk',
    'shelf',
    'cabinet',
    'workbench',
    'serving_table',
    'bookshelf',
    'visitation_booth',
    'intake_desk',
    'planter_box',
    'reading_table',
    'chalkboard',
    'sewing_table',
  ]);
  const hasCustomColor = Boolean(opts?.seatingColor && opts.seatingColor.trim().length > 0);
  if (!EXPLICIT_FINISH.has(type) && (hasCustomColor || opts?.seatingMaterial)) {
    const finMat = opts?.seatingMaterial;
    const rough = finMat === 'metal' ? 0.28 : finMat === 'plastic' ? 0.36 : 0.74;
    const metal = finMat === 'metal' ? 0.78 : finMat === 'plastic' ? 0.06 : 0.04;
    g.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (!m || !m.isMeshStandardMaterial) return;
      if (
        m.transparent ||
        m.emissiveIntensity > 0.05 ||
        m === matScreen ||
        m === matWater ||
        m === matBlack ||
        m === matOff ||
        m === matDryBasin ||
        m === matChrome ||
        m === matDarkMetal
      ) {
        return;
      }
      const cloned = m.clone();
      if (finMat) {
        cloned.roughness = rough;
        cloned.metalness = metal;
      }
      if (hasCustomColor && opts?.seatingColor) {
        cloned.color.set(opts.seatingColor);
      }
      mesh.material = cloned;
    });
  }

  return g;
}

export interface CharacterRig {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  isHandcuffed?: boolean;
  plumbob: THREE.Mesh;
  torsoMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
}

export function createCharacterRig(opts: {
  torsoColor: number;
  pantsColor: number;
  skinColor: string;
  hairColor: string;
  gender?: HumanGender;
  seed?: number;
  isGuard?: boolean;
  isCook?: boolean;
  isDoctor?: boolean;
  isJanitor?: boolean;
}): CharacterRig {
  const group = new THREE.Group();
  const gender: HumanGender = opts.gender ?? 'male';
  const isFemale = gender === 'female';
  const seed = opts.seed ?? hashString(`${opts.skinColor}|${opts.hairColor}|${opts.torsoColor}`);

  const skinMat = createSkinMaterial(opts.skinColor, false);
  const hairMat = createHairMaterial(opts.hairColor);
  const torsoMat = createClothMaterial(opts.torsoColor, 0.72);
  const pantsMat = createClothMaterial(opts.pantsColor, 0.78);
  const beltMat = createLeatherMaterial(0x16191f, 0.36);
  const shoeMat = createLeatherMaterial(
    opts.isDoctor ? 0xf1f5f9 : opts.isJanitor ? 0x3b2a1e : 0x11151c,
    opts.isGuard ? 0.28 : 0.48
  );
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a437,
    roughness: 0.24,
    metalness: 0.88,
  });

  // Clean Sculpted Lathe Torso
  const torso = buildTorsoMesh(torsoMat, gender, false);
  group.add(torso);

  // Clean Sculpted Head, Canvas Face & Smooth Hair
  const hasCap = Boolean(opts.isGuard || opts.isCook || opts.isJanitor);
  const head = buildSculptedHead({
    skinMat,
    hairMat,
    skinColor: opts.skinColor,
    hairColor: opts.hairColor,
    showFace: true,
    maxHairLength: isFemale ? 0.78 : 0.42,
    gender,
    eyeColorHex: pickEyeColor(seed),
    hatClearance: hasCap,
    hideHairTop: Boolean(opts.isCook),
  });
  group.add(head);

  // Articulated Arms (long sleeve for Guard/Doctor/Cook, short/rolled for Janitor)
  const sleeveFrac = opts.isJanitor ? 0.56 : 0.94;
  const leftArm = buildArticulatedArm({
    side: -1,
    gender,
    showBody: true,
    skinMat,
    topMat: torsoMat,
    sleeveFrac,
  });
  const rightArm = buildArticulatedArm({
    side: 1,
    gender,
    showBody: true,
    skinMat,
    topMat: torsoMat,
    sleeveFrac,
  });
  group.add(leftArm, rightArm);

  // Articulated Legs & Footwear
  const footwearType = opts.isGuard || opts.isJanitor ? 'boots' : 'shoes';
  const leftLeg = buildArticulatedLeg({
    side: -1,
    gender,
    showBody: true,
    skinMat,
    pantsMat,
    pantsLength: 1.0,
    footwear: footwearType,
    footwearMat: shoeMat,
    soleMat,
  });
  const rightLeg = buildArticulatedLeg({
    side: 1,
    gender,
    showBody: true,
    skinMat,
    pantsMat,
    pantsLength: 1.0,
    footwear: footwearType,
    footwearMat: shoeMat,
    soleMat,
  });
  group.add(leftLeg, rightLeg);

  const chestZ = isFemale ? 0.118 : 0.122;
  const beltR = isFemale ? 0.136 : 0.158;
  const beltScaleZ = isFemale ? 0.67 : 0.63;

  // Tailored Role Uniform Details
  if (opts.isGuard) {
    // Flush uniform collar + dark tie
    const collarMat = createClothMaterial(0x162447, 0.68);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.042, 22), collarMat);
    collar.position.set(0, 1.24, 0);
    group.add(collar);

    const tieMat = createClothMaterial(0x0f172a, 0.55);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.014), tieMat);
    tie.position.set(0, 1.09, chestZ);
    tie.rotation.x = -0.05;
    group.add(tie);

    // Gold Shield Badge on left chest
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.017, 0.01, 6), goldMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0.082, 1.08, chestZ + 0.002);
    group.add(badge);

    // Duty belt + silver buckle + radio/holster pouches
    const belt = new THREE.Mesh(new THREE.TorusGeometry(beltR, 0.018, 10, 28), beltMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.04, beltScaleZ, 1);
    belt.position.set(0, 0.86, 0);
    group.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.036, 0.016), matChrome);
    buckle.position.set(0, 0.86, isFemale ? 0.105 : 0.112);
    group.add(buckle);

    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.078, 0.038), matBlack);
    radio.position.set(-(beltR + 0.01), 0.86, 0.02);
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.058, 0.04), beltMat);
    pouch.position.set(beltR + 0.01, 0.855, 0.012);
    group.add(radio, pouch);

    // Peaked Officer Cap seated cleanly on head
    const capNavy = createClothMaterial(0x0f1b33, 0.6);
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.2, metalness: 0.22 });
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.125, 0.052, 28), capNavy);
    crownBase.scale.set(0.92, 1, 1.02);
    crownBase.position.set(0, 1.59, -0.006);
    crownBase.castShadow = true;
    const crownTop = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.134, 0.048, 28), capNavy);
    crownTop.scale.set(0.94, 1, 1.04);
    crownTop.position.set(0, 1.632, -0.012);
    crownTop.rotation.x = -0.07;
    crownTop.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.009, 8, 28), visorMat);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.92, 1.02, 1);
    band.position.set(0, 1.57, -0.006);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.126, 0.012, 24, 1, false, -Math.PI * 0.42, Math.PI * 0.84), visorMat);
    visor.scale.set(0.92, 1, 0.82);
    visor.position.set(0, 1.558, 0.068);
    visor.rotation.x = 0.2;
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.013, 0.01, 6), goldMat);
    emblem.rotation.x = Math.PI / 2 - 0.1;
    emblem.position.set(0, 1.61, 0.122);
    group.add(crownBase, crownTop, band, visor, emblem);
  } else if (opts.isCook) {
    // Double-breasted chef jacket buttons + neckerchief
    const btnMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
    for (const row of [0.96, 1.03, 1.1]) {
      for (const col of [-0.036, 0.036]) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), btnMat);
        btn.position.set(col, row, chestZ);
        group.add(btn);
      }
    }
    const scarfMat = createClothMaterial(0x1e293b, 0.72);
    const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.04, 22), scarfMat);
    scarf.position.set(0, 1.24, 0);
    group.add(scarf);

    // Tied waist apron wrapping cleanly around waist & legs
    const apronMat = createClothMaterial(0xeef2f6, 0.8);
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(beltR + 0.005, beltR + 0.03, 0.44, 24, 1, true, -Math.PI * 0.46, Math.PI * 0.92),
      apronMat
    );
    apron.scale.set(1.04, 1, beltScaleZ + 0.03);
    apron.position.set(0, 0.65, 0.01);
    apron.castShadow = true;
    const apronTie = new THREE.Mesh(new THREE.TorusGeometry(beltR + 0.003, 0.012, 8, 26), apronMat);
    apronTie.rotation.x = Math.PI / 2;
    apronTie.scale.set(1.04, beltScaleZ, 1);
    apronTie.position.set(0, 0.86, 0);
    group.add(apron, apronTie);

    // Pleated White Chef Toque Hat
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.128, 0.082, 28), matWhite);
    hatBand.scale.set(0.92, 1, 1.02);
    hatBand.position.set(0, 1.595, -0.006);
    hatBand.castShadow = true;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.148, 24, 18), matWhite);
    puff.scale.set(0.96, 0.68, 1.02);
    puff.position.set(0, 1.685, -0.006);
    puff.castShadow = true;
    group.add(hatBand, puff);
  } else if (opts.isDoctor) {
    // Teal scrub V-neck visible under white lab coat
    const scrubMat = createClothMaterial(0x0f766e, 0.76);
    const scrubV = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.034, 0.2, 14), scrubMat);
    scrubV.scale.set(1.0, 1, 0.35);
    scrubV.position.set(0, 1.13, chestZ - 0.012);
    group.add(scrubV);

    // White lab coat lower skirt
    const coatSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(beltR + 0.018, beltR + 0.042, 0.32, 24, 1, true, Math.PI * 0.1, Math.PI * 1.8),
      torsoMat
    );
    coatSkirt.scale.set(1.04, 1, beltScaleZ + 0.02);
    coatSkirt.rotation.y = Math.PI;
    coatSkirt.position.set(0, 0.61, -0.004);
    coatSkirt.castShadow = true;
    group.add(coatSkirt);

    // Red medical cross pocket badge
    const crossMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.058, 0.01), createClothMaterial(0xe2e8f0, 0.78));
    pocket.position.set(0.082, 1.045, chestZ - 0.004);
    const cH = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.012, 0.012), crossMat);
    const cV = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.038, 0.012), crossMat);
    cH.position.set(0.082, 1.046, chestZ + 0.002);
    cV.position.set(0.082, 1.046, chestZ + 0.002);
    group.add(pocket, cH, cV);

    // Draped Stethoscope
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
    const stethRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.009, 10, 24, Math.PI * 1.45), tubeMat);
    stethRing.rotation.x = Math.PI * 0.42;
    stethRing.rotation.z = Math.PI * 0.78;
    stethRing.position.set(0, 1.22, 0.018);
    const chestpiece = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 16), matChrome);
    chestpiece.rotation.x = Math.PI / 2;
    chestpiece.position.set(-0.064, 1.02, chestZ + 0.006);
    const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.16, 10), tubeMat);
    lead.position.set(-0.064, 1.1, chestZ);
    group.add(stethRing, chestpiece, lead);
  } else {
    // Janitor / Utility Coveralls & Tool Belt + Visored Utility Cap
    const collarMat = torsoMat.clone();
    collarMat.color.multiplyScalar(0.84);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.038, 22), collarMat);
    collar.position.set(0, 1.24, 0);
    group.add(collar);

    const pkt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.056, 0.01), collarMat);
    pkt.position.set(0.082, 1.055, chestZ - 0.005);
    group.add(pkt);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(beltR, 0.017, 8, 26), beltMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.04, beltScaleZ, 1);
    belt.position.set(0, 0.86, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.034, 0.014), matChrome);
    buckle.position.set(0, 0.86, isFemale ? 0.105 : 0.112);
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.068, 0.04), beltMat);
    pouch.position.set(beltR + 0.01, 0.845, 0.01);
    group.add(belt, buckle, pouch);

    if (opts.isJanitor) {
      const capMat = createClothMaterial(0x1f2937, 0.72);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.136, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        capMat
      );
      dome.scale.set(0.92, 0.94, 1.01);
      dome.position.set(0, 1.54, -0.006);
      dome.castShadow = true;
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.118, 0.122, 0.012, 20, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
        capMat
      );
      brim.scale.set(0.9, 1, 0.84);
      brim.position.set(0, 1.548, 0.07);
      brim.rotation.x = 0.16;
      group.add(dome, brim);
    }
  }

  const plumbobGeo = new THREE.OctahedronGeometry(0.14, 0);
  plumbobGeo.scale(0.8, 1.5, 0.8);
  const plumbobMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const plumbob = new THREE.Mesh(plumbobGeo, plumbobMat);
  plumbob.position.set(0, 2.08, 0);
  plumbob.visible = false;
  group.add(plumbob);

  return { group, leftLeg, rightLeg, leftArm, rightArm, isHandcuffed: false, plumbob, torsoMat, pantsMat };
}
