import * as THREE from 'three';
import { CellData, FLOOR_HEIGHT, FloorTileType } from '../types/prison';

/**
 * Per-floor seamless natural terrain renderer (grass, dirt, bare stone).
 * Uses an RGBA splat DataTexture + domain-warped world-space shader so natural
 * terrain blends smoothly across tile boundaries and shows zero grid seams.
 */
export class NaturalTerrainLayer {
  public readonly mesh: THREE.Mesh;
  private readonly gridW: number;
  private readonly gridH: number;
  private readonly data: Uint8Array;
  private readonly splatTex: THREE.DataTexture;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly uniforms: {
    uTerrainSplat: { value: THREE.DataTexture };
    uGrassTex: { value: THREE.Texture };
    uDirtTex: { value: THREE.Texture };
    uStoneTex: { value: THREE.Texture };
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
    floor: number
  ) {
    this.gridW = gridW;
    this.gridH = gridH;
    this.data = new Uint8Array(gridW * gridH * 4);
    this.splatTex = new THREE.DataTexture(
      this.data,
      gridW,
      gridH,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    this.splatTex.minFilter = THREE.LinearFilter;
    this.splatTex.magFilter = THREE.LinearFilter;
    this.splatTex.wrapS = THREE.ClampToEdgeWrapping;
    this.splatTex.wrapT = THREE.ClampToEdgeWrapping;
    this.splatTex.flipY = false;
    this.splatTex.needsUpdate = true;

    this.uniforms = {
      uTerrainSplat: { value: this.splatTex },
      uGrassTex: { value: grassTex },
      uDirtTex: { value: dirtTex },
      uStoneTex: { value: stoneTex },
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
    this.material.customProgramCacheKey = () => 'natural_terrain_splat_v1';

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
uniform sampler2D uTerrainSplat;
uniform sampler2D uGrassTex;
uniform sampler2D uDirtTex;
uniform sampler2D uStoneTex;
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
vec2 warpUv = vTerrainSplatUv + (vec2(nEdge, nEdge2) - 0.5) * (0.42 / uTerrainGridSize);
vec4 splat = texture2D(uTerrainSplat, clamp(warpUv, vec2(0.0), vec2(1.0)));

float cov = smoothstep(0.16, 0.72, splat.a + (nEdge - 0.5) * 0.28);
if (cov < 0.01) discard;

vec2 uv1 = vTerrainWorldXZ * 0.24;
vec2 uv2 = vTerrainWorldXZ * 0.095 + vec2(0.37, 0.61);
vec3 cGrass = mix(texture2D(uGrassTex, uv1).rgb, texture2D(uGrassTex, uv2).rgb, 0.38);
vec3 cDirt  = mix(texture2D(uDirtTex, uv1).rgb, texture2D(uDirtTex, uv2).rgb, 0.38);
vec3 cStone = mix(texture2D(uStoneTex, uv1).rgb, texture2D(uStoneTex, uv2).rgb, 0.38);

vec3 w = max(splat.rgb, vec3(0.0));
float wSum = w.r + w.g + w.b;
if (wSum > 0.0001) {
  w /= wSum;
} else {
  w = vec3(1.0, 0.0, 0.0);
}
vec3 terrainCol = cGrass * w.r + cDirt * w.g + cStone * w.b;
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

  private encodeFloorTile(tile: FloorTileType): [number, number, number, number] {
    if (tile === 'grass') return [255, 0, 0, 255];
    if (tile === 'dirt') return [0, 255, 0, 255];
    if (tile === 'stone') return [0, 0, 255, 255];
    return [0, 0, 0, 0];
  }

  public syncFloor(floorGrid: CellData[][]) {
    let count = 0;
    for (let z = 0; z < this.gridH; z++) {
      const texRow = this.gridH - 1 - z;
      for (let x = 0; x < this.gridW; x++) {
        const cell = floorGrid[z]?.[x];
        const [r, g, b, a] = this.encodeFloorTile(cell ? cell.floorTile : 'empty');
        if (a > 0) count++;
        const idx = (texRow * this.gridW + x) * 4;
        this.data[idx] = r;
        this.data[idx + 1] = g;
        this.data[idx + 2] = b;
        this.data[idx + 3] = a;
      }
    }
    this.naturalCount = count;
    this.splatTex.needsUpdate = true;
    this.mesh.visible = !this.hiddenByGhost && this.naturalCount > 0;
  }

  public setTile(x: number, z: number, floorTile: FloorTileType) {
    if (x < 0 || x >= this.gridW || z < 0 || z >= this.gridH) return;
    const texRow = this.gridH - 1 - z;
    const idx = (texRow * this.gridW + x) * 4;
    const wasNatural = this.data[idx + 3] > 0;
    const [r, g, b, a] = this.encodeFloorTile(floorTile);
    const isNatural = a > 0;
    if (wasNatural !== isNatural) {
      this.naturalCount = Math.max(0, this.naturalCount + (isNatural ? 1 : -1));
    }
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = a;
    this.splatTex.needsUpdate = true;
    this.mesh.visible = !this.hiddenByGhost && this.naturalCount > 0;
  }

  public setGhostState(opacity: number, hideSlabs: boolean) {
    this.hiddenByGhost = hideSlabs;
    this.uniforms.uTerrainOpacity.value = opacity;
    this.mesh.visible = !hideSlabs && this.naturalCount > 0;
  }

  public dispose() {
    this.geometry.dispose();
    this.splatTex.dispose();
    this.material.dispose();
  }
}

export const FLOOR_HEIGHT_UNUSED = FLOOR_HEIGHT;
