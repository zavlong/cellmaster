import * as THREE from 'three';
import { getModelTextures } from './modelTextures';

export type HumanGender = 'male' | 'female';

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

const EYE_COLORS = ['#4a3222', '#3a2a1e', '#5a432a', '#4f6d4f', '#426484', '#5c5346'];

export function pickEyeColor(seed = 0): string {
  return EYE_COLORS[Math.abs(seed) % EYE_COLORS.length];
}

export function createSkinMaterial(
  color: string | number,
  isMannequin = false
): THREE.MeshStandardMaterial {
  if (isMannequin) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: 0.36,
      metalness: 0.04,
    });
  }
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.64,
    metalness: 0.0,
  });
}

export function createHairMaterial(color: string | number): THREE.MeshStandardMaterial {
  const tex = getModelTextures();
  return new THREE.MeshStandardMaterial({
    color,
    bumpMap: tex.hairBump,
    bumpScale: 0.008,
    roughness: 0.62,
    metalness: 0.05,
  });
}

export function createClothMaterial(
  color: string | number,
  roughness = 0.78
): THREE.MeshStandardMaterial {
  const tex = getModelTextures();
  return new THREE.MeshStandardMaterial({
    color,
    bumpMap: tex.fabricWeaveBump,
    bumpScale: 0.006,
    roughness,
    metalness: 0.0,
  });
}

export function createLeatherMaterial(
  color: string | number,
  roughness = 0.44
): THREE.MeshStandardMaterial {
  const tex = getModelTextures();
  return new THREE.MeshStandardMaterial({
    color,
    bumpMap: tex.leatherBump,
    bumpScale: 0.01,
    roughness,
    metalness: 0.06,
  });
}

// ── Cached Shared Clean Stylized Geometries ──────────────────────────────────
const geoCache = new Map<string, THREE.BufferGeometry>();

function cachedGeo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  const existing = geoCache.get(key);
  if (existing) return existing as T;
  const g = make();
  geoCache.set(key, g);
  return g;
}

/**
 * Single continuous smooth oval head geometry with gentle chin taper.
 * Uses phiStart = -Math.PI/2 so UV u = 0.5 faces dead-center along +Z.
 */
