import * as THREE from 'three';

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor = true,
  anisotropy = 8
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBumpFromCanvas(srcCanvas: HTMLCanvasElement, contrast = 2.0): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const [bc, bx] = makeCanvas(w);
  bx.drawImage(srcCanvas, 0, 0);
  const img = bx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = Math.max(0, Math.min(255, Math.round(128 + (lum - 128) * contrast)));
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  bx.putImageData(img, 0, 0);
  return finalizeTex(bc, false, 8);
}

export interface ModelTextures {
  brushedMetal: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  paintedMetal: THREE.CanvasTexture;
  paintedMetalBump: THREE.CanvasTexture;
  woodGrain: THREE.CanvasTexture;
  woodGrainBump: THREE.CanvasTexture;
  fabricWeave: THREE.CanvasTexture;
  fabricWeaveBump: THREE.CanvasTexture;
  mattressTicking: THREE.CanvasTexture;
  mattressTickingBump: THREE.CanvasTexture;
  polymer: THREE.CanvasTexture;
  polymerBump: THREE.CanvasTexture;
  leather: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  ceramic: THREE.CanvasTexture;
  ceramicBump: THREE.CanvasTexture;
  concreteSlab: THREE.CanvasTexture;
  concreteSlabBump: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  waterRippleBump: THREE.CanvasTexture;
  waterCaustics: THREE.CanvasTexture;
  soil: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  foliageBump: THREE.CanvasTexture;
  skin: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  hair: THREE.CanvasTexture;
  hairBump: THREE.CanvasTexture;
}

let cached: ModelTextures | null = null;

/**
 * High-luminance neutral procedural diffuse + bump maps for all 3D furniture,
 * door, window, and fixture models. Neutral luminance (~230-252) preserves true
 * tint colors while giving every face rich tactile surface detail.
 */
