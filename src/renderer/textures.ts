import * as THREE from 'three';

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeat = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBumpTexture(srcCanvas: HTMLCanvasElement, contrast = 1.6): THREE.CanvasTexture {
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
  return finalizeTexture(bc, 1, false);
}

export interface PrisonTextures {
  grass: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  gravel: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  tile: THREE.CanvasTexture;
  tileBump: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  yard: THREE.CanvasTexture;
  yardBump: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  stoneBrick: THREE.CanvasTexture;
  stoneBrickBump: THREE.CanvasTexture;
  metal: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  concreteWall: THREE.CanvasTexture;
  concreteWallBump: THREE.CanvasTexture;
}

export function createPrisonTextures(): PrisonTextures {
  // Rich organic seamless 512x512 natural terrain textures (untinted, blended across blocks via TSL splat shader)
  const NAT = 512;

  // Grass (layered meadow greens + fine blades, seamless modulo wrapping)
  const [gc, gx] = makeCanvas(NAT);
  gx.fillStyle = '#44693a';
  gx.fillRect(0, 0, NAT, NAT);
  for (let i = 0; i < 900; i++) {
    const px = Math.random() * NAT;
    const py = Math.random() * NAT;
    const r = 5 + Math.random() * 14;
    gx.fillStyle =
      i % 4 === 0
        ? 'rgba(79, 120, 65, 0.35)'
        : i % 4 === 1
        ? 'rgba(57, 90, 49, 0.35)'
        : i % 4 === 2
        ? 'rgba(90, 132, 72, 0.28)'
        : 'rgba(108, 123, 70, 0.2)';
    for (const ox of [-NAT, 0, NAT]) {
      for (const oy of [-NAT, 0, NAT]) {
        if (px + ox < -r || px + ox > NAT + r || py + oy < -r || py + oy > NAT + r) continue;
        gx.beginPath();
        gx.arc(px + ox, py + oy, r, 0, Math.PI * 2);
        gx.fill();
      }
    }
  }
  for (let i = 0; i < 5200; i++) {
    gx.fillStyle =
      i % 5 === 0
        ? '#5a8448'
        : i % 5 === 1
        ? '#4f7841'
        : i % 5 === 2
        ? '#395a31'
        : i % 5 === 3
        ? '#6c7b46'
        : '#3e6235';
    const x = Math.random() * NAT;
    const y = Math.random() * NAT;
    gx.fillRect(x, y, 1.8, 3 + Math.random() * 3.5);
  }
  const grass = finalizeTexture(gc);

  // Bare Dirt (warm loamy soil, organic clods & pebble flecks)
  const [dc, dx] = makeCanvas(NAT);
  dx.fillStyle = '#6c4e36';
  dx.fillRect(0, 0, NAT, NAT);
  for (let i = 0; i < 760; i++) {
    const px = Math.random() * NAT;
    const py = Math.random() * NAT;
    const r = 6 + Math.random() * 15;
    dx.fillStyle =
      i % 4 === 0
        ? 'rgba(122, 90, 64, 0.34)'
        : i % 4 === 1
        ? 'rgba(92, 65, 45, 0.34)'
        : i % 4 === 2
        ? 'rgba(134, 100, 72, 0.25)'
        : 'rgba(78, 55, 38, 0.3)';
    for (const ox of [-NAT, 0, NAT]) {
      for (const oy of [-NAT, 0, NAT]) {
        if (px + ox < -r || px + ox > NAT + r || py + oy < -r || py + oy > NAT + r) continue;
        dx.beginPath();
        dx.arc(px + ox, py + oy, r, 0, Math.PI * 2);
        dx.fill();
      }
    }
  }
  for (let i = 0; i < 4200; i++) {
    dx.fillStyle =
      i % 4 === 0 ? '#7a5a40' : i % 4 === 1 ? '#5c412d' : i % 4 === 2 ? '#866448' : '#4e3726';
    dx.fillRect(Math.random() * NAT, Math.random() * NAT, 2.5, 2.5);
  }
  const dirt = finalizeTexture(dc);

  // Bare Stone / Bedrock (natural limestone & slate patches + sharp fractures)
  const [stc, stx] = makeCanvas(NAT);
  stx.fillStyle = '#75706a';
  stx.fillRect(0, 0, NAT, NAT);
  for (let i = 0; i < 680; i++) {
    const px = Math.random() * NAT;
    const py = Math.random() * NAT;
    const r = 8 + Math.random() * 18;
    stx.fillStyle =
      i % 4 === 0
        ? 'rgba(132, 126, 119, 0.36)'
        : i % 4 === 1
        ? 'rgba(102, 97, 91, 0.36)'
        : i % 4 === 2
        ? 'rgba(87, 83, 78, 0.32)'
        : 'rgba(148, 141, 132, 0.22)';
    for (const ox of [-NAT, 0, NAT]) {
      for (const oy of [-NAT, 0, NAT]) {
        if (px + ox < -r || px + ox > NAT + r || py + oy < -r || py + oy > NAT + r) continue;
        stx.beginPath();
        stx.arc(px + ox, py + oy, r, 0, Math.PI * 2);
        stx.fill();
      }
    }
  }
  for (let i = 0; i < 3600; i++) {
    stx.fillStyle = i % 3 === 0 ? '#847e77' : i % 3 === 1 ? '#66615b' : '#57534e';
    stx.fillRect(Math.random() * NAT, Math.random() * NAT, 3, 2.5);
  }
  stx.strokeStyle = 'rgba(40, 36, 32, 0.2)';
  stx.lineWidth = 1.6;
  for (let c = 0; c < 14; c++) {
    const sx = Math.random() * NAT;
    const sy = Math.random() * NAT;
    stx.beginPath();
    stx.moveTo(sx, sy);
    stx.lineTo(sx + (Math.random() - 0.5) * 86, sy + (Math.random() - 0.5) * 86);
    stx.lineTo(sx + (Math.random() - 0.5) * 140, sy + (Math.random() - 0.5) * 140);
    stx.stroke();
  }
  const stone = finalizeTexture(stc);

  // Sand (warm golden-tan quartz sand with subtle wind ripples)
  const [sac, sax] = makeCanvas(NAT);
  sax.fillStyle = '#d6be8a';
  sax.fillRect(0, 0, NAT, NAT);
  for (let i = 0; i < 720; i++) {
    const px = Math.random() * NAT;
    const py = Math.random() * NAT;
    const r = 8 + Math.random() * 20;
    sax.fillStyle =
      i % 3 === 0
        ? 'rgba(226, 204, 155, 0.34)'
        : i % 3 === 1
        ? 'rgba(199, 174, 122, 0.34)'
        : 'rgba(184, 158, 108, 0.24)';
    for (const ox of [-NAT, 0, NAT]) {
      for (const oy of [-NAT, 0, NAT]) {
        if (px + ox < -r || px + ox > NAT + r || py + oy < -r || py + oy > NAT + r) continue;
        sax.beginPath();
        sax.ellipse(px + ox, py + oy, r * 1.35, r * 0.65, 0.25, 0, Math.PI * 2);
        sax.fill();
      }
    }
  }
  for (let i = 0; i < 5400; i++) {
    sax.fillStyle =
      i % 4 === 0 ? '#ebd9ae' : i % 4 === 1 ? '#bfa472' : i % 4 === 2 ? '#e2cc9b' : '#c7ae7a';
    sax.fillRect(Math.random() * NAT, Math.random() * NAT, 2, 2);
  }
  const sand = finalizeTexture(sac);

  // Gravel (crushed multi-tone pebbles with shaded gaps)
  const [grc, grx] = makeCanvas(NAT);
  grx.fillStyle = '#8f8d88';
  grx.fillRect(0, 0, NAT, NAT);
  for (let i = 0; i < 2400; i++) {
    const px = Math.random() * NAT;
    const py = Math.random() * NAT;
    const rx = 3 + Math.random() * 6;
    const ry = 2.4 + Math.random() * 4.8;
    const ang = Math.random() * Math.PI;
    grx.fillStyle =
      i % 5 === 0
        ? '#a3a09a'
        : i % 5 === 1
        ? '#787671'
        : i % 5 === 2
        ? '#64625e'
        : i % 5 === 3
        ? '#b4b0a8'
        : '#85827d';
    for (const ox of [-NAT, 0, NAT]) {
      for (const oy of [-NAT, 0, NAT]) {
        if (px + ox < -8 || px + ox > NAT + 8 || py + oy < -8 || py + oy > NAT + 8) continue;
        grx.beginPath();
        grx.ellipse(px + ox, py + oy, rx, ry, ang, 0, Math.PI * 2);
        grx.fill();
      }
    }
  }
  for (let i = 0; i < 2000; i++) {
    grx.fillStyle = i % 2 === 0 ? 'rgba(75, 73, 70, 0.45)' : 'rgba(195, 191, 184, 0.32)';
    grx.fillRect(Math.random() * NAT, Math.random() * NAT, 2.2, 2.2);
  }
  const gravel = finalizeTexture(grc);

  // Neutral high-luminance grayscale 512x512 detail maps for tintable floors & walls + matching bump maps
  const HD = 512;

  // Concrete (balanced architectural trowel wash, fine aggregate, crisp expansion joint)
  const [cc, cx] = makeCanvas(HD);
  cx.fillStyle = '#eceef1';
  cx.fillRect(0, 0, HD, HD);
  for (let i = 0; i < 36; i++) {
    const px = Math.random() * HD;
    const py = Math.random() * HD;
    const r = 32 + Math.random() * 58;
    const gr = cx.createRadialGradient(px, py, 2, px, py, r);
    const col = i % 2 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(130,138,148,0.095)';
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(236,238,241,0)');
    cx.fillStyle = gr;
    cx.beginPath();
    cx.arc(px, py, r, 0, Math.PI * 2);
    cx.fill();
  }
  // Delicate hairline trowel scuffs
  cx.strokeStyle = 'rgba(90,96,108,0.06)';
  cx.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const sx = Math.random() * HD;
    const sy = Math.random() * HD;
    cx.beginPath();
    cx.arc(sx, sy, 28 + Math.random() * 44, Math.random() * Math.PI, Math.random() * Math.PI + 1.1);
    cx.stroke();
  }
  for (let i = 0; i < 3200; i++) {
    cx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(115,122,132,0.10)';
    const sz = 1.8 + (i % 3) * 0.2;
    cx.fillRect(Math.random() * HD, Math.random() * HD, sz, sz);
  }
  cx.strokeStyle = 'rgba(0,0,0,0.14)';
  cx.lineWidth = 3;
  cx.strokeRect(1.5, 1.5, HD - 3, HD - 3);
  cx.strokeStyle = 'rgba(255,255,255,0.14)';
  cx.lineWidth = 1;
  cx.strokeRect(3.5, 3.5, HD - 7, HD - 7);
  const concrete = finalizeTexture(cc);
  const concreteBump = makeBumpTexture(cc, 1.45);

  // Floor Tile (crisp ceramic tiles with recessed grout bevels & subtle sheen variation)
  const [tc, tx] = makeCanvas(HD);
  tx.fillStyle = '#f6f6f6';
  tx.fillRect(0, 0, HD, HD);
  const step = 128;
  for (let y = 0; y < HD; y += step) {
    for (let x = 0; x < HD; x += step) {
      tx.fillStyle = (x / step + y / step) % 2 === 0 ? '#ffffff' : '#ececec';
      tx.fillRect(x, y, step, step);
      tx.strokeStyle = 'rgba(255,255,255,0.55)';
      tx.lineWidth = 3;
      tx.strokeRect(x + 4, y + 4, step - 8, step - 8);
      tx.strokeStyle = '#bebebe';
      tx.lineWidth = 5;
      tx.strokeRect(x, y, step, step);
    }
  }
  for (let i = 0; i < 1200; i++) {
    tx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(180,180,180,0.08)';
    tx.fillRect(Math.random() * HD, Math.random() * HD, 3, 3);
  }
  const tile = finalizeTexture(tc);
  const tileBump = makeBumpTexture(tc, 2.4);

  // Wood Floor (planks with fine wood grain fibers & plank seams)
  const [wc, wx] = makeCanvas(HD);
  wx.fillStyle = '#f2f2f2';
  wx.fillRect(0, 0, HD, HD);
  const plankH = 64;
  for (let y = 0; y < HD; y += plankH) {
    const shade = (y / plankH) % 3 === 0 ? '#ffffff' : (y / plankH) % 3 === 1 ? '#ececec' : '#e4e4e4';
    wx.fillStyle = shade;
    wx.fillRect(0, y, HD, plankH - 3);
    // Fine grain lines
    for (let g = 0; g < 18; g++) {
      const gy = y + 3 + Math.random() * (plankH - 8);
      wx.fillStyle = g % 2 === 0 ? 'rgba(140,140,140,0.11)' : 'rgba(255,255,255,0.16)';
      wx.fillRect(0, gy, HD, 1 + Math.random() * 1.5);
    }
    // Staggered cross-seam
    const sx = ((y / plankH) * 192 + 96) % HD;
    wx.fillStyle = '#b4b4b4';
    wx.fillRect(sx, y, 3, plankH);
    // Horizontal plank groove
    wx.fillStyle = '#aeaeae';
    wx.fillRect(0, y + plankH - 3, HD, 3);
  }
  const wood = finalizeTexture(wc);
  const woodBump = makeBumpTexture(wc, 2.2);

  // Yard Tarmac (neutral high-luminance asphalt aggregate so white tarmac stays bright white)
  const [yc, yx] = makeCanvas(HD);
  yx.fillStyle = '#f2f2f2';
  yx.fillRect(0, 0, HD, HD);
  for (let i = 0; i < 6500; i++) {
    yx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#dcdcdc' : '#cccccc';
    yx.fillRect(Math.random() * HD, Math.random() * HD, 2.5 + Math.random() * 2, 2.5);
  }
  const yard = finalizeTexture(yc);
  const yardBump = makeBumpTexture(yc, 2.3);

  // Brick Wall (neutral base so wallColor tints cleanly, crisp mortar courses)
  const [bc, bx] = makeCanvas(HD);
  bx.fillStyle = '#d8d8dc';
  bx.fillRect(0, 0, HD, HD);
  const brickH = 64;
  const brickW = 128;
  for (let row = 0; row < HD / brickH; row++) {
    const y = row * brickH;
    const offset = row % 2 === 0 ? 0 : brickW / 2;
    for (let x = -brickW; x < HD + brickW; x += brickW) {
      const tone = ((row * 7 + Math.floor(x / brickW) * 13) % 5) * 6;
      const lum = 206 + tone;
      bx.fillStyle = `rgb(${lum},${lum},${lum + 2})`;
      bx.fillRect(x + offset + 3, y + 3, brickW - 6, brickH - 6);
    }
    bx.fillStyle = '#8b929e';
    bx.fillRect(0, y, HD, 6);
    for (let x = offset; x < HD; x += brickW) {
      bx.fillRect(x, y, 6, brickH);
    }
  }
  for (let i = 0; i < 3800; i++) {
    bx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.09)';
    bx.fillRect(Math.random() * HD, Math.random() * HD, 3, 2.5);
  }
  const brick = finalizeTexture(bc);
  const brickBump = makeBumpTexture(bc, 2.4);

  // Stone Brick Wall (heavy dressed ashlar blocks with chiseled edges)
  const [sc, sx] = makeCanvas(HD);
  sx.fillStyle = '#cbd5e1';
  sx.fillRect(0, 0, HD, HD);
  const sRowH = 128;
  const sColW = 256;
  for (let row = 0; row < HD / sRowH; row++) {
    const y = row * sRowH;
    const offset = row % 2 === 0 ? 0 : sColW / 2;
    for (let x = -sColW; x < HD + sColW; x += sColW) {
      const lum = 198 + (((row * 5 + Math.floor(x / sColW) * 11) % 4) * 7);
      sx.fillStyle = `rgb(${lum},${lum + 3},${lum + 7})`;
      sx.fillRect(x + offset + 5, y + 5, sColW - 10, sRowH - 10);
      sx.strokeStyle = 'rgba(255,255,255,0.35)';
      sx.lineWidth = 3;
      sx.strokeRect(x + offset + 7, y + 7, sColW - 14, sRowH - 14);
    }
    sx.fillStyle = '#5c6675';
    sx.fillRect(0, y, HD, 10);
    for (let x = offset; x < HD; x += sColW) {
      sx.fillRect(x, y, 10, sRowH);
    }
  }
  for (let i = 0; i < 4000; i++) {
    sx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
    sx.fillRect(Math.random() * HD, Math.random() * HD, 3.5, 3);
  }
  const stoneBrick = finalizeTexture(sc);
  const stoneBrickBump = makeBumpTexture(sc, 2.5);

  // Metal Panel Wall (brushed steel grain, beveled panel frame, rivets)
  const [mc, mx] = makeCanvas(HD);
  mx.fillStyle = '#e2e8f0';
  mx.fillRect(0, 0, HD, HD);
  for (let i = 0; i < 900; i++) {
    mx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(100,116,139,0.08)';
    mx.fillRect(0, Math.random() * HD, HD, 1.5);
  }
  mx.strokeStyle = '#94a3b8';
  mx.lineWidth = 10;
  mx.strokeRect(14, 14, HD - 28, HD - 28);
  mx.strokeStyle = '#f8fafc';
  mx.lineWidth = 4;
  mx.strokeRect(22, 22, HD - 44, HD - 44);
  for (const rx of [48, HD - 48]) {
    for (const ry of [48, HD / 2, HD - 48]) {
      mx.fillStyle = '#475569';
      mx.beginPath();
      mx.arc(rx, ry, 8, 0, Math.PI * 2);
      mx.fill();
      mx.fillStyle = '#cbd5e1';
      mx.beginPath();
      mx.arc(rx - 2, ry - 2, 3, 0, Math.PI * 2);
      mx.fill();
    }
  }
  const metal = finalizeTexture(mc);
  const metalBump = makeBumpTexture(mc, 2.0);

  // Concrete Wall (balanced poured architectural lifts, formwork seam & tie-rod cones)
  const [cwc, cwx] = makeCanvas(HD);
  cwx.fillStyle = '#e8eaee';
  cwx.fillRect(0, 0, HD, HD);
  // Subtle horizontal poured-concrete lift bands
  for (let b = 0; b < 4; b++) {
    const y0 = b * (HD / 4);
    const bandGrad = cwx.createLinearGradient(0, y0, 0, y0 + HD / 4);
    bandGrad.addColorStop(0, b % 2 === 0 ? 'rgba(110,118,130,0.065)' : 'rgba(255,255,255,0.055)');
    bandGrad.addColorStop(0.5, 'rgba(232,234,238,0)');
    bandGrad.addColorStop(1, b % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(110,118,130,0.06)');
    cwx.fillStyle = bandGrad;
    cwx.fillRect(0, y0, HD, HD / 4);
  }
  for (let i = 0; i < 32; i++) {
    const px = Math.random() * HD;
    const py = Math.random() * HD;
    const r = 36 + Math.random() * 56;
    const gr = cwx.createRadialGradient(px, py, 3, px, py, r);
    const col = i % 2 === 0 ? 'rgba(255,255,255,0.095)' : 'rgba(118,125,136,0.09)';
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(232,234,238,0)');
    cwx.fillStyle = gr;
    cwx.beginPath();
    cwx.arc(px, py, r, 0, Math.PI * 2);
    cwx.fill();
  }
  for (let i = 0; i < 3200; i++) {
    cwx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.095)' : 'rgba(105,112,124,0.095)';
    const sz = 1.8 + (i % 3) * 0.2;
    cwx.fillRect(Math.random() * HD, Math.random() * HD, sz, sz);
  }
  cwx.fillStyle = 'rgba(0,0,0,0.13)';
  cwx.fillRect(0, HD / 2 - 2, HD, 4);
  cwx.fillStyle = 'rgba(255,255,255,0.15)';
  cwx.fillRect(0, HD / 2 + 2, HD, 1.5);
  for (const txPos of [96, HD - 96]) {
    for (const tyPos of [128, HD - 128]) {
      cwx.fillStyle = 'rgba(255,255,255,0.18)';
      cwx.beginPath();
      cwx.arc(txPos, tyPos + 1.2, 6.2, 0, Math.PI * 2);
      cwx.fill();
      cwx.fillStyle = 'rgba(55,65,81,0.26)';
      cwx.beginPath();
      cwx.arc(txPos, tyPos, 5.5, 0, Math.PI * 2);
      cwx.fill();
    }
  }
  const concreteWall = finalizeTexture(cwc);
  const concreteWallBump = makeBumpTexture(cwc, 1.45);

  return {
    grass,
    dirt,
    stone,
    sand,
    gravel,
    concrete,
    concreteBump,
    tile,
    tileBump,
    wood,
    woodBump,
    yard,
    yardBump,
    brick,
    brickBump,
    stoneBrick,
    stoneBrickBump,
    metal,
    metalBump,
    concreteWall,
    concreteWallBump,
  };
}