function getStylizedHeadGeo(gender: HumanGender): THREE.BufferGeometry {
  return cachedGeo(`head_v2_${gender}`, () => {
    const isFemale = gender === 'female';
    const r = 0.14;
    const g = new THREE.SphereGeometry(r, 40, 32, -Math.PI / 2, Math.PI * 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const ny = y / r; // -1..1

      // Base balanced head proportions
      x *= isFemale ? 0.85 : 0.88;
      y *= 1.04;
      z *= 0.94;

      if (ny < 0) {
        const t = Math.min(1, -ny);
        // Smooth gentle jaw/chin taper with zero crease
        const taper = 1 - (isFemale ? 0.24 : 0.16) * Math.pow(t, 1.55);
        x *= taper;
        // Softly tuck back-bottom skull so it blends into neck
        if (z < 0) {
          z *= 1 - 0.18 * t * t;
        } else {
          // Very subtle forward chin curve
          z *= 1 - 0.08 * t * t;
        }
      }

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  });
}

// ── Cached 512×512 Clean Stylized Face Texture ───────────────────────────────
const faceTexCache = new Map<string, THREE.CanvasTexture>();

function createFaceTexture(
  skinColor: string,
  hairColor: string,
  eyeColorHex: string,
  gender: HumanGender
): THREE.CanvasTexture {
  const key = `${skinColor}|${hairColor}|${eyeColorHex}|${gender}`;
  const existing = faceTexCache.get(key);
  if (existing) return existing;

  const isFemale = gender === 'female';
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, S, S);

  // Equirectangular sphere center u = 0.5 (+Z front) is x = 256, y = 256
  const cx = 256;

  // Whisper-soft natural blush on cheeks (no sharp sticker ovals)
  if (isFemale) {
    for (const side of [-1, 1]) {
      const bx = cx + side * 48;
      const by = 278;
      const gr = ctx.createRadialGradient(bx, by, 2, bx, by, 28);
      gr.addColorStop(0, 'rgba(218, 120, 118, 0.16)');
      gr.addColorStop(1, 'rgba(218, 120, 118, 0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(bx, by, 28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Calm, friendly stylized eyes (proportionate, relaxed)
  const eyeY = 258;
  const eyeOffset = 28;
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeOffset;
    const ew = isFemale ? 14 : 13;
    const eh = isFemale ? 9.5 : 8.2;

    // Soft sclera almond
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, ew, eh, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f8f9fa';
    ctx.fill();
    ctx.clip();

    // Natural iris + soft dark rim
    const ir = isFemale ? 7.2 : 6.6;
    ctx.beginPath();
    ctx.arc(ex, eyeY + 0.5, ir, 0, Math.PI * 2);
    ctx.fillStyle = eyeColorHex;
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(18, 22, 28, 0.45)';
    ctx.stroke();

    // Pupil
    ctx.beginPath();
    ctx.arc(ex, eyeY + 0.5, ir * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = '#11151d';
    ctx.fill();

    // Clean tiny catchlight
    ctx.beginPath();
    ctx.arc(ex + 2.6, eyeY - 1.8, 1.9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();

    ctx.restore();

    // Crisp upper eyelash / lid curve
    ctx.beginPath();
    ctx.moveTo(ex - ew - 1, eyeY + 0.5);
    ctx.quadraticCurveTo(ex, eyeY - eh - 1.2, ex + ew + 1, eyeY + 0.5);
    ctx.strokeStyle = isFemale ? '#1b1b22' : '#2a221d';
    ctx.lineWidth = isFemale ? 2.6 : 1.9;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Soft subtle lower lid tint
    ctx.beginPath();
    ctx.moveTo(ex - ew * 0.75, eyeY + eh * 0.85);
    ctx.quadraticCurveTo(ex, eyeY + eh * 1.12, ex + ew * 0.75, eyeY + eh * 0.85);
    ctx.strokeStyle = 'rgba(95, 65, 55, 0.22)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Natural relaxed gently arched eyebrows (NOT sad/worried!)
    ctx.beginPath();
    const by = eyeY - (isFemale ? 18 : 16.5);
    ctx.moveTo(ex - side * 14, by + 2.2);
    ctx.quadraticCurveTo(ex + side * 2, by - 2.6, ex + side * 15, by + 1.2);
    ctx.strokeStyle = hairColor;
    ctx.lineWidth = isFemale ? 2.8 : 4.2;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Subtle nose bridge shading (blends softly with tiny 3D nose nub)
  const noseShade = ctx.createRadialGradient(cx, 286, 1, cx, 286, 14);
  noseShade.addColorStop(0, 'rgba(92, 58, 44, 0.14)');
  noseShade.addColorStop(1, 'rgba(92, 58, 44, 0)');
  ctx.fillStyle = noseShade;
  ctx.beginPath();
  ctx.ellipse(cx, 288, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft relaxed neutral mouth / lips
  const lipColor = new THREE.Color(skinColor).lerp(
    new THREE.Color(isFemale ? '#a85258' : '#8f554e'),
    isFemale ? 0.56 : 0.36
  );
  const mouthY = 310;
  ctx.beginPath();
  ctx.moveTo(cx - 18, mouthY);
  ctx.quadraticCurveTo(cx, mouthY + (isFemale ? 4.5 : 3.0), cx + 18, mouthY);
  ctx.strokeStyle = `#${lipColor.getHexString()}`;
  ctx.lineWidth = isFemale ? 4.2 : 3.0;
  ctx.lineCap = 'round';
  ctx.stroke();

  if (isFemale) {
    // Soft subtle upper lip hint
    ctx.beginPath();
    ctx.moveTo(cx - 13, mouthY - 2.2);
    ctx.quadraticCurveTo(cx - 4, mouthY - 5.2, cx, mouthY - 3.6);
    ctx.quadraticCurveTo(cx + 4, mouthY - 5.2, cx + 13, mouthY - 2.2);
    ctx.strokeStyle = `rgba(${Math.round(lipColor.r * 255)}, ${Math.round(lipColor.g * 255)}, ${Math.round(lipColor.b * 255)}, 0.55)`;
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }

  // Subtle mouth parting line
  ctx.beginPath();
  ctx.moveTo(cx - 15, mouthY + 0.5);
  ctx.quadraticCurveTo(cx, mouthY + (isFemale ? 3.2 : 2.2), cx + 15, mouthY + 0.5);
  ctx.strokeStyle = 'rgba(72, 34, 34, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  faceTexCache.set(key, tex);
  return tex;
}

/**
 * Smooth continuous torso LatheGeometry from y = 0.63 (clean hip hem) up to
 * gently sloped shoulders tapering seamlessly into the neck base at y = 1.24.
 */
export function buildTorsoMesh(
  mat: THREE.Material,
  gender: HumanGender,
  isSkirtTop = false
): THREE.Mesh {
  const key = `torso_v2_${gender}_${isSkirtTop ? 'sk' : 'std'}`;
  const geo = cachedGeo(key, () => {
    const isFemale = gender === 'female';
    const sh = isFemale ? 0.184 : 0.214;
    const chest = isFemale ? 0.172 : 0.186;
    const waist = isFemale ? 0.132 : 0.156;
    const hip = isFemale ? 0.158 : 0.166;
    const pts: THREE.Vector2[] = isSkirtTop
      ? [
          // Stops cleanly flush at natural waist (y = 0.86 -> local 0.23)
          new THREE.Vector2(waist * 0.85, 0.21),
          new THREE.Vector2(waist, 0.23),
          new THREE.Vector2(waist * 1.04, 0.28),
          new THREE.Vector2(chest * 0.96, 0.355),
          new THREE.Vector2(chest, 0.43),
          new THREE.Vector2(sh, 0.505),
          new THREE.Vector2(sh * 0.8, 0.555),
          new THREE.Vector2(0.068, 0.595),
          new THREE.Vector2(0.056, 0.61),
        ]
      : [
          new THREE.Vector2(0.02, 0.0),
          new THREE.Vector2(hip * 0.94, 0.015),
          new THREE.Vector2(hip, 0.075),
          new THREE.Vector2(waist * 1.08, 0.165),
          new THREE.Vector2(waist, 0.235),
          new THREE.Vector2(waist * 1.06, 0.3),
          new THREE.Vector2(chest * 0.96, 0.38),
          new THREE.Vector2(chest, 0.44),
          new THREE.Vector2(sh, 0.505),
          new THREE.Vector2(sh * 0.8, 0.555),
          new THREE.Vector2(0.068, 0.595),
          new THREE.Vector2(0.056, 0.61),
        ];
    const g = new THREE.LatheGeometry(pts, 32);
    g.computeVertexNormals();
    return g;
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(1.04, 1.0, gender === 'female' ? 0.66 : 0.62);
  mesh.position.set(0, 0.63, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Single uninterrupted one-piece LatheGeometry dress flowing seamlessly from
 * sloped shoulders -> chest -> softly cinched waist -> gentle A-line flare hem.
 * ZERO horizontal seam, ZERO bulbous hip bump!
 */
export function buildSeamlessDressMesh(
  mat: THREE.Material,
  gender: HumanGender,
  bottomLength: number
): THREE.Mesh {
  const bLen = Math.max(0.35, Math.min(1.0, bottomLength));
  const hemY = 0.64 - 0.52 * bLen; // 0.12 (long ankle) .. 0.46 (short)
  const isFemale = gender === 'female';
  const sh = isFemale ? 0.184 : 0.208;
  const chest = isFemale ? 0.172 : 0.182;
  const waist = isFemale ? 0.132 : 0.15;
  const flare = 0.195 + (0.64 - hemY) * 0.16;

  // Build profile directly in world Y so it's 100% seamless
  const midSkirtY = 0.85 + (hemY - 0.85) * 0.55;
  const midSkirtR = waist + (flare - waist) * 0.6;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, hemY + 0.004),
    new THREE.Vector2(flare * 0.96, hemY),
    new THREE.Vector2(flare, hemY + 0.012),
    new THREE.Vector2(midSkirtR, midSkirtY),
    new THREE.Vector2(waist * 1.12, 0.78),
    new THREE.Vector2(waist, 0.865),
    new THREE.Vector2(waist * 1.04, 0.92),
    new THREE.Vector2(chest * 0.96, 1.0),
    new THREE.Vector2(chest, 1.065),
    new THREE.Vector2(sh, 1.135),
    new THREE.Vector2(sh * 0.8, 1.185),
    new THREE.Vector2(0.068, 1.225),
    new THREE.Vector2(0.056, 1.24),
  ];

  const geo = new THREE.LatheGeometry(pts, 36);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(1.04, 1.0, isFemale ? 0.68 : 0.64);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Smooth A-line skirt starting flush at the natural waist (y = 0.86) matching
 * the torso waist radius.
 */
export function buildSkirtMesh(
  mat: THREE.Material,
  gender: HumanGender,
  bottomLength: number
): THREE.Mesh {
  const bLen = Math.max(0.35, Math.min(1.0, bottomLength));
  const hemY = 0.64 - 0.52 * bLen;
  const isFemale = gender === 'female';
  const waist = isFemale ? 0.134 : 0.158;
  const flare = 0.19 + (0.64 - hemY) * 0.16;
  const midY = 0.865 + (hemY - 0.865) * 0.5;
  const midR = waist + (flare - waist) * 0.58;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, hemY + 0.004),
    new THREE.Vector2(flare * 0.96, hemY),
    new THREE.Vector2(flare, hemY + 0.012),
    new THREE.Vector2(midR, midY),
    new THREE.Vector2(waist * 1.06, 0.82),
    new THREE.Vector2(waist, 0.865),
  ];
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(1.04, 1.0, isFemale ? 0.68 : 0.64);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export interface HeadOptions {
  skinMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  skinColor?: string;
  hairColor?: string;
  showFace: boolean;
  maxHairLength?: number;
  gender: HumanGender;
  eyeColorHex?: string;
  hatClearance?: boolean;
  hideHairTop?: boolean;
}

export function buildSculptedHead(opts: HeadOptions): THREE.Group {
  const {
    skinMat,
    hairMat,
    skinColor = '#e2b89b',
    hairColor = '#2b2420',
    showFace,
    maxHairLength = 0.55,
    gender,
    eyeColorHex = '#4a3222',
    hatClearance = false,
    hideHairTop = false,
  } = opts;
  const isFemale = gender === 'female';
  const headGroup = new THREE.Group();

  // Smooth slender cylindrical neck bridging torso into head base
  const neckGeo = cachedGeo('neck_v2', () => new THREE.CylinderGeometry(0.052, 0.062, 0.145, 24));
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 1.285, 0);
  neck.castShadow = true;
  headGroup.add(neck);

  // Head mesh (single seamless oval with crisp canvas face map when showFace)
  const headMat = showFace
    ? new THREE.MeshStandardMaterial({
        map: createFaceTexture(skinColor, hairColor, eyeColorHex, gender),
        roughness: 0.66,
        metalness: 0.0,
      })
    : skinMat;

  const head = new THREE.Mesh(getStylizedHeadGeo(gender), headMat);
  head.position.set(0, 1.455, 0);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Tiny soft delicate 3D nose nub blending seamlessly with face texture
  if (showFace) {
    const noseGeo = cachedGeo('nose_v2', () => new THREE.SphereGeometry(0.013, 14, 10));
    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.scale.set(0.88, 1.12, 0.72);
    nose.position.set(0, 1.433, 0.129);
    headGroup.add(nose);
  }

  // Clean tucked rounded ears
  const earGeo = cachedGeo('ear_v2', () => new THREE.SphereGeometry(0.025, 14, 10));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.45, 1.15, 0.78);
    ear.position.set(side * (isFemale ? 0.118 : 0.122), 1.447, -0.008);
    headGroup.add(ear);
  }

  // Cohesive smooth hair (zero floating sausage fringe or separate back pipes)
  if (showFace) {
    const naturalTarget = isFemale ? 0.92 : 0.44;
    const hLen = Math.max(0, Math.min(naturalTarget, maxHairLength));
    if (hLen > 0.08) {
      if (!hideHairTop) {
        const capScale = hatClearance ? 0.99 : 1.03;
        const crownGeo = cachedGeo('hair_cap_v2', () => {
          const g = new THREE.SphereGeometry(0.148, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.57);
          const pos = g.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const y = pos.getY(i);
            const z = pos.getZ(i);
            pos.setXYZ(i, x * 0.89, y * 1.04, z * 0.99);
          }
          pos.needsUpdate = true;
          g.computeVertexNormals();
          return g;
        });
        const crown = new THREE.Mesh(crownGeo, hairMat);
        crown.scale.setScalar(capScale);
        // Tilt back neatly to reveal forehead & brows cleanly
        crown.rotation.x = hatClearance ? -0.35 : -0.44;
        crown.position.set(0, 1.482, -0.01);
        crown.castShadow = true;
        headGroup.add(crown);
      }

      // Smooth rounded nape shell wrapping back of cranium
      const napeGeo = cachedGeo('hair_nape_v2', () => new THREE.SphereGeometry(0.126, 24, 16));
      const nape = new THREE.Mesh(napeGeo, hairMat);
      nape.scale.set(0.95, 0.96, 0.72);
      nape.position.set(0, 1.45, -0.056);
      nape.castShadow = true;
      headGroup.add(nape);

      // Single continuous curved back-and-side hair cape for medium/long hair
      if (hLen > 0.42) {
        const drop = (hLen - 0.34) * 0.36; // up to ~0.21m (shoulder length)
        const topY = 1.47;
        const botY = topY - drop;
        const pts: THREE.Vector2[] = [
          new THREE.Vector2(0.08, topY + 0.015),
          new THREE.Vector2(0.132, topY - 0.01),
          new THREE.Vector2(0.142, topY - drop * 0.45),
          new THREE.Vector2(0.15, botY + 0.03),
          new THREE.Vector2(0.132, botY),
        ];
        // Wrap around the back and behind ears only (phi = 0 is +X in Three.js LatheGeometry?
        // In Three.js LatheGeometry: x = r * sin(phi), z = r * cos(phi), so phi=PI is -Z back!)
        const capeGeo = new THREE.LatheGeometry(pts, 28, Math.PI * 0.42, Math.PI * 1.16);
        capeGeo.computeVertexNormals();
        const capeMat = hairMat.clone();
        capeMat.side = THREE.DoubleSide;
        const cape = new THREE.Mesh(capeGeo, capeMat);
        cape.scale.set(0.92, 1.0, 0.98);
        cape.position.set(0, 0, -0.012);
        cape.castShadow = true;
        headGroup.add(cape);
      }
    }
  }

  return headGroup;
}

export interface ArmOptions {
  side: -1 | 1;
  gender: HumanGender;
  showBody: boolean;
  skinMat: THREE.MeshStandardMaterial;
  topMat?: THREE.MeshStandardMaterial;
  sleeveFrac?: number;
  undershirtMat?: THREE.MeshStandardMaterial;
  wristbandMat?: THREE.MeshStandardMaterial;
  cuffMat?: THREE.MeshStandardMaterial;
  isHandcuffed?: boolean;
  cuffPose?: 'front' | 'back';
}

export function buildArticulatedArm(opts: ArmOptions): THREE.Group {
  const {
    side,
    gender,
    showBody,
    skinMat,
    topMat,
    sleeveFrac = 0,
    undershirtMat,
    wristbandMat,
    cuffMat,
    isHandcuffed = false,
    cuffPose = 'front',
  } = opts;
  const isFemale = gender === 'female';
  const rScale = isFemale ? 0.9 : 1.0;

  // Pivot tucked cleanly inside sloped torso shoulder
  const armPivot = new THREE.Group();
  armPivot.position.set(side * (isFemale ? 0.186 : 0.212), 1.135, 0);

  if (isHandcuffed) {
    armPivot.rotation.z = -side * 0.28;
    armPivot.rotation.x = cuffPose === 'back' ? 0.38 : -0.38;
  } else {
    armPivot.rotation.z = side * 0.08;
  }

  // Smooth flush shoulder cap matched to upper arm radius (no bulbous puff pads)
  const shMat = topMat && sleeveFrac > 0.02 ? topMat : showBody ? skinMat : null;
  if (shMat) {
    const shGeo = cachedGeo('sh_cap_v2', () => new THREE.SphereGeometry(0.052, 18, 14));
    const shCap = new THREE.Mesh(shGeo, shMat);
    shCap.scale.set(rScale, 1.04, rScale);
    shCap.castShadow = true;
    armPivot.add(shCap);
  }

  if (showBody) {
    const upperGeo = cachedGeo('arm_u_v2', () => new THREE.CylinderGeometry(0.045, 0.039, 0.25, 18));
    const upper = new THREE.Mesh(upperGeo, skinMat);
    upper.scale.set(rScale, 1, rScale);
    upper.position.set(0, -0.125, 0);
    upper.castShadow = true;
    armPivot.add(upper);

    const elbowGeo = cachedGeo('arm_e_v2', () => new THREE.SphereGeometry(0.039, 14, 12));
    const elbow = new THREE.Mesh(elbowGeo, skinMat);
    elbow.scale.set(rScale, 1, rScale);
    elbow.position.set(0, -0.25, 0);
    armPivot.add(elbow);

    const foreGeo = cachedGeo('arm_f_v2', () => new THREE.CylinderGeometry(0.039, 0.032, 0.22, 18));
    const fore = new THREE.Mesh(foreGeo, skinMat);
    fore.scale.set(rScale, 1, rScale);
    fore.position.set(0, -0.36, 0.006);
    fore.rotation.x = -0.05;
    fore.castShadow = true;
    armPivot.add(fore);

    // Clean natural rounded hand (oval palm + soft thumb)
    const handGeo = cachedGeo('hand_v2', () => new THREE.SphereGeometry(0.038, 16, 12));
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.scale.set(0.62 * rScale, 1.25, 0.92 * rScale);
    hand.position.set(0, -0.495, 0.012);
    hand.castShadow = true;
    armPivot.add(hand);

    const thumbGeo = cachedGeo('thumb_v2', () => new THREE.CapsuleGeometry(0.01, 0.025, 6, 8));
    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.position.set(-side * 0.008, -0.48, 0.036);
    thumb.rotation.x = 0.45;
    armPivot.add(thumb);
  }

  if (undershirtMat) {
    const uGeo = cachedGeo('under_s_v2', () => new THREE.CylinderGeometry(0.051, 0.04, 0.44, 18));
    const uArm = new THREE.Mesh(uGeo, undershirtMat);
    uArm.scale.set(rScale, 1, rScale);
    uArm.position.set(0, -0.22, 0.003);
    armPivot.add(uArm);
  }

  if (topMat && sleeveFrac > 0.04) {
    const sf = Math.max(0.06, Math.min(1, sleeveFrac));
    const upperCov = Math.min(sf, 0.54) / 0.54;
    const uH = 0.255 * upperCov;
    const endUpperR = THREE.MathUtils.lerp(0.053, 0.047, upperCov);
    const sUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.053, endUpperR, uH, 20),
      topMat
    );
    sUpper.scale.set(rScale, 1, rScale);
    sUpper.position.set(0, -uH * 0.5, 0);
    sUpper.castShadow = true;
    armPivot.add(sUpper);

    if (sf > 0.54) {
      const fCov = (sf - 0.54) / 0.46;
      const fH = 0.215 * fCov;
      const sElbow = new THREE.Mesh(
        cachedGeo('sl_e_v2', () => new THREE.SphereGeometry(0.047, 14, 12)),
        topMat
      );
      sElbow.scale.set(rScale, 1, rScale);
      sElbow.position.set(0, -0.255, 0);
      armPivot.add(sElbow);

      const sFore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.047, THREE.MathUtils.lerp(0.046, 0.039, fCov), fH, 20),
        topMat
      );
      sFore.scale.set(rScale, 1, rScale);
      sFore.position.set(0, -0.255 - fH * 0.5, fCov * 0.006);
      sFore.rotation.x = -0.05;
      sFore.castShadow = true;
      armPivot.add(sFore);
    }
  }

  if (wristbandMat) {
    const band = new THREE.Mesh(
      cachedGeo('wb_v2', () => new THREE.CylinderGeometry(0.039, 0.037, 0.03, 18)),
      wristbandMat
    );
    band.position.set(0, -0.435, 0.01);
    armPivot.add(band);
  }

  if (isHandcuffed && cuffMat) {
    const cuff = new THREE.Mesh(
      cachedGeo('wc_v2', () => new THREE.TorusGeometry(0.042, 0.01, 10, 20)),
      cuffMat
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.45, 0.011);
    armPivot.add(cuff);
  }

  return armPivot;
}