export function getModelTextures(): ModelTextures {
  if (cached) return cached;

  const HD = 512;
  const MD = 256;

  // Deterministic pseudo-random helper so textures look crisp & consistent
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 1. Brushed Stainless Steel (directional streaks + micro-scratches)
  const [bmC, bmX] = makeCanvas(HD);
  bmX.fillStyle = '#efefef';
  bmX.fillRect(0, 0, HD, HD);
  for (let i = 0; i < 2400; i++) {
    const y = Math.floor(rand() * HD);
    const len = 40 + rand() * 240;
    const x = rand() * HD;
    bmX.fillStyle =
      i % 3 === 0
        ? 'rgba(255,255,255,0.28)'
        : i % 3 === 1
        ? 'rgba(195,202,212,0.24)'
        : 'rgba(165,174,186,0.16)';
    bmX.fillRect(x, y, len, 1);
    if (x + len > HD) bmX.fillRect(x - HD, y, len, 1);
  }
  for (let i = 0; i < 26; i++) {
    const x = rand() * HD;
    const y = rand() * HD;
    bmX.strokeStyle = 'rgba(155,162,172,0.14)';
    bmX.lineWidth = 1;
    bmX.beginPath();
    bmX.moveTo(x, y);
    bmX.lineTo(x + (rand() - 0.5) * 90, y + (rand() - 0.5) * 28);
    bmX.stroke();
  }
  const brushedMetal = finalizeTex(bmC, true);
  const brushedMetalBump = makeBumpFromCanvas(bmC, 2.8);

  // 2. Painted Powder-Coated / Hammered Industrial Metal
  const [pmC, pmX] = makeCanvas(HD);
  pmX.fillStyle = '#ebebeb';
  pmX.fillRect(0, 0, HD, HD);
  for (let i = 0; i < 4200; i++) {
    const r = 1.2 + rand() * 3.2;
    pmX.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(170,175,185,0.14)';
    pmX.beginPath();
    pmX.arc(rand() * HD, rand() * HD, r, 0, Math.PI * 2);
    pmX.fill();
  }
  pmX.strokeStyle = 'rgba(145,152,162,0.24)';
  pmX.lineWidth = 6;
  pmX.strokeRect(3, 3, HD - 6, HD - 6);
  const paintedMetal = finalizeTex(pmC, true);
  const paintedMetalBump = makeBumpFromCanvas(pmC, 2.6);

  // 3. Organic Wood Grain (wavy hardwood fibers, subtle laminated strips & pores)
  const [wgC, wgX] = makeCanvas(HD);
  wgX.fillStyle = '#ece8e2';
  wgX.fillRect(0, 0, HD, HD);
  const stripCount = 4;
  const stripW = HD / stripCount;
  for (let s = 0; s < stripCount; s++) {
    const tone = 228 + (s % 2 === 0 ? 12 : -4) + Math.floor(rand() * 10);
    wgX.fillStyle = `rgb(${tone},${tone - 3},${tone - 7})`;
    wgX.fillRect(s * stripW, 0, stripW, HD);
    // Wavy grain lines running vertically along each plank
    for (let g = 0; g < 34; g++) {
      const gx = s * stripW + rand() * stripW;
      const amp = 2 + rand() * 6;
      const freq = 0.012 + rand() * 0.018;
      const phase = rand() * Math.PI * 2;
      wgX.strokeStyle =
        g % 3 === 0
          ? 'rgba(145,128,108,0.26)'
          : g % 3 === 1
          ? 'rgba(120,104,86,0.18)'
          : 'rgba(255,252,246,0.24)';
      wgX.lineWidth = 1 + rand() * 2.2;
      wgX.beginPath();
      for (let y = 0; y <= HD; y += 16) {
        const px = gx + Math.sin(y * freq + phase) * amp;
        if (y === 0) wgX.moveTo(px, y);
        else wgX.lineTo(px, y);
      }
      wgX.stroke();
    }
    // Fine wood pores
    for (let p = 0; p < 180; p++) {
      wgX.fillStyle = 'rgba(110,92,72,0.18)';
      wgX.fillRect(s * stripW + rand() * stripW, rand() * HD, 1.5, 4 + rand() * 8);
    }
    // Subtle plank join seam
    wgX.fillStyle = 'rgba(95,80,65,0.22)';
    wgX.fillRect(s * stripW, 0, 2, HD);
  }
  const woodGrain = finalizeTex(wgC, true);
  const woodGrainBump = makeBumpFromCanvas(wgC, 2.8);

  // 4. Woven Cotton/Wool Fabric (crisp cross-hatch threads + soft fold shading)
  const [fwC, fwX] = makeCanvas(HD);
  fwX.fillStyle = '#eeeeee';
  fwX.fillRect(0, 0, HD, HD);
  for (let i = 0; i < HD; i += 8) {
    fwX.fillStyle = i % 16 === 0 ? 'rgba(255,255,255,0.24)' : 'rgba(165,168,175,0.18)';
    fwX.fillRect(0, i, HD, 3);
    fwX.fillStyle = i % 16 === 0 ? 'rgba(168,172,180,0.18)' : 'rgba(255,255,255,0.22)';
    fwX.fillRect(i, 0, 3, HD);
  }
  // Soft diagonal fold shadows
  for (let f = 0; f < 10; f++) {
    const grad = fwX.createLinearGradient(0, f * 52, 0, f * 52 + 52);
    grad.addColorStop(0, 'rgba(255,255,255,0.1)');
    grad.addColorStop(0.5, 'rgba(145,150,160,0.14)');
    grad.addColorStop(1, 'rgba(255,255,255,0.1)');
    fwX.fillStyle = grad;
    fwX.fillRect(0, f * 52, HD, 52);
  }
  const fabricWeave = finalizeTex(fwC, true);
  const fabricWeaveBump = makeBumpFromCanvas(fwC, 3.0);

  // 5. Institutional Quilted Mattress Ticking (pinstripes + diamond quilting)
  const [mtC, mtX] = makeCanvas(HD);
  mtX.fillStyle = '#f4f5f7';
  mtX.fillRect(0, 0, HD, HD);
  // Subtle institutional neutral pinstripe
  for (let x = 0; x < HD; x += 32) {
    mtX.fillStyle = 'rgba(175,186,204,0.34)';
    mtX.fillRect(x, 0, 8, HD);
    mtX.fillStyle = 'rgba(195,204,218,0.2)';
    mtX.fillRect(x + 14, 0, 3, HD);
  }
  // Diamond tuft stitch lines
  mtX.strokeStyle = 'rgba(150,158,172,0.32)';
  mtX.lineWidth = 2;
  const qStep = 64;
  for (let d = -HD; d < HD * 2; d += qStep) {
    mtX.beginPath();
    mtX.moveTo(d, 0);
    mtX.lineTo(d + HD, HD);
    mtX.stroke();
    mtX.beginPath();
    mtX.moveTo(d, HD);
    mtX.lineTo(d + HD, 0);
    mtX.stroke();
  }
  // Tuft dimples
  for (let y = 0; y < HD; y += qStep) {
    for (let x = 0; x < HD; x += qStep) {
      mtX.fillStyle = 'rgba(140,148,162,0.36)';
      mtX.beginPath();
      mtX.arc(x, y, 4.5, 0, Math.PI * 2);
      mtX.fill();
    }
  }
  const mattressTicking = finalizeTex(mtC, true);
  const mattressTickingBump = makeBumpFromCanvas(mtC, 2.8);

  // 6. Molded Matte Polymer / Plastic Stipple
  const [plC, plX] = makeCanvas(HD);
  plX.fillStyle = '#efefef';
  plX.fillRect(0, 0, HD, HD);
  for (let i = 0; i < 6500; i++) {
    plX.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(182,188,196,0.16)';
    plX.fillRect(rand() * HD, rand() * HD, 2.2, 2.2);
  }
  const polymer = finalizeTex(plC, true);
  const polymerBump = makeBumpFromCanvas(plC, 2.4);

  // 7. Pebbled Upholstery Leather + Subtle Edge Stitch
  const [leC, leX] = makeCanvas(HD);
  leX.fillStyle = '#e8e8e8';
  leX.fillRect(0, 0, HD, HD);
  for (let i = 0; i < 3800; i++) {
    const rx = 2.5 + rand() * 3.5;
    const ry = 2 + rand() * 3;
    leX.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(155,155,162,0.22)';
    leX.beginPath();
    leX.ellipse(rand() * HD, rand() * HD, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    leX.fill();
  }
  const leather = finalizeTex(leC, true);
  const leatherBump = makeBumpFromCanvas(leC, 3.0);

  // 8. Enameled Ceramic / Porcelain Glaze
  const [ceC, ceX] = makeCanvas(HD);
  ceX.fillStyle = '#f8f9fa';
  ceX.fillRect(0, 0, HD, HD);
  for (let i = 0; i < 1600; i++) {
    ceX.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.24)' : 'rgba(205,212,222,0.16)';
    ceX.beginPath();
    ceX.arc(rand() * HD, rand() * HD, 1 + rand() * 4, 0, Math.PI * 2);
    ceX.fill();
  }
  const ceramic = finalizeTex(ceC, true);
  const ceramicBump = makeBumpFromCanvas(ceC, 1.8);

  // 9. Precast Concrete Slab (balanced architectural wash & fine mineral grain)
  const [csC, csX] = makeCanvas(HD);
  csX.fillStyle = '#eceef0';
  csX.fillRect(0, 0, HD, HD);
  for (let i = 0; i < 32; i++) {
    const px = rand() * HD;
    const py = rand() * HD;
    const r = 34 + rand() * 58;
    const gr = csX.createRadialGradient(px, py, 2, px, py, r);
    gr.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.095)' : 'rgba(130,136,146,0.095)');
    gr.addColorStop(1, 'rgba(236,238,240,0)');
    csX.fillStyle = gr;
    csX.beginPath();
    csX.arc(px, py, r, 0, Math.PI * 2);
    csX.fill();
  }
  for (let i = 0; i < 2800; i++) {
    csX.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.095)' : 'rgba(115,122,132,0.095)';
    const sz = 1.8 + (i % 3) * 0.2;
    csX.fillRect(rand() * HD, rand() * HD, sz, sz);
  }
  const concreteSlab = finalizeTex(csC, true);
  const concreteSlabBump = makeBumpFromCanvas(csC, 1.45);

  // 10. Crystal-Clear Water Surface Ripples + Underwater Caustics (256x256)
  const [waC, waX] = makeCanvas(MD);
  waX.fillStyle = '#e0f4ff';
  waX.fillRect(0, 0, MD, MD);
  // Soft seamless undulating sheen bands
  for (let y = 0; y < MD; y += 2) {
    const wave = Math.sin((y / MD) * Math.PI * 6) * 0.5 + 0.5;
    waX.fillStyle = `rgba(255,255,255,${(wave * 0.14).toFixed(3)})`;
    waX.fillRect(0, y, MD, 2);
  }
  for (let i = 0; i < 36; i++) {
    const wx = rand() * MD;
    const wy = rand() * MD;
    const r = 12 + rand() * 34;
    waX.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.52)' : 'rgba(120,195,235,0.28)';
    waX.lineWidth = 1.6 + rand() * 2.2;
    for (const ox of [-MD, 0, MD]) {
      for (const oy of [-MD, 0, MD]) {
        if (wx + ox < -r || wx + ox > MD + r || wy + oy < -r || wy + oy > MD + r) continue;
        waX.beginPath();
        waX.ellipse(wx + ox, wy + oy, r, r * 0.42, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
        waX.stroke();
      }
    }
  }
  const waterRipple = finalizeTex(waC, true, 4);
  const waterRippleBump = makeBumpFromCanvas(waC, 2.2);

  // Sunlit underwater caustic web on deep turquoise bed
  const [caC, caX] = makeCanvas(MD);
  caX.fillStyle = '#0e5a78';
  caX.fillRect(0, 0, MD, MD);
  for (let i = 0; i < 40; i++) {
    const cx0 = rand() * MD;
    const cy0 = rand() * MD;
    const r = 16 + rand() * 28;
    const gr = caX.createRadialGradient(cx0, cy0, 2, cx0, cy0, r);
    gr.addColorStop(0, 'rgba(34,211,238,0.16)');
    gr.addColorStop(1, 'rgba(14,90,120,0)');
    caX.fillStyle = gr;
    caX.beginPath();
    caX.arc(cx0, cy0, r, 0, Math.PI * 2);
    caX.fill();
  }
  for (let i = 0; i < 54; i++) {
    const vx = rand() * MD;
    const vy = rand() * MD;
    const r = 12 + rand() * 24;
    caX.strokeStyle = i % 3 === 0 ? 'rgba(207,250,254,0.48)' : 'rgba(103,232,249,0.34)';
    caX.lineWidth = 1.8 + rand() * 1.6;
    for (const ox of [-MD, 0, MD]) {
      for (const oy of [-MD, 0, MD]) {
        if (vx + ox < -r || vx + ox > MD + r || vy + oy < -r || vy + oy > MD + r) continue;
        caX.beginPath();
        caX.arc(vx + ox, vy + oy, r, 0, Math.PI * 2);
        caX.stroke();
      }
    }
  }
  const waterCaustics = finalizeTex(caC, true, 4);

  // 11. Tilled Soil (256x256)
  const [soC, soX] = makeCanvas(MD);
  soX.fillStyle = '#dfd8d0';
  soX.fillRect(0, 0, MD, MD);
  for (let y = 0; y < MD; y += 24) {
    soX.fillStyle = 'rgba(140,126,112,0.32)';
    soX.fillRect(0, y, MD, 8);
    soX.fillStyle = 'rgba(255,248,240,0.22)';
    soX.fillRect(0, y + 8, MD, 6);
  }
  for (let i = 0; i < 2400; i++) {
    soX.fillStyle = i % 2 === 0 ? 'rgba(110,95,82,0.28)' : 'rgba(230,222,212,0.24)';
    soX.fillRect(rand() * MD, rand() * MD, 2.5, 2.5);
  }
  const soil = finalizeTex(soC, true, 4);
  const soilBump = makeBumpFromCanvas(soC, 3.0);

  // 12. Layered Foliage Clusters (256x256)
  const [foC, foX] = makeCanvas(MD);
  foX.fillStyle = '#dce2d8';
  foX.fillRect(0, 0, MD, MD);
  for (let i = 0; i < 520; i++) {
    foX.fillStyle =
      i % 3 === 0
        ? 'rgba(255,255,255,0.28)'
        : i % 3 === 1
        ? 'rgba(155,172,145,0.32)'
        : 'rgba(122,138,112,0.24)';
    foX.beginPath();
    foX.ellipse(rand() * MD, rand() * MD, 4 + rand() * 8, 2.5 + rand() * 5, rand() * Math.PI, 0, Math.PI * 2);
    foX.fill();
  }
  const foliage = finalizeTex(foC, true, 4);
  const foliageBump = makeBumpFromCanvas(foC, 3.0);

  // 13. Neutral Organic Skin Micro-Pore Grain (256x256)
  const [skC, skX] = makeCanvas(MD);
  skX.fillStyle = '#f5f2ef';
  skX.fillRect(0, 0, MD, MD);
  // Subtle organic mottling
  for (let i = 0; i < 160; i++) {
    const r = 8 + rand() * 20;
    const x = rand() * MD;
    const y = rand() * MD;
    const isWarm = i % 2 === 0;
    skX.fillStyle = isWarm ? 'rgba(232,218,210,0.16)' : 'rgba(255,253,250,0.18)';
    skX.beginPath();
    skX.arc(x, y, r, 0, Math.PI * 2);
    skX.fill();
  }
  // Fine micro-pore texture
  for (let i = 0; i < 3600; i++) {
    const dark = rand() > 0.42;
    skX.fillStyle = dark ? 'rgba(186,174,166,0.18)' : 'rgba(255,254,252,0.22)';
    const sz = 1 + rand() * 1.4;
    skX.fillRect(rand() * MD, rand() * MD, sz, sz);
  }
  const skin = finalizeTex(skC, true, 4);
  const skinBump = makeBumpFromCanvas(skC, 1.8);

  // 14. Neutral Combed Hair Strands (256x256)
  const [hrC, hrX] = makeCanvas(MD);
  hrX.fillStyle = '#ebebeb';
  hrX.fillRect(0, 0, MD, MD);
  for (let x = 0; x < MD; x++) {
    const wave = Math.sin(x * 0.45) * 8 + (rand() - 0.5) * 14;
    const v = Math.max(205, Math.min(254, Math.round(234 + wave)));
    hrX.fillStyle = `rgb(${v},${v},${v})`;
    hrX.fillRect(x, 0, 1, MD);
  }
  // Fine layered strand highlights and shadows
  for (let i = 0; i < 480; i++) {
    const x = rand() * MD;
    const y = rand() * MD;
    const len = 28 + rand() * 90;
    hrX.strokeStyle =
      i % 3 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(155,155,155,0.28)';
    hrX.lineWidth = 0.8 + rand() * 1.3;
    hrX.beginPath();
    hrX.moveTo(x, y);
    hrX.quadraticCurveTo(x + (rand() - 0.5) * 3.5, y + len * 0.5, x + (rand() - 0.5) * 2.5, y + len);
    hrX.stroke();
  }
  // Wrap-around soft horizontal sheen band
  const hrGrad = hrX.createLinearGradient(0, 0, 0, MD);
  hrGrad.addColorStop(0, 'rgba(255,255,255,0.0)');
  hrGrad.addColorStop(0.32, 'rgba(255,255,255,0.22)');
  hrGrad.addColorStop(0.55, 'rgba(200,200,200,0.08)');
  hrGrad.addColorStop(0.82, 'rgba(255,255,255,0.16)');
  hrGrad.addColorStop(1, 'rgba(255,255,255,0.0)');
  hrX.fillStyle = hrGrad;
  hrX.fillRect(0, 0, MD, MD);
  const hair = finalizeTex(hrC, true, 4);
  const hairBump = makeBumpFromCanvas(hrC, 2.8);

  cached = {
    brushedMetal,
    brushedMetalBump,
    paintedMetal,
    paintedMetalBump,
    woodGrain,
    woodGrainBump,
    fabricWeave,
    fabricWeaveBump,
    mattressTicking,
    mattressTickingBump,
    polymer,
    polymerBump,
    leather,
    leatherBump,
    ceramic,
    ceramicBump,
    concreteSlab,
    concreteSlabBump,
    waterRipple,
    waterRippleBump,
    waterCaustics,
    soil,
    soilBump,
    foliage,
    foliageBump,
    skin,
    skinBump,
    hair,
    hairBump,
  };
  return cached;
}
