import * as THREE from 'three';
import { UniformConfig, UniformFontFamily, UniformFontStyle } from '../types/prison';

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

  // Subtle woven fabric grain
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.035)';
  for (let x = 0; x < 256; x += 4) ctx.fillRect(x, 0, 1, 256);

  if (pattern === 'stripes') {
    ctx.fillStyle = stripeColor;
    for (let y = 16; y < 256; y += 44) {
      ctx.fillRect(0, y, 256, 16);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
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
  const showBody = bodyMode !== 'blank';

  const bodySkinColor = bodyMode === 'mannequin' ? '#cbd5e1' : skinColor;
  const skinMat = new THREE.MeshStandardMaterial({
    color: bodySkinColor,
    roughness: bodyMode === 'mannequin' ? 0.35 : 0.62,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });

  const isUnified = uniform.style === 'jumpsuit' || uniform.style === 'dress';
  const bottomCol = isUnified ? uniform.topColor : uniform.bottomColor;

  const topMat = new THREE.MeshStandardMaterial({
    map: makeFabricTexture(uniform.topColor, uniform.pattern, uniform.stripeColor),
    roughness: 0.74,
  });
  const bottomMat = new THREE.MeshStandardMaterial({
    map: makeFabricTexture(bottomCol, uniform.pattern, uniform.stripeColor),
    roughness: 0.76,
  });
  const footMat = new THREE.MeshStandardMaterial({
    color: uniform.footwearColor,
    roughness: 0.55,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.88,
  });
  const undershirtMat = new THREE.MeshStandardMaterial({
    color: uniform.undershirtColor ?? '#f8fafc',
    roughness: 0.8,
  });
  const leggingsMat = new THREE.MeshStandardMaterial({
    color: uniform.leggingsColor ?? '#334155',
    roughness: 0.78,
  });

  // Contoured oval torso (slight male/female proportion differences)
  const isFemale = bodyMode === 'inmate' && gender === 'female';
  const shoulderScale = isFemale ? 0.92 : 1.08;
  const hipScale = isFemale ? 1.08 : 0.96;

  const torsoGeo = new THREE.CylinderGeometry(0.21 * shoulderScale, 0.165, 0.56, 32);
  const torso = new THREE.Mesh(torsoGeo, topMat);
  torso.scale.set(1.06, 1, 0.62);
  torso.position.set(0, 0.94, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  // Rounded waist/hip band
  const hips = new THREE.Mesh(
    new THREE.SphereGeometry(0.185 * hipScale, 28, 18),
    isUnified ? topMat : bottomMat
  );
  hips.scale.set(1.05, 0.55, 0.64);
  hips.position.set(0, 0.66, 0);
  hips.castShadow = true;
  group.add(hips);

  // Rounded shoulders
  for (const side of [-1, 1]) {
    const shCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), topMat);
    shCap.position.set(side * 0.22 * shoulderScale, 1.18, 0);
    shCap.castShadow = true;
    group.add(shCap);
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
      const w = uniform.textPlacement === 'chest_pocket' ? 0.14 : 0.26;
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.12), decalMat);
      decal.position.set(
        uniform.textPlacement === 'chest_pocket' ? 0.09 : 0,
        1.03,
        0.132
      );
      group.add(decal);
    } else if (uniform.textPlacement === 'back') {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.13), decalMat);
      decal.position.set(0, 1.03, -0.132);
      decal.rotation.y = Math.PI;
      group.add(decal);
    }
  }

  // Undershirt collar trim
  if (uniform.undershirt) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.095, 0.06, 28),
      undershirtMat
    );
    collar.position.set(0, 1.22, 0);
    group.add(collar);
  }

  // Clip-on Prison ID Card
  if (uniform.idCard) {
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.095, 0.012),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    card.position.set(-0.1, 1.02, 0.136);
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.024, 0.014),
      new THREE.MeshStandardMaterial({ color: 0x2563eb })
    );
    bar.position.set(-0.1, 1.055, 0.137);
    group.add(card, bar);
  }

  // Smooth Cylindrical Arms, Hands & Sleeves
  const sleeveFrac = Math.max(0, Math.min(1, uniform.sleeveLength));
  const cuffPose = uniform.handcuffPose ?? 'front';
  for (const side of [-1, 1]) {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.25 * shoulderScale, 1.18, 0);
    if (uniform.handcuffs) {
      armPivot.rotation.z = -side * 0.32;
      armPivot.rotation.x = cuffPose === 'back' ? 0.38 : -0.38;
    } else {
      armPivot.rotation.z = side * 0.09;
    }

    if (showBody) {
      const arm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.044, 0.5, 24),
        skinMat
      );
      arm.position.set(0, -0.25, 0);
      arm.castShadow = true;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 20, 16), skinMat);
      hand.position.set(0, -0.51, 0);
      armPivot.add(arm, hand);
    }

    if (uniform.undershirt) {
      const underArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.05, 0.45, 24),
        undershirtMat
      );
      underArm.position.set(0, -0.225, 0);
      armPivot.add(underArm);
    }

    if (uniform.wristband && side === 1) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.053, 0.053, 0.035, 24),
        new THREE.MeshStandardMaterial({ color: uniform.wristbandColor ?? '#ef4444' })
      );
      band.position.set(0, -0.44, 0);
      armPivot.add(band);
    }

    if (uniform.handcuffs) {
      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(0.052, 0.012, 12, 24),
        cuffMat
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, -0.46, 0);
      armPivot.add(cuff);
    }

    if (sleeveFrac > 0.04) {
      const sh = 0.48 * sleeveFrac;
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.066, 0.058, sh, 24),
        topMat
      );
      sleeve.position.set(0, -sh / 2, 0);
      sleeve.castShadow = true;
      armPivot.add(sleeve);
    }
    group.add(armPivot);
  }

  // Handcuff linking chain between wrists (front or back)
  if (uniform.handcuffs) {
    const chain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.2, 14),
      cuffMat
    );
    chain.rotation.z = Math.PI / 2;
    chain.position.set(0, 0.74, cuffPose === 'back' ? -0.175 : 0.175);
    group.add(chain);
  }

  // Smooth Oval Head, Neck, Hair & Pillbox Hat
  if (showBody) {
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.068, 0.11, 24),
      skinMat
    );
    neck.position.set(0, 1.26, 0);
    group.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 32, 24), skinMat);
    head.scale.set(0.9, 1.08, 0.96);
    head.position.set(0, 1.46, 0);
    head.castShadow = true;
    group.add(head);

    // Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 18, 14), skinMat);
      ear.scale.set(0.55, 1.1, 0.8);
      ear.position.set(side * 0.148, 1.45, -0.005);
      group.add(ear);
    }

    if (bodyMode === 'inmate') {
      // Proper face: sclera, pupils, eyebrows, nose, mouth
      const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
      const mouthMat = new THREE.MeshStandardMaterial({ color: 0x7c3f38, roughness: 0.6 });

      for (const ex of [-0.052, 0.052]) {
        const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.022, 18, 14), scleraMat);
        sclera.scale.set(1.1, 0.85, 0.6);
        sclera.position.set(ex, 1.475, 0.142);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), eyeMat);
        pupil.position.set(ex, 1.475, 0.154);

        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.01, 0.015), hairMat);
        brow.position.set(ex, 1.512, 0.144);
        group.add(sclera, pupil, brow);
      }

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 18, 14), skinMat);
      nose.scale.set(0.85, 1.15, 1.1);
      nose.position.set(0, 1.435, 0.16);
      group.add(nose);

      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.012, 0.012), mouthMat);
      mouth.position.set(0, 1.385, 0.145);
      group.add(mouth);

      // Haircut respecting maxHairLength (0 = bald, 0.25 = buzz, 0.65 = short, 1.0 = long)
      const naturalTarget = isFemale ? 0.95 : 0.45;
      const hLen = Math.max(0, Math.min(naturalTarget, maxHairLength));
      if (hLen > 0.08) {
        const capThick = hLen <= 0.35 ? 1.02 : 1.08;
        const hairCap = new THREE.Mesh(
          new THREE.SphereGeometry(0.166, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52),
          hairMat
        );
        hairCap.scale.set(0.92 * capThick, 1.04 * capThick, 0.98 * capThick);
        hairCap.rotation.x = -0.34;
        hairCap.position.set(0, 1.495, -0.025);
        hairCap.castShadow = true;
        group.add(hairCap);

        // Back / side length for medium-to-long hair
        if (hLen > 0.45) {
          const dropH = (hLen - 0.35) * 0.46;
          const backHair = new THREE.Mesh(
            new THREE.CylinderGeometry(
              0.145,
              isFemale ? 0.165 : 0.15,
              dropH,
              24,
              1,
              false,
              Math.PI * 0.55,
              Math.PI * 0.9
            ),
            hairMat
          );
          backHair.position.set(0, 1.46 - dropH / 2, -0.02);
          group.add(backHair);
        }
      }
    }
  }

  // Optional Pillbox Hat
  if (uniform.pillboxHat) {
    const hatMat = new THREE.MeshStandardMaterial({
      color: uniform.pillboxHatColor ?? uniform.topColor,
      roughness: 0.72,
    });
    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.155, 0.095, 32),
      hatMat
    );
    hat.position.set(0, 1.65, -0.01);
    hat.castShadow = true;
    group.add(hat);
  }

  // Smooth Cylindrical Legs, Pants/Skirt & Rounded Footwear
  const bLen = Math.max(0.35, Math.min(1.0, uniform.bottomLength));
  const isSkirt = uniform.style === 'shirt_skirt' || uniform.style === 'dress';

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.105, 0.64, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.105, 0.64, 0);

  const buildLeg = (legGrp: THREE.Group, isLeft: boolean) => {
    if (showBody) {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.056, 0.58, 24),
        skinMat
      );
      leg.position.set(0, -0.3, 0);
      leg.castShadow = true;
      legGrp.add(leg);
    }

    if (uniform.leggings) {
      const legging = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.062, 0.55, 24),
        leggingsMat
      );
      legging.position.set(0, -0.28, 0);
      legGrp.add(legging);
    }

    if (uniform.legcuffs) {
      const shackle = new THREE.Mesh(
        new THREE.TorusGeometry(0.07, 0.014, 12, 24),
        cuffMat
      );
      shackle.rotation.x = Math.PI / 2;
      shackle.position.set(0, -0.5, 0);
      legGrp.add(shackle);
    }

    if (!isSkirt) {
      const pantH = 0.55 * bLen;
      const pant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.074, pantH, 24),
        bottomMat
      );
      pant.position.set(0, -pantH / 2, 0);
      pant.castShadow = true;
      legGrp.add(pant);

      if (isLeft && uniform.textPlacement === 'leg' && uniform.text.trim().length > 0) {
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
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.08), decalMat);
        decal.position.set(0, -pantH * 0.45, 0.082);
        legGrp.add(decal);
      }
    }

    // Footwear
    if (uniform.footwear === 'shoes' || uniform.footwear === 'boots') {
      const h = uniform.footwear === 'boots' ? 0.22 : 0.09;
      const y = uniform.footwear === 'boots' ? -0.49 : -0.56;
      const sole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.076, 0.078, h, 24),
        footMat
      );
      sole.position.set(0, y, 0.01);
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), footMat);
      toe.scale.set(0.95, 0.65, 1.45);
      toe.position.set(0, -0.57, 0.075);
      legGrp.add(sole, toe);
    } else if (uniform.footwear === 'socks') {
      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.064, 0.14, 24),
        footMat
      );
      sock.position.set(0, -0.53, 0.01);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.064, 18, 14), footMat);
      foot.scale.set(0.95, 0.55, 1.35);
      foot.position.set(0, -0.58, 0.05);
      legGrp.add(sock, foot);
    } else if (uniform.footwear === 'sandals') {
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.24), footMat);
      sole.position.set(0, -0.605, 0.03);
      const strap = new THREE.Mesh(
        new THREE.TorusGeometry(0.058, 0.015, 12, 24, Math.PI),
        footMat
      );
      strap.position.set(0, -0.58, 0.06);
      legGrp.add(sole, strap);
    }
  };

  buildLeg(leftLeg, true);
  buildLeg(rightLeg, false);
  group.add(leftLeg, rightLeg);

  if (uniform.legcuffs) {
    const legChain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.22, 14),
      cuffMat
    );
    legChain.rotation.z = Math.PI / 2;
    legChain.position.set(0, 0.14, 0);
    group.add(legChain);
  }

  if (isSkirt) {
    // Sleek contoured oval skirt (not a wide Dalek cone)
    const skirtH = 0.54 * bLen;
    const skirtGeo = new THREE.CylinderGeometry(0.18, 0.21 + bLen * 0.05, skirtH, 32);
    const skirt = new THREE.Mesh(skirtGeo, bottomMat);
    skirt.scale.set(1.06, 1, 0.68);
    skirt.position.set(0, 0.64 - skirtH / 2, 0);
    skirt.castShadow = true;
    group.add(skirt);
  }

  return { group, leftLeg, rightLeg };
}
