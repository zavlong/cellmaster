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
  // Neutral high-luminance grayscale detail maps so material color tints accurately (including pure white)

  // Grass
  const [gc, gx] = makeCanvas(128);
  gx.fillStyle = '#f0f0f0';
  gx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    gx.fillStyle = i % 2 === 0 ? '#ffffff' : '#dadada';
    gx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const grass = finalizeTexture(gc);

  // Bare Dirt
  const [dc, dx] = makeCanvas(128);
  dx.fillStyle = '#efefef';
  dx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    dx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#d8d8d8' : '#c8c8c8';
    dx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const dirt = finalizeTexture(dc);

  // Bare Stone / Bedrock
  const [stc, stx] = makeCanvas(128);
  stx.fillStyle = '#f0f0f0';
  stx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    stx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#dcdcdc' : '#cccccc';
    stx.fillRect(Math.random() * 128, Math.random() * 128, 3, 2);
  }
  stx.strokeStyle = 'rgba(0,0,0,0.16)';
  stx.lineWidth = 1.5;
  stx.beginPath();
  stx.moveTo(10, 24);
  stx.lineTo(54, 48);
  stx.lineTo(96, 36);
  stx.moveTo(24, 92);
  stx.lineTo(74, 78);
  stx.lineTo(118, 102);
  stx.stroke();
  const stone = finalizeTexture(stc);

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

  return { grass, dirt, stone, concrete, tile, wood, yard, brick, stoneBrick, metal, concreteWall };
}
