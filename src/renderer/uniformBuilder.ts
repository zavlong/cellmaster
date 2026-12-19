import * as THREE from 'three';
import { UniformConfig, UniformFontFamily, UniformFontStyle } from '../types/prison';
import { getModelTextures } from './modelTextures';
import {
  buildArticulatedArm,
  buildArticulatedLeg,
  buildSculptedHead,
  buildSeamlessDressMesh,
  buildSkirtMesh,
  buildTorsoMesh,
  createHairMaterial,
  createLeatherMaterial,
  createSkinMaterial,
  hashString,
  pickEyeColor,
} from './humanAnatomy';

export type UniformPreviewBody = 'blank' | 'mannequin' | 'inmate';

function makeFabricTexture(
  baseColor: string,
  pattern: 'solid' | 'stripes',
  stripeColor: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle low-contrast woven cotton grain
  ctx.fillStyle = 'rgba(255,255,255,0.018)';
  for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.018)';
  for (let x = 0; x < 256; x += 4) ctx.fillRect(x, 0, 1, 256);

  if (pattern === 'stripes') {
    ctx.fillStyle = stripeColor;
    // Exact 1-cycle periodic tile so RepeatWrapping gives uniform stripe width everywhere
    ctx.fillRect(0, 128, 256, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface MdSpan {
  text: string;
  bold: boolean;
  italic: boolean;
  mono: boolean;
}

function parseMarkdownSpans(
  line: string,
  baseBold: boolean,
  baseItalic: boolean
): MdSpan[] {
  const spans: MdSpan[] = [];
  const regex = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      spans.push({
        text: line.slice(lastIdx, match.index),
        bold: baseBold,
        italic: baseItalic,
        mono: false,
      });
    }
    const tok = match[0];
    if (
      (tok.startsWith('**') && tok.endsWith('**')) ||
      (tok.startsWith('__') && tok.endsWith('__'))
    ) {
      spans.push({ text: tok.slice(2, -2), bold: true, italic: baseItalic, mono: false });
    } else if (
      (tok.startsWith('*') && tok.endsWith('*')) ||
      (tok.startsWith('_') && tok.endsWith('_'))
    ) {
      spans.push({ text: tok.slice(1, -1), bold: baseBold, italic: true, mono: false });
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      spans.push({ text: tok.slice(1, -1), bold: baseBold, italic: baseItalic, mono: true });
    }
    lastIdx = match.index + tok.length;
  }
  if (lastIdx < line.length) {
    spans.push({
      text: line.slice(lastIdx),
      bold: baseBold,
      italic: baseItalic,
      mono: false,
    });
  }
  return spans;
}

