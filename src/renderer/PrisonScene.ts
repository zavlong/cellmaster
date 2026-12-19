import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import {
  BuildToolSelection,
  CameraMode,
  CellData,
  DoorMaterial,
  FLOOR_HEIGHT,
  FloorLine,
  FurnitureType,
  GRID_H,
  GRID_W,
  GridCoord,
  Inmate,
  LightMode,
  NUM_FLOORS,
  PrisonRules,
  RemoteWireLink,
  RoofStyle,
  SecurityLevel,
  StaffMember,
  StairStyle,
  TileType,
  UniformConfig,
  UtilityViewMode,
  WallMaterial,
} from '../types/prison';
import { isBareGroundTile, isDoorTile, isWallTile, ZONE_COLORS } from '../engine/catalog';
import { isOutdoorZone, isRoomBarrier } from '../engine/cellRooms';
import { getEffectiveCellAccess, getSectorMeta } from '../engine/securityAccess';
import { NaturalTerrainLayer } from './naturalTerrain';
import {
  buildMergedChunkGroup,
  CHUNK_SIZE,
  disposeChunkGroup,
  MaterialPool,
} from './chunkMerger';
import {
  computeUtilityNetworks,
  getCellPowerDemand,
  getCellWaterDemand,
  isTilePowered,
  isTileWatered,
  UtilityNetworkState,
} from '../engine/utilities';
import { createPrisonTextures, PrisonTextures } from './textures';
import { getModelTextures } from './modelTextures';
import {
  CharacterRig,
  createCharacterRig,
  createFurnitureMesh,
} from './furnitureMesh';
import { buildUniformRig } from './uniformBuilder';
import { computeEnclosedIndoorMask } from '../engine/autoFloor';
import { buildExteriorRoofGroup, buildRoofPreviewMesh, disposeRoofGroup } from './roofBuilder';

export interface SceneCallbacks {
  onTileClick: (floor: number, x: number, z: number) => void;
  onTileRangeBuild?: (floor: number, coords: Array<{ x: number; z: number }>) => void;
  onFloorLineDraw?: (floor: number, x1: number, z1: number, x2: number, z2: number) => void;
  onAreaSelect?: (
    floor: number,
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    isDeselect: boolean
  ) => void;
  onAreaMove?: (floor: number, dx: number, dz: number) => void;
  onTileHover: (floor: number, x: number, z: number | null) => void;
  onRightClick?: (floor: number, x: number | null, z: number | null) => void;
  onEntityClick: (type: 'inmate' | 'staff', id: string) => void;
  onFloorAutoChange?: (floor: number) => void;
  onBackendReady?: (backend: 'webgpu' | 'webgl2') => void;
  onFpsUpdate?: (fps: number) => void;
}

export class PrisonScene {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: WebGPURenderer;
  private rendererReady = false;
  private rendererDisposed = false;
  private materialPool = new MaterialPool();
  private chunkGroups: Map<string, THREE.Group>[] = Array.from(
    { length: NUM_FLOORS },
    () => new Map<string, THREE.Group>()
  );
  private dirtyChunks = new Set<string>();
  private fpsFrames = 0;
  private fpsLastTime = performance.now();
  private textures: PrisonTextures;
  private callbacks: SceneCallbacks;

  private floorGroups: THREE.Group[] = [];
  private tileMeshes: (THREE.Group | null)[][][] = [];
  private tileUtilState: number[][][] = [];
  private ceilingMeshes: (THREE.InstancedMesh | null)[] = new Array(NUM_FLOORS).fill(null);
  private naturalTerrains: (NaturalTerrainLayer | null)[] = new Array(NUM_FLOORS).fill(null);
  private gridW = GRID_W;
  private gridH = GRID_H;
  private gridRef: CellData[][][] | null = null;
  private characterLayer = new THREE.Group();
  private characterRigs = new Map<string, CharacterRig>();
  private inmateUniformKeys = new Map<string, string>();
  private hoverMesh: THREE.Mesh;
  private previewGroup = new THREE.Group();
  private lastPreviewKey: string | null = null;
  private dragPreviewGroup = new THREE.Group();
  private dragBoxGeo = new THREE.BoxGeometry(1.94, 0.28, 1.94);
  private dragPreviewMats = new Map<number, THREE.MeshBasicMaterial>();
  private dragDummy = new THREE.Object3D();
  private ceilingGeo = new THREE.BoxGeometry(2, 0.08, 2);
  private ceilingMats = new Map<string, THREE.MeshStandardMaterial>();
  private floorLinesGroup = new THREE.Group();
  private floorLinePreviewGroup = new THREE.Group();
  private areaSelectGroup = new THREE.Group();
  private pastePreviewGroup = new THREE.Group();
  private utilityOverlayGroup = new THREE.Group();
  private wireOverlayGroup = new THREE.Group();
  private utilityView: UtilityViewMode = 'none';
  private lastUtilityNet: UtilityNetworkState | null = null;
  private scheduledLightsOn = true;
  private floorLinesRef: FloorLine[] = [];
  private wireLinksRef: RemoteWireLink[] = [];
  private rulesRef?: PrisonRules;
  private activeWireSource: GridCoord | null = null;
  private clipboardCoords: Array<{ dx: number; dz: number }> = [];
  private selectedWallSegment: {
    floor: number;
    x: number;
    z: number;
    seg: 'n' | 's' | 'e' | 'w';
  } | null = null;
  private previewTool: BuildToolSelection | null = null;
  private dragStart: { x: number; z: number } | null = null;
  private dragEnd: { x: number; z: number } | null = null;
  private areaDragStart: { x: number; z: number } | null = null;
  private areaDragEnd: { x: number; z: number } | null = null;
  private areaDragDeselect = false;
  private areaSelectedKeys = new Set<string>();
  private moveSelStart: { x: number; z: number } | null = null;
  private moveSelEnd: { x: number; z: number } | null = null;

  private ambientLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;

  // Camera state
  private cameraMode: CameraMode = 'isometric';
  private currentFloor = 0;
  private showGhostFloors = true;
  private showZones = true;
  private exteriorRoofGroup = new THREE.Group();
  private roofStyle: RoofStyle = 'hip';
  private roofColor = '#475569';
  private roofsDirty = true;
  private lastRoofMaxFloor = -1;
  private followId: string | null = null;

  // Orbit / Pan target for topdown & isometric
  private target = new THREE.Vector3((GRID_W * 2) / 2, 0, (GRID_H * 2) / 2);
  private yaw = Math.PI * 0.25; // 45 deg
  private pitch = 0.85; // ~49 deg
  private distance = 42;

  // First-person state
  private fpPos = new THREE.Vector3(32, 1.7, 46);
  private fpYaw = Math.PI;
  private fpPitch = -0.05;
  private fpControlActive = false;
  private fpHiddenEntityId: string | null = null;

  // Input state
  private keys = new Set<string>();
  private isDraggingLook = false;
  private isDraggingBuild = false;
  private lastPointer = { x: 0, y: 0 };
  private pointerDownPos = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private hoveredTile: { x: number; z: number } | null = null;

  // Shared geometries & materials
  private floorGeo = new THREE.BoxGeometry(2, 0.14, 2);
  private zoneGeo = new THREE.PlaneGeometry(1.88, 1.88);
  private secEdgeHGeo = new THREE.PlaneGeometry(1.92, 0.08);
  private secEdgeVGeo = new THREE.PlaneGeometry(0.08, 1.92);
  private wallGeo = new THREE.BoxGeometry(2, FLOOR_HEIGHT - 0.1, 2);
  private doorFrameGeo = new THREE.BoxGeometry(2, 0.45, 0.4);
  private doorLeafGeo = new THREE.BoxGeometry(1.7, FLOOR_HEIGHT - 0.6, 0.18);
  private barGeo = new THREE.CylinderGeometry(0.05, 0.05, FLOOR_HEIGHT - 0.15, 12);
  private stairStepGeo = new THREE.BoxGeometry(1.7, 0.24, 0.32);
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private planeHit = new THREE.Vector3();

  private matGrass: THREE.MeshStandardMaterial;
  private matDirt: THREE.MeshStandardMaterial;
  private matStone: THREE.MeshStandardMaterial;
  private matSand: THREE.MeshStandardMaterial;
  private matGravel: THREE.MeshStandardMaterial;
  private matConcrete: THREE.MeshStandardMaterial;
  private matTile: THREE.MeshStandardMaterial;
  private matWood: THREE.MeshStandardMaterial;
  private matYard: THREE.MeshStandardMaterial;
  private matBrick: THREE.MeshStandardMaterial;
  private matSteel: THREE.MeshStandardMaterial;
  private matJailDoor: THREE.MeshStandardMaterial;
  private matWoodDoor: THREE.MeshStandardMaterial;
  private matStairs: THREE.MeshStandardMaterial;
  private coloredFloorMats = new Map<string, THREE.MeshStandardMaterial>();
  private wallMats = new Map<string, THREE.MeshStandardMaterial>();
  private zoneMats = new Map<string, THREE.MeshBasicMaterial>();
  private sharedGeos = new Set<THREE.BufferGeometry>();

