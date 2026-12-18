import * as THREE from 'three';
import { CellData, FLOOR_HEIGHT, FloorTileType } from '../types/prison';

/**
 * Per-floor seamless natural terrain renderer (grass, dirt, bare stone, sand, gravel).
 * Uses dual RGBA splat DataTextures + domain-warped world-space shader so natural
 * terrain blends smoothly across tile boundaries and shows zero grid seams.
 */
export class NaturalTerrainLayer {
  public readonly mesh: THREE.Mesh;
  private readonly gridW: number;
  private readonly gridH: number;
  private readonly dataA: Uint8Array;
  private readonly dataB: Uint8Array;
  private readonly splatTexA: THREE.DataTexture;
  private readonly splatTexB: THREE.DataTexture;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly uniforms: {
    uTerrainSplatA: { value: THREE.DataTexture };
    uTerrainSplatB: { value: THREE.DataTexture };
    uGrassTex: { value: THREE.Texture };
    uDirtTex: { value: THREE.Texture };
    uStoneTex: { value: THREE.Texture };
    uSandTex: { value: THREE.Texture };
    uGravelTex: { value: THREE.Texture };
    uTerrainGridSize: { value: THREE.Vector2 };
    uTerrainOpacity: { value: number };
  };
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

    this.uniforms = {
      uTerrainSplatA: { value: this.splatTexA },
      uTerrainSplatB: { value: this.splatTexB },
      uGrassTex: { value: grassTex },
      uDirtTex: { value: dirtTex },
      uStoneTex: { value: stoneTex },
      uSandTex: { value: sandTex },
      uGravelTex: { value: gravelTex },
      uTerrainGridSize: { value: new THREE.Vector2(gridW, gridH) },
      uTerrainOpacity: { value: 1.0 },
    };

    this.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.material.userData.shared = true;
    this.material.customProgramCacheKey = () => 'natural_terrain_splat_v2';

    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vTerrainSplatUv;
varying vec2 vTerrainWorldXZ;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
vTerrainSplatUv = uv;
vec4 _terrainWp = modelMatrix * vec4(transformed, 1.0);
vTerrainWorldXZ = _terrainWp.xz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D uTerrainSplatA;
uniform sampler2D uTerrainSplatB;
uniform sampler2D uGrassTex;
uniform sampler2D uDirtTex;
uniform sampler2D uStoneTex;
uniform sampler2D uSandTex;
uniform sampler2D uGravelTex;
uniform vec2 uTerrainGridSize;
uniform float uTerrainOpacity;
varying vec2 vTerrainSplatUv;
varying vec2 vTerrainWorldXZ;

float _tHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float _tNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(_tHash(i + vec2(0.0, 0.0)), _tHash(i + vec2(1.0, 0.0)), u.x),
    mix(_tHash(i + vec2(0.0, 1.0)), _tHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float _tFbm(vec2 p) {
  float v = 0.0;
  v += 0.50 * _tNoise(p);
  v += 0.30 * _tNoise(p * 2.13 + vec2(11.3, 5.7));
  v += 0.20 * _tNoise(p * 4.27 + vec2(3.1, 19.4));
  return v;
}`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
float nEdge = _tFbm(vTerrainWorldXZ * 1.15);
float nEdge2 = _tFbm(vTerrainWorldXZ * 1.15 + vec2(17.3, 9.1));
vec2 warpUv = clamp(vTerrainSplatUv + (vec2(nEdge, nEdge2) - 0.5) * (0.42 / uTerrainGridSize), vec2(0.0), vec2(1.0));
vec4 splatA = texture2D(uTerrainSplatA, warpUv);
vec4 splatB = texture2D(uTerrainSplatB, warpUv);

float cov = smoothstep(0.16, 0.72, splatA.a + (nEdge - 0.5) * 0.28);
if (cov < 0.01) discard;

vec2 uv1 = vTerrainWorldXZ * 0.24;
vec2 uv2 = vTerrainWorldXZ * 0.095 + vec2(0.37, 0.61);
vec3 cGrass  = mix(texture2D(uGrassTex, uv1).rgb,  texture2D(uGrassTex, uv2).rgb,  0.38);
vec3 cDirt   = mix(texture2D(uDirtTex, uv1).rgb,   texture2D(uDirtTex, uv2).rgb,   0.38);
vec3 cStone  = mix(texture2D(uStoneTex, uv1).rgb,  texture2D(uStoneTex, uv2).rgb,  0.38);
vec3 cSand   = mix(texture2D(uSandTex, uv1).rgb,   texture2D(uSandTex, uv2).rgb,   0.38);
vec3 cGravel = mix(texture2D(uGravelTex, uv1).rgb, texture2D(uGravelTex, uv2).rgb, 0.38);

vec3 wA = max(splatA.rgb, vec3(0.0));
vec2 wB = max(splatB.rg, vec2(0.0));
float wSum = wA.r + wA.g + wA.b + wB.r + wB.g;
if (wSum > 0.0001) {
  wA /= wSum;
  wB /= wSum;
} else {
  wA = vec3(1.0, 0.0, 0.0);
  wB = vec2(0.0, 0.0);
}
vec3 terrainCol = cGrass * wA.r + cDirt * wA.g + cStone * wA.b + cSand * wB.r + cGravel * wB.g;
float macroVar = 0.90 + 0.20 * _tFbm(vTerrainWorldXZ * 0.14);
terrainCol *= macroVar;

diffuseColor.rgb = terrainCol;
diffuseColor.a = cov * uTerrainOpacity;`
        );
    };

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
      const texRow = this.gridH - 1 - z;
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
    const texRow = this.gridH - 1 - z;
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
    this.uniforms.uTerrainOpacity.value = opacity;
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
