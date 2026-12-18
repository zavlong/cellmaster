import * as THREE from 'three';

function makeCanvas(size = 128): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface PrisonTextures {
  grass: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  gravel: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  tile: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  yard: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  stoneBrick: THREE.CanvasTexture;
  metal: THREE.CanvasTexture;
  concreteWall: THREE.CanvasTexture;
}

export function createPrisonTextures(): PrisonTextures {
  // Rich organic seamless 256x256 natural terrain textures (untinted, blended across blocks via splat shader)

  // Grass (layered meadow greens + dry blades, seamless modulo wrapping)
  const [gc, gx] = makeCanvas(256);
  gx.fillStyle = '#44693a';
  gx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const r = 3 + Math.random() * 7;
    gx.fillStyle =
      i % 4 === 0
        ? 'rgba(79, 120, 65, 0.35)'
        : i % 4 === 1
        ? 'rgba(57, 90, 49, 0.35)'
        : i % 4 === 2
        ? 'rgba(90, 132, 72, 0.28)'
        : 'rgba(108, 123, 70, 0.2)';
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        if (px + ox < -r || px + ox > 256 + r || py + oy < -r || py + oy > 256 + r) continue;
        gx.beginPath();
        gx.arc(px + ox, py + oy, r, 0, Math.PI * 2);
        gx.fill();
      }
    }
  }
  for (let i = 0; i < 1600; i++) {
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
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    gx.fillRect(x, y, 1.5, 2 + Math.random() * 2);
  }
  const grass = finalizeTexture(gc);

  // Bare Dirt (warm loamy soil, organic clods & pebble flecks)
  const [dc, dx] = makeCanvas(256);
  dx.fillStyle = '#6c4e36';
  dx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 360; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const r = 3 + Math.random() * 8;
    dx.fillStyle =
      i % 4 === 0
        ? 'rgba(122, 90, 64, 0.34)'
        : i % 4 === 1
        ? 'rgba(92, 65, 45, 0.34)'
        : i % 4 === 2
        ? 'rgba(134, 100, 72, 0.25)'
        : 'rgba(78, 55, 38, 0.3)';
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        if (px + ox < -r || px + ox > 256 + r || py + oy < -r || py + oy > 256 + r) continue;
        dx.beginPath();
        dx.arc(px + ox, py + oy, r, 0, Math.PI * 2);
        dx.fill();
      }
    }
  }
  for (let i = 0; i < 1400; i++) {
    dx.fillStyle =
      i % 4 === 0 ? '#7a5a40' : i % 4 === 1 ? '#5c412d' : i % 4 === 2 ? '#866448' : '#4e3726';
    dx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const dirt = finalizeTexture(dc);

  // Bare Stone / Bedrock (natural limestone & slate patches + faint fractures)
  const [stc, stx] = makeCanvas(256);
  stx.fillStyle = '#75706a';
  stx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 320; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const r = 4 + Math.random() * 9;
    stx.fillStyle =
      i % 4 === 0
        ? 'rgba(132, 126, 119, 0.36)'
        : i % 4 === 1
        ? 'rgba(102, 97, 91, 0.36)'
        : i % 4 === 2
        ? 'rgba(87, 83, 78, 0.32)'
        : 'rgba(148, 141, 132, 0.22)';
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        if (px + ox < -r || px + ox > 256 + r || py + oy < -r || py + oy > 256 + r) continue;
        stx.beginPath();
        stx.arc(px + ox, py + oy, r, 0, Math.PI * 2);
        stx.fill();
      }
    }
  }
  for (let i = 0; i < 1200; i++) {
    stx.fillStyle = i % 3 === 0 ? '#847e77' : i % 3 === 1 ? '#66615b' : '#57534e';
    stx.fillRect(Math.random() * 256, Math.random() * 256, 2.5, 2);
  }
  stx.strokeStyle = 'rgba(40, 36, 32, 0.16)';
  stx.lineWidth = 1.25;
  for (let c = 0; c < 6; c++) {
    const sx = Math.random() * 256;
    const sy = Math.random() * 256;
    stx.beginPath();
    stx.moveTo(sx, sy);
    stx.lineTo(sx + (Math.random() - 0.5) * 44, sy + (Math.random() - 0.5) * 44);
    stx.lineTo(sx + (Math.random() - 0.5) * 70, sy + (Math.random() - 0.5) * 70);
    stx.stroke();
  }
  const stone = finalizeTexture(stc);

  // Neutral high-luminance grayscale detail maps for tintable manufactured floors

  // Sand (warm golden-tan quartz sand with subtle wind ripples)
  const [sac, sax] = makeCanvas(256);
  sax.fillStyle = '#d6be8a';
  sax.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 340; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const r = 4 + Math.random() * 10;
    sax.fillStyle =
      i % 3 === 0
        ? 'rgba(226, 204, 155, 0.34)'
        : i % 3 === 1
        ? 'rgba(199, 174, 122, 0.34)'
        : 'rgba(184, 158, 108, 0.24)';
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        if (px + ox < -r || px + ox > 256 + r || py + oy < -r || py + oy > 256 + r) continue;
        sax.beginPath();
        sax.ellipse(px + ox, py + oy, r * 1.35, r * 0.65, 0.25, 0, Math.PI * 2);
        sax.fill();
      }
    }
  }
  for (let i = 0; i < 1800; i++) {
    sax.fillStyle =
      i % 4 === 0 ? '#ebd9ae' : i % 4 === 1 ? '#bfa472' : i % 4 === 2 ? '#e2cc9b' : '#c7ae7a';
    sax.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }
  const sand = finalizeTexture(sac);

  // Gravel (crushed multi-tone pebbles with subtle gaps)
  const [grc, grx] = makeCanvas(256);
  grx.fillStyle = '#8f8d88';
  grx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const rx = 2 + Math.random() * 3.5;
    const ry = 1.6 + Math.random() * 2.8;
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
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        if (px + ox < -5 || px + ox > 261 || py + oy < -5 || py + oy > 261) continue;
        grx.beginPath();
        grx.ellipse(px + ox, py + oy, rx, ry, ang, 0, Math.PI * 2);
        grx.fill();
      }
    }
  }
  for (let i = 0; i < 700; i++) {
    grx.fillStyle = i % 2 === 0 ? 'rgba(75, 73, 70, 0.45)' : 'rgba(195, 191, 184, 0.32)';
    grx.fillRect(Math.random() * 256, Math.random() * 256, 1.8, 1.8);
  }
  const gravel = finalizeTexture(grc);

  // Concrete
  const [cc, cx] = makeCanvas(128);
  cx.fillStyle = '#f2f2f2';
  cx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) {
    cx.fillStyle = i % 2 === 0 ? '#ffffff' : '#e2e2e2';
    cx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  cx.strokeStyle = 'rgba(0,0,0,0.12)';
  cx.lineWidth = 2;
  cx.strokeRect(1, 1, 126, 126);
  const concrete = finalizeTexture(cc);

  // Floor Tile
  const [tc, tx] = makeCanvas(128);
  tx.fillStyle = '#f6f6f6';
  tx.fillRect(0, 0, 128, 128);
  tx.strokeStyle = '#c8c8c8';
  tx.lineWidth = 2;
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      tx.fillStyle = (x / 32 + y / 32) % 2 === 0 ? '#ffffff' : '#ebebeb';
      tx.fillRect(x, y, 32, 32);
      tx.strokeRect(x, y, 32, 32);
    }
  }
  const tile = finalizeTexture(tc);

  // Wood Floor
  const [wc, wx] = makeCanvas(128);
  wx.fillStyle = '#f2f2f2';
  wx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    wx.fillStyle = y % 32 === 0 ? '#ffffff' : '#e6e6e6';
    wx.fillRect(0, y, 128, 15);
    wx.fillStyle = '#b8b8b8';
    wx.fillRect(0, y + 15, 128, 1);
  }
  const wood = finalizeTexture(wc);

  // Yard Tarmac
  const [yc, yx] = makeCanvas(128);
  yx.fillStyle = '#f2f2f2';
  yx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    yx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#dcdcdc' : '#cccccc';
    yx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const yard = finalizeTexture(yc);

  // Brick Wall (neutral base so wallColor tints cleanly)
  const [bc, bx] = makeCanvas(128);
  bx.fillStyle = '#d4d4d8';
  bx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 400; i++) {
    bx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    bx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  bx.fillStyle = '#9ca3af';
  for (let row = 0; row < 8; row++) {
    const y = row * 16;
    bx.fillRect(0, y, 128, 2);
    const offset = row % 2 === 0 ? 0 : 16;
    for (let x = offset; x < 128; x += 32) {
      bx.fillRect(x, y, 2, 16);
    }
  }
  const brick = finalizeTexture(bc);

  // Stone Brick Wall
  const [sc, sx] = makeCanvas(128);
  sx.fillStyle = '#cbd5e1';
  sx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    sx.fillStyle = '#64748b';
    sx.fillRect(0, y, 128, 3);
    const offset = row % 2 === 0 ? 0 : 32;
    for (let x = offset; x < 128; x += 64) {
      sx.fillRect(x, y, 3, 32);
    }
    for (let i = 0; i < 120; i++) {
      sx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
      sx.fillRect(Math.random() * 128, y + Math.random() * 30, 3, 3);
    }
  }
  const stoneBrick = finalizeTexture(sc);

  // Metal Panel Wall
  const [mc, mx] = makeCanvas(128);
  mx.fillStyle = '#e2e8f0';
  mx.fillRect(0, 0, 128, 128);
  mx.strokeStyle = '#94a3b8';
  mx.lineWidth = 3;
  mx.strokeRect(4, 4, 120, 120);
  mx.fillStyle = '#64748b';
  for (const rx of [12, 112]) {
    for (const ry of [12, 64, 112]) {
      mx.fillRect(rx, ry, 4, 4);
    }
  }
  const metal = finalizeTexture(mc);

  // Concrete Wall
  const [cwc, cwx] = makeCanvas(128);
  cwx.fillStyle = '#e5e7eb';
  cwx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    cwx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
    cwx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  cwx.fillStyle = 'rgba(0,0,0,0.12)';
  cwx.fillRect(0, 63, 128, 2);
  const concreteWall = finalizeTexture(cwc);

  return { grass, dirt, stone, sand, gravel, concrete, tile, wood, yard, brick, stoneBrick, metal, concreteWall };
}