  private animFrameId = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.Fog(0x0f172a, 75, 165);
    for (const g of [
      this.floorGeo,
      this.zoneGeo,
      this.secEdgeHGeo,
      this.secEdgeVGeo,
      this.wallGeo,
      this.doorFrameGeo,
      this.doorLeafGeo,
      this.barGeo,
      this.stairStepGeo,
      this.dragBoxGeo,
      this.ceilingGeo,
    ]) {
      this.sharedGeos.add(g);
    }

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.2, 260);

    this.renderer = new WebGPURenderer({
      antialias: true,
      powerPreference: 'high-performance',
      outputBufferType: THREE.UnsignedByteType,
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.textures = createPrisonTextures();
    this.matGrass = new THREE.MeshStandardMaterial({ map: this.textures.grass, roughness: 0.95 });
    this.matDirt = new THREE.MeshStandardMaterial({ map: this.textures.dirt, roughness: 0.95 });
    this.matStone = new THREE.MeshStandardMaterial({ map: this.textures.stone, roughness: 0.9 });
    this.matSand = new THREE.MeshStandardMaterial({ map: this.textures.sand, roughness: 0.96 });
    this.matGravel = new THREE.MeshStandardMaterial({ map: this.textures.gravel, roughness: 0.94 });
    this.matConcrete = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      bumpMap: this.textures.concreteBump,
      bumpScale: 0.02,
      color: 0x9ca3af,
      roughness: 0.86,
    });
    this.matTile = new THREE.MeshStandardMaterial({
      map: this.textures.tile,
      bumpMap: this.textures.tileBump,
      bumpScale: 0.045,
      color: 0xcbd5e1,
      roughness: 0.65,
    });
    this.matWood = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      bumpMap: this.textures.woodBump,
      bumpScale: 0.045,
      color: 0x8b5a3c,
      roughness: 0.75,
    });
    this.matYard = new THREE.MeshStandardMaterial({
      map: this.textures.yard,
      bumpMap: this.textures.yardBump,
      bumpScale: 0.035,
      color: 0x525866,
      roughness: 0.9,
    });
    this.matBrick = new THREE.MeshStandardMaterial({
      map: this.textures.brick,
      bumpMap: this.textures.brickBump,
      bumpScale: 0.08,
      roughness: 0.82,
    });
    this.matSteel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 });
    this.matJailDoor = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.7 });
    this.matWoodDoor = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
    this.matStairs = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 });
    for (const m of [
      this.matGrass,
      this.matDirt,
      this.matStone,
      this.matSand,
      this.matGravel,
      this.matConcrete,
      this.matTile,
      this.matWood,
      this.matYard,
      this.matBrick,
      this.matSteel,
      this.matJailDoor,
      this.matWoodDoor,
      this.matStairs,
    ]) {
      m.userData.shared = true;
    }

    // Lights
    this.ambientLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.85);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    this.sunLight.position.set(48, 68, 42);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 160;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // Init floor groups
    for (let f = 0; f < NUM_FLOORS; f++) {
      const grp = new THREE.Group();
      grp.position.y = f * FLOOR_HEIGHT;
      this.scene.add(grp);
      this.floorGroups.push(grp);

      const rows: (THREE.Group | null)[][] = [];
      for (let z = 0; z < GRID_H; z++) {
        rows.push(new Array(GRID_W).fill(null));
      }
      this.tileMeshes.push(rows);
    }

    this.scene.add(this.characterLayer);

    // Hover highlight
    this.hoverMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.02, 0.22, 2.02),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    this.hoverMesh.visible = false;
    this.scene.add(this.hoverMesh);
    this.previewGroup.visible = false;
    this.scene.add(this.previewGroup);
    this.dragPreviewGroup.visible = false;
    this.scene.add(this.dragPreviewGroup);
    this.scene.add(this.floorLinesGroup);
    this.floorLinePreviewGroup.visible = false;
    this.scene.add(this.floorLinePreviewGroup);
    this.areaSelectGroup.visible = false;
    this.scene.add(this.areaSelectGroup);
    this.pastePreviewGroup.visible = false;
    this.scene.add(this.pastePreviewGroup);
    this.utilityOverlayGroup.visible = false;
    this.scene.add(this.utilityOverlayGroup);
    this.wireOverlayGroup.visible = false;
    this.scene.add(this.wireOverlayGroup);
    this.exteriorRoofGroup.visible = false;
    this.scene.add(this.exteriorRoofGroup);

    this.bindEvents();
    this.renderer
      .init()
      .then(() => {
        if (this.disposed) {
          this.disposeRendererSafely();
          return;
        }
        this.rendererReady = true;
        const isWebGPU = Boolean(
          (this.renderer.backend as { isWebGPUBackend?: boolean })?.isWebGPUBackend
        );
        this.callbacks.onBackendReady?.(isWebGPU ? 'webgpu' : 'webgl2');
        this.lastFrame = performance.now();
        this.animate();
      })
      .catch((err) => {
        console.error('WebGPURenderer init failed:', err);
      });
  }

  private disposeRendererSafely() {
    if (this.rendererDisposed) return;
    this.rendererDisposed = true;
    void this.renderer.dispose();
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      this.keys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const onPointerDown = (e: PointerEvent) => {
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (this.fpControlActive) {
        if (e.button === 0 && document.pointerLockElement !== dom) {
          dom.requestPointerLock?.();
        } else if (e.button === 2 || e.button === 1) {
          this.isDraggingLook = true;
        }
        return;
      }
      if (e.shiftKey && (e.button === 0 || e.button === 2) && this.cameraMode !== 'firstperson') {
        const tile = this.raycastFloorPlane(e);
        if (tile) {
          this.areaDragStart = tile;
          this.areaDragEnd = tile;
          this.areaDragDeselect = e.button === 2;
          this.refreshAreaDragPreview();
        }
        return;
      }
      if (e.button === 2 || e.button === 1) {
        this.isDraggingLook = true;
      } else if (e.button === 0) {
        if (this.clipboardCoords.length > 0 && this.cameraMode !== 'firstperson') {
          return;
        }
        if (
          this.cameraMode !== 'firstperson' &&
          (!this.previewTool || this.previewTool.category === 'inspect') &&
          this.areaSelectedKeys.size > 0
        ) {
          const tile = this.raycastFloorPlane(e);
          if (tile && this.areaSelectedKeys.has(`${tile.x},${tile.z}`)) {
            this.moveSelStart = tile;
            this.moveSelEnd = tile;
            return;
          }
        }
        this.isDraggingBuild = true;
        const canDrag =
          this.cameraMode !== 'firstperson' &&
          this.previewTool &&
          (this.previewTool.category === 'structure' ||
            this.previewTool.category === 'zones' ||
            (this.previewTool.category === 'utilities' &&
              (this.previewTool.id === 'power_cable' ||
                this.previewTool.id === 'water_pipe' ||
                this.previewTool.id === 'utility_remove')));
        if (canDrag) {
          const tile = this.raycastFloorPlane(e);
          if (tile) {
            this.dragStart = tile;
            this.dragEnd = tile;
            this.refreshDragPreview();
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.fpControlActive && document.pointerLockElement === dom) {
        this.fpYaw -= e.movementX * 0.0028;
        this.fpPitch = Math.max(-1.2, Math.min(1.1, this.fpPitch - e.movementY * 0.0028));
        return;
      }
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };

      if (this.moveSelStart) {
        const tile = this.raycastFloorPlane(e);
        if (tile) {
          this.moveSelEnd = tile;
          this.areaSelectGroup.position.set(
            (tile.x - this.moveSelStart.x) * 2,
            0,
            (tile.z - this.moveSelStart.z) * 2
          );
        }
        this.updateHover(e);
        return;
      }

      if (this.areaDragStart) {
        const tile = this.raycastFloorPlane(e);
        if (tile && (!this.areaDragEnd || tile.x !== this.areaDragEnd.x || tile.z !== this.areaDragEnd.z)) {
          this.areaDragEnd = tile;
          this.refreshAreaDragPreview();
        }
        this.updateHover(e);
        return;
      }

      if (this.isDraggingLook) {
        if (this.cameraMode === 'firstperson') {
          this.fpYaw -= dx * 0.0045;
          this.fpPitch = Math.max(-1.2, Math.min(1.1, this.fpPitch - dy * 0.0045));
        } else {
          this.yaw -= dx * 0.007;
          if (this.cameraMode === 'isometric' || this.cameraMode === 'exterior') {
            this.pitch = Math.max(0.45, Math.min(1.35, this.pitch + dy * 0.006));
          }
        }
        return;
      }

      if (this.isDraggingBuild && this.dragStart) {
        const tile = this.raycastFloorPlane(e);
        if (tile && (!this.dragEnd || tile.x !== this.dragEnd.x || tile.z !== this.dragEnd.z)) {
          this.dragEnd = tile;
          this.refreshDragPreview();
        }
      }

      this.updateHover(e);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.fpControlActive) {
        this.isDraggingLook = false;
        this.isDraggingBuild = false;
        return;
      }
      const moved = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (this.moveSelStart && this.moveSelEnd) {
        const mdx = this.moveSelEnd.x - this.moveSelStart.x;
        const mdz = this.moveSelEnd.z - this.moveSelStart.z;
        this.areaSelectGroup.position.set(0, 0, 0);
        this.moveSelStart = null;
        this.moveSelEnd = null;
        if (mdx !== 0 || mdz !== 0) {
          this.callbacks.onAreaMove?.(this.currentFloor, mdx, mdz);
        } else if (moved < 6) {
          this.handleLeftClick(e);
        }
        this.isDraggingLook = false;
        this.isDraggingBuild = false;
        return;
      }

      if (this.areaDragStart && this.areaDragEnd) {
        const minX = Math.min(this.areaDragStart.x, this.areaDragEnd.x);
        const maxX = Math.max(this.areaDragStart.x, this.areaDragEnd.x);
        const minZ = Math.min(this.areaDragStart.z, this.areaDragEnd.z);
        const maxZ = Math.max(this.areaDragStart.z, this.areaDragEnd.z);
        this.callbacks.onAreaSelect?.(
          this.currentFloor,
          minX,
          minZ,
          maxX,
          maxZ,
          this.areaDragDeselect
        );
        this.areaDragStart = null;
        this.areaDragEnd = null;
        this.dragPreviewGroup.visible = false;
        this.isDraggingLook = false;
        this.isDraggingBuild = false;
        return;
      }
      if (e.button === 0) {
        if (
          this.dragStart &&
          this.dragEnd &&
          (this.dragStart.x !== this.dragEnd.x || this.dragStart.z !== this.dragEnd.z)
        ) {
          if (this.previewTool?.id === 'floor_line') {
            this.callbacks.onFloorLineDraw?.(
              this.currentFloor,
              this.dragStart.x,
              this.dragStart.z,
              this.dragEnd.x,
              this.dragEnd.z
            );
          } else {
            const coords = this.computeDragCoords();
            if (coords.length > 0) {
              this.callbacks.onTileRangeBuild?.(this.currentFloor, coords);
            }
          }
        } else if (moved < 6) {
          this.handleLeftClick(e);
        }
      } else if (e.button === 2 && moved < 6) {
        const tile = this.raycastTargetTile(e);
        this.callbacks.onRightClick?.(
          this.currentFloor,
          tile ? tile.x : null,
          tile ? tile.z : null
        );
      }
      this.dragStart = null;
      this.dragEnd = null;
      this.dragPreviewGroup.visible = false;
      this.floorLinePreviewGroup.visible = false;
      this.isDraggingLook = false;
      this.isDraggingBuild = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (this.cameraMode !== 'firstperson') {
        const maxDist = Math.max(95, this.gridW * 2.2);
        this.distance = Math.max(12, Math.min(maxDist, this.distance + e.deltaY * 0.06));
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('contextmenu', onContextMenu);

    (this as unknown as { _cleanup: () => void })._cleanup = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('contextmenu', onContextMenu);
    };
  }

  private getNDC(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastTargetTile(e: PointerEvent): { x: number; z: number } | null {
    this.getNDC(e);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const floorGrp = this.floorGroups[this.currentFloor];
    if (floorGrp) {
      const hits = this.raycaster.intersectObjects(floorGrp.children, true);
      for (const h of hits) {
        if (h.object.userData?.isFloorSlab || h.object.userData?.isCeilingSlab) continue;
        let cur: THREE.Object3D | null = h.object;
        while (cur) {
          if (cur.userData?.tileCoord) {
            return cur.userData.tileCoord as { x: number; z: number };
          }
          cur = cur.parent;
        }
      }
    }
    return this.raycastFloorPlane(e);
  }

  private disposeObject(root: THREE.Object3D) {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !this.sharedGeos.has(mesh.geometry)) {
        mesh.geometry.dispose();
      }
      const disposeMat = (m: THREE.Material | undefined) => {
        if (!m || m.userData?.shared) return;
        m.dispose();
      };
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach(disposeMat);
      } else if (mesh.material) {
        disposeMat(mesh.material);
      }
      if (mesh.userData?.ghostMat) {
        disposeMat(mesh.userData.ghostMat as THREE.Material);
      }
    });
  }

  private clearGroup(grp: THREE.Group) {
    while (grp.children.length > 0) {
      const child = grp.children[0];
      grp.remove(child);
      this.disposeObject(child);
    }
  }

  private isRoofEditTool(tool: BuildToolSelection | null = this.previewTool): boolean {
    return Boolean(
      tool &&
        (tool.id === 'roof' ||
          (tool.id === 'demolish' && tool.demolishTarget === 'roofs'))
    );
  }

  private getEditPlaneY(): number {
    return (this.currentFloor + (this.isRoofEditTool() ? 1 : 0)) * FLOOR_HEIGHT;
  }

  private raycastFloorPlane(e: PointerEvent): { x: number; z: number } | null {
    this.getNDC(e);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.floorPlane.constant = -this.getEditPlaneY();
    if (this.raycaster.ray.intersectPlane(this.floorPlane, this.planeHit)) {
      const gx = Math.floor(this.planeHit.x / 2 + 0.5);
      const gz = Math.floor(this.planeHit.z / 2 + 0.5);
      if (gx >= 0 && gx < this.gridW && gz >= 0 && gz < this.gridH) {
        return { x: gx, z: gz };
      }
    }
    return null;
  }

  private updateHover(e: PointerEvent) {
    if (this.cameraMode === 'firstperson') {
      this.hoverMesh.visible = false;
      this.previewGroup.visible = false;
      this.pastePreviewGroup.visible = false;
      return;
    }
    const tile = this.raycastFloorPlane(e);
    const targetHoverY = this.getEditPlaneY() + 0.14;
    if (tile) {
      if (
        this.hoveredTile &&
        this.hoveredTile.x === tile.x &&
        this.hoveredTile.z === tile.z &&
        this.hoverMesh.visible &&
        Math.abs(this.hoverMesh.position.y - targetHoverY) < 0.01
      ) {
        return;
      }
      this.hoveredTile = tile;
      this.hoverMesh.visible = true;
      this.hoverMesh.position.set(tile.x * 2, targetHoverY, tile.z * 2);
      this.callbacks.onTileHover(this.currentFloor, tile.x, tile.z);
      this.refreshPreview();
      this.refreshPastePreview();
    } else if (this.hoveredTile !== null || this.hoverMesh.visible) {
      this.hoveredTile = null;
      this.hoverMesh.visible = false;
      this.previewGroup.visible = false;
      this.pastePreviewGroup.visible = false;
      this.callbacks.onTileHover(this.currentFloor, 0, null);
    }
  }

  public setPreviewTool(tool: BuildToolSelection | null) {
    const prevRoof = this.isRoofEditTool(this.previewTool);
    this.previewTool = tool;
    this.lastPreviewKey = null;
    this.refreshPreview();
    if (prevRoof !== this.isRoofEditTool(tool)) {
      if (this.hoverMesh.visible) {
        this.hoverMesh.position.y = this.getEditPlaneY() + 0.14;
      }
      this.syncExteriorRoofs();
    }
  }

  private getWallNeighborMask(floor: number, x: number, z: number): number {
    const fGrid = this.gridRef?.[floor];
    if (!fGrid) return 0;
    let mask = 0;
    const dirs = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (let i = 0; i < dirs.length; i++) {
      const nb = fGrid[z + dirs[i][1]]?.[x + dirs[i][0]];
      if (nb && (isWallTile(nb.tile) || isDoorTile(nb.tile)) && nb.wallAutoConnect !== false) {
        mask |= 1 << i;
      }
    }
    return mask;
  }

  private refreshPreview() {
    if (!this.hoveredTile || !this.previewTool || this.previewTool.category === 'inspect') {
      this.clearGroup(this.previewGroup);
      this.lastPreviewKey = null;
      this.previewGroup.visible = false;
      return;
    }

    const { x, z } = this.hoveredTile;
    const f = this.currentFloor;
    const t = this.previewTool;
    const isOuter = t.id === 'wall_outer';
    const invalidFloor = isOuter && f > 0;
    const isConnectable =
      t.category === 'structure' &&
      (t.id === 'wall' ||
        t.id === 'wall_inner' ||
        t.id === 'wall_outer' ||
        t.id === 'window' ||
        t.id === 'door_jail' ||
        t.id === 'door_wooden' ||
        t.id === 'door_fence');
    const nbMask = isConnectable ? this.getWallNeighborMask(f, x, z) : 0;
    const previewKey = `${JSON.stringify(t)}|${invalidFloor ? 1 : 0}|${nbMask}`;

    this.previewGroup.position.set(x * 2, this.getEditPlaneY(), z * 2);
    if (previewKey === this.lastPreviewKey && this.previewGroup.children.length > 0) {
      this.previewGroup.visible = true;
      return;
    }

    this.clearGroup(this.previewGroup);
    this.lastPreviewKey = previewKey;

    let built: THREE.Group | null = null;

    if (
      t.category === 'structure' &&
      (t.id === 'wall' || t.id === 'wall_inner' || t.id === 'wall_outer' || t.id === 'window')
    ) {
      const fakeCell: CellData = {
        floor: f,
        x,
        z,
        floorTile: 'concrete',
        tile:
          t.id === 'window'
            ? 'window'
            : t.wallMaterial === 'iron_bars' || t.wallMaterial === 'fence'
            ? 'wall_bars'
            : 'wall_brick',
        zone: 'none',
        furniture: 'none',
        rot: t.rot,
        flip: t.flip,
        offsetY: t.offsetY,
        wallMaterial: t.wallMaterial,
        wallColor: invalidFloor ? '#ef4444' : t.wallColor,
        wallKind: isOuter ? 'outer' : 'inner',
        wallThickness: t.wallThickness,
        wallHeight: isOuter ? t.wallHeight : undefined,
        barbedWire: isOuter ? t.barbedWire : false,
        electrified: isOuter ? t.electrified : false,
        wallAutoConnect: t.wallAutoConnect,
        wallOffset: t.wallOffset,
        windowWidth: t.windowWidth,
        windowHeight: t.windowHeight,
        windowSill: t.windowSill,
        windowMaterial: t.windowMaterial,
      };
      built =
        t.id === 'window'
          ? this.buildWindowMesh(fakeCell, true)
          : this.buildCustomWallMesh(fakeCell, true);
    } else if (
      t.category === 'furniture' ||
      (t.category === 'utilities' &&
        (t.id === 'power_generator' ||
          t.id === 'water_pump' ||
          t.id === 'door_controller' ||
          t.id === 'light_controller'))
    ) {
      const fMesh = createFurnitureMesh(t.id as FurnitureType, {
        bedStyle: t.bedStyle,
        bedMaterial: t.bedMaterial,
        bedColor: t.bedColor,
        bedBase: t.bedBase,
        bedMount: t.bedMount,
        sinkMount: t.sinkMount,
        seatingMaterial: t.seatingMaterial,
        seatingColor: t.seatingColor,
        cabinetLockers: t.cabinetLockers,
        cabinetScale: t.cabinetScale,
        lightIntensity: t.lightIntensity,
        lightStyle: t.lightStyle,
        isLit: t.lightMode !== 'off',
        isGhost: true,
      });
      const angle = (t.rot * Math.PI) / 2;
      fMesh.rotation.y = angle;
      if (t.flip) fMesh.scale.x = -1;
      if (t.flipZ) fMesh.scale.z = -1;
      const fBack = (t.furnitureOffset ?? 0) * 2;
      const fSide = (t.furnitureOffsetX ?? 0) * 2;
      fMesh.position.set(fSide, t.offsetY ?? 0, fBack);
      built = new THREE.Group();
      built.add(fMesh);
      built.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (!Array.isArray(mesh.material)) {
            const tmp = mesh.material.clone();
            tmp.transparent = true;
            tmp.opacity = 0.55;
            const { material: pooled } = this.materialPool.getShared(tmp);
            tmp.dispose();
            mesh.material = pooled;
          }
        }
      });
    } else if (
      t.category === 'structure' &&
      (t.id === 'stairs_up' || t.id === 'elevator')
    ) {
      const fakeCell: CellData = {
        floor: f,
        x,
        z,
        floorTile: 'concrete',
        tile: t.id === 'elevator' ? 'elevator' : 'stairs_up',
        zone: 'none',
        furniture: 'none',
        rot: t.rot,
        stairStyle: t.stairStyle,
        stairMaterial: t.stairMaterial,
        stairColor: t.stairColor,
        stairWidth: t.stairWidth,
        stairLength: t.stairLength,
        stairHeight: t.stairHeight,
      };
      built =
        t.id === 'elevator'
          ? this.buildElevatorMesh(fakeCell, true)
          : this.buildStaircaseMesh(fakeCell, true);
    } else if (
      t.category === 'structure' &&
      (t.id === 'door_jail' || t.id === 'door_wooden' || t.id === 'door_fence')
    ) {
      const fakeCell: CellData = {
        floor: f,
        x,
        z,
        floorTile: 'concrete',
        tile: t.id as TileType,
        zone: 'none',
        furniture: 'none',
        rot: t.rot,
        flip: t.flip,
        offsetY: t.offsetY,
        wallMaterial: t.wallMaterial,
        wallColor: t.wallColor,
        wallThickness: t.wallThickness,
        wallOffset: t.wallOffset,
        doorMaterial: t.doorMaterial,
        doorColor: t.doorColor,
        doorWidth: t.doorWidth,
        doorHeight: t.doorHeight,
        doorAction: t.doorAction,
        doorOpen: t.doorOpen,
        doorPanelMaterial: t.doorPanelMaterial,
      };
      built = this.buildDoorMesh(fakeCell, true);
    } else if (t.category === 'structure' && t.id === 'roof') {
      built = buildRoofPreviewMesh(t.roofStyle, t.roofColor || '#475569', t.roofRot ?? 0);
    }

    if (built) {
      if (t.category === 'structure' && t.id !== 'roof') {
        if (t.flip) built.scale.x = -1;
        if (t.flipZ) built.scale.z = -1;
        built.position.y += t.offsetY ?? 0;
      }
      this.previewGroup.add(built);
      this.previewGroup.visible = true;
    } else {
      this.lastPreviewKey = null;
      this.previewGroup.visible = false;
    }
  }

  private computeDragCoords(): Array<{ x: number; z: number }> {
    if (!this.dragStart || !this.dragEnd || !this.previewTool) return [];

    // Diagonal / straight Bresenham line for cables, water pipes, and walls/windows in Line mode
    const isLineWall =
      this.previewTool.category === 'structure' &&
      this.previewTool.wallDragMode === 'line' &&
      (this.previewTool.id === 'wall' ||
        this.previewTool.id === 'wall_inner' ||
        this.previewTool.id === 'wall_outer' ||
        this.previewTool.id === 'window');
    if (
      isLineWall ||
      (this.previewTool.category === 'utilities' &&
        (this.previewTool.id === 'power_cable' ||
          this.previewTool.id === 'water_pipe' ||
          this.previewTool.id === 'utility_remove'))
    ) {
      const coords: Array<{ x: number; z: number }> = [];
      let cx = this.dragStart.x;
      let cz = this.dragStart.z;
      const tx = this.dragEnd.x;
      const tz = this.dragEnd.z;
      const dx = Math.abs(tx - cx);
      const dz = Math.abs(tz - cz);
      const sx = cx < tx ? 1 : -1;
      const sz = cz < tz ? 1 : -1;
      let err = dx - dz;
      while (true) {
        coords.push({ x: cx, z: cz });
        if (cx === tx && cz === tz) break;
        const e2 = 2 * err;
        if (e2 > -dz) {
          err -= dz;
          cx += sx;
        }
        if (e2 < dx) {
          err += dx;
          cz += sz;
        }
      }
      return coords;
    }

    const minX = Math.min(this.dragStart.x, this.dragEnd.x);
    const maxX = Math.max(this.dragStart.x, this.dragEnd.x);
    const minZ = Math.min(this.dragStart.z, this.dragEnd.z);
    const maxZ = Math.max(this.dragStart.z, this.dragEnd.z);

    const isPerimeter =
      this.previewTool.category === 'structure' &&
      (this.previewTool.id === 'wall' ||
        this.previewTool.id === 'wall_inner' ||
        this.previewTool.id === 'wall_outer' ||
        this.previewTool.id === 'window');

    const coords: Array<{ x: number; z: number }> = [];
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        if (isPerimeter) {
          if (x === minX || x === maxX || z === minZ || z === maxZ) {
            coords.push({ x, z });
          }
        } else {
          coords.push({ x, z });
        }
      }
    }
    return coords;
  }

  private refreshDragPreview() {
    for (const child of this.dragPreviewGroup.children) {
      if ((child as THREE.InstancedMesh).isInstancedMesh) {
        (child as THREE.InstancedMesh).dispose();
      }
    }
    this.clearGroup(this.dragPreviewGroup);
    this.clearGroup(this.floorLinePreviewGroup);
    this.floorLinePreviewGroup.visible = false;

    if (
      this.previewTool?.id === 'floor_line' &&
      this.dragStart &&
      this.dragEnd &&
      (this.dragStart.x !== this.dragEnd.x || this.dragStart.z !== this.dragEnd.z)
    ) {
      this.dragPreviewGroup.visible = false;
      const y = this.currentFloor * FLOOR_HEIGHT + 0.065;
      const previewLine: FloorLine = {
        id: 'preview',
        floor: this.currentFloor,
        x1: this.dragStart.x,
        z1: this.dragStart.z,
        x2: this.dragEnd.x,
        z2: this.dragEnd.z,
        color: this.previewTool.floorLineColor,
        width: this.previewTool.floorLineWidth,
        style: this.previewTool.floorLineStyle,
      };
      this.floorLinePreviewGroup.add(this.buildFloorLineMeshes(previewLine, y, true));
      this.floorLinePreviewGroup.visible = true;
      return;
    }

    const coords = this.computeDragCoords();
    if (coords.length <= 1) {
      this.dragPreviewGroup.visible = false;
      return;
    }

    const previewColor =
      this.previewTool?.id === 'demolish' ||
      this.previewTool?.id === 'utility_remove'
        ? 0xef4444
        : this.previewTool?.id === 'power_cable'
          ? 0xfacc15
          : 0x38bdf8;
    let mat = this.dragPreviewMats.get(previewColor);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: previewColor,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      mat.userData.shared = true;
      this.dragPreviewMats.set(previewColor, mat);
    }
    const y = this.getEditPlaneY() + 0.16;
    const inst = new THREE.InstancedMesh(this.dragBoxGeo, mat, coords.length);
    for (let i = 0; i < coords.length; i++) {
      const c = coords[i];
      this.dragDummy.position.set(c.x * 2, y, c.z * 2);
      this.dragDummy.rotation.set(0, 0, 0);
      this.dragDummy.scale.set(1, 1, 1);
      this.dragDummy.updateMatrix();
      inst.setMatrixAt(i, this.dragDummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    this.dragPreviewGroup.add(inst);
    this.dragPreviewGroup.visible = true;
  }

  private refreshAreaDragPreview() {
    this.clearGroup(this.dragPreviewGroup);
    if (!this.areaDragStart || !this.areaDragEnd) {
      this.dragPreviewGroup.visible = false;
      return;
    }
    const minX = Math.min(this.areaDragStart.x, this.areaDragEnd.x);
    const maxX = Math.max(this.areaDragStart.x, this.areaDragEnd.x);
    const minZ = Math.min(this.areaDragStart.z, this.areaDragEnd.z);
    const maxZ = Math.max(this.areaDragStart.z, this.areaDragEnd.z);

    const mat = new THREE.MeshBasicMaterial({
      color: this.areaDragDeselect ? 0xf43f5e : 0x3b82f6,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const w = (maxX - minX + 1) * 2;
    const d = (maxZ - minZ + 1) * 2;
    const boxGeo = new THREE.BoxGeometry(w, 0.25, d);
    const mesh = new THREE.Mesh(boxGeo, mat);
    mesh.position.set(
      minX + maxX,
      this.getEditPlaneY() + 0.14,
      minZ + maxZ
    );
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: this.areaDragDeselect ? 0xfb7185 : 0x60a5fa })
    );
    outline.position.copy(mesh.position);
    this.dragPreviewGroup.add(mesh, outline);
    this.dragPreviewGroup.visible = true;
  }

  public setAreaSelection(floor: number, keys: Set<string>) {
    this.areaSelectedKeys = new Set(keys);
    this.clearGroup(this.areaSelectGroup);
    if (keys.size === 0) {
      this.areaSelectGroup.visible = false;
      return;
    }
    const mat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const geo = new THREE.BoxGeometry(1.94, 0.12, 1.94);
    const y = floor * FLOOR_HEIGHT + 0.08;
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const k of keys) {
      const [xs, zs] = k.split(',');
      const x = Number(xs);
      const z = Number(zs);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x * 2, y, z * 2);
      this.areaSelectGroup.add(m);
    }
    const bw = (maxX - minX + 1) * 2;
    const bd = (maxZ - minZ + 1) * 2;
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(bw, 0.2, bd)),
      new THREE.LineBasicMaterial({ color: 0x60a5fa })
    );
    outline.position.set(minX + maxX, y + 0.05, minZ + maxZ);
    this.areaSelectGroup.add(outline);
    this.areaSelectGroup.visible = true;
  }

  public setClipboardCoords(coords: Array<{ dx: number; dz: number }> | null) {
    this.clipboardCoords = coords ?? [];
    this.refreshPastePreview();
  }

  private refreshPastePreview() {
    this.clearGroup(this.pastePreviewGroup);
    if (
      this.clipboardCoords.length === 0 ||
      !this.hoveredTile ||
      this.cameraMode === 'firstperson'
    ) {
      this.pastePreviewGroup.visible = false;
      return;
    }

    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x34d399 });
    const tileGeo = new THREE.BoxGeometry(1.94, 0.14, 1.94);
    const y = this.currentFloor * FLOOR_HEIGHT + 0.1;

    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const c of this.clipboardCoords) {
      const tx = this.hoveredTile.x + c.dx;
      const tz = this.hoveredTile.z + c.dz;
      if (tx < 0 || tx >= this.gridW || tz < 0 || tz >= this.gridH) continue;
      if (tx < minX) minX = tx;
      if (tx > maxX) maxX = tx;
      if (tz < minZ) minZ = tz;
      if (tz > maxZ) maxZ = tz;
      const m = new THREE.Mesh(tileGeo, fillMat);
      m.position.set(tx * 2, y, tz * 2);
      this.pastePreviewGroup.add(m);
    }

    if (minX <= maxX && minZ <= maxZ) {
      const bw = (maxX - minX + 1) * 2;
      const bd = (maxZ - minZ + 1) * 2;
      const outline = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(bw, 0.24, bd)),
        edgeMat
      );
      outline.position.set(minX + maxX, y + 0.06, minZ + maxZ);
      this.pastePreviewGroup.add(outline);
      this.pastePreviewGroup.visible = true;
    } else {
      this.pastePreviewGroup.visible = false;
    }
  }

  private handleLeftClick(e: PointerEvent) {
    this.getNDC(e);
    this.raycaster.setFromCamera(this.ndc, this.camera);

    // Check characters first
    const charHits = this.raycaster.intersectObjects(this.characterLayer.children, true);
    if (charHits.length > 0) {
      let obj: THREE.Object3D | null = charHits[0].object;
      while (obj && !obj.userData.entityId) {
        obj = obj.parent;
      }
      if (obj?.userData.entityId) {
        this.callbacks.onEntityClick(obj.userData.entityType, obj.userData.entityId);
        return;
      }
    }

    const useTargetHit =
      this.previewTool?.id === 'demolish' || this.previewTool?.category === 'inspect';
    const tile = useTargetHit ? this.raycastTargetTile(e) : this.raycastFloorPlane(e);
    if (tile) {
      this.callbacks.onTileClick(this.currentFloor, tile.x, tile.z);
    }
  }

  public setCameraMode(mode: CameraMode) {
    if (mode === this.cameraMode) return;
    if (mode === 'firstperson') {
      this.fpPos.set(this.target.x, this.currentFloor * FLOOR_HEIGHT + 1.7, this.target.z);
      this.fpYaw = this.yaw;
      this.fpPitch = -0.05;
      this.camera.fov = 65;
    } else if (mode === 'topdown') {
      this.pitch = 1.52; // ~87 deg top-down
      this.camera.fov = 36;
    } else if (mode === 'exterior') {
      this.pitch = 0.72; // 3D exterior orbit view
      this.camera.fov = 45;
    } else {
      this.pitch = 0.85; // ~49 deg 2.5D isometric
      this.camera.fov = 45;
    }
    this.camera.updateProjectionMatrix();
    this.cameraMode = mode;
    this.updateFloorVisibility();
    this.refreshFloorLines(this.floorLinesRef);
  }

  public setShowZones(show: boolean) {
    if (this.showZones === show) return;
    this.showZones = show;
    this.updateFloorVisibility();
  }

  public setRoofOptions(style: RoofStyle, color: string) {
    if (this.roofStyle === style && this.roofColor === color) return;
    this.roofStyle = style;
    this.roofColor = color;
    this.roofsDirty = true;
    if (this.cameraMode === 'exterior') {
      this.syncExteriorRoofs();
    }
  }

  private syncExteriorRoofs() {
    const showRoofs =
      this.cameraMode === 'exterior' || this.isRoofEditTool();
    if (!showRoofs) {
      this.exteriorRoofGroup.visible = false;
      return;
    }
    const maxFloor =
      this.cameraMode === 'exterior' ? NUM_FLOORS - 1 : this.currentFloor;
    if ((this.roofsDirty || maxFloor !== this.lastRoofMaxFloor) && this.gridRef) {
      disposeRoofGroup(this.exteriorRoofGroup);
      this.exteriorRoofGroup.clear();
      const built = buildExteriorRoofGroup(
        this.gridRef,
        this.roofStyle,
        this.roofColor,
        maxFloor,
        this.textures
      );
      this.exteriorRoofGroup.add(built);
      this.roofsDirty = false;
      this.lastRoofMaxFloor = maxFloor;
    }
    this.exteriorRoofGroup.visible = true;
  }

  public rotateCameraStep(deltaYaw: number) {
    this.yaw += deltaYaw;
    this.fpYaw += deltaYaw;
  }

  public adjustCameraHeight(deltaY: number) {
    this.target.y = Math.max(-2, Math.min(NUM_FLOORS * FLOOR_HEIGHT + 6, this.target.y + deltaY));
    this.fpPos.y = Math.max(0.5, Math.min(NUM_FLOORS * FLOOR_HEIGHT + 6, this.fpPos.y + deltaY));
  }

  /** Returns cardinal [dx, dz] unit vectors for screen-right and screen-up based on camera yaw */
  public getScreenCardinalAxes(): { right: [number, number]; up: [number, number] } {
    const yaw = this.cameraMode === 'firstperson' ? this.fpYaw : this.yaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    const snap = (x: number, z: number): [number, number] =>
      Math.abs(x) >= Math.abs(z) ? [x >= 0 ? 1 : -1, 0] : [0, z >= 0 ? 1 : -1];

    return {
      right: snap(rx, rz),
      up: snap(fx, fz),
    };
  }

  public setRules(rules: PrisonRules) {
    this.rulesRef = rules;
    if (this.gridRef && this.utilityView === 'security') {
      this.refreshUtilityOverlay(this.gridRef, this.lastUtilityNet ?? undefined);
    }
  }

  public setFloor(floor: number) {
    const clamped = Math.max(0, Math.min(NUM_FLOORS - 1, floor));
    this.currentFloor = clamped;
    this.target.y = clamped * FLOOR_HEIGHT;
    this.fpPos.y = clamped * FLOOR_HEIGHT + 1.7;
    this.updateFloorVisibility();
    this.refreshFloorLines(this.floorLinesRef);
    if (this.gridRef && this.utilityView !== 'none') {
      this.refreshUtilityOverlay(this.gridRef, this.lastUtilityNet ?? undefined);
    }
  }

  public setUtilityView(mode: UtilityViewMode, net?: UtilityNetworkState) {
    this.utilityView = mode;
    if (net) this.lastUtilityNet = net;
    if (this.gridRef) {
      this.refreshUtilityOverlay(this.gridRef, this.lastUtilityNet ?? undefined);
    } else if (mode === 'wiring') {
      this.refreshWireOverlay(this.wireLinksRef, this.activeWireSource);
    } else {
      this.wireOverlayGroup.visible = false;
    }
  }

  public refreshFloorLines(lines: FloorLine[]) {
    this.floorLinesRef = lines;
    this.clearGroup(this.floorLinesGroup);
    if (!lines || lines.length === 0) {
      this.floorLinesGroup.visible = false;
      return;
    }
    const showAll = this.cameraMode === 'exterior' || this.cameraMode === 'firstperson';
    for (const line of lines) {
      if (!showAll && line.floor !== this.currentFloor) continue;
      const y = line.floor * FLOOR_HEIGHT + 0.055;
      this.floorLinesGroup.add(this.buildFloorLineMeshes(line, y, false));
    }
    this.floorLinesGroup.visible = this.floorLinesGroup.children.length > 0;
  }

  private buildFloorLineMeshes(line: FloorLine, y: number, isPreview: boolean): THREE.Group {
    const grp = new THREE.Group();
    const dx = (line.x2 - line.x1) * 2;
    const dz = (line.z2 - line.z1) * 2;
    const len = Math.hypot(dx, dz) + 0.16;
    if (len < 0.05) return grp;

    const ang = Math.atan2(dx, dz);
    const midX = (line.x1 + line.x2);
    const midZ = (line.z1 + line.z2);
    grp.position.set(midX, y, midZ);
    grp.rotation.y = ang;

    const mat = new THREE.MeshBasicMaterial({
      color: line.color,
      transparent: isPreview,
      opacity: isPreview ? 0.65 : 0.96,
      depthWrite: !isPreview,
    });
    const w = Math.max(0.06, Math.min(0.65, line.width));

    if (line.style === 'double') {
      const gap = Math.max(0.08, w * 0.85);
      const stripeGeo = new THREE.BoxGeometry(w * 0.62, 0.02, len);
      const s1 = new THREE.Mesh(stripeGeo, mat);
      s1.position.x = -gap;
      const s2 = new THREE.Mesh(stripeGeo, mat);
      s2.position.x = gap;
      grp.add(s1, s2);
    } else if (line.style === 'dashed') {
      const dashLen = 0.72;
      const step = 1.25;
      const dashGeo = new THREE.BoxGeometry(w, 0.02, dashLen);
      const count = Math.max(1, Math.floor(len / step));
      for (let i = 0; i < count; i++) {
        const zOff = -len / 2 + (i + 0.5) * (len / count);
        const m = new THREE.Mesh(dashGeo, mat);
        m.position.z = zOff;
        grp.add(m);
      }
    } else {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, len), mat);
      grp.add(m);
    }
    return grp;
  }

  public refreshWireOverlay(links: RemoteWireLink[], activeSource?: GridCoord | null) {
    this.wireLinksRef = links;
    if (activeSource !== undefined) {
      this.activeWireSource = activeSource;
    }
    this.clearGroup(this.wireOverlayGroup);

    if (this.utilityView !== 'wiring') {
      this.wireOverlayGroup.visible = false;
      return;
    }

    if (this.activeWireSource && this.activeWireSource.floor === this.currentFloor) {
      const ringGeo = new THREE.RingGeometry(0.65, 0.95, 36);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: 0xf472b6, side: THREE.DoubleSide })
      );
      ring.position.set(
        this.activeWireSource.x * 2,
        this.activeWireSource.floor * FLOOR_HEIGHT + 0.25,
        this.activeWireSource.z * 2
      );
      this.wireOverlayGroup.add(ring);
    }

    for (const link of links) {
      if (link.controller.floor !== this.currentFloor && link.target.floor !== this.currentFloor) {
        continue;
      }
      const p1 = new THREE.Vector3(
        link.controller.x * 2,
        link.controller.floor * FLOOR_HEIGHT + 1.35,
        link.controller.z * 2
      );
      const p2 = new THREE.Vector3(
        link.target.x * 2,
        link.target.floor * FLOOR_HEIGHT + 1.35,
        link.target.z * 2
      );
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      mid.y += 0.9;
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const pts = curve.getPoints(18);
      const color = link.kind === 'door' ? 0xc084fc : 0xfacc15;
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({ color });
      this.wireOverlayGroup.add(new THREE.Line(lineGeo, lineMat));

      const nodeGeo = new THREE.SphereGeometry(0.14, 16, 12);
      const nodeMat = new THREE.MeshBasicMaterial({ color });
      const n1 = new THREE.Mesh(nodeGeo, nodeMat);
      n1.position.copy(p1);
      const n2 = new THREE.Mesh(nodeGeo, nodeMat);
      n2.position.copy(p2);
      this.wireOverlayGroup.add(n1, n2);
    }

    this.wireOverlayGroup.visible = this.wireOverlayGroup.children.length > 0;
  }

  public refreshUtilityOverlay(grid: CellData[][][], net?: UtilityNetworkState) {
    this.clearGroup(this.utilityOverlayGroup);
    if (net) {
      this.syncUtilityVisuals(grid, net);
    }
    if (this.utilityView === 'wiring') {
      this.utilityOverlayGroup.visible = false;
      this.refreshWireOverlay(this.wireLinksRef, this.activeWireSource);
      return;
    }
    this.wireOverlayGroup.visible = false;
    if (this.utilityView === 'none') {
      this.utilityOverlayGroup.visible = false;
      return;
    }

    const f = this.currentFloor;
    const fGrid = grid[f];
    if (!fGrid) {
      this.utilityOverlayGroup.visible = false;
      return;
    }

    if (this.utilityView === 'security') {
      const w = fGrid[0]?.length ?? this.gridW;
      const h = fGrid.length;
      const yFill = f * FLOOR_HEIGHT + 0.14;
      const yEdge = f * FLOOR_HEIGHT + 0.16;
      const fillGeo = new THREE.PlaneGeometry(1.92, 1.92);
      const edgeNSGeo = new THREE.PlaneGeometry(1.96, 0.14);
      const edgeEWGeo = new THREE.PlaneGeometry(0.14, 1.96);
      const matCache = new Map<string, { fill: THREE.MeshBasicMaterial; edge: THREE.MeshBasicMaterial }>();

      const getSecPair = (color: string) => {
        let pair = matCache.get(color);
        if (!pair) {
          pair = {
            fill: new THREE.MeshBasicMaterial({
              color,
              transparent: true,
              opacity: 0.36,
              depthWrite: false,
            }),
            edge: new THREE.MeshBasicMaterial({
              color,
              transparent: true,
              opacity: 0.92,
              depthWrite: false,
            }),
          };
          matCache.set(color, pair);
        }
        return pair;
      };

      for (let z = 0; z < h; z++) {
        for (let x = 0; x < w; x++) {
          const cell = fGrid[z][x];
          if (cell.floorTile === 'empty' && cell.tile === 'empty') continue;
          const acc = getEffectiveCellAccess(cell);
          if (acc === 'shared') continue;
          const meta = getSectorMeta(acc, this.rulesRef);
          const { fill, edge } = getSecPair(meta.color);

          const fp = new THREE.Mesh(fillGeo, fill);
          fp.rotation.x = -Math.PI / 2;
          fp.position.set(x * 2, yFill, z * 2);
          this.utilityOverlayGroup.add(fp);

          const diffAt = (nx: number, nz: number) =>
            nx < 0 || nx >= w || nz < 0 || nz >= h || getEffectiveCellAccess(fGrid[nz][nx]) !== acc;

          if (diffAt(x, z - 1)) {
            const m = new THREE.Mesh(edgeNSGeo, edge);
            m.rotation.x = -Math.PI / 2;
            m.position.set(x * 2, yEdge, z * 2 - 0.91);
            this.utilityOverlayGroup.add(m);
          }
          if (diffAt(x, z + 1)) {
            const m = new THREE.Mesh(edgeNSGeo, edge);
            m.rotation.x = -Math.PI / 2;
            m.position.set(x * 2, yEdge, z * 2 + 0.91);
            this.utilityOverlayGroup.add(m);
          }
          if (diffAt(x - 1, z)) {
            const m = new THREE.Mesh(edgeEWGeo, edge);
            m.rotation.x = -Math.PI / 2;
            m.position.set(x * 2 - 0.91, yEdge, z * 2);
            this.utilityOverlayGroup.add(m);
          }
          if (diffAt(x + 1, z)) {
            const m = new THREE.Mesh(edgeEWGeo, edge);
            m.rotation.x = -Math.PI / 2;
            m.position.set(x * 2 + 0.91, yEdge, z * 2);
            this.utilityOverlayGroup.add(m);
          }
        }
      }

      this.utilityOverlayGroup.visible = true;
      return;
    }

    const isPower = this.utilityView === 'power';
    const w = fGrid[0]?.length ?? this.gridW;
    const h = fGrid.length;
    const y = f * FLOOR_HEIGHT + 0.18;

    const conduitMat = new THREE.MeshBasicMaterial({
      color: isPower ? 0xfacc15 : 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    const okMat = new THREE.MeshBasicMaterial({
      color: isPower ? 0x22c55e : 0x06b6d4,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const warnMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });

    const nodeGeo = new THREE.BoxGeometry(0.32, 0.08, 0.32);
    const armXGeo = new THREE.BoxGeometry(1.0, 0.06, 0.18);
    const armZGeo = new THREE.BoxGeometry(0.18, 0.06, 1.0);
    const armDiagGeo = new THREE.BoxGeometry(0.18, 0.06, Math.SQRT2 * 2);
    const ringGeo = new THREE.RingGeometry(0.55, 0.88, 32);
    ringGeo.rotateX(-Math.PI / 2);

    const hasConduit = (c: CellData | undefined): boolean => {
      if (!c) return false;
      if (isPower) {
        return Boolean(
          c.powerCable ||
            c.furniture === 'power_generator' ||
            c.furnitureList?.some((i) => i.type === 'power_generator')
        );
      }
      return Boolean(
        c.waterPipe ||
          c.furniture === 'water_pump' ||
          c.furnitureList?.some((i) => i.type === 'water_pump')
      );
    };

    const mask = isPower ? net?.poweredMask[f] : net?.wateredMask[f];

    for (let z = 0; z < h; z++) {
      for (let x = 0; x < w; x++) {
        const cell = fGrid[z][x];
        if (hasConduit(cell)) {
          const hub = new THREE.Mesh(nodeGeo, conduitMat);
          hub.position.set(x * 2, y, z * 2);
          this.utilityOverlayGroup.add(hub);

          if (x + 1 < w && hasConduit(fGrid[z][x + 1])) {
            const link = new THREE.Mesh(armXGeo, conduitMat);
            link.position.set(x * 2 + 1, y, z * 2);
            this.utilityOverlayGroup.add(link);
          }
          if (z + 1 < h && hasConduit(fGrid[z + 1][x])) {
            const link = new THREE.Mesh(armZGeo, conduitMat);
            link.position.set(x * 2, y, z * 2 + 1);
            this.utilityOverlayGroup.add(link);
          }
          if (
            x + 1 < w &&
            z + 1 < h &&
            hasConduit(fGrid[z + 1][x + 1]) &&
            !hasConduit(fGrid[z][x + 1]) &&
            !hasConduit(fGrid[z + 1][x])
          ) {
            const link = new THREE.Mesh(armDiagGeo, conduitMat);
            link.position.set(x * 2 + 1, y, z * 2 + 1);
            link.rotation.y = Math.PI / 4;
            this.utilityOverlayGroup.add(link);
          }
          if (
            x - 1 >= 0 &&
            z + 1 < h &&
            hasConduit(fGrid[z + 1][x - 1]) &&
            !hasConduit(fGrid[z][x - 1]) &&
            !hasConduit(fGrid[z + 1][x])
          ) {
            const link = new THREE.Mesh(armDiagGeo, conduitMat);
            link.position.set(x * 2 - 1, y, z * 2 + 1);
            link.rotation.y = -Math.PI / 4;
            this.utilityOverlayGroup.add(link);
          }
        }

        const demand = isPower ? getCellPowerDemand(cell) : getCellWaterDemand(cell);
        if (demand > 0) {
          const supplied = mask ? mask[z * w + x] === 1 : false;
          const ring = new THREE.Mesh(ringGeo, supplied ? okMat : warnMat);
          ring.position.set(x * 2, y + 0.02, z * 2);
          this.utilityOverlayGroup.add(ring);
        }
      }
    }

    this.utilityOverlayGroup.visible = true;
  }

  private isLightCellLit(cell: CellData, itemMode?: LightMode): boolean {
    if (itemMode === 'off') return false;
    if (itemMode === 'on') return true;
    for (const link of this.wireLinksRef) {
      if (
        link.kind === 'light' &&
        link.target.floor === cell.floor &&
        link.target.x === cell.x &&
        link.target.z === cell.z &&
        this.gridRef
      ) {
        const ctrl = this.gridRef[link.controller.floor]?.[link.controller.z]?.[link.controller.x];
        if (
          ctrl &&
          ctrl.controllerOn !== undefined &&
          isTilePowered(this.lastUtilityNet, link.controller.floor, link.controller.x, link.controller.z, this.gridW)
        ) {
          return ctrl.controllerOn;
        }
      }
    }
    return this.scheduledLightsOn;
  }

  public syncUtilityVisuals(grid: CellData[][][], net: UtilityNetworkState | null) {
    this.lastUtilityNet = net;
    this.gridRef = grid;
    const floors = Math.min(NUM_FLOORS, this.tileMeshes.length);
    for (let f = 0; f < floors; f++) {
      for (let z = 0; z < this.gridH; z++) {
        for (let x = 0; x < this.gridW; x++) {
          if (!this.tileMeshes[f]?.[z]?.[x]) continue;
          const cell = grid[f][z][x];
          const hasReactive =
            Boolean(cell.electrified) ||
            cell.furniture !== 'none' ||
            (cell.furnitureList && cell.furnitureList.length > 0);
          if (!hasReactive) continue;
          const lightItemMode =
            cell.furnitureList?.find((i) => i.type === 'light')?.lightMode ?? cell.lightMode;
          const litBit = this.isLightCellLit(cell, lightItemMode) ? 4 : 0;
          const ctrlBit = cell.controllerOn === true ? 8 : cell.controllerOn === false ? 16 : 0;
          const lockBit =
            cell.doorLockMode === 'locked_shut'
              ? 32
              : cell.doorLockMode === 'locked_open'
              ? 64
              : 0;
          const nextBit =
            (isTilePowered(net, f, x, z, this.gridW) ? 1 : 0) |
            (isTileWatered(net, f, x, z, this.gridW) ? 2 : 0) |
            litBit |
            ctrlBit |
            lockBit;
          const prevBit = this.tileUtilState[f]?.[z]?.[x] ?? -1;
          if (nextBit !== prevBit) {
            this.rebuildTile(cell, true);
          }
        }
      }
    }
    this.flushDirtyChunks();
  }

  public setFirstPersonControl(active: boolean, hiddenEntityId: string | null) {
    this.fpControlActive = active;
    this.fpHiddenEntityId = hiddenEntityId;
    if (!active && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    if (active) {
      this.hoverMesh.visible = false;
      this.previewGroup.visible = false;
      this.pastePreviewGroup.visible = false;
    }
  }

  public setFirstPersonPose(
    worldX: number,
    worldY: number,
    worldZ: number,
    yaw?: number,
    pitch?: number
  ) {
    this.fpPos.set(worldX, worldY, worldZ);
    if (yaw !== undefined) this.fpYaw = yaw;
    if (pitch !== undefined) this.fpPitch = pitch;
  }

  public getFirstPersonInput(): {
    forward: number;
    right: number;
    sprint: boolean;
    yaw: number;
    pitch: number;
  } {
    const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const right = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    return {
      forward,
      right,
      sprint,
      yaw: this.fpYaw,
      pitch: this.fpPitch,
    };
  }

  public setFollowEntity(id: string | null) {
    this.followId = id;
  }

  public setSelectedWallSegment(
    seg: { floor: number; x: number; z: number; seg: 'n' | 's' | 'e' | 'w' } | null
  ) {
    const prev = this.selectedWallSegment;
    this.selectedWallSegment = seg;
    if (prev && this.gridRef?.[prev.floor]?.[prev.z]?.[prev.x]) {
      this.rebuildTile(this.gridRef[prev.floor][prev.z][prev.x]);
    }
    if (seg && this.gridRef?.[seg.floor]?.[seg.z]?.[seg.x]) {
      this.rebuildTile(this.gridRef[seg.floor][seg.z][seg.x]);
    }
  }

  public getHitWallSegment(
    clientX: number,
    clientY: number
  ): { floor: number; x: number; z: number; seg: 'n' | 's' | 'e' | 'w' } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    this.floorPlane.constant = -this.currentFloor * FLOOR_HEIGHT;
    const candidates: THREE.Object3D[] = [];
    if (this.raycaster.ray.intersectPlane(this.floorPlane, this.planeHit)) {
      const cx = Math.floor(this.planeHit.x / 2 + 0.5);
      const cz = Math.floor(this.planeHit.z / 2 + 0.5);
      const fTiles = this.tileMeshes[this.currentFloor];
      if (fTiles) {
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const tileGrp = fTiles[cz + dz]?.[cx + dx];
            if (tileGrp) {
              tileGrp.position.y = this.currentFloor * FLOOR_HEIGHT;
              tileGrp.updateMatrixWorld(true);
              candidates.push(tileGrp);
            }
          }
        }
      }
    }
    if (candidates.length === 0) return null;
    const hits = this.raycaster.intersectObjects(candidates, true);
    for (const c of candidates) {
      c.position.y = 0;
      c.updateMatrixWorld(true);
    }
    for (const h of hits) {
      let cur: THREE.Object3D | null = h.object;
      while (cur) {
        if (cur.userData?.wallSegment && cur.userData?.wallCell) {
          const wc = cur.userData.wallCell as { floor: number; x: number; z: number };
          return {
            floor: wc.floor,
            x: wc.x,
            z: wc.z,
            seg: cur.userData.wallSegment as 'n' | 's' | 'e' | 'w',
          };
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  public setShowGhostFloors(show: boolean) {
    this.showGhostFloors = show;
    this.updateFloorVisibility();
  }

  private updateFloorVisibility() {
    for (let f = 0; f < NUM_FLOORS; f++) {
      const grp = this.floorGroups[f];

      if (this.cameraMode === 'firstperson' || this.cameraMode === 'exterior') {
        grp.visible = true;
        this.applyFloorOpacity(grp, 1.0, false);
      } else if (f === this.currentFloor) {
        grp.visible = true;
        this.applyFloorOpacity(grp, 1.0, false);
      } else if (!this.showGhostFloors) {
        grp.visible = false;
      } else if (f < this.currentFloor) {
        grp.visible = true;
        this.applyFloorOpacity(grp, 0.28, false);
      } else {
        grp.visible = true;
        this.applyFloorOpacity(grp, 0.16, true);
      }

      const ceil = this.ceilingMeshes[f];
      if (ceil) {
        const ceilMat = ceil.material as THREE.MeshStandardMaterial;
        if (this.cameraMode === 'firstperson' || this.cameraMode === 'exterior') {
          ceil.visible = true;
          ceilMat.opacity = this.cameraMode === 'exterior' ? 1.0 : 0.95;
          ceilMat.depthWrite = true;
        } else if (f === this.currentFloor) {
          ceil.visible = true;
          ceilMat.opacity = 0.13;
          ceilMat.depthWrite = false;
        } else if (f < this.currentFloor && this.showGhostFloors) {
          ceil.visible = true;
          ceilMat.opacity = 0.35;
          ceilMat.depthWrite = false;
        } else {
          ceil.visible = false;
        }
      }
    }
    this.syncExteriorRoofs();
  }

  private applyFloorOpacity(grp: THREE.Group, opacity: number, hideSlabs: boolean) {
    const isSolid = opacity >= 0.99;
    const hideUpperGrid = this.cameraMode === 'exterior' || this.cameraMode === 'firstperson';
    grp.traverse((obj) => {
      if (obj.userData?.isUpperGridGuide) {
        obj.visible = !hideUpperGrid && !hideSlabs;
        return;
      }
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;

      if (mesh.userData.isNaturalTerrain) {
        const tf = mesh.userData.terrainFloor as number;
        this.naturalTerrains[tf]?.setGhostState(opacity, hideSlabs);
        return;
      }

      if (mesh.userData.isFloorSlab) {
        mesh.visible = !hideSlabs;
        if (hideSlabs) return;
      }

      if (mesh.userData.isZoneOverlay) {
        mesh.visible = this.showZones && !hideSlabs;
        if (!mesh.visible) return;
      }

      if (!mesh.userData.solidMat) {
        mesh.userData.solidMat = mesh.material;
      }

      if (isSolid) {
        mesh.material = mesh.userData.solidMat;
      } else {
        const cachedOpacity = mesh.userData.ghostOpacity;
        if (!mesh.userData.ghostMat || cachedOpacity !== opacity) {
          const base = mesh.userData.solidMat as THREE.Material;
          const ghost = base.clone();
          ghost.transparent = true;
          const baseOp = base.transparent ? base.opacity : 1;
          ghost.opacity = baseOp * opacity;
          ghost.depthWrite = false;
          mesh.userData.ghostMat = ghost;
          mesh.userData.ghostOpacity = opacity;
        }
        mesh.material = mesh.userData.ghostMat;
      }
    });
  }

  public updateLighting(hour: number, lightsOutAtNight: boolean, lightSchedule?: boolean[]) {
    const isNight = hour >= 22 || hour < 6;
    if (isNight) {
      this.ambientLight.intensity = lightsOutAtNight ? 0.32 : 0.52;
      this.sunLight.intensity = 0.28;
      this.sunLight.color.setHex(0x93c5fd);
      (this.scene.background as THREE.Color).setHex(0x060b16);
    } else {
      const noonFactor = 1 - Math.abs(hour - 13) / 10;
      this.ambientLight.intensity = 0.72 + noonFactor * 0.2;
      this.sunLight.intensity = 1.0 + noonFactor * 0.45;
      this.sunLight.color.setHex(0xfffbeb);
      (this.scene.background as THREE.Color).setHex(0x0f172a);
    }

    const nextSchedOn =
      lightSchedule && lightSchedule.length === 24
        ? Boolean(lightSchedule[hour])
        : !(lightsOutAtNight && isNight);
    if (nextSchedOn !== this.scheduledLightsOn) {
      this.scheduledLightsOn = nextSchedOn;
      if (this.gridRef) {
        this.syncUtilityVisuals(this.gridRef, this.lastUtilityNet);
      }
    }
  }

  public rebuildTile(cell: CellData, deferFlush = false) {
    this.naturalTerrains[cell.floor]?.setTile(cell.x, cell.z, cell.floorTile);

    const existing = this.tileMeshes[cell.floor][cell.z][cell.x];
    if (existing) {
      this.disposeObject(existing);
      this.tileMeshes[cell.floor][cell.z][cell.x] = null;
    }

    const cx = Math.floor(cell.x / CHUNK_SIZE);
    const cz = Math.floor(cell.z / CHUNK_SIZE);
    this.dirtyChunks.add(`${cell.floor}:${cx}:${cz}`);

    const handledByFloor0Terrain =
      cell.floor === 0 &&
      (isBareGroundTile(cell.floorTile) ||
        (cell.floorTile === 'concrete' && !cell.floorColor)) &&
      (cell.tile === cell.floorTile || cell.tile === 'concrete');

    if (
      handledByFloor0Terrain &&
      cell.zone === 'none' &&
      (!cell.securityZone || cell.securityZone === 'shared') &&
      cell.furniture === 'none' &&
      (!cell.furnitureList || cell.furnitureList.length === 0)
    ) {
      if (!deferFlush) this.flushDirtyChunks();
      return;
    }

    if (
      cell.floorTile === 'empty' &&
      cell.tile === 'empty' &&
      cell.furniture === 'none' &&
      (!cell.furnitureList || cell.furnitureList.length === 0)
    ) {
      if (!deferFlush) this.flushDirtyChunks();
      return;
    }

    const grp = new THREE.Group();
    grp.position.set(cell.x * 2, 0, cell.z * 2);

    // Separate floor layer beneath walls, windows, doors & furniture
    // On Floor 0, default untinted 'concrete' is handled by baseSlab and natural bare terrain is blended by NaturalTerrainLayer
    if (
      !(cell.floor === 0 && cell.floorTile === 'concrete' && !cell.floorColor) &&
      !(cell.floor === 0 && isBareGroundTile(cell.floorTile))
    ) {
      if (cell.floorTile === 'water') {
        const mt = getModelTextures();
        const baseCol = new THREE.Color(cell.floorColor || '#38bdf8');
        const deepCol = baseCol.clone().multiplyScalar(0.55);
        const causticsKey = `water_bed_${deepCol.getHexString()}`;
        let bedMat = this.coloredFloorMats.get(causticsKey);
        if (!bedMat) {
          bedMat = new THREE.MeshStandardMaterial({
            map: mt.waterCaustics,
            color: deepCol,
            roughness: 0.9,
            metalness: 0.05,
          });
          bedMat.userData.shared = true;
          this.coloredFloorMats.set(causticsKey, bedMat);
        }
        const bed = new THREE.Mesh(this.zoneGeo, bedMat);
        bed.rotation.x = -Math.PI / 2;
        bed.position.y = 0.004; // cleanly above Floor 0 baseSlab (-0.01)
        bed.receiveShadow = true;
        bed.userData.isFloorSlab = true;
        grp.add(bed);

        const waterMat = this.getFloorMat('water', cell.floorColor);
        if (waterMat) {
          const surface = new THREE.Mesh(this.zoneGeo, waterMat);
          surface.rotation.x = -Math.PI / 2;
          surface.position.y = 0.05;
          surface.receiveShadow = true;
          surface.userData.isFloorSlab = true;
          grp.add(surface);
        }

        // Subtle recessed pool/moat curb lips along edges bordering non-water tiles
        const fGrid = this.gridRef?.[cell.floor];
        if (fGrid) {
          const curbMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
          const isWaterNb = (nx: number, nz: number) =>
            nx >= 0 && nx < this.gridW && nz >= 0 && nz < this.gridH && fGrid[nz][nx].floorTile === 'water';
          const curbH = 0.058;
          if (!isWaterNb(cell.x, cell.z - 1)) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(2, curbH, 0.1), curbMat);
            c.position.set(0, curbH * 0.5, -0.95);
            c.userData.isFloorSlab = true;
            grp.add(c);
          }
          if (!isWaterNb(cell.x, cell.z + 1)) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(2, curbH, 0.1), curbMat);
            c.position.set(0, curbH * 0.5, 0.95);
            c.userData.isFloorSlab = true;
            grp.add(c);
          }
          if (!isWaterNb(cell.x - 1, cell.z)) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(0.1, curbH, 2), curbMat);
            c.position.set(-0.95, curbH * 0.5, 0);
            c.userData.isFloorSlab = true;
            grp.add(c);
          }
          if (!isWaterNb(cell.x + 1, cell.z)) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(0.1, curbH, 2), curbMat);
            c.position.set(0.95, curbH * 0.5, 0);
            c.userData.isFloorSlab = true;
            grp.add(c);
          }
        }
      } else {
        const floorMat = this.getFloorMat(cell.floorTile, cell.floorColor);
        if (floorMat) {
          const slab = new THREE.Mesh(this.floorGeo, floorMat);
          slab.position.y = -0.055;
          slab.receiveShadow = true;
          slab.userData.isFloorSlab = true;
          grp.add(slab);
        }
      }
    }

    // Zone overlay (cached material per zone type)
    if (cell.zone !== 'none') {
      let zMat = this.zoneMats.get(cell.zone);
      if (!zMat) {
        zMat = new THREE.MeshBasicMaterial({
          color: ZONE_COLORS[cell.zone],
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        });
        zMat.userData.shared = true;
        this.zoneMats.set(cell.zone, zMat);
      }
      const zPlane = new THREE.Mesh(this.zoneGeo, zMat);
      zPlane.rotation.x = -Math.PI / 2;
      zPlane.position.y = 0.02;
      zPlane.userData.isZoneOverlay = true;
      grp.add(zPlane);

      // Highlight open (non-wall/non-door) edges on indoor rooms so players see where walls are missing
      if (!isOutdoorZone(cell.zone) && !isRoomBarrier(cell) && this.gridRef) {
        const fGrid = this.gridRef[cell.floor];
        if (fGrid) {
          const isOpenEdge = (nx: number, nz: number): boolean => {
            if (nx < 0 || nx >= this.gridW || nz < 0 || nz >= this.gridH) return true;
            const nb = fGrid[nz][nx];
            return !isRoomBarrier(nb) && nb.zone !== cell.zone;
          };
          const openN = isOpenEdge(cell.x, cell.z - 1);
          const openS = isOpenEdge(cell.x, cell.z + 1);
          const openW = isOpenEdge(cell.x - 1, cell.z);
          const openE = isOpenEdge(cell.x + 1, cell.z);
          if (openN || openS || openW || openE) {
            let warnMat = this.zoneMats.get('room_open_edge');
            if (!warnMat) {
              warnMat = new THREE.MeshBasicMaterial({
                color: '#dc2626',
                transparent: true,
                opacity: 0.85,
                depthWrite: false,
              });
              warnMat.userData.shared = true;
              this.zoneMats.set('room_open_edge', warnMat);
            }
            if (openN) {
              const m = new THREE.Mesh(this.secEdgeHGeo, warnMat);
              m.rotation.x = -Math.PI / 2;
              m.position.set(0, 0.034, -0.94);
              m.userData.isZoneOverlay = true;
              grp.add(m);
            }
            if (openS) {
              const m = new THREE.Mesh(this.secEdgeHGeo, warnMat);
              m.rotation.x = -Math.PI / 2;
              m.position.set(0, 0.034, 0.94);
              m.userData.isZoneOverlay = true;
              grp.add(m);
            }
            if (openW) {
              const m = new THREE.Mesh(this.secEdgeVGeo, warnMat);
              m.rotation.x = -Math.PI / 2;
              m.position.set(-0.94, 0.034, 0);
              m.userData.isZoneOverlay = true;
              grp.add(m);
            }
            if (openE) {
              const m = new THREE.Mesh(this.secEdgeVGeo, warnMat);
              m.rotation.x = -Math.PI / 2;
              m.position.set(0.94, 0.034, 0);
              m.userData.isZoneOverlay = true;
              grp.add(m);
            }
          }
        }
      }
    }

    // Subtle security/punishment perimeter trim when restricted
    if (cell.securityZone && cell.securityZone !== 'shared') {
      const secMeta = getSectorMeta(cell.securityZone, this.rulesRef);
      const bKey = `sec_border_${secMeta.color.toLowerCase()}`;
      let bMat = this.zoneMats.get(bKey);
      if (!bMat) {
        bMat = new THREE.MeshBasicMaterial({
          color: secMeta.color,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
        });
        bMat.userData.shared = true;
        this.zoneMats.set(bKey, bMat);
      }
      for (const zOff of [-0.92, 0.92]) {
        const edgeH = new THREE.Mesh(this.secEdgeHGeo, bMat);
        edgeH.rotation.x = -Math.PI / 2;
        edgeH.position.set(0, 0.028, zOff);
        grp.add(edgeH);
      }
      for (const xOff of [-0.92, 0.92]) {
        const edgeV = new THREE.Mesh(this.secEdgeVGeo, bMat);
        edgeV.rotation.x = -Math.PI / 2;
        edgeV.position.set(xOff, 0.028, 0);
        grp.add(edgeV);
      }
    }

    // Walls / Windows / Doors / Stairs
    if (cell.tile === 'window') {
      const wMesh = this.buildWindowMesh(cell, false);
      if (cell.flip) wMesh.scale.x = -1;
      if (cell.flipZ) wMesh.scale.z = -1;
      wMesh.position.y += cell.offsetY ?? 0;
      grp.add(wMesh);
    } else if (isWallTile(cell.tile)) {
      const wallMesh = this.buildCustomWallMesh(cell, false);
      if (cell.flip) wallMesh.scale.x = -1;
      if (cell.flipZ) wallMesh.scale.z = -1;
      wallMesh.position.y += cell.offsetY ?? 0;
      grp.add(wallMesh);
    } else if (
      cell.tile === 'door_jail' ||
      cell.tile === 'door_wooden' ||
      cell.tile === 'door_fence'
    ) {
      const doorMesh = this.buildDoorMesh(cell, false);
      if (cell.flip) doorMesh.scale.x = -1;
      if (cell.flipZ) doorMesh.scale.z = -1;
      doorMesh.position.y += cell.offsetY ?? 0;
      grp.add(doorMesh);
    } else if (cell.tile === 'stairs_up' || cell.tile === 'stairs_down') {
      const sMesh = this.buildStaircaseMesh(cell, false);
      grp.add(sMesh);
    } else if (cell.tile === 'elevator') {
      const eMesh = this.buildElevatorMesh(cell, false);
      grp.add(eMesh);
    }

    // Furniture (supports multiple items per block via furnitureList)
    const itemsToRender =
      cell.furnitureList && cell.furnitureList.length > 0
        ? cell.furnitureList
        : cell.furniture !== 'none'
        ? [
            {
              type: cell.furniture,
              rot: cell.rot,
              flip: cell.flip,
              flipZ: cell.flipZ,
              offsetY: cell.offsetY,
              offsetX: cell.furnitureOffsetX,
              offsetZ: cell.furnitureOffset,
              style: cell.furnitureStyle,
              material: cell.furnitureMaterial,
              color: cell.furnitureColor,
              base: cell.furnitureBase,
              mount: cell.furnitureMount,
              sinkMount: cell.furnitureSinkMount,
              cabinetLockers: cell.cabinetLockers,
              cabinetScale: cell.cabinetScale,
              lightIntensity: cell.lightIntensity,
              lightStyle: cell.lightStyle,
              lightMode: cell.lightMode,
            },
          ]
        : [];

    const powered = isTilePowered(this.lastUtilityNet, cell.floor, cell.x, cell.z, this.gridW);
    const watered = isTileWatered(this.lastUtilityNet, cell.floor, cell.x, cell.z, this.gridW);
    if (this.tileUtilState[cell.floor]?.[cell.z]) {
      const lightItemMode =
        cell.furnitureList?.find((i) => i.type === 'light')?.lightMode ?? cell.lightMode;
      const litBit = this.isLightCellLit(cell, lightItemMode) ? 4 : 0;
      const ctrlBit = cell.controllerOn === true ? 8 : cell.controllerOn === false ? 16 : 0;
      const lockBit =
        cell.doorLockMode === 'locked_shut'
          ? 32
          : cell.doorLockMode === 'locked_open'
          ? 64
          : 0;
      this.tileUtilState[cell.floor][cell.z][cell.x] =
        (powered ? 1 : 0) | (watered ? 2 : 0) | litBit | ctrlBit | lockBit;
    }

    grp.userData.tileCoord = { x: cell.x, z: cell.z };
    for (const item of itemsToRender) {
      const fMesh = createFurnitureMesh(item.type as FurnitureType, {
        bedStyle: item.style,
        bedMaterial: item.material,
        bedColor: item.color,
        bedBase: item.base,
        bedMount: item.mount,
        sinkMount: item.sinkMount,
        seatingMaterial: item.material,
        seatingColor: item.color,
        cabinetLockers: item.cabinetLockers,
        cabinetScale: item.cabinetScale,
        lightIntensity: item.lightIntensity,
        lightStyle: item.lightStyle,
        isGhost: false,
        isPowered: powered,
        isWatered: watered,
        isLit: this.isLightCellLit(cell, item.lightMode),
        controllerOn: cell.controllerOn,
        doorLockMode: cell.doorLockMode,
      });
      fMesh.rotation.y = (item.rot * Math.PI) / 2;
      if (item.flip) fMesh.scale.x = -1;
      if (item.flipZ) fMesh.scale.z = -1;
      const fBack = (item.offsetZ ?? 0) * 2;
      const fSide = (item.offsetX ?? 0) * 2;
      fMesh.position.set(fSide, item.offsetY ?? 0, fBack);
      grp.add(fMesh);
    }

    this.tileMeshes[cell.floor][cell.z][cell.x] = grp;

    if (!deferFlush) {
      this.flushDirtyChunks();
    }
  }

  private flushDirtyChunks() {
    if (this.dirtyChunks.size === 0) return;
    for (const key of this.dirtyChunks) {
      const [fStr, cxStr, czStr] = key.split(':');
      const f = Number(fStr);
      const cx = Number(cxStr);
      const cz = Number(czStr);
      const fMap = this.chunkGroups[f];
      if (!fMap) continue;
      const mapKey = `${cx},${cz}`;
      const oldChunk = fMap.get(mapKey);
      if (oldChunk) {
        this.floorGroups[f].remove(oldChunk);
        disposeChunkGroup(oldChunk);
        fMap.delete(mapKey);
      }

      const fTiles = this.tileMeshes[f];
      if (!fTiles) continue;
      const x0 = cx * CHUNK_SIZE;
      const z0 = cz * CHUNK_SIZE;
      const x1 = Math.min(this.gridW, x0 + CHUNK_SIZE);
      const z1 = Math.min(this.gridH, z0 + CHUNK_SIZE);
      const tiles: THREE.Group[] = [];
      for (let z = z0; z < z1; z++) {
        const row = fTiles[z];
        if (!row) continue;
        for (let x = x0; x < x1; x++) {
          const t = row[x];
          if (t) tiles.push(t);
        }
      }
      if (tiles.length === 0) continue;

      const merged = buildMergedChunkGroup(tiles, this.materialPool);
      fMap.set(mapKey, merged);
      this.floorGroups[f].add(merged);

      if (
        this.cameraMode !== 'firstperson' &&
        this.cameraMode !== 'exterior' &&
        f !== this.currentFloor
      ) {
        const op = f < this.currentFloor ? 0.28 : 0.16;
        this.applyFloorOpacity(merged, op, f > this.currentFloor);
      }
    }
    this.dirtyChunks.clear();
  }

  private getFloorMat(tile: TileType, floorColor?: string): THREE.Material | null {
    let base: THREE.MeshStandardMaterial | null = null;
    switch (tile) {
      case 'grass':
        base = this.matGrass;
        break;
      case 'dirt':
        base = this.matDirt;
        break;
      case 'stone':
        base = this.matStone;
        break;
      case 'sand':
        base = this.matSand;
        break;
      case 'gravel':
        base = this.matGravel;
        break;
      case 'concrete':
      case 'wall_brick':
      case 'wall_bars':
      case 'door_jail':
      case 'door_wooden':
      case 'stairs_up':
      case 'stairs_down':
      case 'elevator':
        base = this.matConcrete;
        break;
      case 'water': {
        const colHex = (floorColor || '#38bdf8').toLowerCase();
        const wKey = `water_surf_${colHex}`;
        let wMat = this.coloredFloorMats.get(wKey);
        if (!wMat) {
          const mt = getModelTextures();
          wMat = new THREE.MeshStandardMaterial({
            map: mt.waterRipple,
            bumpMap: mt.waterRippleBump,
            bumpScale: 0.026,
            color: new THREE.Color(colHex),
            roughness: 0.06,
            metalness: 0.14,
            transparent: true,
            opacity: 0.48,
            depthWrite: false,
          });
          wMat.userData.shared = true;
          this.coloredFloorMats.set(wKey, wMat);
        }
        return wMat;
      }
      case 'floor_tile':
        base = this.matTile;
        break;
      case 'floor_wood':
        base = this.matWood;
        break;
      case 'floor_yard':
        base = this.matYard;
        break;
      default:
        return null;
    }
    if (!floorColor) {
      return base;
    }
    const key = `${tile}_${floorColor.toLowerCase()}`;
    let cached = this.coloredFloorMats.get(key);
    if (!cached) {
      cached = new THREE.MeshStandardMaterial({
        map: base.map,
        bumpMap: base.bumpMap,
        bumpScale: base.bumpScale,
        color: new THREE.Color(floorColor),
        roughness: base.roughness,
      });
      this.coloredFloorMats.set(key, cached);
    }
    return cached;
  }

  private createWallMaterial(
    matType: WallMaterial,
    colorHex: string,
    isGhost: boolean
  ): THREE.MeshStandardMaterial {
    const key = `${matType}_${colorHex.toLowerCase()}_${isGhost ? 1 : 0}`;
    const existing = this.wallMats.get(key);
    if (existing) return existing;

    const color = new THREE.Color(colorHex);
    let mat: THREE.MeshStandardMaterial;
    if (matType === 'glass') {
      mat = new THREE.MeshStandardMaterial({
        color,
        transparent: true,
        opacity: isGhost ? 0.3 : 0.42,
        roughness: 0.08,
        metalness: 0.15,
      });
    } else {
      const texMap: Partial<Record<WallMaterial, THREE.CanvasTexture>> = {
        brick: this.textures.brick,
        concrete: this.textures.concreteWall,
        stone_brick: this.textures.stoneBrick,
        metal: this.textures.metal,
        wood: this.textures.wood,
      };
      const bumpMapLookup: Partial<Record<WallMaterial, { map: THREE.CanvasTexture; scale: number }>> = {
        brick: { map: this.textures.brickBump, scale: 0.08 },
        concrete: { map: this.textures.concreteWallBump, scale: 0.022 },
        stone_brick: { map: this.textures.stoneBrickBump, scale: 0.085 },
        metal: { map: this.textures.metalBump, scale: 0.06 },
        wood: { map: this.textures.woodBump, scale: 0.045 },
      };
      const bumpInfo = bumpMapLookup[matType];
      mat = new THREE.MeshStandardMaterial({
        map: texMap[matType] ?? null,
        bumpMap: bumpInfo?.map ?? null,
        bumpScale: bumpInfo?.scale ?? 0,
        color,
        roughness: matType === 'metal' || matType === 'iron_bars' ? 0.35 : 0.82,
        metalness: matType === 'metal' || matType === 'iron_bars' ? 0.72 : 0.05,
        transparent: isGhost,
        opacity: isGhost ? 0.58 : 1,
      });
    }
    mat.userData.shared = true;
    this.wallMats.set(key, mat);
    return mat;
  }

  private buildWindowMesh(cell: CellData, isGhost: boolean): THREE.Group {
    const grp = new THREE.Group();
    const matType: WallMaterial = cell.wallMaterial ?? 'brick';
    const colorHex = cell.wallColor ?? '#b96a5d';
    const thickness = Math.max(0.25, Math.min(1.0, cell.wallThickness ?? 0.5));
    const tWorld = thickness * 2;
    const wallH =
      cell.wallKind === 'outer'
        ? Math.max(1.5, Math.min(6.0, cell.wallHeight ?? 3.2))
        : FLOOR_HEIGHT - 0.1;

    const wallMat = this.createWallMaterial(
      matType === 'glass' || matType === 'iron_bars' ? 'concrete' : matType,
      colorHex,
      isGhost
    );
    const mt = getModelTextures();
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: mt.paintedMetal,
      bumpMap: mt.paintedMetalBump,
      bumpScale: 0.025,
      roughness: 0.4,
      metalness: 0.6,
      transparent: isGhost,
      opacity: isGhost ? 0.55 : 1,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: isGhost ? 0.25 : 0.42,
      roughness: 0.08,
      metalness: 0.15,
    });

    // Determine orientation from neighbors or rot
    const isWallOrDoor = (fx: number, fz: number) => {
      if (!this.gridRef || fx < 0 || fx >= this.gridW || fz < 0 || fz >= this.gridH) return false;
      const nb = this.gridRef[cell.floor][fz][fx];
      return isWallTile(nb.tile) || isDoorTile(nb.tile);
    };
    const hasEW = isWallOrDoor(cell.x - 1, cell.z) || isWallOrDoor(cell.x + 1, cell.z);
    const hasNS = isWallOrDoor(cell.x, cell.z - 1) || isWallOrDoor(cell.x, cell.z + 1);

    // Custom Window dimensions
    const winFrac = Math.max(0.35, Math.min(1.0, cell.windowWidth ?? 0.85));
    const winW = winFrac * 2;
    const sillH = Math.max(0.2, Math.min(1.8, cell.windowSill ?? 0.95));
    const midH = Math.min(
      Math.max(0.4, Math.min(2.2, cell.windowHeight ?? 1.65)),
      wallH - sillH - 0.15
    );
    const lintelH = Math.max(0.15, wallH - sillH - midH);
    const midY = sillH + midH / 2;

    // Lower sill
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2, sillH, tWorld), wallMat);
    sill.position.y = sillH / 2;
    sill.castShadow = !isGhost;
    sill.receiveShadow = !isGhost;
    grp.add(sill);

    // Upper lintel
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2, lintelH, tWorld), wallMat);
    lintel.position.y = wallH - lintelH / 2;
    lintel.castShadow = !isGhost;
    lintel.receiveShadow = !isGhost;
    grp.add(lintel);

    // Side wall jambs if windowWidth < 1.0
    const jambW = (2 - winW) / 2;
    if (jambW > 0.02) {
      const jambL = new THREE.Mesh(new THREE.BoxGeometry(jambW, midH, tWorld), wallMat);
      jambL.position.set(-1 + jambW / 2, midY, 0);
      jambL.castShadow = !isGhost;
      jambL.receiveShadow = !isGhost;
      const jambR = new THREE.Mesh(new THREE.BoxGeometry(jambW, midH, tWorld), wallMat);
      jambR.position.set(1 - jambW / 2, midY, 0);
      jambR.castShadow = !isGhost;
      jambR.receiveShadow = !isGhost;
      grp.add(jambL, jambR);
    }

    // Window frame
    const frameThick = 0.1;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(frameThick, midH, tWorld * 0.92), frameMat);
    sideL.position.set(-winW / 2 + frameThick / 2, midY, 0);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(frameThick, midH, tWorld * 0.92), frameMat);
    sideR.position.set(winW / 2 - frameThick / 2, midY, 0);
    grp.add(sideL, sideR);

    // Window insert material (Glass, Iron Bars, Tinted Glass, Security Mesh)
    const insertMatType = cell.windowMaterial ?? 'glass';
    const paneW = Math.max(0.2, winW - frameThick * 2);

    if (insertMatType === 'iron_bars') {
      const barMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.35,
        metalness: 0.78,
        transparent: isGhost,
        opacity: isGhost ? 0.55 : 1,
      });
      const count = Math.max(2, Math.round(paneW / 0.32));
      const barGeo = new THREE.CylinderGeometry(0.035, 0.035, midH, 14);
      for (let i = 0; i < count; i++) {
        const frac = count === 1 ? 0 : (i / (count - 1) - 0.5) * (paneW - 0.18);
        const bar = new THREE.Mesh(barGeo, barMat);
        bar.position.set(frac, midY, 0);
        bar.castShadow = !isGhost;
        grp.add(bar);
      }
      if (midH > 1.05) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(paneW, 0.06, 0.08), barMat);
        cross.position.set(0, midY, 0);
        grp.add(cross);
      }
    } else if (insertMatType === 'mesh') {
      const meshMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.45,
        metalness: 0.7,
        transparent: isGhost,
        opacity: isGhost ? 0.55 : 1,
      });
      const vCount = Math.max(4, Math.round(paneW / 0.18));
      for (let i = 0; i < vCount; i++) {
        const xOff = (i / (vCount - 1) - 0.5) * (paneW - 0.08);
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.025, midH, 0.04), meshMat);
        vBar.position.set(xOff, midY, 0);
        grp.add(vBar);
      }
      const hCount = Math.max(3, Math.round(midH / 0.22));
      for (let j = 0; j < hCount; j++) {
        const yOff = sillH + (j / (hCount - 1)) * (midH - 0.08) + 0.04;
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(paneW, 0.025, 0.04), meshMat);
        hBar.position.set(0, yOff, 0);
        grp.add(hBar);
      }
    } else {
      const isTinted = insertMatType === 'tinted_glass';
      const paneMat = isTinted
        ? new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            transparent: true,
            opacity: isGhost ? 0.35 : 0.74,
            roughness: 0.08,
            metalness: 0.35,
          })
        : glassMat;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, midH, 0.12), frameMat);
      mullion.position.set(0, midY, 0);
      grp.add(mullion);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(paneW, midH - 0.04, 0.08), paneMat);
      pane.position.set(0, midY, 0);
      grp.add(pane);
    }

    if (hasNS && !hasEW) {
      grp.rotation.y = Math.PI / 2;
    } else if (!hasEW && !hasNS) {
      grp.rotation.y = (cell.rot * Math.PI) / 2;
    }

    const offsetWorld = Math.max(
      -1 + tWorld / 2,
      Math.min(1 - tWorld / 2, (cell.wallOffset ?? 0) * 2)
    );
    if (Math.abs(offsetWorld) > 0.001) {
      const inner = new THREE.Group();
      while (grp.children.length > 0) {
        inner.add(grp.children[0]);
      }
      inner.position.z = offsetWorld;
      grp.add(inner);
    }

    return grp;
  }

  private buildDoorMesh(cell: CellData, isGhost: boolean): THREE.Group {
    const grp = new THREE.Group();
    const matType: WallMaterial = cell.wallMaterial ?? 'brick';
    const wallColorHex = cell.wallColor ?? '#b96a5d';
    const thickness = Math.max(0.25, Math.min(1.0, cell.wallThickness ?? 0.5));
    const tWorld = thickness * 2;
    const wallH =
      cell.wallKind === 'outer'
        ? Math.max(1.5, Math.min(6.0, cell.wallHeight ?? 3.2))
        : FLOOR_HEIGHT - 0.1;

    const wallMat = this.createWallMaterial(
      matType === 'glass' || matType === 'iron_bars' ? 'concrete' : matType,
      wallColorHex,
      isGhost
    );
    const mt = getModelTextures();
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: mt.paintedMetal,
      bumpMap: mt.paintedMetalBump,
      bumpScale: 0.025,
      roughness: 0.4,
      metalness: 0.65,
      transparent: isGhost,
      opacity: isGhost ? 0.55 : 1,
    });

    const isWallOrDoor = (fx: number, fz: number) => {
      if (!this.gridRef || fx < 0 || fx >= this.gridW || fz < 0 || fz >= this.gridH) return false;
      const nb = this.gridRef[cell.floor][fz][fx];
      return isWallTile(nb.tile) || isDoorTile(nb.tile);
    };
    const hasEW = isWallOrDoor(cell.x - 1, cell.z) || isWallOrDoor(cell.x + 1, cell.z);
    const hasNS = isWallOrDoor(cell.x, cell.z - 1) || isWallOrDoor(cell.x, cell.z + 1);

    const isFenceGate = cell.tile === 'door_fence';
    const doorFrac = Math.max(0.5, Math.min(1.0, cell.doorWidth ?? 0.85));
    const doorW = doorFrac * 2;
    const doorH = isFenceGate ? wallH : Math.max(1.8, Math.min(wallH - 0.15, cell.doorHeight ?? 2.45));
    const lintelH = isFenceGate ? 0 : Math.max(0.15, wallH - doorH);

    // Upper wall lintel (omitted for open-top fence gates)
    if (!isFenceGate && lintelH > 0.01) {
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(2, lintelH, tWorld), wallMat);
      lintel.position.y = wallH - lintelH / 2;
      lintel.castShadow = !isGhost;
      lintel.receiveShadow = !isGhost;
      grp.add(lintel);
    }

    // Side wall jambs if doorWidth < 1.0 (for solid/jail doors)
    const jambW = (2 - doorW) / 2;
    if (!isFenceGate && jambW > 0.02) {
      const jambL = new THREE.Mesh(new THREE.BoxGeometry(jambW, doorH, tWorld), wallMat);
      jambL.position.set(-1 + jambW / 2, doorH / 2, 0);
      jambL.castShadow = !isGhost;
      jambL.receiveShadow = !isGhost;
      const jambR = new THREE.Mesh(new THREE.BoxGeometry(jambW, doorH, tWorld), wallMat);
      jambR.position.set(1 - jambW / 2, doorH / 2, 0);
      jambR.castShadow = !isGhost;
      jambR.receiveShadow = !isGhost;
      grp.add(jambL, jambR);
    }

    // Door frame / Gate posts
    const frameThick = 0.09;
    if (isFenceGate) {
      const postGeo = new THREE.CylinderGeometry(0.065, 0.075, doorH, 18);
      const pL = new THREE.Mesh(postGeo, frameMat);
      pL.position.set(-doorW / 2 + 0.05, doorH / 2, 0);
      const pR = new THREE.Mesh(postGeo, frameMat);
      pR.position.set(doorW / 2 - 0.05, doorH / 2, 0);
      grp.add(pL, pR);
    } else {
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(frameThick, doorH, tWorld * 0.94), frameMat);
      sideL.position.set(-doorW / 2 + frameThick / 2, doorH / 2, 0);
      const sideR = new THREE.Mesh(new THREE.BoxGeometry(frameThick, doorH, tWorld * 0.94), frameMat);
      sideR.position.set(doorW / 2 - frameThick / 2, doorH / 2, 0);
      grp.add(sideL, sideR);
    }

    // Door leaf (closed, swung 90 deg, or slid left/right into wall)
    const leafW = Math.max(0.4, doorW - frameThick * 2);
    const leafGrp = new THREE.Group();
    const action = cell.doorAction ?? 'swing';
    const isOpen = cell.doorOpen ?? false;
    let leafX = -leafW / 2;
    let leafRotY = 0;

    if (isOpen) {
      if (action === 'swing') {
        leafRotY = Math.PI / 2;
      } else if (action === 'slide_left') {
        leafX = -leafW / 2 - leafW * 0.92;
      } else if (action === 'slide_right') {
        leafX = -leafW / 2 + leafW * 0.92;
      }
    }

    leafGrp.position.set(leafX, 0, 0);
    leafGrp.rotation.y = leafRotY;

    const dMatType: DoorMaterial =
      cell.doorMaterial ?? (cell.tile === 'door_jail' ? 'steel_bars' : 'wood');
    const dColor =
      cell.doorColor ?? (cell.tile === 'door_jail' ? '#64748b' : '#92400e');

    const leafMat = new THREE.MeshStandardMaterial({
      color: dColor,
      map:
        dMatType === 'wood'
          ? mt.woodGrain
          : dMatType === 'polymer'
          ? mt.polymer
          : mt.brushedMetal,
      bumpMap:
        dMatType === 'wood'
          ? mt.woodGrainBump
          : dMatType === 'polymer'
          ? mt.polymerBump
          : mt.brushedMetalBump,
      bumpScale: dMatType === 'wood' ? 0.04 : dMatType === 'polymer' ? 0.02 : 0.025,
      roughness: dMatType === 'wood' ? 0.72 : dMatType === 'polymer' ? 0.45 : 0.38,
      metalness: dMatType === 'wood' || dMatType === 'polymer' ? 0.05 : 0.72,
      transparent: isGhost,
      opacity: isGhost ? 0.58 : 1,
    });

    if (isFenceGate) {
      const gateMat = new THREE.MeshStandardMaterial({
        color: cell.doorColor ?? '#cbd5e1',
        map: mt.brushedMetal,
        bumpMap: mt.brushedMetalBump,
        bumpScale: 0.02,
        roughness: 0.4,
        metalness: 0.72,
        transparent: isGhost,
        opacity: isGhost ? 0.58 : 1,
      });
      const topR = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.08, 0.08), gateMat);
      topR.position.set(leafW / 2, doorH - 0.1, 0);
      const midR = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.06, 0.06), gateMat);
      midR.position.set(leafW / 2, doorH * 0.48, 0);
      const botR = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.08, 0.08), gateMat);
      botR.position.set(leafW / 2, 0.06, 0);
      const sidePipeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, doorH - 0.1, 0.07), gateMat);
      sidePipeL.position.set(0.035, doorH / 2, 0);
      const sidePipeR = new THREE.Mesh(new THREE.BoxGeometry(0.07, doorH - 0.1, 0.07), gateMat);
      sidePipeR.position.set(leafW - 0.035, doorH / 2, 0);
      leafGrp.add(topR, midR, botR, sidePipeL, sidePipeR);

      const wireGeo = new THREE.BoxGeometry(0.025, doorH - 0.2, 0.025);
      const wCount = Math.max(4, Math.round(leafW / 0.24));
      for (let i = 0; i < wCount; i++) {
        const wx = (i / (wCount - 1)) * (leafW - 0.2) + 0.1;
        const w1 = new THREE.Mesh(wireGeo, gateMat);
        w1.position.set(wx, doorH / 2, 0);
        w1.rotation.z = 0.24;
        const w2 = new THREE.Mesh(wireGeo, gateMat);
        w2.position.set(wx, doorH / 2, 0);
        w2.rotation.z = -0.24;
        leafGrp.add(w1, w2);
      }
    } else if (dMatType === 'steel_bars') {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.14, 0.12), leafMat);
      topRail.position.set(leafW / 2, doorH - 0.07, 0);
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.14, 0.12), leafMat);
      botRail.position.set(leafW / 2, 0.07, 0);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.1, 0.12), leafMat);
      midRail.position.set(leafW / 2, doorH * 0.48, 0);
      leafGrp.add(topRail, botRail, midRail);

      const barCount = Math.max(3, Math.round(leafW / 0.28));
      const barGeo = new THREE.CylinderGeometry(0.032, 0.032, doorH - 0.14, 14);
      for (let i = 0; i < barCount; i++) {
        const bx = (i / (barCount - 1)) * (leafW - 0.14) + 0.07;
        const bar = new THREE.Mesh(barGeo, leafMat);
        bar.position.set(bx, doorH / 2, 0);
        bar.castShadow = !isGhost;
        leafGrp.add(bar);
      }
    } else {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH - 0.04, 0.12), leafMat);
      panel.position.set(leafW / 2, doorH / 2, 0);
      panel.castShadow = !isGhost;
      leafGrp.add(panel);

      if (dMatType === 'glass_panel') {
        const panelMatType = cell.doorPanelMaterial ?? 'glass';
        const pw = leafW * 0.56;
        const ph = doorH * 0.42;
        const py = doorH * 0.65;

        if (panelMatType === 'iron_bars') {
          const barMat = new THREE.MeshStandardMaterial({
            color: 0x94a3b8,
            metalness: 0.8,
            roughness: 0.3,
            transparent: isGhost,
            opacity: isGhost ? 0.55 : 1,
          });
          const frame = new THREE.Mesh(
            new THREE.BoxGeometry(pw, ph, 0.13),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, transparent: true, opacity: 0.35 })
          );
          frame.position.set(leafW / 2, py, 0);
          leafGrp.add(frame);
          const count = 4;
          const bGeo = new THREE.CylinderGeometry(0.02, 0.02, ph, 14);
          for (let i = 0; i < count; i++) {
            const bx = leafW / 2 + (i / (count - 1) - 0.5) * (pw - 0.12);
            const bar = new THREE.Mesh(bGeo, barMat);
            bar.position.set(bx, py, 0);
            leafGrp.add(bar);
          }
        } else if (panelMatType === 'mesh') {
          const meshMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            metalness: 0.7,
            roughness: 0.4,
            transparent: isGhost,
            opacity: isGhost ? 0.55 : 1,
          });
          for (let i = 0; i < 5; i++) {
            const bx = leafW / 2 + (i / 4 - 0.5) * (pw - 0.06);
            const vb = new THREE.Mesh(new THREE.BoxGeometry(0.02, ph, 0.14), meshMat);
            vb.position.set(bx, py, 0);
            leafGrp.add(vb);
          }
          for (let j = 0; j < 4; j++) {
            const by = py + (j / 3 - 0.5) * (ph - 0.06);
            const hb = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.02, 0.14), meshMat);
            hb.position.set(leafW / 2, by, 0);
            leafGrp.add(hb);
          }
        } else {
          const isTinted = panelMatType === 'tinted_glass';
          const glassPane = new THREE.Mesh(
            new THREE.BoxGeometry(pw, ph, 0.14),
            new THREE.MeshStandardMaterial({
              color: isTinted ? 0x1e293b : 0xbae6fd,
              transparent: true,
              opacity: isGhost ? 0.3 : isTinted ? 0.76 : 0.48,
              roughness: 0.1,
              metalness: isTinted ? 0.35 : 0.1,
            })
          );
          glassPane.position.set(leafW / 2, py, 0);
          leafGrp.add(glassPane);
        }
      }

      // Handle
      const handleMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.85, roughness: 0.25 });
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.22), handleMat);
      handle.position.set(leafW - 0.14, 1.05, 0);
      leafGrp.add(handle);
    }

    grp.add(leafGrp);

    // Glowing lock status LED above door lintel when locked shut (red) or held open (green)
    if (!isGhost && (cell.doorLockMode === 'locked_shut' || cell.doorLockMode === 'locked_open')) {
      const ledColor = cell.doorLockMode === 'locked_shut' ? 0xef4444 : 0x22c55e;
      const ledMat = new THREE.MeshStandardMaterial({
        color: ledColor,
        emissive: ledColor,
        emissiveIntensity: 1.5,
        roughness: 0.25,
      });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, tWorld + 0.08), ledMat);
      led.position.set(0, doorH + 0.06, 0);
      grp.add(led);
    }

    if (hasNS && !hasEW) {
      grp.rotation.y = Math.PI / 2;
    } else if (!hasEW && !hasNS) {
      grp.rotation.y = (cell.rot * Math.PI) / 2;
    }

    const offsetWorld = Math.max(
      -1 + tWorld / 2,
      Math.min(1 - tWorld / 2, (cell.wallOffset ?? 0) * 2)
    );
    if (Math.abs(offsetWorld) > 0.001) {
      const inner = new THREE.Group();
      while (grp.children.length > 0) {
        inner.add(grp.children[0]);
      }
      inner.position.z = offsetWorld;
      grp.add(inner);
    }

    return grp;
  }

  private buildCustomWallMesh(cell: CellData, isGhost: boolean): THREE.Group {
    const grp = new THREE.Group();
    const matType: WallMaterial =
      cell.wallMaterial ?? (cell.tile === 'wall_bars' ? 'iron_bars' : 'brick');
    const colorHex =
      cell.wallColor ?? (matType === 'iron_bars' ? '#94a3b8' : '#b96a5d');
    const thickness = Math.max(0.25, Math.min(1.0, cell.wallThickness ?? 1.0));
    const tWorld = thickness * 2; // 1 block = 2 world units = 1.0m
    const offsetWorld = Math.max(
      -1 + tWorld / 2,
      Math.min(1 - tWorld / 2, (cell.wallOffset ?? 0) * 2)
    );
    const wallH =
      cell.wallKind === 'outer'
        ? Math.max(1.5, Math.min(6.0, cell.wallHeight ?? 3.2))
        : FLOOR_HEIGHT - 0.1;

    const mat = this.createWallMaterial(matType, colorHex, isGhost);
    const autoConnect = cell.wallAutoConnect !== false;
    const removed = cell.wallRemovedArms;
    const isWallOrDoor = (fx: number, fz: number) => {
      if (!autoConnect || !this.gridRef || fx < 0 || fx >= this.gridW || fz < 0 || fz >= this.gridH) {
        return false;
      }
      const nb = this.gridRef[cell.floor][fz][fx];
      if (nb.wallAutoConnect === false) return false;
      return isWallTile(nb.tile) || isDoorTile(nb.tile);
    };
    const tagSegment = (obj: THREE.Object3D, seg: 'n' | 's' | 'e' | 'w') => {
      obj.userData.wallSegment = seg;
      obj.userData.wallCell = { floor: cell.floor, x: cell.x, z: cell.z };
      if (
        !isGhost &&
        this.selectedWallSegment &&
        this.selectedWallSegment.floor === cell.floor &&
        this.selectedWallSegment.x === cell.x &&
        this.selectedWallSegment.z === cell.z &&
        this.selectedWallSegment.seg === seg &&
        (obj as THREE.Mesh).isMesh
      ) {
        const hlMat = mat.clone();
        hlMat.color.setHex(0xf59e0b);
        hlMat.emissive.setHex(0xb45309);
        hlMat.emissiveIntensity = 0.65;
        (obj as THREE.Mesh).material = hlMat;
      }
    };

    if (matType === 'iron_bars' || matType === 'fence') {
      const hasN = isWallOrDoor(cell.x, cell.z - 1);
      const hasS = isWallOrDoor(cell.x, cell.z + 1);
      const hasW = isWallOrDoor(cell.x - 1, cell.z);
      const hasE = isWallOrDoor(cell.x + 1, cell.z);
      const diagNE = !hasN && !hasE && isWallOrDoor(cell.x + 1, cell.z - 1);
      const diagNW = !hasN && !hasW && isWallOrDoor(cell.x - 1, cell.z - 1);
      const diagSE = !hasS && !hasE && isWallOrDoor(cell.x + 1, cell.z + 1);
      const diagSW = !hasS && !hasW && isWallOrDoor(cell.x - 1, cell.z + 1);
      const diagList: Array<[number, number]> = [];
      if (diagNE) diagList.push([1, -1]);
      if (diagNW) diagList.push([-1, -1]);
      if (diagSE) diagList.push([1, 1]);
      if (diagSW) diagList.push([-1, 1]);

      const anyOrth = hasN || hasS || hasW || hasE;
      const anyNeighbor = anyOrth || diagList.length > 0;

      const ewMode = anyOrth ? hasE || hasW : !anyNeighbor && cell.rot % 2 === 0;
      const nsMode = anyOrth ? hasN || hasS : !anyNeighbor && cell.rot % 2 === 1;
      const postX = nsMode ? offsetWorld : 0;
      const postZ = ewMode ? offsetWorld : 0;

      // Central corner/junction post
      const postRad = matType === 'fence' ? 0.065 : 0.045 + thickness * 0.04;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(postRad, postRad * 1.1, wallH, 18),
        mat
      );
      post.position.set(postX, wallH / 2, postZ);
      post.castShadow = !isGhost;
      grp.add(post);

      const addOpenArmVec = (vx: number, vz: number, seg?: 'n' | 's' | 'e' | 'w') => {
        if (seg && removed?.[seg]) return;
        const edgeDist = Math.hypot(vx, vz) + (seg ? 0 : 0.05);
        if (edgeDist <= 0.05) return;
        const armGrp = new THREE.Group();
        armGrp.position.set(postX, 0, postZ);
        armGrp.rotation.y = Math.atan2(vx, vz);

        if (matType === 'iron_bars') {
          const railW = Math.max(0.14, tWorld * 0.28);
          const topR = new THREE.Mesh(new THREE.BoxGeometry(railW, 0.14, edgeDist), mat);
          topR.position.set(0, wallH - 0.16, edgeDist / 2);
          const botR = new THREE.Mesh(new THREE.BoxGeometry(railW, 0.12, edgeDist), mat);
          botR.position.set(0, 0.06, edgeDist / 2);
          if (seg) {
            tagSegment(topR, seg);
            tagSegment(botR, seg);
          }
          armGrp.add(topR, botR);

          const barRadius = 0.03 + thickness * 0.04;
          const barGeo = new THREE.CylinderGeometry(barRadius, barRadius, wallH, 14);
          const count = Math.max(2, Math.round(edgeDist / 0.38));
          for (let i = 1; i <= count; i++) {
            const frac = i / (count + 0.3);
            const bar = new THREE.Mesh(barGeo, mat);
            bar.position.set(0, wallH / 2, edgeDist * frac);
            bar.castShadow = !isGhost;
            if (seg) tagSegment(bar, seg);
            armGrp.add(bar);
          }
        } else {
          const topR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, edgeDist), mat);
          topR.position.set(0, wallH - 0.12, edgeDist / 2);
          const midR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, edgeDist), mat);
          midR.position.set(0, wallH * 0.48, edgeDist / 2);
          const botR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, edgeDist), mat);
          botR.position.set(0, 0.05, edgeDist / 2);
          if (seg) {
            tagSegment(topR, seg);
            tagSegment(midR, seg);
            tagSegment(botR, seg);
          }
          armGrp.add(topR, midR, botR);

          const wireGeo = new THREE.BoxGeometry(0.025, wallH - 0.2, 0.025);
          const wCount = Math.max(3, Math.round(edgeDist / 0.24));
          for (let i = 1; i <= wCount; i++) {
            const frac = (i - 0.5) / wCount;
            const wz = edgeDist * frac;
            const w1 = new THREE.Mesh(wireGeo, mat);
            w1.position.set(0, wallH / 2, wz);
            w1.rotation.x = 0.24;
            const w2 = new THREE.Mesh(wireGeo, mat);
            w2.position.set(0, wallH / 2, wz);
            w2.rotation.x = -0.24;
            if (seg) {
              tagSegment(w1, seg);
              tagSegment(w2, seg);
            }
            armGrp.add(w1, w2);
          }
        }
        grp.add(armGrp);
      };

      if (anyNeighbor) {
        if (hasN) addOpenArmVec(0, -1 - postZ, 'n');
        if (hasS) addOpenArmVec(0, 1 - postZ, 's');
        if (hasW) addOpenArmVec(-1 - postX, 0, 'w');
        if (hasE) addOpenArmVec(1 - postX, 0, 'e');
        for (const [dx, dz] of diagList) {
          addOpenArmVec(dx - postX, dz - postZ);
        }
      } else {
        if (cell.rot % 2 === 0) {
          addOpenArmVec(-1 - postX, 0, 'w');
          addOpenArmVec(1 - postX, 0, 'e');
        } else {
          addOpenArmVec(0, -1 - postZ, 'n');
          addOpenArmVec(0, 1 - postZ, 's');
        }
      }
      if (cell.wallKind === 'outer' && (cell.barbedWire || cell.electrified)) {
        this.addOuterWallUpgrades(grp, cell, wallH, postX, postZ, ewMode, nsMode, isGhost, diagList, anyOrth);
      }
      return grp;
    }

    // Full 1.0m thickness block
    if (thickness >= 0.98) {
      const hasN = isWallOrDoor(cell.x, cell.z - 1);
      const hasS = isWallOrDoor(cell.x, cell.z + 1);
      const hasW = isWallOrDoor(cell.x - 1, cell.z);
      const hasE = isWallOrDoor(cell.x + 1, cell.z);
      const anyOrth = hasN || hasS || hasW || hasE;
      const diagList: Array<[number, number]> = [];
      if (!hasN && !hasE && isWallOrDoor(cell.x + 1, cell.z - 1)) diagList.push([1, -1]);
      if (!hasN && !hasW && isWallOrDoor(cell.x - 1, cell.z - 1)) diagList.push([-1, -1]);
      if (!hasS && !hasE && isWallOrDoor(cell.x + 1, cell.z + 1)) diagList.push([1, 1]);
      if (!hasS && !hasW && isWallOrDoor(cell.x - 1, cell.z + 1)) diagList.push([-1, 1]);

      if (diagList.length > 0 && !anyOrth) {
        const isStraightDiag =
          diagList.length === 2 &&
          diagList[0][0] === -diagList[1][0] &&
          diagList[0][1] === -diagList[1][1];
        if (isStraightDiag) {
          const beam = new THREE.Mesh(
            new THREE.BoxGeometry(1.42, wallH, 2 * Math.SQRT2),
            mat
          );
          beam.position.set(0, wallH / 2, 0);
          beam.rotation.y = Math.atan2(diagList[0][0], diagList[0][1]);
          beam.castShadow = !isGhost && matType !== 'glass';
          beam.receiveShadow = !isGhost;
          grp.add(beam);
        } else {
          const hub = new THREE.Mesh(
            new THREE.CylinderGeometry(0.71, 0.71, wallH, 24),
            mat
          );
          hub.position.set(0, wallH / 2, 0);
          hub.castShadow = !isGhost && matType !== 'glass';
          hub.receiveShadow = !isGhost;
          grp.add(hub);
          for (const [dx, dz] of diagList) {
            const armGrp = new THREE.Group();
            armGrp.rotation.y = Math.atan2(dx, dz);
            const arm = new THREE.Mesh(new THREE.BoxGeometry(1.42, wallH, Math.SQRT2), mat);
            arm.position.set(0, wallH / 2, Math.SQRT2 * 0.5);
            arm.castShadow = !isGhost && matType !== 'glass';
            arm.receiveShadow = !isGhost;
            armGrp.add(arm);
            grp.add(armGrp);
          }
        }
      } else {
        const geo =
          Math.abs(wallH - (FLOOR_HEIGHT - 0.1)) < 0.02
            ? this.wallGeo
            : new THREE.BoxGeometry(2, wallH, 2);
        const wall = new THREE.Mesh(geo, mat);
        wall.position.y = wallH / 2;
        wall.castShadow = !isGhost && matType !== 'glass';
        wall.receiveShadow = !isGhost;
        grp.add(wall);
        for (const [dx, dz] of diagList) {
          const armGrp = new THREE.Group();
          armGrp.rotation.y = Math.atan2(dx, dz);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.42, wallH, Math.SQRT2), mat);
          arm.position.set(0, wallH / 2, Math.SQRT2 * 0.5);
          arm.castShadow = !isGhost && matType !== 'glass';
          arm.receiveShadow = !isGhost;
          armGrp.add(arm);
          grp.add(armGrp);
        }
      }

      if (cell.wallKind === 'outer' && (cell.barbedWire || cell.electrified)) {
        this.addOuterWallUpgrades(
          grp,
          cell,
          wallH,
          0,
          0,
          cell.rot % 2 === 0,
          cell.rot % 2 === 1,
          isGhost,
          diagList,
          anyOrth
        );
      }
      return grp;
    }

    // Thin walls (< 1.0m): central post + connected neighbor arms (orthogonal + diagonal)
    const hasN = isWallOrDoor(cell.x, cell.z - 1);
    const hasS = isWallOrDoor(cell.x, cell.z + 1);
    const hasW = isWallOrDoor(cell.x - 1, cell.z);
    const hasE = isWallOrDoor(cell.x + 1, cell.z);
    const diagList: Array<[number, number]> = [];
    if (!hasN && !hasE && isWallOrDoor(cell.x + 1, cell.z - 1)) diagList.push([1, -1]);
    if (!hasN && !hasW && isWallOrDoor(cell.x - 1, cell.z - 1)) diagList.push([-1, -1]);
    if (!hasS && !hasE && isWallOrDoor(cell.x + 1, cell.z + 1)) diagList.push([1, 1]);
    if (!hasS && !hasW && isWallOrDoor(cell.x - 1, cell.z + 1)) diagList.push([-1, 1]);

    const anyOrth = hasN || hasS || hasW || hasE;
    const anyNeighbor = anyOrth || diagList.length > 0;

    const ewMode = anyOrth ? hasE || hasW : !anyNeighbor && cell.rot % 2 === 0;
    const nsMode = anyOrth ? hasN || hasS : !anyNeighbor && cell.rot % 2 === 1;
    const postX = nsMode ? offsetWorld : 0;
    const postZ = ewMode ? offsetWorld : 0;

    const isStraightDiagRun =
      !anyOrth &&
      diagList.length === 2 &&
      diagList[0][0] === -diagList[1][0] &&
      diagList[0][1] === -diagList[1][1];

    if (isStraightDiagRun) {
      // Single seamless rotated 45° beam — ZERO square stub, ZERO seam!
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(tWorld, wallH, 2 * Math.SQRT2),
        mat
      );
      beam.position.set(0, wallH / 2, 0);
      beam.rotation.y = Math.atan2(diagList[0][0], diagList[0][1]);
      beam.castShadow = !isGhost && matType !== 'glass';
      beam.receiveShadow = !isGhost;
      grp.add(beam);
      if (cell.wallKind === 'outer' && (cell.barbedWire || cell.electrified)) {
        this.addOuterWallUpgrades(grp, cell, wallH, 0, 0, ewMode, nsMode, isGhost, diagList, false);
      }
      return grp;
    }

    // Central junction post: smooth cylindrical miter hub when any diagonal arm meets,
    // crisp square corner post for pure orthogonal walls
    const post =
      diagList.length > 0
        ? new THREE.Mesh(new THREE.CylinderGeometry(tWorld * 0.5, tWorld * 0.5, wallH, 20), mat)
        : new THREE.Mesh(new THREE.BoxGeometry(tWorld, wallH, tWorld), mat);
    post.position.set(postX, wallH / 2, postZ);
    post.castShadow = !isGhost && matType !== 'glass';
    post.receiveShadow = !isGhost;
    grp.add(post);

    const addArm = (dx: number, dz: number, seg: 'n' | 's' | 'e' | 'w') => {
      if (removed?.[seg]) return;
      if (dx !== 0) {
        const edgeDist = 1 - dx * postX - (diagList.length > 0 ? 0 : tWorld / 2);
        if (edgeDist <= 0.01) return;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(edgeDist, wallH, tWorld), mat);
        arm.position.set(
          postX + dx * ((diagList.length > 0 ? 0 : tWorld / 2) + edgeDist / 2),
          wallH / 2,
          postZ
        );
        arm.castShadow = !isGhost && matType !== 'glass';
        arm.receiveShadow = !isGhost;
        tagSegment(arm, seg);
        grp.add(arm);
      } else {
        const edgeDist = 1 - dz * postZ - (diagList.length > 0 ? 0 : tWorld / 2);
        if (edgeDist <= 0.01) return;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(tWorld, wallH, edgeDist), mat);
        arm.position.set(
          postX,
          wallH / 2,
          postZ + dz * ((diagList.length > 0 ? 0 : tWorld / 2) + edgeDist / 2)
        );
        arm.castShadow = !isGhost && matType !== 'glass';
        arm.receiveShadow = !isGhost;
        tagSegment(arm, seg);
        grp.add(arm);
      }
    };

    const addDiagArm = (dx: number, dz: number) => {
      const vx = dx - postX;
      const vz = dz - postZ;
      const armLen = Math.hypot(vx, vz);
      const armGrp = new THREE.Group();
      armGrp.position.set(postX, 0, postZ);
      armGrp.rotation.y = Math.atan2(vx, vz);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(tWorld, wallH, armLen), mat);
      beam.position.set(0, wallH / 2, armLen / 2);
      beam.castShadow = !isGhost && matType !== 'glass';
      beam.receiveShadow = !isGhost;
      armGrp.add(beam);
      grp.add(armGrp);
    };

    if (anyNeighbor) {
      if (hasN) addArm(0, -1, 'n');
      if (hasS) addArm(0, 1, 's');
      if (hasW) addArm(-1, 0, 'w');
      if (hasE) addArm(1, 0, 'e');
      for (const [dx, dz] of diagList) addDiagArm(dx, dz);
    } else {
      if (cell.rot % 2 === 0) {
        addArm(-1, 0, 'w');
        addArm(1, 0, 'e');
      } else {
        addArm(0, -1, 'n');
        addArm(0, 1, 's');
      }
    }

    if (cell.wallKind === 'outer' && (cell.barbedWire || cell.electrified)) {
      this.addOuterWallUpgrades(grp, cell, wallH, postX, postZ, ewMode, nsMode, isGhost, diagList, anyOrth);
    }

    return grp;
  }

  private addOuterWallUpgrades(
    grp: THREE.Group,
    cell: CellData,
    wallH: number,
    postX: number,
    postZ: number,
    ewMode: boolean,
    nsMode: boolean,
    isGhost: boolean,
    diagList: Array<[number, number]> = [],
    hasOrth = true
  ) {
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.85,
      roughness: 0.35,
      transparent: isGhost,
      opacity: isGhost ? 0.5 : 1,
    });
    const bracketMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.7,
      roughness: 0.45,
      transparent: isGhost,
      opacity: isGhost ? 0.5 : 1,
    });

    const spanEW = ewMode || !nsMode;
    const drawOrthUpgrades = hasOrth || diagList.length === 0;
    if (cell.barbedWire) {
      if (drawOrthUpgrades) {
        for (const offset of [-0.6, 0.6]) {
          const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.05), bracketMat);
          const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.05), bracketMat);
          if (spanEW) {
            b1.position.set(offset, wallH + 0.14, postZ - 0.08);
            b1.rotation.x = -0.45;
            b2.position.set(offset, wallH + 0.14, postZ + 0.08);
            b2.rotation.x = 0.45;
          } else {
            b1.position.set(postX - 0.08, wallH + 0.14, offset);
            b1.rotation.z = 0.45;
            b2.position.set(postX + 0.08, wallH + 0.14, offset);
            b2.rotation.z = -0.45;
          }
          grp.add(b1, b2);
        }

        const coilGeo = new THREE.TorusGeometry(0.16, 0.016, 8, 18);
        for (let i = -3; i <= 3; i++) {
          const coil = new THREE.Mesh(coilGeo, wireMat);
          if (spanEW) {
            coil.position.set(i * 0.27, wallH + 0.22, postZ);
            coil.rotation.y = Math.PI / 2 + 0.22;
          } else {
            coil.position.set(postX, wallH + 0.22, i * 0.27);
            coil.rotation.y = 0.22;
          }
          grp.add(coil);
        }
      }
      if (diagList.length > 0) {
        const coilGeo = new THREE.TorusGeometry(0.15, 0.015, 8, 16);
        for (const [dx, dz] of diagList) {
          const vx = dx - postX;
          const vz = dz - postZ;
          const armLen = Math.hypot(vx, vz);
          const armGrp = new THREE.Group();
          armGrp.position.set(postX, 0, postZ);
          armGrp.rotation.y = Math.atan2(vx, vz);
          for (let i = 1; i <= 3; i++) {
            const coil = new THREE.Mesh(coilGeo, wireMat);
            coil.position.set(0, wallH + 0.22, (i / 3.2) * armLen);
            coil.rotation.y = 0.22;
            armGrp.add(coil);
          }
          grp.add(armGrp);
        }
      }
    }

    if (cell.electrified) {
      const elecOn =
        isGhost ||
        isTilePowered(this.lastUtilityNet, cell.floor, cell.x, cell.z, this.gridW);
      const elecY = cell.barbedWire ? wallH + 0.42 : wallH + 0.16;
      const elecMat = elecOn
        ? new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0ea5e9,
            emissiveIntensity: 1.3,
            metalness: 0.5,
            roughness: 0.2,
            transparent: isGhost,
            opacity: isGhost ? 0.55 : 0.95,
          })
        : new THREE.MeshStandardMaterial({
            color: 0x475569,
            metalness: 0.45,
            roughness: 0.6,
          });
      const insulatorMat = elecOn
        ? new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xca8a04,
            emissiveIntensity: 0.4,
            roughness: 0.3,
            transparent: isGhost,
            opacity: isGhost ? 0.55 : 1,
          })
        : new THREE.MeshStandardMaterial({
            color: 0x713f12,
            roughness: 0.7,
          });

      if (drawOrthUpgrades) {
        for (const dy of [0, 0.12]) {
          const wire = new THREE.Mesh(
            new THREE.BoxGeometry(spanEW ? 2.0 : 0.025, 0.025, spanEW ? 0.025 : 2.0),
            elecMat
          );
          wire.position.set(spanEW ? 0 : postX, elecY + dy, spanEW ? postZ : 0);
          grp.add(wire);
        }

        for (const off of [-0.75, 0.75]) {
          const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 14), insulatorMat);
          ins.position.set(spanEW ? off : postX, elecY + 0.05, spanEW ? postZ : off);
          grp.add(ins);
        }
      }
      if (diagList.length > 0) {
        for (const [dx, dz] of diagList) {
          const vx = dx - postX;
          const vz = dz - postZ;
          const armLen = Math.hypot(vx, vz) + 0.06;
          const armGrp = new THREE.Group();
          armGrp.position.set(postX, 0, postZ);
          armGrp.rotation.y = Math.atan2(vx, vz);
          for (const dy of [0, 0.12]) {
            const wire = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, armLen), elecMat);
            wire.position.set(0, elecY + dy, armLen / 2);
            armGrp.add(wire);
          }
          grp.add(armGrp);
        }
      }
    }
  }

  private buildStaircaseMesh(cell: CellData, isGhost: boolean): THREE.Group {
    const grp = new THREE.Group();
    const style: StairStyle = cell.stairStyle ?? 'diagonal';
    const matType: WallMaterial = cell.stairMaterial ?? 'concrete';
    const colorHex = cell.stairColor ?? '#9ca3af';
    const wWorld = Math.max(0.6, (cell.stairWidth ?? 1.0) * 2.0);
    const lWorld = Math.max(1.0, (cell.stairLength ?? 1.0) * 2.0);
    const hWorld = Math.max(1.2, cell.stairHeight ?? FLOOR_HEIGHT);
    const mat = this.createWallMaterial(matType, colorHex, isGhost);
    const isSolidMasonry =
      matType === 'brick' || matType === 'stone_brick' || matType === 'concrete';
    const mt = getModelTextures();
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      map: mt.brushedMetal,
      roughness: 0.32,
      metalness: 0.78,
      transparent: isGhost,
      opacity: isGhost ? 0.55 : 1,
    });

    if (cell.tile === 'stairs_down') {
      const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.0, 10);
      const railGeo = new THREE.BoxGeometry(1.88, 0.06, 0.06);
      const posts = [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]];
      for (const [px, pz] of posts) {
        const p = new THREE.Mesh(postGeo, railMat);
        p.position.set(px, 0.5, pz);
        p.castShadow = !isGhost;
        grp.add(p);
      }
      const back = new THREE.Mesh(railGeo, railMat);
      back.position.set(0, 0.98, -0.9);
      const left = new THREE.Mesh(railGeo, railMat);
      left.rotation.y = Math.PI / 2;
      left.position.set(-0.9, 0.98, 0);
      const right = new THREE.Mesh(railGeo, railMat);
      right.rotation.y = Math.PI / 2;
      right.position.set(0.9, 0.98, 0);
      grp.add(back, left, right);
    } else if (style === 'spiral') {
      const outerR = Math.max(0.65, wWorld * 0.44);
      const totalAngle = Math.max(0.5, cell.stairLength ?? 1.0) * Math.PI * 2;
      const steps = Math.max(8, Math.min(32, Math.round(hWorld / 0.27)));
      if (isSolidMasonry) {
        const pillarR = Math.max(0.2, outerR * 0.28);
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(pillarR, pillarR * 1.08, hWorld, 20),
          mat
        );
        pillar.position.y = hWorld * 0.5;
        pillar.castShadow = !isGhost;
        pillar.receiveShadow = !isGhost;
        grp.add(pillar);

        const stepH = hWorld / steps + 0.04;
        const treadLen = outerR - pillarR * 0.4;
        const blockGeo = new THREE.BoxGeometry(treadLen, stepH, Math.max(0.32, outerR * 0.5));
        for (let i = 0; i < steps; i++) {
          const ang = (i / steps) * totalAngle;
          const y = (i / steps) * hWorld + stepH * 0.5;
          const pivot = new THREE.Group();
          pivot.rotation.y = ang;
          const block = new THREE.Mesh(blockGeo, mat);
          block.position.set(pillarR * 0.5 + treadLen * 0.5, y, 0);
          block.castShadow = !isGhost;
          block.receiveShadow = !isGhost;
          pivot.add(block);
          grp.add(pivot);
        }
      } else {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, hWorld, 20), railMat);
        pole.position.y = hWorld * 0.5;
        pole.castShadow = !isGhost;
        grp.add(pole);

        const treadGeo = new THREE.BoxGeometry(outerR * 0.88, 0.08, Math.max(0.28, outerR * 0.36));
        const balGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.85, 8);
        for (let i = 0; i < steps; i++) {
          const ang = (i / steps) * totalAngle;
          const y = 0.22 + (i / steps) * (hWorld - 0.3);
          const pivot = new THREE.Group();
          pivot.rotation.y = ang;
          const tread = new THREE.Mesh(treadGeo, mat);
          tread.position.set(outerR * 0.52, y, 0);
          tread.castShadow = !isGhost;
          tread.receiveShadow = !isGhost;
          const bal = new THREE.Mesh(balGeo, railMat);
          bal.position.set(outerR * 0.9, y + 0.44, 0.1);
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), railMat);
          knob.position.set(outerR * 0.9, y + 0.88, 0.1);
          pivot.add(tread, bal, knob);
          grp.add(pivot);
        }
        for (let i = 0; i < steps - 1; i++) {
          const a0 = (i / steps) * totalAngle;
          const a1 = ((i + 1) / steps) * totalAngle;
          const y0 = 0.22 + (i / steps) * (hWorld - 0.3) + 0.88;
          const y1 = 0.22 + ((i + 1) / steps) * (hWorld - 0.3) + 0.88;
          const rRail = outerR * 0.9;
          const p0 = new THREE.Vector3(Math.cos(-a0) * rRail - Math.sin(-a0) * 0.1, y0, Math.sin(-a0) * rRail + Math.cos(-a0) * 0.1);
          const p1 = new THREE.Vector3(Math.cos(-a1) * rRail - Math.sin(-a1) * 0.1, y1, Math.sin(-a1) * rRail + Math.cos(-a1) * 0.1);
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, p0.distanceTo(p1), 8), railMat);
          seg.position.copy(p0).add(p1).multiplyScalar(0.5);
          seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
          grp.add(seg);
        }
      }
    } else if (style === 'ladder') {
      const ladW = Math.max(0.5, wWorld * 0.44);
      const leanRun = Math.max(0, (cell.stairLength ?? 1.0) - 1.0) * 0.7;
      const ladLen = Math.hypot(hWorld + 0.1, leanRun);
      const tilt = Math.atan2(leanRun, hWorld);
      const ladderGrp = new THREE.Group();
      ladderGrp.position.set(0, hWorld * 0.5, -0.82 + leanRun * 0.5);
      ladderGrp.rotation.x = -tilt;
      for (const rx of [-ladW * 0.5, ladW * 0.5]) {
        const sideRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, ladLen, 12), mat);
        sideRail.position.set(rx, 0, 0);
        sideRail.castShadow = !isGhost;
        ladderGrp.add(sideRail);
      }
      const rungCount = Math.max(5, Math.round(hWorld / 0.28));
      const rungGeo = new THREE.CylinderGeometry(0.028, 0.028, ladW, 10);
      rungGeo.rotateZ(Math.PI / 2);
      for (let i = 0; i < rungCount; i++) {
        const r = new THREE.Mesh(rungGeo, mat);
        r.position.set(0, -ladLen * 0.44 + (i / Math.max(1, rungCount - 1)) * (ladLen * 0.88), 0);
        r.castShadow = !isGhost;
        ladderGrp.add(r);
      }
      grp.add(ladderGrp);
    } else if (isSolidMasonry) {
      const steps = Math.max(4, Math.min(28, Math.round(Math.max(hWorld / 0.34, lWorld / 0.32))));
      const stepD = lWorld / steps;
      for (let s = 0; s < steps; s++) {
        const stepH = ((s + 1) / steps) * hWorld;
        const block = new THREE.Mesh(new THREE.BoxGeometry(wWorld, stepH, stepD), mat);
        block.position.set(0, stepH * 0.5, -1.0 + (s + 0.5) * stepD);
        block.castShadow = !isGhost;
        block.receiveShadow = !isGhost;
        grp.add(block);
      }
    } else {
      const steps = Math.max(4, Math.min(28, Math.round(Math.max(hWorld / 0.34, lWorld / 0.32))));
      const stepD = lWorld / steps;
      const treadW = Math.max(0.5, wWorld - 0.24);
      const treadGeo = new THREE.BoxGeometry(treadW, 0.14, Math.max(0.2, stepD * 1.1));
      for (let s = 0; s < steps; s++) {
        const t = new THREE.Mesh(treadGeo, mat);
        t.position.set(0, ((s + 0.5) / steps) * hWorld, -1.0 + (s + 0.5) * stepD);
        t.castShadow = !isGhost;
        t.receiveShadow = !isGhost;
        grp.add(t);
      }
      const diagLen = Math.hypot(lWorld, hWorld);
      const slopeRad = Math.atan2(hWorld, lWorld);
      const midZ = -1.0 + lWorld * 0.5;
      for (const sx of [-(treadW * 0.5 + 0.06), treadW * 0.5 + 0.06]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, diagLen), mat);
        stringer.position.set(sx, hWorld * 0.5, midZ);
        stringer.rotation.x = -slopeRad;
        stringer.castShadow = !isGhost;
        grp.add(stringer);

        const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, diagLen, 10), railMat);
        handrail.position.set(sx, hWorld * 0.5 + 0.85, midZ);
        handrail.rotation.x = Math.PI / 2 - slopeRad;
        grp.add(handrail);

        const posts = Math.max(2, Math.round(lWorld / 1.0) + 1);
        for (let p = 0; p < posts; p++) {
          const frac = p / (posts - 1);
          const py = frac * hWorld;
          const pz = -1.0 + frac * lWorld;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.88, 10), railMat);
          post.position.set(sx, py + 0.44, pz);
          grp.add(post);
        }
      }
    }

    grp.rotation.y = (cell.rot * Math.PI) / 2;
    return grp;
  }

  private buildElevatorMesh(cell: CellData, isGhost: boolean): THREE.Group {
    const grp = new THREE.Group();
    const matType: WallMaterial = cell.stairMaterial ?? 'metal';
    const colorHex = cell.stairColor ?? '#64748b';
    const shaftMat = this.createWallMaterial(matType, colorHex, isGhost);
    const mt = getModelTextures();
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: mt.brushedMetal,
      bumpMap: mt.brushedMetalBump,
      bumpScale: 0.015,
      roughness: 0.26,
      metalness: 0.82,
      transparent: isGhost,
      opacity: isGhost ? 0.55 : 1,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.65,
      transparent: isGhost,
      opacity: isGhost ? 0.55 : 1,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    const h = FLOOR_HEIGHT - 0.06;
    const t = 0.16;
    // 3-sided shaft walls (back, left, right) + ceiling cap
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, h, t), shaftMat);
    back.position.set(0, h * 0.5, -0.92);
    back.castShadow = !isGhost;
    back.receiveShadow = !isGhost;
    const left = new THREE.Mesh(new THREE.BoxGeometry(t, h, 2.0), shaftMat);
    left.position.set(-0.92, h * 0.5, 0);
    left.castShadow = !isGhost;
    left.receiveShadow = !isGhost;
    const right = new THREE.Mesh(new THREE.BoxGeometry(t, h, 2.0), shaftMat);
    right.position.set(0.92, h * 0.5, 0);
    right.castShadow = !isGhost;
    right.receiveShadow = !isGhost;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 2.0), shaftMat);
    cap.position.set(0, h - 0.06, 0);
    grp.add(back, left, right, cap);

    // Front brushed-steel door surround jambs & header
    const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.26, h, 0.2), steelMat);
    leftJamb.position.set(-0.79, h * 0.5, 0.9);
    const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(0.26, h, 0.2), steelMat);
    rightJamb.position.set(0.79, h * 0.5, 0.9);
    const header = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.72, 0.2), steelMat);
    header.position.set(0, h - 0.36, 0.9);
    grp.add(leftJamb, rightJamb, header);

    // Split sliding doors with dark seam
    const doorH = h - 0.72;
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.65, doorH, 0.08), steelMat);
    doorL.position.set(-0.335, doorH * 0.5, 0.84);
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.65, doorH, 0.08), steelMat);
    doorR.position.set(0.335, doorH * 0.5, 0.84);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, doorH, 0.09), darkMat);
    seam.position.set(0, doorH * 0.5, 0.845);
    grp.add(doorL, doorR, seam);

    // Floor indicator LED bar + call button panel
    const indicator = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.05), darkMat);
    indicator.position.set(0, h - 0.38, 1.01);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.06), ledMat);
    led.position.set(0, h - 0.38, 1.015);
    const callBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.04), darkMat);
    callBox.position.set(0.79, 1.25, 1.01);
    const callBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 10), ledMat);
    callBtn.rotation.x = Math.PI / 2;
    callBtn.position.set(0.79, 1.29, 1.02);
    grp.add(indicator, led, callBox, callBtn);

    grp.rotation.y = (cell.rot * Math.PI) / 2;
    return grp;
  }

  private rebuildCeilingsForFloor(floor: number) {
    this.roofsDirty = true;
    const old = this.ceilingMeshes[floor];
    if (old) {
      this.floorGroups[floor].remove(old);
      old.dispose();
      this.ceilingMeshes[floor] = null;
    }
    if (!this.gridRef) return;
    const fGrid = this.gridRef[floor];
    if (!fGrid) return;

    const w = this.gridW;
    const h = this.gridH;
    const indoorTiles: Array<{ x: number; z: number }> = [];

    if (floor + 1 < NUM_FLOORS && this.gridRef[floor + 1]) {
      // Floor on layer f+1 IS the ceiling on layer f
      const upperGrid = this.gridRef[floor + 1];
      for (let z = 0; z < h; z++) {
        for (let x = 0; x < w; x++) {
          if (upperGrid[z][x].floorTile !== 'empty') {
            indoorTiles.push({ x, z });
          }
        }
      }
    } else {
      const mask = computeEnclosedIndoorMask(fGrid);
      for (let z = 0; z < h; z++) {
        for (let x = 0; x < w; x++) {
          if (mask[z * w + x] === 1) {
            indoorTiles.push({ x, z });
          }
        }
      }
    }

    if (indoorTiles.length === 0) return;

    const opacity =
      this.cameraMode === 'exterior'
        ? 1.0
        : this.cameraMode === 'firstperson'
        ? 0.95
        : floor === this.currentFloor
        ? 0.13
        : 0.35;
    const depthWrite = this.cameraMode === 'firstperson' || this.cameraMode === 'exterior';
    const matKey = `${opacity.toFixed(2)}_${depthWrite ? 1 : 0}`;
    let mat = this.ceilingMats.get(matKey);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.85,
        transparent: true,
        opacity,
        depthWrite,
      });
      mat.userData.shared = true;
      this.ceilingMats.set(matKey, mat);
    }
    const inst = new THREE.InstancedMesh(this.ceilingGeo, mat, indoorTiles.length);
    const dummy = this.dragDummy;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    for (let i = 0; i < indoorTiles.length; i++) {
      const { x, z } = indoorTiles[i];
      dummy.position.set(x * 2, FLOOR_HEIGHT - 0.05, z * 2);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.userData.isCeilingSlab = true;
    this.floorGroups[floor].add(inst);
    this.ceilingMeshes[floor] = inst;
  }

  public rebuildTilesDirect(
    grid: CellData[][][],
    floor: number,
    coords: Array<{ x: number; z: number }>
  ) {
    if (coords.length === 0) return;
    this.gridRef = grid;
    for (const { x, z } of coords) {
      const cell = grid[floor]?.[z]?.[x];
      if (cell) this.rebuildTile(cell, true);
    }
    this.flushDirtyChunks();
    this.roofsDirty = true;
    this.updateFloorVisibility();
  }

  public rebuildTileAndNeighbors(
    grid: CellData[][][],
    floor: number,
    x: number,
    z: number,
    updateCeilings = true
  ) {
    this.gridRef = grid;
    this.rebuildTile(grid[floor][z][x], true);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ];
    for (const [dx, dz] of dirs) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx >= 0 && nx < this.gridW && nz >= 0 && nz < this.gridH) {
        const nb = grid[floor][nz][nx];
        if (isWallTile(nb.tile) || (Math.abs(dx) + Math.abs(dz) === 1 && nb.zone !== 'none')) {
          this.rebuildTile(nb, true);
        }
      }
    }
    this.flushDirtyChunks();
    if (updateCeilings) {
      this.rebuildCeilingsForFloor(floor);
      if (floor > 0) {
        this.rebuildCeilingsForFloor(floor - 1);
      }
    }
    this.updateFloorVisibility();
  }

  public rebuildTilesBatch(
    grid: CellData[][][],
    floor: number,
    coords: Array<{ x: number; z: number }>,
    updateCeilings = true
  ) {
    if (coords.length === 0) return;
    this.gridRef = grid;
    const rebuilt = new Set<string>();
    const dirs = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ];
    for (const { x, z } of coords) {
      for (const [dx, dz] of dirs) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nx >= this.gridW || nz < 0 || nz >= this.gridH) continue;
        if (dx !== 0 || dz !== 0) {
          const nb = grid[floor][nz][nx];
          if (!isWallTile(nb.tile) && !(Math.abs(dx) + Math.abs(dz) === 1 && nb.zone !== 'none')) {
            continue;
          }
        }
        const key = `${nx},${nz}`;
        if (rebuilt.has(key)) continue;
        rebuilt.add(key);
        this.rebuildTile(grid[floor][nz][nx], true);
      }
    }
    this.flushDirtyChunks();
    if (updateCeilings) {
      this.rebuildCeilingsForFloor(floor);
      if (floor > 0) {
        this.rebuildCeilingsForFloor(floor - 1);
      }
    }
    this.updateFloorVisibility();
  }

  public rebuildAll(grid: CellData[][][]) {
    this.gridRef = grid;
    this.lastPreviewKey = null;
    this.gridH = grid[0]?.length ?? GRID_H;
    this.gridW = grid[0]?.[0]?.length ?? GRID_W;

    // Update camera & fog for lot size (32..256)
    this.camera.far = Math.max(400, this.gridW * 4.5);
    this.camera.updateProjectionMatrix();
    this.scene.fog = new THREE.Fog(0x0f172a, Math.max(75, this.gridW * 1.4), Math.max(220, this.gridW * 3.5));
    this.target.set(this.gridW - 1, 0, this.gridH - 1);
    this.distance = Math.min(90, Math.max(36, this.gridW * 1.1));

    const baseGeo = new THREE.PlaneGeometry(this.gridW * 2, this.gridH * 2);
    const baseTex = this.textures.concrete.clone();
    baseTex.repeat.set(this.gridW, this.gridH);
    baseTex.needsUpdate = true;
    const baseBump = this.textures.concreteBump.clone();
    baseBump.repeat.set(this.gridW, this.gridH);
    baseBump.needsUpdate = true;
    const baseMat = new THREE.MeshStandardMaterial({
      map: baseTex,
      bumpMap: baseBump,
      bumpScale: 0.02,
      color: 0x9ca3af,
      roughness: 0.86,
    });

    this.lastUtilityNet = computeUtilityNetworks(grid);
    for (const fRows of this.tileMeshes) {
      for (const row of fRows) {
        for (const t of row) {
          if (t) this.disposeObject(t);
        }
      }
    }
    this.tileMeshes = [];
    this.tileUtilState = [];
    this.dirtyChunks.clear();
    for (let f = 0; f < NUM_FLOORS; f++) {
      this.chunkGroups[f].forEach((chunk) => disposeChunkGroup(chunk));
      this.chunkGroups[f].clear();
      const grp = this.floorGroups[f];
      this.clearGroup(grp);
      this.naturalTerrains[f]?.dispose();
      this.naturalTerrains[f] = null;
      this.ceilingMeshes[f] = null;

      if (f === 0) {
        const baseSlab = new THREE.Mesh(baseGeo, baseMat);
        baseSlab.rotation.x = -Math.PI / 2;
        baseSlab.position.set(this.gridW - 1, -0.01, this.gridH - 1);
        baseSlab.receiveShadow = true;
        baseSlab.userData.isFloorSlab = true;
        grp.add(baseSlab);
      } else {
        // Upper floors start blank: show subtle ceiling/grid guide when viewing
        const gridHelper = new THREE.GridHelper(
          this.gridW * 2,
          this.gridW,
          0x38bdf8,
          0x1e293b
        );
        gridHelper.position.set(this.gridW - 1, 0.01, this.gridH - 1);
        (gridHelper.material as THREE.Material).transparent = true;
        (gridHelper.material as THREE.Material).opacity = 0.22;
        gridHelper.userData.isFloorSlab = true;
        gridHelper.userData.isUpperGridGuide = true;
        grp.add(gridHelper);
      }

      const terrainLayer = new NaturalTerrainLayer(
        this.gridW,
        this.gridH,
        this.textures.grass,
        this.textures.dirt,
        this.textures.stone,
        this.textures.sand,
        this.textures.gravel,
        f
      );
      terrainLayer.syncFloor(grid[f]);
      this.naturalTerrains[f] = terrainLayer;
      grp.add(terrainLayer.mesh);

      const rows: (THREE.Group | null)[][] = [];
      const uRows: number[][] = [];
      for (let z = 0; z < this.gridH; z++) {
        rows.push(new Array(this.gridW).fill(null));
        uRows.push(new Array(this.gridW).fill(-1));
      }
      this.tileMeshes.push(rows);
      this.tileUtilState.push(uRows);

      for (let z = 0; z < this.gridH; z++) {
        for (let x = 0; x < this.gridW; x++) {
          this.rebuildTile(grid[f][z][x], true);
        }
      }
      this.rebuildCeilingsForFloor(f);
    }
    this.flushDirtyChunks();
    this.roofsDirty = true;
    this.updateFloorVisibility();
  }

  public syncCharacters(
    inmates: Inmate[],
    staff: StaffMember[],
    selectedId: string | null,
    timeSec: number,
    uniformConfigs?: Record<SecurityLevel, { uniform: UniformConfig; maxHairLength: number }>
  ) {
    const activeIds = new Set<string>();

    const updateOrCreate = (
      id: string,
      type: 'inmate' | 'staff',
      floor: number,
      x: number,
      z: number,
      facing: number,
      isMoving: boolean,
      mood: number,
      rigOpts: Parameters<typeof createCharacterRig>[0]
    ) => {
      activeIds.add(id);
      let rig = this.characterRigs.get(id);
      if (!rig) {
        rig = createCharacterRig(rigOpts);
        rig.group.userData = { entityId: id, entityType: type };
        this.characterLayer.add(rig.group);
        this.characterRigs.set(id, rig);
      }

      rig.group.visible =
        id === this.fpHiddenEntityId
          ? false
          : this.cameraMode === 'firstperson'
          ? true
          : floor <= this.currentFloor;

      const targetX = x * 2;
      const targetY = floor * FLOOR_HEIGHT;
      const targetZ = z * 2;

      rig.group.position.x += (targetX - rig.group.position.x) * 0.35;
      rig.group.position.y = targetY + (isMoving ? Math.abs(Math.sin(timeSec * 10)) * 0.022 : 0);
      rig.group.position.z += (targetZ - rig.group.position.z) * 0.35;
      rig.group.rotation.y = facing;

      if (isMoving) {
        const swing = Math.sin(timeSec * 10) * 0.45;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        if (!rig.isHandcuffed) {
          if (rig.leftArm) rig.leftArm.rotation.x = -swing * 0.7;
          if (rig.rightArm) rig.rightArm.rotation.x = swing * 0.7;
        }
      } else {
        rig.leftLeg.rotation.x = 0;
        rig.rightLeg.rotation.x = 0;
        if (!rig.isHandcuffed) {
          if (rig.leftArm) rig.leftArm.rotation.x = 0;
          if (rig.rightArm) rig.rightArm.rotation.x = 0;
        }
      }

      // Plumbob for selected or low-mood inmates
      const isSelected = id === selectedId;
      rig.plumbob.visible = isSelected || (type === 'inmate' && mood < 40);
      if (rig.plumbob.visible) {
        rig.plumbob.rotation.y = timeSec * 2.2;
        rig.plumbob.position.y = 2.08 + Math.sin(timeSec * 3) * 0.06;
        const pMat = rig.plumbob.material as THREE.MeshStandardMaterial;
        const color =
          mood >= 65 ? 0x22c55e : mood >= 38 ? 0xf59e0b : 0xef4444;
        pMat.color.setHex(color);
        pMat.emissive.setHex(color);
      }

      // Follow camera
      if (this.followId === id) {
        if (floor !== this.currentFloor) {
          this.setFloor(floor);
          this.callbacks.onFloorAutoChange?.(floor);
        }
        this.target.set(rig.group.position.x, targetY, rig.group.position.z);
        if (this.cameraMode === 'firstperson') {
          this.fpPos.set(
            rig.group.position.x - Math.sin(facing) * 1.4,
            targetY + 1.85,
            rig.group.position.z - Math.cos(facing) * 1.4
          );
          this.fpYaw = facing + Math.PI;
        }
      }
    };

    const civShirtColors = ['#334155', '#475569', '#3f6212', '#7c2d12', '#1e3a5f'];
    const civPantColors = ['#1e293b', '#57534e'];
    for (const inm of inmates) {
      const secEntry = uniformConfigs?.[inm.security];
      const baseUCfg = secEntry?.uniform;
      const maxHair = secEntry?.maxHairLength ?? 0.65;
      let uCfg: UniformConfig | undefined = baseUCfg;
      if (inm.civilianClothes) {
        let ch = 2166136261 >>> 0;
        for (let i = 0; i < inm.id.length; i++) {
          ch ^= inm.id.charCodeAt(i);
          ch = Math.imul(ch, 16777619) >>> 0;
        }
        const shirt = civShirtColors[ch % civShirtColors.length];
        const pants = civPantColors[(ch >>> 3) % civPantColors.length];
        uCfg = {
          ...(baseUCfg ?? ({} as UniformConfig)),
          style: 'shirt_pants',
          pattern: 'solid',
          topColor: shirt,
          bottomColor: pants,
          stripeColor: shirt,
          sleeveLength: 0.6,
          bottomLength: 1.0,
          footwear: 'shoes',
          footwearColor: '#1f2937',
          text: '',
          textColor: '#ffffff',
          textPlacement: 'chest_front',
          textSize: 16,
          textFont: 'Inter',
          textStyle: 'regular',
          handcuffs: Boolean(inm.handcuffed),
          handcuffPose: 'front',
          legcuffs: false,
          idCard: false,
          wristband: false,
          wristbandColor: '#94a3b8',
          undershirt: false,
          undershirtColor: '#f8fafc',
          leggings: false,
          leggingsColor: '#334155',
          pillboxHat: false,
          pillboxHatColor: shirt,
        };
      } else if (baseUCfg) {
        uCfg = {
          ...baseUCfg,
          handcuffs: Boolean(baseUCfg.handcuffs || inm.handcuffed),
          handcuffPose: inm.handcuffed ? 'front' : baseUCfg.handcuffPose,
        };
      }
      const uKey = `${secEntry ? JSON.stringify(secEntry) : inm.security}|${inm.civilianClothes ? 'civ' : 'uni'}|${inm.handcuffed ? 'cuff' : 'free'}`;
      if (this.inmateUniformKeys.get(inm.id) !== uKey) {
        const old = this.characterRigs.get(inm.id);
        if (old) {
          this.characterLayer.remove(old.group);
          this.disposeObject(old.group);
          this.characterRigs.delete(inm.id);
        }
        if (uCfg) {
          const built = buildUniformRig(
            uCfg,
            'inmate',
            inm.skinTone,
            inm.hairColor,
            maxHair,
            inm.gender ?? 'male'
          );
          built.group.userData = { entityId: inm.id, entityType: 'inmate' };
          const pGeo = new THREE.OctahedronGeometry(0.14, 0);
          pGeo.scale(0.8, 1.5, 0.8);
          const pMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.45 });
          const plumbob = new THREE.Mesh(pGeo, pMat);
          plumbob.position.set(0, 2.08, 0);
          plumbob.visible = false;
          built.group.add(plumbob);
          this.characterLayer.add(built.group);
          const dummyMat = new THREE.MeshStandardMaterial();
          this.characterRigs.set(inm.id, {
            group: built.group,
            leftLeg: built.leftLeg,
            rightLeg: built.rightLeg,
            leftArm: built.leftArm,
            rightArm: built.rightArm,
            isHandcuffed: built.isHandcuffed,
            plumbob,
            torsoMat: dummyMat,
            pantsMat: dummyMat,
          });
        }
        this.inmateUniformKeys.set(inm.id, uKey);
      }

      const torsoColor = uCfg
        ? new THREE.Color(uCfg.topColor).getHex()
        : inm.security === 'max'
        ? 0xdc2626
        : inm.security === 'med'
        ? 0xea580c
        : 0xf59e0b;
      const existingRig = this.characterRigs.get(inm.id);
      const escortMoving =
        inm.status === 'escorted' && existingRig
          ? Math.hypot(
              inm.x * 2 - existingRig.group.position.x,
              inm.z * 2 - existingRig.group.position.z
            ) > 0.04
          : false;
      updateOrCreate(
        inm.id,
        'inmate',
        inm.floor,
        inm.x,
        inm.z,
        inm.facing,
        inm.path.length > 0 || escortMoving,
        inm.mood,
        {
          torsoColor,
          pantsColor: torsoColor,
          skinColor: inm.skinTone,
          hairColor: inm.hairColor,
        }
      );
    }

    const staffSkins = ['#f1c9b8', '#e5b899', '#d9a077', '#b87a52', '#8d5524', '#ecc5a8'];
    const staffHairs = ['#1a1817', '#374151', '#5c3a21', '#854d0e', '#4b5563', '#2d1e15'];
    for (const st of staff) {
      let sh = 2166136261 >>> 0;
      for (let i = 0; i < st.id.length; i++) {
        sh ^= st.id.charCodeAt(i);
        sh = Math.imul(sh, 16777619) >>> 0;
      }
      const torsoColor =
        st.role === 'guard'
          ? 0x1e3a5f
          : st.role === 'cook' || st.role === 'doctor'
          ? 0xf4f6f9
          : 0x0f766e;
      updateOrCreate(
        st.id,
        'staff',
        st.floor,
        st.x,
        st.z,
        st.facing,
        st.path.length > 0,
        100,
        {
          torsoColor,
          pantsColor: st.role === 'doctor' ? 0x0f766e : 0x1b2330,
          skinColor: staffSkins[sh % staffSkins.length],
          hairColor: staffHairs[(sh >>> 4) % staffHairs.length],
          gender: (sh & 1) === 0 ? 'male' : 'female',
          seed: sh,
          isGuard: st.role === 'guard',
          isCook: st.role === 'cook',
          isDoctor: st.role === 'doctor',
          isJanitor: st.role === 'janitor',
        }
      );
    }

    for (const [id, rig] of this.characterRigs.entries()) {
      if (!activeIds.has(id)) {
        this.characterLayer.remove(rig.group);
        this.characterRigs.delete(id);
      }
    }
  }

  private updateCamera(dt: number) {
    const panSpeed = (this.cameraMode === 'firstperson' ? 9 : this.distance * 0.65) * dt;

    if (this.cameraMode === 'firstperson') {
      if (!this.followId) {
        if (!this.fpControlActive) {
          const fwdX = -Math.sin(this.fpYaw);
          const fwdZ = -Math.cos(this.fpYaw);
          const rightX = Math.cos(this.fpYaw);
          const rightZ = -Math.sin(this.fpYaw);

          if (this.keys.has('KeyW')) {
            this.fpPos.x += fwdX * panSpeed;
            this.fpPos.z += fwdZ * panSpeed;
          }
          if (this.keys.has('KeyS')) {
            this.fpPos.x -= fwdX * panSpeed;
            this.fpPos.z -= fwdZ * panSpeed;
          }
          if (this.keys.has('KeyA')) {
            this.fpPos.x -= rightX * panSpeed;
            this.fpPos.z -= rightZ * panSpeed;
          }
          if (this.keys.has('KeyD')) {
            this.fpPos.x += rightX * panSpeed;
            this.fpPos.z += rightZ * panSpeed;
          }
        }
        if (this.keys.has('KeyQ')) this.fpYaw += 1.8 * dt;
        if (this.keys.has('KeyE')) this.fpYaw -= 1.8 * dt;
      }

      this.camera.position.copy(this.fpPos);
      const lookTarget = new THREE.Vector3(
        this.fpPos.x - Math.sin(this.fpYaw) * Math.cos(this.fpPitch),
        this.fpPos.y + Math.sin(this.fpPitch),
        this.fpPos.z - Math.cos(this.fpYaw) * Math.cos(this.fpPitch)
      );
      this.camera.lookAt(lookTarget);
      return;
    }

    // Topdown & Isometric
    if (!this.followId) {
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      if (this.keys.has('KeyW')) {
        this.target.x += fwdX * panSpeed;
        this.target.z += fwdZ * panSpeed;
      }
      if (this.keys.has('KeyS')) {
        this.target.x -= fwdX * panSpeed;
        this.target.z -= fwdZ * panSpeed;
      }
      if (this.keys.has('KeyA')) {
        this.target.x -= rightX * panSpeed;
        this.target.z -= rightZ * panSpeed;
      }
      if (this.keys.has('KeyD')) {
        this.target.x += rightX * panSpeed;
        this.target.z += rightZ * panSpeed;
      }
    }

    if (this.keys.has('KeyQ')) this.yaw += 1.6 * dt;
    if (this.keys.has('KeyE')) this.yaw -= 1.6 * dt;

    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * horiz,
      this.target.y + vert,
      this.target.z + Math.cos(this.yaw) * horiz
    );
    this.camera.lookAt(this.target);
  }

  private lastFrame = performance.now();

  private animate = () => {
    if (this.disposed || !this.rendererReady) return;
    this.animFrameId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    this.updateCamera(dt);
    const mt = getModelTextures();
    mt.waterRipple.offset.x += dt * 0.032;
    mt.waterRipple.offset.y += dt * 0.018;
    mt.waterRippleBump.offset.x -= dt * 0.022;
    mt.waterRippleBump.offset.y += dt * 0.026;
    mt.waterCaustics.offset.x += dt * 0.014;
    mt.waterCaustics.offset.y -= dt * 0.012;
    this.renderer.render(this.scene, this.camera);

    this.fpsFrames++;
    const elapsed = now - this.fpsLastTime;
    if (elapsed >= 500) {
      const fps = Math.round((this.fpsFrames * 1000) / elapsed);
      this.fpsFrames = 0;
      this.fpsLastTime = now;
      this.callbacks.onFpsUpdate?.(fps);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    (this as unknown as { _cleanup?: () => void })._cleanup?.();
    for (const fRows of this.tileMeshes) {
      for (const row of fRows) {
        for (const t of row) {
          if (t) this.disposeObject(t);
        }
      }
    }
    for (let f = 0; f < NUM_FLOORS; f++) {
      this.chunkGroups[f].forEach((chunk) => disposeChunkGroup(chunk));
      this.chunkGroups[f].clear();
    }
    this.dirtyChunks.clear();
    for (const grp of this.floorGroups) this.clearGroup(grp);
    this.clearGroup(this.previewGroup);
    this.clearGroup(this.dragPreviewGroup);
    this.clearGroup(this.floorLinesGroup);
    this.clearGroup(this.floorLinePreviewGroup);
    this.clearGroup(this.areaSelectGroup);
    this.clearGroup(this.pastePreviewGroup);
    this.clearGroup(this.utilityOverlayGroup);
    this.clearGroup(this.wireOverlayGroup);
    this.clearGroup(this.characterLayer);
    for (let f = 0; f < NUM_FLOORS; f++) {
      this.naturalTerrains[f]?.dispose();
      this.naturalTerrains[f] = null;
    }
    this.sharedGeos.forEach((g) => g.dispose());
    this.coloredFloorMats.forEach((m) => m.dispose());
    this.wallMats.forEach((m) => m.dispose());
    this.zoneMats.forEach((m) => m.dispose());
    this.dragPreviewMats.forEach((m) => m.dispose());
    this.ceilingMats.forEach((m) => m.dispose());
    disposeRoofGroup(this.exteriorRoofGroup);
    this.exteriorRoofGroup.clear();
    this.materialPool.dispose();
    Object.values(this.textures).forEach((t) => t.dispose());
    if (this.rendererReady) {
      this.disposeRendererSafely();
    }
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