export type DetailedFootwear = 'shoes' | 'boots' | 'socks' | 'sandals' | 'none';

export interface LegOptions {
  side: -1 | 1;
  gender: HumanGender;
  showBody: boolean;
  skinMat: THREE.MeshStandardMaterial;
  pantsMat?: THREE.MeshStandardMaterial;
  pantsLength?: number;
  leggingsMat?: THREE.MeshStandardMaterial;
  cuffMat?: THREE.MeshStandardMaterial;
  isLegcuffed?: boolean;
  footwear: DetailedFootwear;
  footwearMat: THREE.MeshStandardMaterial;
  soleMat?: THREE.MeshStandardMaterial;
}

export function buildArticulatedLeg(opts: LegOptions): THREE.Group {
  const {
    side,
    gender,
    showBody,
    skinMat,
    pantsMat,
    pantsLength = 1,
    leggingsMat,
    cuffMat,
    isLegcuffed = false,
    footwear,
    footwearMat,
    soleMat,
  } = opts;
  const isFemale = gender === 'female';
  const rScale = isFemale ? 0.92 : 1.0;

  const legGrp = new THREE.Group();
  // Tucked cleanly inside pelvis bottom (y=0.63) so there is zero hip gap
  legGrp.position.set(side * (isFemale ? 0.088 : 0.098), 0.665, 0);

  if (showBody) {
    const thighGeo = cachedGeo('leg_t_v2', () => new THREE.CylinderGeometry(0.068, 0.053, 0.32, 18));
    const thigh = new THREE.Mesh(thighGeo, skinMat);
    thigh.scale.set(rScale, 1, rScale);
    thigh.position.set(0, -0.16, 0);
    thigh.castShadow = true;
    legGrp.add(thigh);

    const kneeGeo = cachedGeo('leg_k_v2', () => new THREE.SphereGeometry(0.052, 14, 12));
    const knee = new THREE.Mesh(kneeGeo, skinMat);
    knee.scale.set(rScale, 1, rScale);
    knee.position.set(0, -0.32, 0.004);
    legGrp.add(knee);

    const calfGeo = cachedGeo('leg_c_v2', () => new THREE.CylinderGeometry(0.053, 0.04, 0.27, 18));
    const calf = new THREE.Mesh(calfGeo, skinMat);
    calf.scale.set(rScale, 1, rScale);
    calf.position.set(0, -0.46, -0.002);
    calf.castShadow = true;
    legGrp.add(calf);
  }

  if (leggingsMat) {
    const lt = new THREE.Mesh(
      cachedGeo('lg_t_v2', () => new THREE.CylinderGeometry(0.072, 0.056, 0.33, 18)),
      leggingsMat
    );
    lt.scale.set(rScale, 1, rScale);
    lt.position.set(0, -0.16, 0);
    const lc = new THREE.Mesh(
      cachedGeo('lg_c_v2', () => new THREE.CylinderGeometry(0.056, 0.043, 0.27, 18)),
      leggingsMat
    );
    lc.scale.set(rScale, 1, rScale);
    lc.position.set(0, -0.455, -0.002);
    legGrp.add(lt, lc);
  }

  if (pantsMat && pantsLength > 0.05) {
    const bLen = Math.max(0.25, Math.min(1, pantsLength));
    const totalH = 0.59 * bLen;
    const thighCov = Math.min(totalH, 0.32);
    const tEndR = THREE.MathUtils.lerp(0.079, 0.064, thighCov / 0.32);
    const pThigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.079, tEndR, thighCov, 20),
      pantsMat
    );
    pThigh.scale.set(rScale, 1, rScale);
    pThigh.position.set(0, -thighCov * 0.5, 0);
    pThigh.castShadow = true;
    legGrp.add(pThigh);

    if (totalH > 0.32) {
      const cCov = totalH - 0.32;
      const cEndR = THREE.MathUtils.lerp(0.064, 0.055, cCov / 0.27);
      const pKnee = new THREE.Mesh(
        cachedGeo('pn_k_v2', () => new THREE.SphereGeometry(0.063, 14, 10)),
        pantsMat
      );
      pKnee.scale.set(rScale, 1, rScale);
      pKnee.position.set(0, -0.32, 0.002);
      const pCalf = new THREE.Mesh(new THREE.CylinderGeometry(0.064, cEndR, cCov, 20), pantsMat);
      pCalf.scale.set(rScale, 1, rScale);
      pCalf.position.set(0, -0.32 - cCov * 0.5, -0.002);
      pCalf.castShadow = true;
      legGrp.add(pKnee, pCalf);
    }
  }

  if (isLegcuffed && cuffMat) {
    const shackle = new THREE.Mesh(
      cachedGeo('ac_v2', () => new THREE.TorusGeometry(0.058, 0.011, 10, 20)),
      cuffMat
    );
    shackle.rotation.x = Math.PI / 2;
    shackle.position.set(0, -0.515, 0);
    legGrp.add(shackle);
  }

  // Sleek contoured rounded footwear (no protruding rectangular box soles!)
  const rubberMat = soleMat ?? new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.85 });
  if (footwear === 'shoes' || footwear === 'boots') {
    const isBoot = footwear === 'boots';
    const shaftH = isBoot ? 0.175 : 0.075;
    const shaftY = isBoot ? -0.515 : -0.568;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(isBoot ? 0.058 : 0.052, 0.056, shaftH, 18),
      footwearMat
    );
    shaft.scale.set(rScale, 1, rScale);
    shaft.position.set(0, shaftY, 0.002);
    shaft.castShadow = true;
    legGrp.add(shaft);

    const upper = new THREE.Mesh(
      cachedGeo('shoe_u_v2', () => new THREE.SphereGeometry(0.055, 20, 14)),
      footwearMat
    );
    upper.scale.set(0.88 * rScale, 0.58, 1.56);
    upper.position.set(0, -0.588, 0.036);
    upper.castShadow = true;
    legGrp.add(upper);

    // Flush rounded oval outsole tucked neatly underneath the upper
    const soleGeo = cachedGeo('shoe_s_v2', () => new THREE.CylinderGeometry(0.048, 0.049, 0.018, 20));
    const sole = new THREE.Mesh(soleGeo, rubberMat);
    sole.scale.set(0.88 * rScale, 1, 1.56);
    sole.position.set(0, -0.624, 0.036);
    legGrp.add(sole);
  } else if (footwear === 'socks') {
    const sock = new THREE.Mesh(
      cachedGeo('sock_s_v2', () => new THREE.CylinderGeometry(0.05, 0.045, 0.13, 18)),
      footwearMat
    );
    sock.scale.set(rScale, 1, rScale);
    sock.position.set(0, -0.54, 0.002);
    const foot = new THREE.Mesh(
      cachedGeo('sock_f_v2', () => new THREE.SphereGeometry(0.048, 16, 12)),
      footwearMat
    );
    foot.scale.set(0.88 * rScale, 0.5, 1.48);
    foot.position.set(0, -0.6, 0.034);
    legGrp.add(sock, foot);
  } else if (footwear === 'sandals') {
    const foot = new THREE.Mesh(
      cachedGeo('bf_v2', () => new THREE.SphereGeometry(0.046, 16, 12)),
      skinMat
    );
    foot.scale.set(0.86 * rScale, 0.48, 1.44);
    foot.position.set(0, -0.598, 0.032);
    if (showBody) legGrp.add(foot);

    const sole = new THREE.Mesh(
      cachedGeo('sd_s_v2', () => new THREE.CylinderGeometry(0.048, 0.049, 0.018, 20)),
      footwearMat
    );
    sole.scale.set(0.92 * rScale, 1, 1.55);
    sole.position.set(0, -0.624, 0.036);
    const strap = new THREE.Mesh(
      cachedGeo('sd_st_v2', () => new THREE.TorusGeometry(0.045, 0.01, 8, 18, Math.PI)),
      footwearMat
    );
    strap.position.set(0, -0.594, 0.045);
    legGrp.add(sole, strap);
  } else if (showBody) {
    const foot = new THREE.Mesh(
      cachedGeo('bf_v2', () => new THREE.SphereGeometry(0.046, 16, 12)),
      skinMat
    );
    foot.scale.set(0.86 * rScale, 0.48, 1.44);
    foot.position.set(0, -0.604, 0.032);
    legGrp.add(foot);
  }

  return legGrp;
}
