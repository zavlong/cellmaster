import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const CHUNK_SIZE = 8;

function materialKey(mat: THREE.Material): string {
  const m = mat as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
  const col = m.color ? m.color.getHexString() : 'none';
  const mapId = m.map ? `${m.map.uuid}:${m.map.repeat.x.toFixed(2)},${m.map.repeat.y.toFixed(2)}` : 'nomap';
  const bumpId = m.bumpMap ? m.bumpMap.uuid : 'nobump';
  const bumpScale = typeof m.bumpScale === 'number' ? m.bumpScale.toFixed(3) : '-';
  const rough = typeof m.roughness === 'number' ? m.roughness.toFixed(2) : '-';
  const metal = typeof m.metalness === 'number' ? m.metalness.toFixed(2) : '-';
  const em = m.emissive ? m.emissive.getHexString() : 'noem';
  const emI = typeof m.emissiveIntensity === 'number' ? m.emissiveIntensity.toFixed(2) : '-';
  const op = typeof m.opacity === 'number' ? m.opacity.toFixed(2) : '1';
  return [
    mat.type,
    col,
    mapId,
    bumpId,
    bumpScale,
    rough,
    metal,
    mat.transparent ? 1 : 0,
    op,
    em,
    emI,
    mat.depthWrite ? 1 : 0,
    mat.side,
    mat.alphaTest.toFixed(2),
    mat.polygonOffset ? 1 : 0,
    mat.polygonOffsetFactor,
  ].join('|');
}

/**
 * Deduplicates identical MeshStandardMaterial / MeshBasicMaterial instances
 * created per tile or per furniture piece into a small pool of shared GPU pipelines.
 */
export class MaterialPool {
  private readonly pool = new Map<string, THREE.Material>();

  public getShared(mat: THREE.Material): { key: string; material: THREE.Material } {
    const cachedKey = mat.userData?.pooledKey as string | undefined;
    if (cachedKey) {
      const hit = this.pool.get(cachedKey);
      if (hit) return { key: cachedKey, material: hit };
    }
    const key = materialKey(mat);
    let shared = this.pool.get(key);
    if (!shared) {
      shared = mat.clone();
      shared.userData.shared = true;
      shared.userData.pooledKey = key;
      this.pool.set(key, shared);
    }
    return { key, material: shared };
  }

  public dispose() {
    this.pool.forEach((m) => m.dispose());
    this.pool.clear();
  }
}

interface GeoBucket {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  isFloorSlab: boolean;
  isZoneOverlay: boolean;
  geos: THREE.BufferGeometry[];
}

function swapTriangleVertices(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const itemSize = attr.itemSize;
  const arr = attr.array as Float32Array;
  const triCount = Math.floor(attr.count / 3);
  for (let t = 0; t < triCount; t++) {
    const b1 = (t * 3 + 1) * itemSize;
    const b2 = (t * 3 + 2) * itemSize;
    for (let k = 0; k < itemSize; k++) {
      const tmp = arr[b1 + k];
      arr[b1 + k] = arr[b2 + k];
      arr[b2 + k] = tmp;
    }
  }
}

const _tmpVec = new THREE.Vector3();

/**
 * Merges static meshes across all tiles inside a 16x16 chunk into one draw call
 * per unique (material, shadow flags, floor slab flag, vertex color flag).
 * Also clones PointLights directly into the chunk so room lighting stays intact.
 */
export function buildMergedChunkGroup(
  tiles: THREE.Group[],
  matPool: MaterialPool
): THREE.Group {
  const chunkGroup = new THREE.Group();
  const buckets = new Map<string, GeoBucket>();

  for (const tile of tiles) {
    tile.updateMatrixWorld(true);
    tile.traverse((obj) => {
      if ((obj as THREE.Light).isLight) {
        const cloned = (obj as THREE.Light).clone();
        obj.getWorldPosition(_tmpVec);
        cloned.position.copy(_tmpVec);
        chunkGroup.add(cloned);
        return;
      }

      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      if (Array.isArray(mesh.material)) {
        const fallback = new THREE.Mesh(mesh.geometry.clone(), mesh.material);
        fallback.applyMatrix4(mesh.matrixWorld);
        fallback.castShadow = mesh.castShadow;
        fallback.receiveShadow = mesh.receiveShadow;
        fallback.userData.isFloorSlab = Boolean(mesh.userData.isFloorSlab);
        fallback.userData.isZoneOverlay = Boolean(mesh.userData.isZoneOverlay);
        chunkGroup.add(fallback);
        return;
      }

      const { key: matKey, material } = matPool.getShared(mesh.material);
      const isFloorSlab = Boolean(mesh.userData.isFloorSlab);
      const isZoneOverlay = Boolean(mesh.userData.isZoneOverlay);
      const srcGeo = mesh.geometry;
      const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();

      if (!geo.attributes.position) {
        geo.dispose();
        return;
      }
      if (!geo.attributes.normal) {
        geo.computeVertexNormals();
      }
      if (!geo.attributes.uv) {
        const vCount = geo.attributes.position.count;
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
      }
      const hasColor = Boolean(geo.attributes.color);
      for (const attrName of Object.keys(geo.attributes)) {
        if (
          attrName !== 'position' &&
          attrName !== 'normal' &&
          attrName !== 'uv' &&
          !(hasColor && attrName === 'color')
        ) {
          geo.deleteAttribute(attrName);
        }
      }

      geo.applyMatrix4(mesh.matrixWorld);

      // Fix triangle winding for negative-scale (flipped) walls/furniture
      if (mesh.matrixWorld.determinant() < 0) {
        swapTriangleVertices(geo.attributes.position);
        swapTriangleVertices(geo.attributes.normal);
        swapTriangleVertices(geo.attributes.uv);
        if (geo.attributes.color) {
          swapTriangleVertices(geo.attributes.color);
        }
      }

      const bKey = `${matKey}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${isFloorSlab ? 1 : 0}|${isZoneOverlay ? 1 : 0}|${hasColor ? 1 : 0}`;
      let bucket = buckets.get(bKey);
      if (!bucket) {
        bucket = {
          material,
          castShadow: mesh.castShadow,
          receiveShadow: mesh.receiveShadow,
          isFloorSlab,
          isZoneOverlay,
          geos: [],
        };
        buckets.set(bKey, bucket);
      }
      bucket.geos.push(geo);
    });
  }

  for (const bucket of buckets.values()) {
    if (bucket.geos.length === 0) continue;
    const merged = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    if (!merged) continue;
    const mergedMesh = new THREE.Mesh(merged, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.userData.isFloorSlab = bucket.isFloorSlab;
    mergedMesh.userData.isZoneOverlay = bucket.isZoneOverlay;
    chunkGroup.add(mergedMesh);
  }

  return chunkGroup;
}

export function disposeChunkGroup(chunk: THREE.Group) {
  chunk.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      mesh.geometry.dispose();
    }
  });
}