function makeTextDecalTexture(
  text: string,
  color: string,
  fontSize = 48,
  fontFamily: UniformFontFamily = 'Inter',
  fontStyle: UniformFontStyle = 'bold'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 320);
  ctx.fillStyle = color;

  const baseItalic = fontStyle === 'italic' || fontStyle === 'bold_italic';
  const baseBold = fontStyle === 'bold' || fontStyle === 'bold_italic';
  const baseFamily = fontFamily.includes(' ') ? `"${fontFamily}"` : fontFamily;

  const lines = text.split('\n').slice(0, 4);
  const lineScale = lines.length > 1 ? Math.max(0.5, 1 - (lines.length - 1) * 0.18) : 1;
  const px = Math.round(fontSize * 2 * lineScale);
  const lineH = px * 1.18;
  const startY = 160 - ((lines.length - 1) * lineH) / 2;

  const setSpanFont = (sp: MdSpan) => {
    const it = sp.italic ? 'italic ' : '';
    const bd = sp.bold ? 'bold ' : '';
    const fam = sp.mono ? '"Courier New", monospace' : `${baseFamily}, sans-serif`;
    ctx.font = `${it}${bd}${px}px ${fam}`;
  };

  lines.forEach((rawLine, idx) => {
    const spans = parseMarkdownSpans(rawLine, baseBold, baseItalic);
    let totalW = 0;
    for (const sp of spans) {
      setSpanFont(sp);
      totalW += ctx.measureText(sp.text).width;
    }
    const maxW = 480;
    const scaleX = totalW > maxW ? maxW / totalW : 1;
    let curX = 256 - (totalW * scaleX) / 2;
    const y = startY + idx * lineH;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const sp of spans) {
      setSpanFont(sp);
      const w = ctx.measureText(sp.text).width * scaleX;
      ctx.save();
      ctx.translate(curX, y);
      ctx.scale(scaleX, 1);
      ctx.fillText(sp.text, 0, 0);
      ctx.restore();
      curX += w;
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface BuiltUniformRig {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  isHandcuffed: boolean;
}

export function buildUniformRig(
  uniform: UniformConfig,
  bodyMode: UniformPreviewBody,
  skinColor = '#d9a077',
  hairColor = '#1f2937',
  maxHairLength = 0.65,
  gender: 'male' | 'female' = 'male'
): BuiltUniformRig {
  const group = new THREE.Group();
  const tex = getModelTextures();
  const showBody = bodyMode !== 'blank';
  const isMannequin = bodyMode === 'mannequin';
  const isFemale = bodyMode === 'inmate' && gender === 'female';

  const bodySkinColor = isMannequin ? '#cbd5e1' : skinColor;
  const skinMat = createSkinMaterial(bodySkinColor, isMannequin);
  const hairMat = createHairMaterial(hairColor);

  const isUnified = uniform.style === 'jumpsuit' || uniform.style === 'dress';
  const bottomCol = isUnified ? uniform.topColor : uniform.bottomColor;

  const topMat = new THREE.MeshStandardMaterial({
    map: makeFabricTexture(uniform.topColor, uniform.pattern, uniform.stripeColor),
    bumpMap: tex.fabricWeaveBump,
    bumpScale: 0.006,
    roughness: 0.78,
  });
  const bottomMat = new THREE.MeshStandardMaterial({
    map: makeFabricTexture(bottomCol, uniform.pattern, uniform.stripeColor),
    bumpMap: tex.fabricWeaveBump,
    bumpScale: 0.006,
    roughness: 0.8,
  });
  const footMat =
    uniform.footwear === 'socks'
      ? new THREE.MeshStandardMaterial({
          color: uniform.footwearColor,
          bumpMap: tex.fabricWeaveBump,
          bumpScale: 0.008,
          roughness: 0.84,
        })
      : createLeatherMaterial(uniform.footwearColor, 0.48);

  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.88,
  });
  const undershirtMat = new THREE.MeshStandardMaterial({
    color: uniform.undershirtColor ?? '#f8fafc',
    bumpMap: tex.fabricWeaveBump,
    bumpScale: 0.014,
    roughness: 0.82,
  });
  const leggingsMat = new THREE.MeshStandardMaterial({
    color: uniform.leggingsColor ?? '#334155',
    bumpMap: tex.fabricWeaveBump,
    bumpScale: 0.014,
    roughness: 0.8,
  });

  const bLen = Math.max(0.35, Math.min(1.0, uniform.bottomLength));
  const isSkirt = uniform.style === 'shirt_skirt' || uniform.style === 'dress';
  const genderKey = isFemale ? 'female' : 'male';

  // Seamless one-piece dress OR clean torso + skirt/pants
  if (uniform.style === 'dress') {
    group.add(buildSeamlessDressMesh(topMat, genderKey, bLen));
  } else if (uniform.style === 'shirt_skirt') {
    group.add(buildTorsoMesh(topMat, genderKey, true));
    group.add(buildSkirtMesh(bottomMat, genderKey, bLen));
  } else {
    group.add(buildTorsoMesh(topMat, genderKey, false));
  }

  // Optional undershirt neckline trim (tucked flush around neck base)
  if (uniform.undershirt) {
    const collarTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.074, 0.036, 24),
      undershirtMat
    );
    collarTrim.position.set(0, 1.242, 0);
    group.add(collarTrim);
  }

  // Subtle flush waistband on two-piece shirt+pants only
  if (uniform.style === 'shirt_pants') {
    const seamMat = new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.65 });
    const waistBand = new THREE.Mesh(
      new THREE.TorusGeometry(isFemale ? 0.136 : 0.158, 0.009, 8, 28),
      seamMat
    );
    waistBand.rotation.x = Math.PI / 2;
    waistBand.scale.set(1.04, isFemale ? 0.67 : 0.63, 1);
    waistBand.position.set(0, 0.86, 0);
    group.add(waistBand);
  }

  // Uniform Text Decal
  if (uniform.text.trim().length > 0) {
    const decalMat = new THREE.MeshBasicMaterial({
      map: makeTextDecalTexture(
        uniform.text,
        uniform.textColor,
        uniform.textSize ?? 48,
        uniform.textFont ?? 'Inter',
        uniform.textStyle ?? 'bold'
      ),
      transparent: true,
      depthWrite: false,
    });
    if (uniform.textPlacement === 'chest_front' || uniform.textPlacement === 'chest_pocket') {
      const w = uniform.textPlacement === 'chest_pocket' ? 0.14 : 0.25;
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.12), decalMat);
      decal.position.set(
        uniform.textPlacement === 'chest_pocket' ? 0.088 : 0,
        1.04,
        isFemale ? 0.138 : 0.142
      );
      group.add(decal);
    } else if (uniform.textPlacement === 'back') {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.13), decalMat);
      decal.position.set(0, 1.04, isFemale ? -0.138 : -0.142);
      decal.rotation.y = Math.PI;
      group.add(decal);
    }
  }

  // Clip-on Prison ID Card
  if (uniform.idCard) {
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.092, 0.012),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    card.position.set(-0.098, 1.02, isFemale ? 0.14 : 0.144);
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.022, 0.014),
      new THREE.MeshStandardMaterial({ color: 0x2563eb })
    );
    bar.position.set(-0.098, 1.054, isFemale ? 0.141 : 0.145);
    group.add(card, bar);
  }

  // Articulated Sculpted Arms & Sleeves
  const sleeveFrac = Math.max(0, Math.min(1, uniform.sleeveLength));
  const cuffPose = uniform.handcuffPose ?? 'front';
  const wristbandMat = uniform.wristband
    ? new THREE.MeshStandardMaterial({ color: uniform.wristbandColor ?? '#ef4444', roughness: 0.5 })
    : undefined;

  const leftArm = buildArticulatedArm({
    side: -1,
    gender: isFemale ? 'female' : 'male',
    showBody,
    skinMat,
    topMat,
    sleeveFrac,
    undershirtMat: uniform.undershirt ? undershirtMat : undefined,
    cuffMat,
    isHandcuffed: uniform.handcuffs,
    cuffPose,
  });
  const rightArm = buildArticulatedArm({
    side: 1,
    gender: isFemale ? 'female' : 'male',
    showBody,
    skinMat,
    topMat,
    sleeveFrac,
    undershirtMat: uniform.undershirt ? undershirtMat : undefined,
    wristbandMat,
    cuffMat,
    isHandcuffed: uniform.handcuffs,
    cuffPose,
  });
  group.add(leftArm, rightArm);

  // Handcuff linking chain between wrists (front or back)
  if (uniform.handcuffs) {
    const chain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.0085, 0.19, 12),
      cuffMat
    );
    chain.rotation.z = Math.PI / 2;
    chain.position.set(0, 0.735, cuffPose === 'back' ? -0.175 : 0.18);
    group.add(chain);
  }

  // Sculpted Oval Head, Crisp Canvas Face & Cohesive Smooth Hair
  if (showBody) {
    const eyeColor = pickEyeColor(hashString(skinColor + hairColor + gender));
    const head = buildSculptedHead({
      skinMat,
      hairMat,
      skinColor: bodySkinColor,
      hairColor,
      showFace: bodyMode === 'inmate',
      maxHairLength,
      gender: genderKey,
      eyeColorHex: eyeColor,
      hatClearance: Boolean(uniform.pillboxHat),
    });
    group.add(head);
  }

  // Optional Pillbox Hat
  if (uniform.pillboxHat) {
    const hatMat = new THREE.MeshStandardMaterial({
      color: uniform.pillboxHatColor ?? uniform.topColor,
      bumpMap: tex.fabricWeaveBump,
      bumpScale: 0.008,
      roughness: 0.72,
    });
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.132, 0.082, 28), hatMat);
    hat.scale.set(0.92, 1, 1.0);
    hat.position.set(0, 1.622, -0.006);
    hat.castShadow = true;
    group.add(hat);
  }

  // Articulated Sculpted Legs & Detailed Footwear (dress/skirt already rendered seamlessly above)
  const leftLeg = buildArticulatedLeg({
    side: -1,
    gender: isFemale ? 'female' : 'male',
    showBody,
    skinMat,
    pantsMat: isSkirt ? undefined : bottomMat,
    pantsLength: bLen,
    leggingsMat: uniform.leggings ? leggingsMat : undefined,
    cuffMat,
    isLegcuffed: uniform.legcuffs,
    footwear: uniform.footwear,
    footwearMat: footMat,
  });
  const rightLeg = buildArticulatedLeg({
    side: 1,
    gender: isFemale ? 'female' : 'male',
    showBody,
    skinMat,
    pantsMat: isSkirt ? undefined : bottomMat,
    pantsLength: bLen,
    leggingsMat: uniform.leggings ? leggingsMat : undefined,
    cuffMat,
    isLegcuffed: uniform.legcuffs,
    footwear: uniform.footwear,
    footwearMat: footMat,
  });

  if (!isSkirt && uniform.textPlacement === 'leg' && uniform.text.trim().length > 0) {
    const decalMat = new THREE.MeshBasicMaterial({
      map: makeTextDecalTexture(
        uniform.text,
        uniform.textColor,
        uniform.textSize ?? 48,
        uniform.textFont ?? 'Inter',
        uniform.textStyle ?? 'bold'
      ),
      transparent: true,
      depthWrite: false,
    });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.08), decalMat);
    decal.position.set(0, -0.56 * bLen * 0.42, 0.082);
    leftLeg.add(decal);
  }

  group.add(leftLeg, rightLeg);

  if (uniform.legcuffs) {
    const legChain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.0085, 0.18, 12),
      cuffMat
    );
    legChain.rotation.z = Math.PI / 2;
    legChain.position.set(0, 0.125, 0);
    group.add(legChain);
  }

  // World-space vertical UV mapping on all garment meshes so stripes have identical width
  // and align seamlessly across torso, dress, skirt, shoulders, sleeves, thighs & calves
  if (uniform.pattern === 'stripes') {
    group.updateMatrixWorld(true);
    const tmpV = new THREE.Vector3();
    const stripeFreq = 8.5; // cycles per meter (~11.8cm per stripe pair)
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.material !== topMat && mesh.material !== bottomMat) return;
      const geo = mesh.geometry.clone();
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
      if (!pos || !uv) {
        geo.dispose();
        return;
      }
      for (let i = 0; i < pos.count; i++) {
        tmpV.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
        uv.setY(i, tmpV.y * stripeFreq);
      }
      uv.needsUpdate = true;
      mesh.geometry = geo;
    });
  }

  return {
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    isHandcuffed: Boolean(uniform.handcuffs),
  };
}
