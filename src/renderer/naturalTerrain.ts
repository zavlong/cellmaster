import * as THREE from 'three';
import { MeshStandardNodeMaterial, type Node } from 'three/webgpu';
import {
  clamp,
  dot,
  float,
  floor as tslFloor,
  fract,
  max,
  mix,
  positionWorld,
  sin,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { CellData, FLOOR_HEIGHT, FloorTileType } from '../types/prison';

/**
 * Per-floor seamless natural terrain renderer (grass, dirt, bare stone, sand, gravel).
 * Uses dual RGBA splat DataTextures + domain-warped world-space TSL shader so natural
 * terrain blends smoothly across tile boundaries on both WebGPU (WGSL) and WebGL2 fallback.
 */
export class NaturalTerrainLayer {
  public readonly mesh: THREE.Mesh;
  private readonly gridW: number;
  private readonly gridH: number;
  private readonly dataA: Uint8Array;
  private readonly dataB: Uint8Array;
  private readonly splatTexA: THREE.DataTexture;
  private readonly splatTexB: THREE.DataTexture;
  private readonly material: MeshStandardNodeMaterial;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly uTerrainOpacity = uniform(1.0);
  private naturalCount = 0;
  private hiddenByGhost = false;

  constructor(
    gridW: number,
    gridH: number,
    grassTex: THREE.Texture,
    dirtTex: THREE.Texture,
    stoneTex: THREE.Texture,
    sandTex: THREE.Texture,
    gravelTex: THREE.Texture,
    floor: number
  ) {
    this.gridW = gridW;
    this.gridH = gridH;
    this.dataA = new Uint8Array(gridW * gridH * 4);
    this.dataB = new Uint8Array(gridW * gridH * 4);

    const makeSplatTex = (buf: Uint8Array) => {
      const tex = new THREE.DataTexture(
        buf,
        gridW,
        gridH,
        THREE.RGBAFormat,
        THREE.UnsignedByteType
      );
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.flipY = false;
      tex.needsUpdate = true;
      return tex;
    };

    this.splatTexA = makeSplatTex(this.dataA);
    this.splatTexB = makeSplatTex(this.dataB);

    // Composable TSL value-noise helpers matching the original 3-octave FBM
    const tHash = (p: Node<'vec2'>) =>
      fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453123));

    const tNoise = (p: Node<'vec2'>) => {
      const i = tslFloor(p);
      const f = fract(p);
      const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
      const a = tHash(i);
      const b = tHash(i.add(vec2(1.0, 0.0)));
      const c = tHash(i.add(vec2(0.0, 1.0)));
      const d = tHash(i.add(vec2(1.0, 1.0)));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    };

    const tFbm = (p: Node<'vec2'>) =>
      tNoise(p)
        .mul(0.5)
        .add(tNoise(p.mul(2.13).add(vec2(11.3, 5.7))).mul(0.3))
        .add(tNoise(p.mul(4.27).add(vec2(3.1, 19.4))).mul(0.2));

    const worldXZ = positionWorld.xz;
    // Tile (x, z) occupies world [2x - 1, 2x + 1] x [2z - 1, 2z + 1].
    // With DataTexture flipY = false, row 0 maps to v = 0 and row (gridH - 1) maps to v = 1
    // identically on both WebGPU and WebGL2.
    const baseSplatUv = worldXZ.add(1.0).div(vec2(gridW * 2, gridH * 2));

    const nEdge = tFbm(worldXZ.mul(1.15));
    const nEdge2 = tFbm(worldXZ.mul(1.15).add(vec2(17.3, 9.1)));
    const warpUv = clamp(
      baseSplatUv.add(vec2(nEdge, nEdge2).sub(0.5).mul(vec2(0.42).div(vec2(gridW, gridH)))),
      vec2(0.0, 0.0),
      vec2(1.0, 1.0)
    );

    const splatA = texture(this.splatTexA, warpUv);
    const splatB = texture(this.splatTexB, warpUv);

    const cov = smoothstep(0.16, 0.72, splatA.a.add(nEdge.sub(0.5).mul(0.28)));

    const uv1 = worldXZ.mul(0.24);
    const uv2 = worldXZ.mul(0.095).add(vec2(0.37, 0.61));

    const cGrass = mix(texture(grassTex, uv1).rgb, texture(grassTex, uv2).rgb, 0.38);
    const cDirt = mix(texture(dirtTex, uv1).rgb, texture(dirtTex, uv2).rgb, 0.38);
    const cStone = mix(texture(stoneTex, uv1).rgb, texture(stoneTex, uv2).rgb, 0.38);
    const cSand = mix(texture(sandTex, uv1).rgb, texture(sandTex, uv2).rgb, 0.38);
    const cGravel = mix(texture(gravelTex, uv1).rgb, texture(gravelTex, uv2).rgb, 0.38);

    const wA = max(splatA.rgb, vec3(0.0, 0.0, 0.0));
    const wB = max(splatB.rg, vec2(0.0, 0.0));
    const wSum = wA.r.add(wA.g).add(wA.b).add(wB.r).add(wB.g);
    const invSum = float(1.0).div(max(wSum, float(0.0001)));

    const terrainCol = cGrass
      .mul(wA.r.mul(invSum))
      .add(cDirt.mul(wA.g.mul(invSum)))
      .add(cStone.mul(wA.b.mul(invSum)))
      .add(cSand.mul(wB.r.mul(invSum)))
      .add(cGravel.mul(wB.g.mul(invSum)));

    const macroVar = float(0.9).add(tFbm(worldXZ.mul(0.14)).mul(0.2));

    this.material = new MeshStandardNodeMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.material.colorNode = terrainCol.mul(macroVar);
    this.material.opacityNode = cov.mul(this.uTerrainOpacity);
    this.material.userData.shared = true;

    this.geometry = new THREE.PlaneGeometry(gridW * 2, gridH * 2);
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(gridW - 1, floor === 0 ? 0.017 : 0.019, gridH - 1);
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.raycast = () => {};
    this.mesh.userData = {
      isFloorSlab: true,
      isNaturalTerrain: true,
      terrainFloor: floor,
      shared: true,
    };
  }

  private encodeFloorTile(tile: FloorTileType): [number, number, number, number, number, number] {
    if (tile === 'grass') return [255, 0, 0, 255, 0, 0];
    if (tile === 'dirt') return [0, 255, 0, 255, 0, 0];
    if (tile === 'stone') return [0, 0, 255, 255, 0, 0];
    if (tile === 'sand') return [0, 0, 0, 255, 255, 0];
    if (tile === 'gravel') return [0, 0, 0, 255, 0, 255];
    return [0, 0, 0, 0, 0, 0];
  }

  public syncFloor(floorGrid: CellData[][]) {
    let count = 0;
    for (let z = 0; z < this.gridH; z++) {
      const texRow = z;
      for (let x = 0; x < this.gridW; x++) {
        const cell = floorGrid[z]?.[x];
        const [rA, gA, bA, aA, rB, gB] = this.encodeFloorTile(cell ? cell.floorTile : 'empty');
        if (aA > 0) count++;
        const idx = (texRow * this.gridW + x) * 4;
        this.dataA[idx] = rA;
        this.dataA[idx + 1] = gA;
        this.dataA[idx + 2] = bA;
        this.dataA[idx + 3] = aA;
        this.dataB[idx] = rB;
        this.dataB[idx + 1] = gB;
        this.dataB[idx + 2] = 0;
        this.dataB[idx + 3] = 255;
      }
    }
    this.naturalCount = count;
    this.splatTexA.needsUpdate = true;
    this.splatTexB.needsUpdate = true;
    this.mesh.visible = !this.hiddenByGhost && this.naturalCount > 0;
  }

  public setTile(x: number, z: number, floorTile: FloorTileType) {
    if (x < 0 || x >= this.gridW || z < 0 || z >= this.gridH) return;
    const texRow = z;
    const idx = (texRow * this.gridW + x) * 4;
    const wasNatural = this.dataA[idx + 3] > 0;
    const [rA, gA, bA, aA, rB, gB] = this.encodeFloorTile(floorTile);
    const isNatural = aA > 0;
    if (wasNatural !== isNatural) {
      this.naturalCount = Math.max(0, this.naturalCount + (isNatural ? 1 : -1));
    }
    this.dataA[idx] = rA;
    this.dataA[idx + 1] = gA;
    this.dataA[idx + 2] = bA;
    this.dataA[idx + 3] = aA;
    this.dataB[idx] = rB;
    this.dataB[idx + 1] = gB;
    this.dataB[idx + 2] = 0;
    this.dataB[idx + 3] = 255;
    this.splatTexA.needsUpdate = true;
    this.splatTexB.needsUpdate = true;
    this.mesh.visible = !this.hiddenByGhost && this.naturalCount > 0;
  }

  public setGhostState(opacity: number, hideSlabs: boolean) {
    this.hiddenByGhost = hideSlabs;
    this.uTerrainOpacity.value = opacity;
    this.mesh.visible = !hideSlabs && this.naturalCount > 0;
  }

  public dispose() {
    this.geometry.dispose();
    this.splatTexA.dispose();
    this.splatTexB.dispose();
    this.material.dispose();
  }
}

export const FLOOR_HEIGHT_UNUSED = FLOOR_HEIGHT;
