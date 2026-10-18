import { inject, Injectable, NgZone } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { I18nPort } from '../../../core/i18n';
import { LoggerService } from '../../../core/logger/logger.service';
import type { Biome } from '../domain/world-gen/world-gen';
import { AssetCacheService } from './asset-cache.service';
import { TabletopBuilder } from './tabletop-props';

/** Seconds without getting closer to the pier before the autopilot skips a waypoint. */
const AUTOPILOT_STALL_SECONDS = 1.2;
/** Longest trip to an island: past it the boat docks right away so the island always opens. */
const AUTOPILOT_MAX_SECONDS = 12;

export type ArchipelagoAtmosphere = 'day' | 'sunset' | 'night';

export interface ArchipelagoSection {
  id: string;
  title: string;
  biome?: Biome;
  attachments: number;
  visited: number;
  complete: boolean;
  locked?: boolean;
}

export interface Island3dNode {
  id: string;
  title: string;
  biome: Biome;
  x: number;
  z: number;
  radius: number;
  dockX: number;
  dockZ: number;
  dockHeading: number;
  group: THREE.Group;
  complete: boolean;
  locked?: boolean;
}

export interface ArchipelagoCallbacks {
  onSelect: (sectionId: string) => void;
  onDock: (sectionId: string) => void;
  onHover?: (sectionId: string | null, screenX: number, screenY: number) => void;
  /** A click that hits no island (the sea, the sky): the page closes the unit's card. */
  onDeselect?: () => void;
}

interface HexTileDef {
  q: number;
  r: number;
  h: number;
  role: 'core' | 'peak' | 'nature' | 'camp' | 'road' | 'dock';
}

interface IslandCollider {
  x: number;
  z: number;
  r: number;
}

interface Seagull {
  group: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  orbitCenter: THREE.Vector2;
  orbitRadius: number;
  speed: number;
  altitude: number;
  angle: number;
  phase: number;
}

interface Dolphin {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  progress: number;
  speed: number;
  timer: number;
  cycleDuration: number;
  jumpDuration: number;
  submergedDuration: number;
  isLead: boolean;
  mixer?: THREE.AnimationMixer;
}

interface SplashRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface Whale {
  group: THREE.Group;
  spoutGroup: THREE.Group;
  spoutParticles: THREE.Mesh[];
  baseX: number;
  baseZ: number;
  heading: number;
  cycleTimer: number;
  mixer?: THREE.AnimationMixer;
}

interface LavaBomb {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
}

interface VolcanoEruption {
  center: THREE.Vector3;
  topY: number;
  timer: number;
  nextBurst: number;
  light: THREE.PointLight;
  bombs: LavaBomb[];
}

interface CemeteryGhost {
  group: THREE.Group;
  light?: THREE.PointLight;
  baseX: number;
  baseZ: number;
  baseY: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  angle: number;
  phase: number;
}

interface ZombieNpc {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  topY: number;
  rX: number;
  rZ: number;
  speed: number;
  angle: number;
  phase: number;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  arms: THREE.Group;
}

interface CyberpunkShip {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  topY: number;
  rX: number;
  rZ: number;
  altitude: number;
  speed: number;
  angle: number;
}

@Injectable({ providedIn: 'root' })
export class Archipelago3dService {
  private canvas!: HTMLCanvasElement;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private animId = 0;
  private running = false;
  private callbacks?: ArchipelagoCallbacks;

  // Environment: Table and Board of the Nautical Map
  private tableMesh!: THREE.Mesh;
  private mapBoardGroup!: THREE.Group;
  private oceanMesh!: THREE.Mesh;
  private oceanGeom!: THREE.PlaneGeometry;
  private oceanOrigPositions: Float32Array | null = null;
  private oceanBaseColors: Float32Array | null = null;
  private windmills: { blades: THREE.Group }[] = [];
  private volcanoLights: { light: THREE.PointLight; baseIntensity: number }[] = [];

  // Fog of war / haze on the board's edges (hexagon map style)
  private fogPuffs: {
    sprite: THREE.Sprite;
    baseX: number;
    baseY: number;
    baseZ: number;
    phase: number;
    rotSpeed: number;
    baseScale: number;
  }[] = [];

  // Cached textures and shapes
  private static parchmentTex: THREE.CanvasTexture | null = null;
  private static cachedFogTex: THREE.Texture | null = null;
  private static hexShapeCache = new Map<number, THREE.Shape>();

  // Wide ocean circuits for dolphins patrolling the 4 corners of the map
  private static dolphinCurve1 = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 0, -28), // North pass
      new THREE.Vector3(26, 0, -28), // Toward the northeast
      new THREE.Vector3(42, 0, -25), // Corner 1: Northeast (top right)
      new THREE.Vector3(44, 0, 0), // East coast
      new THREE.Vector3(42, 0, 25), // Corner 2: Southeast (bottom right)
      new THREE.Vector3(24, 0, 28), // Southeast bay
      new THREE.Vector3(0, 0, 28), // South pass
      new THREE.Vector3(0, 0, 6), // Entrance to the central south trench
      new THREE.Vector3(-3, 0, -8), // Central north trench
    ],
    true,
    'centripetal',
  );

  private static dolphinCurve2 = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 0, 28), // South pass
      new THREE.Vector3(-26, 0, 28), // Toward the southwest
      new THREE.Vector3(-42, 0, 25), // Corner 3: Southwest (bottom left)
      new THREE.Vector3(-44, 0, 0), // West coast
      new THREE.Vector3(-42, 0, -25), // Corner 4: Northwest (top left)
      new THREE.Vector3(-24, 0, -28), // Northwest bay
      new THREE.Vector3(0, 0, -28), // North pass
      new THREE.Vector3(3, 0, -8), // Central north trench
      new THREE.Vector3(0, 0, 6), // Central south trench
    ],
    true,
    'centripetal',
  );

  // Volcanoes (volcano.glb asset from the hexagonal map)
  private volcanoTemplate: THREE.Group | null = null;
  private volcanoHolders: { holder: THREE.Group; placeholder: THREE.Object3D }[] = [];

  // Islands (Hexagon mini-archipelagos)
  private islands: Island3dNode[] = [];
  private islandGroups: THREE.Group[] = [];
  private routesGroup!: THREE.Group;
  private currentHoveredId: string | null = null;

  // Physical island colliders (prevent the boat from crossing land)
  private islandColliders: IslandCollider[] = [];

  // Marine and Aerial Fauna (Seagulls, Dolphins and a Whale with a water spout)
  private wildlifeGroup!: THREE.Group;
  private seagulls: Seagull[] = [];
  private dolphins: Dolphin[] = [];
  private splashRings: SplashRing[] = [];
  private whale: Whale | null = null;
  private wildlifeMixers: THREE.AnimationMixer[] = [];
  private gltfLoader = new GLTFLoader();

  // Navigable 3D boat and Docking State
  private boatGroup!: THREE.Group;
  private boatPlaceholder: THREE.Group | null = null;
  private boatHeading = 0; // radians
  private boatSpeed = 0;
  private boatPos = new THREE.Vector3(0, 0, 0);
  private autoPilotTarget: Island3dNode | null = null;
  private autoPilotPath: THREE.Vector3[] = [];
  private autoPilotIndex = 0;
  private currentDockedId: string | null = null;
  private onDockCallback: (() => void) | null = null;
  private isSailing = false;
  // Autopilot watchdog (see updateBoatNavigation): seconds sailing, closest the boat got to the
  // pier, and seconds without getting closer.
  private autoPilotElapsed = 0;
  private autoPilotBestDist = Infinity;
  private autoPilotStall = 0;
  private lastFrameTime: number | null = null;

  // Nautical destination marker (golden beacon pin with crystal, no circles)
  private mouseTarget: THREE.Vector3 | null = null;
  private targetMarker!: THREE.Group;
  private isPointerDown = false;

  // Stylized V-shaped water wake (linear foam)
  private wakeParticles: { mesh: THREE.Mesh; life: number; maxLife: number }[] = [];
  private wakeGroup!: THREE.Group;
  private lastWakeTime = 0;

  // Optional keyboard controls
  private keys = { forward: false, backward: false, left: false, right: false };

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();

  private readonly ngZone = inject(NgZone);
  private readonly logger = inject(LoggerService);
  private readonly assetCache = inject(AssetCacheService);
  private readonly i18n = inject(I18nPort);

  // Generation counters to discard stale async asset loads after updateSections() or destroy()
  private sceneGen = 0;
  private buildGen = 0;
  private reducedMotion = false;

  // Atmosphere and Lighting
  public currentAtmosphere: ArchipelagoAtmosphere = 'day';
  private dirKeyLight!: THREE.DirectionalLight;
  private dirFillLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private ambientLight!: THREE.AmbientLight;

  // Living Tabletop Props
  private candles: {
    light: THREE.PointLight;
    flame: THREE.Mesh;
    baseIntensity: number;
    phase: number;
  }[] = [];
  private compassGroup?: THREE.Group;

  // Sea Navigation & Hazards
  private lanternBuoys: {
    group: THREE.Group;
    light: THREE.PointLight;
    baseX: number;
    baseZ: number;
    phase: number;
  }[] = [];
  private krakenTentacles: { group: THREE.Group; baseY: number; phase: number }[] = [];
  private coastalFoamRings: { mesh: THREE.Mesh; baseScale: number; phase: number }[] = [];

  // Quest Beacon
  private questBeaconGroup?: THREE.Group;
  private questBeaconRings: THREE.Mesh[] = [];

  // Biome Micro-VFX & Dynamic Creatures
  private spaceOrbiters: {
    group: THREE.Group;
    radius: number;
    speed: number;
    angle: number;
    y: number;
  }[] = [];
  private cemeteryGhosts: CemeteryGhost[] = [];
  private cemeteryPoints?: { points: THREE.Points; origY: Float32Array; topY: number };
  private zombies: ZombieNpc[] = [];
  private cyberpunkShips: CyberpunkShip[] = [];
  private volcanoEruptions: VolcanoEruption[] = [];
  private sakuraPoints?: { points: THREE.Points; origY: Float32Array };
  private snowPoints?: { points: THREE.Points; origY: Float32Array };
  private lavaPoints?: { points: THREE.Points; origY: Float32Array };
  private survivorCampfires: { light: THREE.PointLight; flame: THREE.Mesh; phase: number }[] = [];

  // 3D Clouds along the perimeter
  private clouds3d: { group: THREE.Group; speed: number; minX: number; maxX: number }[] = [];

  init(
    canvas: HTMLCanvasElement,
    sections: ArchipelagoSection[],
    callbacks: ArchipelagoCallbacks,
    initialUnitId?: string,
  ): void {
    this.sceneGen++;
    this.buildGen++;
    try {
      this.reducedMotion =
        typeof window !== 'undefined' &&
        !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    } catch {
      this.reducedMotion = false;
    }

    this.canvas = canvas;
    this.callbacks = callbacks;
    this.islands = [];
    this.islandGroups = [];
    this.islandColliders = [];
    this.windmills = [];
    this.volcanoLights = [];
    this.volcanoHolders = [];
    this.fogPuffs = [];
    this.wakeParticles = [];
    this.seagulls = [];
    this.dolphins = [];
    this.splashRings = [];
    this.whale = null;
    this.candles = [];
    this.clouds3d = [];
    this.lanternBuoys = [];
    this.krakenTentacles = [];
    this.coastalFoamRings = [];
    this.questBeaconGroup = undefined;
    this.questBeaconRings = [];
    this.spaceOrbiters = [];
    this.cemeteryGhosts = [];
    this.cemeteryPoints = undefined;
    this.zombies = [];
    this.cyberpunkShips = [];
    this.volcanoEruptions = [];
    this.survivorCampfires = [];
    this.sakuraPoints = undefined;
    this.snowPoints = undefined;
    this.lavaPoints = undefined;
    this.compassGroup = undefined;
    for (const mixer of this.wildlifeMixers) {
      mixer.stopAllAction();
      mixer.uncacheRoot(mixer.getRoot());
    }
    this.wildlifeMixers = [];
    this.autoPilotTarget = null;
    this.autoPilotPath = [];
    this.mouseTarget = null;
    this.boatPlaceholder = null;
    this.boatSpeed = 0;
    this.isSailing = false;
    this.onDockCallback = null;
    this.lastFrameTime = null;

    // Scene with a warm tavern tone
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a120b);
    this.scene.fog = new THREE.FogExp2(0x1a120b, 0.005);

    // Camera framing the entire nautical board with its frame and brass corners.
    // On narrow screens (aspect < 1.3), expand FOV adaptively so islands remain well-framed and never too small.
    const aspect = canvas.clientWidth / (canvas.clientHeight || 1);
    const fov = aspect < 1.3 ? 34 + (1.3 - aspect) * 16 : 34;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.5, 600);
    this.camera.position.set(0, 68, 62);
    this.camera.lookAt(0, 0, 0);

    // Renderer with AAA render pipeline: sRGB + ACESFilmicToneMapping + soft shadows
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // 1. Warm explorer lighting
    this.setupLighting();

    // 2. Dark oak table (noble wood Tabletop)
    this.setupTable();

    // 3. Board of the Great Nautical Map on the table (continuous and without a central division)
    this.setupMapBoard();

    // 4. Continuous ocean basin covering the whole interior of the map
    this.setupPapercraftOcean();

    // 5. Volumetric fluffy haze on the board's edges (as in the hexagon map)
    this.setupPerimeterFog();

    // 6. Nautical destination visual marker (golden beacon pin with crystal)
    this.setupTargetMarker();

    // 7. Construction of mini-islands formed by clusters of HEXAGONS (with a pier)
    this.buildHexClusterIslands(sections);

    // 7.1 Compute the crystalline coastal gradient of the sea basin according to the islands
    this.updateOceanBaseCoastalColors();

    // 8. Dotted nautical treasure route
    this.routesGroup = new THREE.Group();
    this.scene.add(this.routesGroup);
    this.setupTreasureRoutes();

    // 9. Navigable 3D boat (ship-large.glb)
    this.setupBoat();

    // 10. Marine and aerial fauna (Seagulls, Dolphins and a Whale with a water spout)
    this.setupWildlife();

    // 11. Load the hexagon map's volcano.glb asset for volcanic islands
    void this.loadVolcanoModel();

    // Listeners
    this.setupEvents();

    // Position the little docked boat on the starting island
    const targetIsland = this.islands.find(isl => isl.id === initialUnitId) ?? this.islands[0];

    if (targetIsland) {
      this.currentDockedId = targetIsland.id;
      this.boatPos.set(targetIsland.dockX, 0.44, targetIsland.dockZ);
      this.boatGroup.position.copy(this.boatPos);
      this.boatHeading = targetIsland.dockHeading;
      this.boatGroup.rotation.y = this.boatHeading;
      this.isSailing = false;
    }

    this.running = true;
    this.ngZone.runOutsideAngular(() => this.loop(0));
  }

  // -------------------------------------------------------------
  // State Queries for the UI
  // -------------------------------------------------------------
  isDockedIn(sectionId: string): boolean {
    return this.currentDockedId === sectionId && !this.isSailing;
  }

  getIsNavigating(): boolean {
    return this.isSailing;
  }

  /**
   * Releases all geometries, materials, textures (including CanvasTextures on banners),
   * and PointLights inside `root`.
   */
  private disposeObjectTree(root: THREE.Object3D): void {
    root.traverse(obj => {
      if (
        (obj as THREE.Mesh).isMesh ||
        (obj as THREE.Line).isLine ||
        (obj as THREE.Points).isPoints
      ) {
        const renderable = obj as THREE.Mesh | THREE.Line | THREE.Points;
        renderable.geometry?.dispose();
        const mats = Array.isArray(renderable.material)
          ? renderable.material
          : renderable.material
            ? [renderable.material]
            : [];
        for (const m of mats) {
          const withMap = m as THREE.Material & { map?: THREE.Texture | null };
          withMap.map?.dispose();
          m.dispose();
        }
      }
      if ((obj as THREE.PointLight).isPointLight) {
        (obj as THREE.PointLight).dispose();
      }
    });
  }

  /**
   * Cleans up all island groups, routes, buoys, tentacles, cemetery wisps, particles,
   * and dynamic arrays before rebuilding sections or tearing down the scene.
   */
  private clearSectionObjectsAndVfx(): void {
    this.buildGen++;

    for (const group of this.islandGroups) {
      this.disposeObjectTree(group);
      this.scene?.remove(group);
    }
    this.islandGroups = [];
    this.islands = [];
    this.islandColliders = [];
    this.windmills = [];
    this.volcanoLights = [];
    this.volcanoHolders = [];
    this.coastalFoamRings = [];
    this.spaceOrbiters = [];
    this.survivorCampfires = [];
    this.zombies = [];
    this.cyberpunkShips = [];

    for (const e of this.volcanoEruptions) {
      this.disposeObjectTree(e.light);
      this.scene?.remove(e.light);
      for (const b of e.bombs) {
        this.disposeObjectTree(b.mesh);
        this.scene?.remove(b.mesh);
      }
    }
    this.volcanoEruptions = [];

    for (const k of this.krakenTentacles) {
      this.disposeObjectTree(k.group);
      this.scene?.remove(k.group);
    }
    this.krakenTentacles = [];

    for (const g of this.cemeteryGhosts) {
      this.disposeObjectTree(g.group);
      this.scene?.remove(g.group);
    }
    this.cemeteryGhosts = [];

    if (this.cemeteryPoints) {
      this.disposeObjectTree(this.cemeteryPoints.points);
      this.scene?.remove(this.cemeteryPoints.points);
      this.cemeteryPoints = undefined;
    }

    for (const sys of [this.sakuraPoints, this.snowPoints, this.lavaPoints]) {
      if (sys) {
        this.disposeObjectTree(sys.points);
        this.scene?.remove(sys.points);
      }
    }
    this.sakuraPoints = undefined;
    this.snowPoints = undefined;
    this.lavaPoints = undefined;

    if (this.routesGroup) {
      while (this.routesGroup.children.length > 0) {
        const child = this.routesGroup.children[0];
        this.disposeObjectTree(child);
        this.routesGroup.remove(child);
      }
    }
    this.lanternBuoys = [];
  }

  /**
   * Dynamically updates, live, the archipelago's islands and routes
   * without destroying the boat, the water, the table, the fauna or the camera.
   */
  updateSections(newSections: ArchipelagoSection[]): void {
    if (!this.running || !this.scene) return;

    // 1 & 2. Clear existing island groups, routes, buoys, tentacles, wisps, and biome particles
    this.clearSectionObjectsAndVfx();

    // 3. Rebuild the mini-islands with the new list of sections
    this.buildHexClusterIslands(newSections);

    // 4. Update the crystalline coastal gradient of the sea basin
    this.updateOceanBaseCoastalColors();

    // 5. Rebuild nautical routes between islands
    this.setupTreasureRoutes();

    // 6. If the boat was docked at an island that still exists, keep it there;
    // if it was removed while docked, smoothly transfer it to the first available one.
    if (this.currentDockedId) {
      const dockedIsland = this.islands.find(isl => isl.id === this.currentDockedId);
      if (dockedIsland) {
        if (!this.isSailing) {
          this.boatPos.set(dockedIsland.dockX, 0.44, dockedIsland.dockZ);
          this.boatGroup?.position.copy(this.boatPos);
          this.boatHeading = dockedIsland.dockHeading;
          if (this.boatGroup) this.boatGroup.rotation.y = this.boatHeading;
        }
      } else {
        const fallback = this.islands[0];
        if (fallback) {
          this.currentDockedId = fallback.id;
          this.boatPos.set(fallback.dockX, 0.44, fallback.dockZ);
          this.boatGroup?.position.copy(this.boatPos);
          this.boatHeading = fallback.dockHeading;
          if (this.boatGroup) this.boatGroup.rotation.y = this.boatHeading;
          this.callbacks?.onSelect?.(fallback.id);
        } else {
          this.currentDockedId = null;
        }
      }
    }
  }

  // -------------------------------------------------------------
  // Realistic and Crystalline Sea Wave Dynamics
  // -------------------------------------------------------------
  private getWaveCoastalFactor(x: number, z: number): number {
    if (!this.islands || this.islands.length === 0) return 1.0;
    let minIslandDist = 999;
    for (const isl of this.islands) {
      const d = Math.hypot(x - isl.x, z - isl.z);
      if (d < minIslandDist) minIslandDist = d;
    }
    // Near islands and piers (d < 4.8), completely calm waters (factor 0.08)
    // In open sea (d > 9.0), full natural undulation
    const tDist = Math.max(0, Math.min(1, (minIslandDist - 4.8) / 4.2));
    return 0.08 + 0.92 * (tDist * tDist * (3 - 2 * tDist));
  }

  private getWaveHeight(x: number, z: number, t: number): number {
    const coastalFactor = this.getWaveCoastalFactor(x, z);

    // 4 crossed multidirectional wave trains (organic and fluid surface)
    const psi1 = (-0.7 * x - 0.7 * z) * 0.72 - t * 1.25;
    const w1 = Math.sin(psi1);

    const psi2 = (0.8 * x - 0.6 * z) * 1.15 - t * 1.65;
    const w2 = Math.sin(psi2);

    const psi3 = (-0.3 * x + 0.95 * z) * 1.85 - t * 2.4;
    const w3 = Math.sin(psi3);

    const psi4 = (0.6 * x + 0.8 * z) * 2.9 - t * 3.2;
    const w4 = Math.sin(psi4);

    return (0.045 * w1 + 0.03 * w2 + 0.018 * w3 + 0.01 * w4) * coastalFactor;
  }

  private getGerstnerWave(
    origX: number,
    origZ: number,
    t: number,
  ): { x: number; y: number; z: number; normHeight: number } {
    const coastalFactor = this.getWaveCoastalFactor(origX, origZ);

    // Fine and natural swell components without monstrous crests
    const d1x = -0.7,
      d1z = -0.7,
      k1 = 0.72,
      w1 = 1.25,
      a1 = 0.045 * coastalFactor;
    const d2x = 0.8,
      d2z = -0.6,
      k2 = 1.15,
      w2 = 1.65,
      a2 = 0.03 * coastalFactor;
    const d3x = -0.3,
      d3z = 0.95,
      k3 = 1.85,
      w3 = 2.4,
      a3 = 0.018 * coastalFactor;
    const d4x = 0.6,
      d4z = 0.8,
      k4 = 2.9,
      w4 = 3.2,
      a4 = 0.01 * coastalFactor;

    const psi1 = (d1x * origX + d1z * origZ) * k1 - t * w1;
    const psi2 = (d2x * origX + d2z * origZ) * k2 - t * w2;
    const psi3 = (d3x * origX + d3z * origZ) * k3 - t * w3;
    const psi4 = (d4x * origX + d4z * origZ) * k4 - t * w4;

    const without1 = Math.sin(psi1),
      cos1 = Math.cos(psi1);
    const without2 = Math.sin(psi2),
      cos2 = Math.cos(psi2);
    const without3 = Math.sin(psi3),
      cos3 = Math.cos(psi3);
    const without4 = Math.sin(psi4),
      cos4 = Math.cos(psi4);

    // Subtle horizontal displacement that avoids abrupt folds
    const q = 0.12;
    const dispX = -q * (d1x * a1 * cos1 + d2x * a2 * cos2 + d3x * a3 * cos3 + d4x * a4 * cos4);
    const dispZ = -q * (d1z * a1 * cos1 + d2z * a2 * cos2 + d3z * a3 * cos3 + d4z * a4 * cos4);

    const height = a1 * without1 + a2 * without2 + a3 * without3 + a4 * without4;

    // Normalized height (0 in deep troughs, 1 at crests)
    const normHeight = Math.max(0, Math.min(1, (height + 0.08) / 0.16));

    return {
      x: origX + dispX,
      y: height,
      z: origZ + dispZ,
      normHeight,
    };
  }

  // -------------------------------------------------------------
  // Lighting
  // -------------------------------------------------------------
  private setupLighting(): void {
    this.ambientLight = new THREE.AmbientLight(0xfff1e6, 0.82);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xffedd5, 0x0c4a6e, 0.55);
    this.scene.add(this.hemiLight);

    this.dirKeyLight = new THREE.DirectionalLight(0xfffaed, 1.8);
    this.dirKeyLight.position.set(45, 80, 50);
    this.dirKeyLight.castShadow = true;
    this.dirKeyLight.shadow.mapSize.width = 2048;
    this.dirKeyLight.shadow.mapSize.height = 2048;
    this.dirKeyLight.shadow.camera.near = 10;
    this.dirKeyLight.shadow.camera.far = 250;
    this.dirKeyLight.shadow.camera.left = -75;
    this.dirKeyLight.shadow.camera.right = 75;
    this.dirKeyLight.shadow.camera.top = 75;
    this.dirKeyLight.shadow.camera.bottom = -75;
    this.dirKeyLight.shadow.bias = 0.00015;
    this.dirKeyLight.shadow.radius = 2.5;
    this.scene.add(this.dirKeyLight);

    this.dirFillLight = new THREE.DirectionalLight(0xbae6fd, 0.5);
    this.dirFillLight.position.set(-50, 55, -40);
    this.scene.add(this.dirFillLight);
  }

  setAtmosphere(mode: ArchipelagoAtmosphere): void {
    this.currentAtmosphere = mode;
    if (!this.scene || !this.dirKeyLight) return;

    if (mode === 'day') {
      this.scene.background = new THREE.Color(0x1a120b);
      if (this.scene.fog) (this.scene.fog as THREE.FogExp2).color.setHex(0x1a120b);
      this.ambientLight.color.setHex(0xfff1e6);
      this.ambientLight.intensity = 0.82;
      this.hemiLight.color.setHex(0xffedd5);
      this.hemiLight.groundColor.setHex(0x0c4a6e);
      this.hemiLight.intensity = 0.55;
      this.dirKeyLight.color.setHex(0xfffaed);
      this.dirKeyLight.intensity = 1.8;
      this.dirFillLight.color.setHex(0xbae6fd);
      this.dirFillLight.intensity = 0.5;
      if (this.renderer) this.renderer.toneMappingExposure = 1.25;
    } else if (mode === 'sunset') {
      this.scene.background = new THREE.Color(0x2a1215);
      if (this.scene.fog) (this.scene.fog as THREE.FogExp2).color.setHex(0x2a1215);
      this.ambientLight.color.setHex(0xfde68a);
      this.ambientLight.intensity = 0.65;
      this.hemiLight.color.setHex(0xfb923c);
      this.hemiLight.groundColor.setHex(0x31102f);
      this.hemiLight.intensity = 0.6;
      this.dirKeyLight.color.setHex(0xf97316);
      this.dirKeyLight.intensity = 2.4;
      this.dirFillLight.color.setHex(0xdb2777);
      this.dirFillLight.intensity = 0.7;
      if (this.renderer) this.renderer.toneMappingExposure = 1.35;
    } else {
      // Night: moonlit tavern with glowing candles, lamps and neon
      this.scene.background = new THREE.Color(0x090d16);
      if (this.scene.fog) (this.scene.fog as THREE.FogExp2).color.setHex(0x090d16);
      this.ambientLight.color.setHex(0x1e293b);
      this.ambientLight.intensity = 0.35;
      this.hemiLight.color.setHex(0x38bdf8);
      this.hemiLight.groundColor.setHex(0x020617);
      this.hemiLight.intensity = 0.3;
      this.dirKeyLight.color.setHex(0x93c5fd);
      this.dirKeyLight.intensity = 0.75;
      this.dirFillLight.color.setHex(0x3b82f6);
      this.dirFillLight.intensity = 0.35;
      if (this.renderer) this.renderer.toneMappingExposure = 1.45;
    }
  }

  // -------------------------------------------------------------
  // Clean Wooden Table Base
  // -------------------------------------------------------------
  private setupTable(): void {
    const tableGeom = new THREE.PlaneGeometry(400, 400);
    tableGeom.rotateX(-Math.PI / 2);

    const woodTexture = TabletopBuilder.getWoodTexture();
    const tableMat = new THREE.MeshStandardMaterial({
      map: woodTexture,
      roughness: 0.65,
      metalness: 0.05,
    });

    this.tableMesh = new THREE.Mesh(tableGeom, tableMat);
    this.tableMesh.position.y = -1.6;
    this.tableMesh.receiveShadow = true;
    this.scene.add(this.tableMesh);
    // Perimeter clutter (candles, dice, spyglass, coins) removed per user design request
  }

  // -------------------------------------------------------------
  // Procedural Cartographic Parchment Texture
  // -------------------------------------------------------------
  private static getParchmentTexture(): THREE.CanvasTexture {
    if (this.parchmentTex) return this.parchmentTex;

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createRadialGradient(512, 512, 100, 512, 512, 600);
    grad.addColorStop(0, '#fef6e4');
    grad.addColorStop(0.7, '#f7e6c4');
    grad.addColorStop(1, '#e9cca0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);

    ctx.strokeStyle = 'rgba(146, 64, 14, 0.12)';
    ctx.lineWidth = 1.5;
    for (let x = 64; x < 1024; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 1024);
      ctx.stroke();
    }
    for (let y = 64; y < 1024; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(120, 53, 15, 0.4)';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, 960, 960);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(44, 44, 936, 936);

    const tex = new THREE.CanvasTexture(canvas);
    this.parchmentTex = tex;
    return tex;
  }

  // -------------------------------------------------------------
  // Procedural Fluffy Organic Haze Texture
  // -------------------------------------------------------------
  private static getFogTexture(): THREE.Texture {
    if (this.cachedFogTex) return this.cachedFogTex;

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    const lobes = [
      { x: 128, y: 128, r: 85, a: 0.52 },
      { x: 95, y: 110, r: 65, a: 0.38 },
      { x: 160, y: 115, r: 68, a: 0.4 },
      { x: 115, y: 150, r: 64, a: 0.36 },
      { x: 148, y: 144, r: 62, a: 0.35 },
      { x: 88, y: 140, r: 52, a: 0.3 },
      { x: 168, y: 135, r: 54, a: 0.3 },
      { x: 130, y: 92, r: 58, a: 0.32 },
    ];

    for (const l of lobes) {
      const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      g.addColorStop(0, `rgba(242, 247, 255, ${l.a})`);
      g.addColorStop(0.4, `rgba(232, 242, 252, ${l.a * 0.7})`);
      g.addColorStop(0.75, `rgba(215, 230, 248, ${l.a * 0.22})`);
      g.addColorStop(1, 'rgba(215, 230, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    this.cachedFogTex = tex;
    return tex;
  }

  // -------------------------------------------------------------
  // Extended Great Nautical Map Board over the Table
  // -------------------------------------------------------------
  private setupMapBoard(): void {
    this.mapBoardGroup = new THREE.Group();

    const mapW = 114;
    const mapD = 82;

    // Noble wood frame / base of the map on the table
    const frameGeom = new THREE.BoxGeometry(mapW + 3, 0.8, mapD + 3);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x2e180d,
      roughness: 0.8,
      metalness: 0.08,
    });
    const frame = new THREE.Mesh(frameGeom, frameMat);
    frame.position.y = -0.4;
    frame.castShadow = true;
    frame.receiveShadow = true;
    this.mapBoardGroup.add(frame);

    // Golden brass corner protectors on the 4 corners of the map
    const cornerMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.3,
      metalness: 0.8,
    });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cornerGeom = new THREE.BoxGeometry(6.5, 0.6, 6.5);
        const corner = new THREE.Mesh(cornerGeom, cornerMat);
        corner.position.set(sx * (mapW / 2 + 0.8), -0.05, sz * (mapD / 2 + 0.8));
        corner.castShadow = true;
        this.mapBoardGroup.add(corner);
      }
    }

    // Continuous perimeter molding of antique cartographic parchment (no central seam)
    const marginMat = new THREE.MeshStandardMaterial({
      map: Archipelago3dService.getParchmentTexture(),
      roughness: 0.85,
      flatShading: true,
    });
    for (const sz of [-1, 1]) {
      const mbGeom = new THREE.BoxGeometry(mapW - 1, 0.3, 5);
      const mb = new THREE.Mesh(mbGeom, marginMat);
      mb.position.set(0, 0.05, sz * (mapD / 2 - 2.5));
      mb.receiveShadow = true;
      this.mapBoardGroup.add(mb);
    }
    for (const sx of [-1, 1]) {
      const msGeom = new THREE.BoxGeometry(5, 0.3, mapD - 1);
      const ms = new THREE.Mesh(msGeom, marginMat);
      ms.position.set(sx * (mapW / 2 - 2.5), 0.05, 0);
      ms.receiveShadow = true;
      this.mapBoardGroup.add(ms);
    }

    // 3D Brass Compass Rose on the bottom right corner of the map frame
    const compass = TabletopBuilder.createCompassRose(3.4);
    compass.position.set(mapW / 2 - 5.5, 0.42, mapD / 2 - 5.5);
    this.mapBoardGroup.add(compass);
    this.compassGroup = compass;

    this.scene.add(this.mapBoardGroup);
  }

  // -------------------------------------------------------------
  // Water Basin covering the whole interior sector of the book
  // -------------------------------------------------------------
  private setupPapercraftOcean(): void {
    const basinW = 104;
    const basinD = 72;

    // Seabed base at Y = 0.02 (well below the water and without intermediate planes that clip)
    const seabedGeom = new THREE.PlaneGeometry(basinW, basinD);
    seabedGeom.rotateX(-Math.PI / 2);
    const seabedMat = new THREE.MeshStandardMaterial({
      color: 0x01243a,
      roughness: 0.8,
      metalness: 0.05,
    });
    const seabedMesh = new THREE.Mesh(seabedGeom, seabedMat);
    seabedMesh.position.y = 0.02;
    seabedMesh.receiveShadow = false;
    this.scene.add(seabedMesh);

    this.oceanGeom = new THREE.PlaneGeometry(basinW, basinD, 90, 68);
    this.oceanGeom.rotateX(-Math.PI / 2);
    this.oceanOrigPositions = new Float32Array(this.oceanGeom.attributes['position'].array);

    // Initialize clean, radiant base colors (tropical cerulean blue)
    const posCount = this.oceanGeom.attributes['position'].count;
    this.oceanBaseColors = new Float32Array(posCount * 3);
    const initialColors = new Float32Array(posCount * 3);
    for (let i = 0; i < posCount; i++) {
      initialColors[i * 3] = 0.02; // R
      initialColors[i * 3 + 1] = 0.52; // G
      initialColors[i * 3 + 2] = 0.8; // B
    }
    this.oceanBaseColors.set(initialColors);
    this.oceanGeom.setAttribute('color', new THREE.BufferAttribute(initialColors, 3));

    const oceanMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.2,
      metalness: 0.04,
      flatShading: false, // Soft, liquid shading
      transparent: false, // Sharp, crystalline and clean surface without murky transparencies
    });

    this.oceanMesh = new THREE.Mesh(this.oceanGeom, oceanMat);
    this.oceanMesh.position.y = 0.26;
    this.oceanMesh.receiveShadow = true;
    this.oceanMesh.name = 'ocean';
    this.scene.add(this.oceanMesh);

    const halfW = basinW / 2;
    const halfD = basinD / 2;
    const foamLineGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-halfW, 0.29, -halfD),
      new THREE.Vector3(halfW, 0.29, -halfD),
      new THREE.Vector3(halfW, 0.29, halfD),
      new THREE.Vector3(-halfW, 0.29, halfD),
      new THREE.Vector3(-halfW, 0.29, -halfD),
    ]);
    const foamLineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
    });
    const foamBorder = new THREE.Line(foamLineGeom, foamLineMat);
    this.scene.add(foamBorder);

    this.wakeGroup = new THREE.Group();
    this.scene.add(this.wakeGroup);
  }

  // -------------------------------------------------------------
  // Crystalline Coastal Gradient (Turquoise Lagoons and Clean Surf)
  // -------------------------------------------------------------
  private updateOceanBaseCoastalColors(): void {
    if (!this.oceanOrigPositions || !this.oceanBaseColors || !this.oceanGeom) return;
    const posCount = this.oceanOrigPositions.length / 3;

    for (let i = 0; i < posCount; i++) {
      const ox = this.oceanOrigPositions[i * 3];
      const oz = this.oceanOrigPositions[i * 3 + 2];

      let minDist = 999;
      if (this.islands && this.islands.length > 0) {
        for (const isl of this.islands) {
          const d = Math.hypot(ox - isl.x, oz - isl.z) - (isl.radius || 4.2);
          if (d < minDist) minDist = d;
        }
      } else {
        minDist = 999;
      }

      let r: number, g: number, b: number;
      if (minDist < 0.7) {
        // Bright, clean coastal breaker around the islands (#cffafe)
        const k = Math.max(0, Math.min(1, minDist / 0.7));
        r = 0.65 - k * 0.45;
        g = 0.92 - k * 0.16;
        b = 0.98 - k * 0.03;
      } else if (minDist < 5.2) {
        // Crystalline tropical lagoon (radiant Caribbean turquoise #22d3ee to #38bdf8)
        const k = (minDist - 0.7) / 4.5;
        r = 0.2 - k * 0.18;
        g = 0.76 - k * 0.24;
        b = 0.95 - k * 0.15;
      } else {
        // Open sea: pure Mediterranean cerulean blue, crystalline and vibrant (#0284c7)
        r = 0.02;
        g = 0.52;
        b = 0.8;
      }

      const idx = i * 3;
      this.oceanBaseColors[idx] = r;
      this.oceanBaseColors[idx + 1] = g;
      this.oceanBaseColors[idx + 2] = b;
    }

    const colAttr = this.oceanGeom.attributes['color'] as THREE.BufferAttribute;
    if (colAttr) {
      (colAttr.array as Float32Array).set(this.oceanBaseColors);
      colAttr.needsUpdate = true;
    }
  }

  // -------------------------------------------------------------
  // Fluffy and Volumetric Haze on the Board's Edges
  // -------------------------------------------------------------
  private setupPerimeterFog(): void {
    const tex = Archipelago3dService.getFogTexture();
    const perimeterPoints: { x: number; z: number }[] = [];

    // Outer perimeter edge points far outside the water basin
    for (let i = 0; i < 9; i++) {
      const x = -56 + (i / 8) * 112;
      perimeterPoints.push({ x, z: -43 });
      perimeterPoints.push({ x, z: 43 });
    }
    for (let i = 0; i < 6; i++) {
      const z = -36 + (i / 5) * 72;
      perimeterPoints.push({ x: -59, z });
      perimeterPoints.push({ x: 59, z });
    }

    // 1. Subtle, gentle edge mist on the distant outer frame (transparent and unobtrusive)
    perimeterPoints.forEach((pt, idx) => {
      const sMat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.18, // Clean and subtle, never clouds the sea
        depthWrite: false,
        rotation: (idx * 1.618 * Math.PI) % (Math.PI * 2),
      });
      const sprite = new THREE.Sprite(sMat);

      const baseScale = 4.5 + (idx % 3) * 1.0;
      sprite.scale.set(baseScale * 1.3, baseScale * 0.7, 1);

      const ox = pt.x;
      const oz = pt.z;
      const oy = 0.8 + (idx % 3) * 0.2;

      sprite.position.set(ox, oy, oz);
      this.scene.add(sprite);

      this.fogPuffs.push({
        sprite,
        baseX: ox,
        baseY: oy,
        baseZ: oz,
        phase: idx * 0.7,
        rotSpeed: (0.008 + (idx % 3) * 0.004) * (idx % 2 === 0 ? 1 : -1),
        baseScale,
      });
    });

    // Perimeter clouds disabled per user design request for clean archipelago framing
  }

  private async setup3dClouds(): Promise<void> {
    // Disabled: clean framing without distracting perimeter clouds
    return Promise.resolve();
  }

  // -------------------------------------------------------------
  // Nautical destination marker (golden beacon pin with crystal)
  // -------------------------------------------------------------
  private setupTargetMarker(): void {
    const markerGroup = new THREE.Group();

    const needle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8, roughness: 0.2 }),
    );
    needle.position.y = 0.7;
    markerGroup.add(needle);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    );
    diamond.position.y = 1.6;
    markerGroup.add(diamond);

    markerGroup.position.set(0, 0.28, 0);
    markerGroup.visible = false;
    this.targetMarker = markerGroup;
    this.scene.add(markerGroup);
  }

  // -------------------------------------------------------------
  // Pointy-Topped Hexagon Shape Generator (hex-grid style)
  // -------------------------------------------------------------
  private static getHexShape(r: number): THREE.Shape {
    const key = Math.round(r * 100);
    let shape = this.hexShapeCache.get(key);
    if (shape) return shape;

    shape = new THREE.Shape();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6; // 30° = Pointy-topped
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();
    this.hexShapeCache.set(key, shape);
    return shape;
  }

  // -------------------------------------------------------------
  // Construction of Mini-Islands formed by clusters of HEXAGONS
  // -------------------------------------------------------------
  private buildHexClusterIslands(sections: ArchipelagoSection[]): void {
    const n = Math.max(1, sections.length);
    const defaultPositions: THREE.Vector3[] = [];

    if (n === 1) {
      defaultPositions.push(new THREE.Vector3(0, 0, 0));
    } else if (n === 2) {
      defaultPositions.push(new THREE.Vector3(-24, 0, 0), new THREE.Vector3(24, 0, 0));
    } else if (n === 3) {
      defaultPositions.push(
        new THREE.Vector3(-26, 0, 12),
        new THREE.Vector3(-20, 0, -14),
        new THREE.Vector3(24, 0, 0),
      );
    } else if (n === 4) {
      defaultPositions.push(
        new THREE.Vector3(-28, 0, 14),
        new THREE.Vector3(-22, 0, -14),
        new THREE.Vector3(22, 0, -14),
        new THREE.Vector3(28, 0, 14),
      );
    } else if (n === 5) {
      defaultPositions.push(
        new THREE.Vector3(-28, 0, 16),
        new THREE.Vector3(-32, 0, -4),
        new THREE.Vector3(-18, 0, -16),
        new THREE.Vector3(20, 0, -14),
        new THREE.Vector3(28, 0, 14),
      );
    } else {
      const half = Math.ceil(n / 2);
      for (let i = 0; i < half; i++) {
        const frac = i / (half - 1 || 1);
        const z = 18 - frac * 36;
        const x = -24 + Math.sin(frac * Math.PI) * -8;
        defaultPositions.push(new THREE.Vector3(x, 0, z));
      }
      const remaining = n - half;
      for (let j = 0; j < remaining; j++) {
        const frac = j / (remaining - 1 || 1);
        const z = -18 + frac * 36;
        const x = 24 + Math.sin(frac * Math.PI) * 8;
        defaultPositions.push(new THREE.Vector3(x, 0, z));
      }
    }

    // Separation by physical relaxation between islands
    const islandRadius = 4.8;
    for (let iter = 0; iter < 16; iter++) {
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          const dx = defaultPositions[b].x - defaultPositions[a].x;
          const dz = defaultPositions[b].z - defaultPositions[a].z;
          const dist = Math.hypot(dx, dz);
          const minRequired = islandRadius * 2 + 5.5; // Wide sea channel
          if (dist < minRequired && dist > 0.001) {
            const push = (minRequired - dist) * 0.5;
            const nx = dx / dist;
            const nz = dz / dist;
            defaultPositions[a].x -= nx * push;
            defaultPositions[a].z -= nz * push;
            defaultPositions[b].x += nx * push;
            defaultPositions[b].z += nz * push;
          }
        }
      }
      for (let k = 0; k < n; k++) {
        const p = defaultPositions[k];
        if (p.x < 0) {
          p.x = Math.max(-42, Math.min(-10, p.x));
        } else {
          p.x = Math.max(10, Math.min(42, p.x));
        }
        p.z = Math.max(-26, Math.min(26, p.z));
      }
    }

    // Build each mini-island made of hexagons
    sections.forEach((u, i) => {
      const pos = defaultPositions[i];
      // The section's own biome (stored by the backend); none chosen = meadow, like its map
      const biome: Biome = u.biome ?? 'meadow';

      const group = new THREE.Group();
      group.position.set(pos.x, 0, pos.z);
      group.userData = { sectionId: u.id, index: i };

      // Construction of the hexagon cluster and pier
      const dockInfo = this.buildHexCluster(group, u, i, pos);

      this.scene.add(group);
      this.islandGroups.push(group);

      this.islands.push({
        id: u.id,
        title: u.title,
        biome,
        x: pos.x,
        z: pos.z,
        radius: islandRadius,
        dockX: dockInfo.dockWorldX,
        dockZ: dockInfo.dockWorldZ,
        dockHeading: dockInfo.dockHeading,
        group,
        complete: u.complete,
        locked: u.locked,
      });
    });

    // Setup active quest beacon over docked island
    this.setupQuestBeacon();
  }

  // -------------------------------------------------------------
  // Generation of a Hexagon Cluster per Island
  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // Organic Stylized Low-Poly Island Shape Generator (Game Diorama Style)
  // -------------------------------------------------------------
  private static getOrganicIslandShape(biome: Biome, r: number, seed = 0): THREE.Shape {
    const shape = new THREE.Shape();
    const segments = 24;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      let radius = r;
      if (biome === 'pirate') {
        // Horseshoe / tropical bay
        radius += Math.sin(a) * (r * 0.28) + Math.cos(a * 2) * (r * 0.16);
      } else if (biome === 'lava') {
        // Jagged volcanic caldera
        radius += Math.sin(a * 3 + seed) * (r * 0.22) + Math.cos(a * 6) * (r * 0.12);
      } else if (biome === 'desert') {
        // Rolling dune atoll
        radius += Math.cos(a * 2) * (r * 0.26) + Math.sin(a * 3) * (r * 0.14);
      } else if (biome === 'snow') {
        // Crystalline ice shelf
        radius += Math.sin(a * 5) * (r * 0.24) + Math.cos(a * 3) * (r * 0.15);
      } else if (biome === 'japan') {
        // Zen garden curved terrace
        radius += Math.sin(a * 2) * (r * 0.18) + Math.cos(a * 4) * (r * 0.12);
      } else if (biome === 'cyberpunk') {
        // Angular sci-fi tech platform
        radius += Math.sin(a * 4) * (r * 0.2) + Math.cos(a * 2) * (r * 0.1);
      } else if (biome === 'cemetery') {
        // Gothic craggy rock
        radius += Math.sin(a * 3 + 1.2) * (r * 0.22) + Math.cos(a * 5) * (r * 0.14);
      } else if (biome === 'space') {
        // Cratered celestial plateau
        radius += Math.cos(a * 3) * (r * 0.18) + Math.sin(a * 4) * (r * 0.14);
      } else {
        // Organic rolling hills (meadow / zombie)
        radius += Math.sin(a * 3 + seed) * (r * 0.18) + Math.cos(a * 2) * (r * 0.14);
      }
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();
    return shape;
  }

  // -------------------------------------------------------------
  // Construction of Stylized 3D Low-Poly Organic Video Game Islands
  // -------------------------------------------------------------
  private buildHexCluster(
    group: THREE.Group,
    section: ArchipelagoSection,
    index: number,
    islandPos: THREE.Vector3,
  ): { dockWorldX: number; dockWorldZ: number; dockHeading: number } {
    const biome: Biome = section.biome ?? 'meadow';
    const islandBaseR = 4.8;

    // Colors according to the video game biome
    const beachColor =
      biome === 'zombie'
        ? 0x656e52
        : biome === 'space'
          ? 0x94a3b8
          : biome === 'cyberpunk'
            ? 0x00e5ff
            : biome === 'cemetery'
              ? 0x64748b
              : biome === 'lava'
                ? 0x52525b
                : biome === 'snow'
                  ? 0xbae6fd
                  : biome === 'desert'
                    ? 0xfef08a
                    : biome === 'japan'
                      ? 0xfecdd3
                      : biome === 'pirate'
                        ? 0xfef08a
                        : 0xfae8b0;

    const cliffColor =
      biome === 'zombie'
        ? 0x3f3f46
        : biome === 'meadow'
          ? 0xca6f3b
          : biome === 'desert'
            ? 0xd97706
            : biome === 'snow'
              ? 0x64748b
              : biome === 'space'
                ? 0x334155
                : biome === 'cyberpunk'
                  ? 0x180033
                  : biome === 'cemetery'
                    ? 0x1e293b
                    : biome === 'japan'
                      ? 0x78350f
                      : biome === 'pirate'
                        ? 0xa16207
                        : biome === 'lava'
                          ? 0x78350f
                          : 0x18181b;

    const plateColor =
      biome === 'zombie'
        ? 0x4d533c
        : biome === 'meadow'
          ? 0x10b981
          : biome === 'desert'
            ? 0xf59e0b
            : biome === 'snow'
              ? 0xf8fafc
              : biome === 'space'
                ? 0xcfd4dc
                : biome === 'cyberpunk'
                  ? 0x240046
                  : biome === 'cemetery'
                    ? 0x334155
                    : biome === 'japan'
                      ? 0xf5eedc
                      : biome === 'pirate'
                        ? 0x22c55e
                        : biome === 'lava'
                          ? 0x292524
                          : 0x09090b;

    const beachMat = new THREE.MeshStandardMaterial({
      color: beachColor,
      roughness: 0.88,
      flatShading: true,
    });
    const cliffMat = new THREE.MeshStandardMaterial({
      color: cliffColor,
      roughness: 0.82,
      flatShading: true,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: plateColor,
      roughness: 0.72,
      flatShading: true,
    });

    // 1. Organic Sand Beach / Reef Skirt
    const baseShape = Archipelago3dService.getOrganicIslandShape(biome, islandBaseR, index);
    const baseGeom = new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.16,
      bevelSegments: 1,
    });
    baseGeom.rotateX(-Math.PI / 2);
    const baseMesh = new THREE.Mesh(baseGeom, beachMat);
    baseMesh.position.set(0, 0.26, 0);
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // 2. Sculpted Rocky Cliff Body
    const cliffShape = Archipelago3dService.getOrganicIslandShape(
      biome,
      islandBaseR * 0.86,
      index + 1,
    );
    const colH = biome === 'lava' ? 1.35 : biome === 'snow' ? 1.15 : 0.85;
    const colGeom = new THREE.ExtrudeGeometry(cliffShape, {
      depth: colH,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 1,
    });
    colGeom.rotateX(-Math.PI / 2);
    const colMesh = new THREE.Mesh(colGeom, cliffMat);
    colMesh.position.set(0, 0.48, 0);
    colMesh.castShadow = true;
    colMesh.receiveShadow = true;
    group.add(colMesh);

    // 3. Top Terrain Plateau / Biome Surface
    const plateShape = Archipelago3dService.getOrganicIslandShape(
      biome,
      islandBaseR * 0.82,
      index + 2,
    );
    const plateGeom = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 1,
    });
    plateGeom.rotateX(-Math.PI / 2);
    const plateMesh = new THREE.Mesh(plateGeom, plateMat);
    plateMesh.position.set(0, 0.48 + colH, 0);
    plateMesh.castShadow = true;
    plateMesh.receiveShadow = true;
    group.add(plateMesh);

    const topY = 0.48 + colH + 0.26;

    // Glowing Cyberpunk neon outline rims
    if (biome === 'cyberpunk') {
      const rimShape = Archipelago3dService.getOrganicIslandShape(
        biome,
        islandBaseR * 0.82,
        index + 2,
      );
      const rimPts = [...rimShape.getPoints(), rimShape.getPoints()[0]];
      const rimGeo = new THREE.BufferGeometry().setFromPoints(rimPts);
      rimGeo.rotateX(-Math.PI / 2);
      const rimMat = new THREE.LineBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.95,
      });
      const rimLine = new THREE.Line(rimGeo, rimMat);
      rimLine.position.set(0, topY + 0.02, 0);
      group.add(rimLine);
    }

    // Biome-specific sculpted micro-terrain
    if (biome === 'lava') {
      // Rugged, imposing volcanic mountain with cascading magma rivers and contrasting stone facets
      const volBaseMat = new THREE.MeshStandardMaterial({
        color: 0x44403c,
        roughness: 0.85,
        flatShading: true,
      });
      const volSkirtMat = new THREE.MeshStandardMaterial({
        color: 0x292524,
        roughness: 0.9,
        flatShading: true,
      });
      const volSkirt = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.6, 0.7, 9), volSkirtMat);
      volSkirt.position.set(0, topY + 0.35, 0);
      volSkirt.castShadow = true;
      volSkirt.receiveShadow = true;
      group.add(volSkirt);

      const volCone = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.7, 2.2, 9), volBaseMat);
      volCone.position.set(0, topY + 0.7 + 1.1, 0);
      volCone.castShadow = true;
      volCone.receiveShadow = true;
      group.add(volCone);

      // Glowing incandescent magma rivers cascading down the mountain sides
      const riverMat = new THREE.MeshStandardMaterial({
        color: 0xff3b00,
        emissive: 0xff4500,
        emissiveIntensity: 2.8,
        roughness: 0.3,
        flatShading: true,
      });
      for (const angle of [0.55, 2.15, 3.75, 5.25]) {
        const river = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.28, 2.3, 5), riverMat);
        const rx = Math.cos(angle) * 1.95;
        const rz = Math.sin(angle) * 1.95;
        river.position.set(rx, topY + 1.8, rz);
        river.rotation.z = Math.cos(angle) * 0.28;
        river.rotation.x = -Math.sin(angle) * 0.28;
        river.castShadow = true;
        group.add(river);
      }

      // Jagged crater rim horns/peaks in dark obsidian
      const rimPeakMat = new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        roughness: 0.9,
        flatShading: true,
      });
      const rimRadius = 1.48;
      const numRimPeaks = 8;
      for (let i = 0; i < numRimPeaks; i++) {
        const angle = (i / numRimPeaks) * Math.PI * 2 + (i % 2) * 0.15;
        const rx = Math.cos(angle) * rimRadius;
        const rz = Math.sin(angle) * rimRadius;
        const ph = 0.55 + ((i * 3) % 4) * 0.12;
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.32, ph, 5), rimPeakMat);
        horn.position.set(rx, topY + 2.9 + ph / 2, rz);
        horn.rotation.z = Math.cos(angle) * 0.18;
        horn.rotation.x = -Math.sin(angle) * 0.18;
        horn.castShadow = true;
        group.add(horn);
      }

      // Boiling molten magma lake in the crater floor
      const magmaMat = new THREE.MeshStandardMaterial({
        color: 0xff3300,
        emissive: 0xff5500,
        emissiveIntensity: 3.0,
        roughness: 0.25,
      });
      const magmaMesh = new THREE.Mesh(new THREE.CircleGeometry(1.35, 12), magmaMat);
      magmaMesh.rotateX(-Math.PI / 2);
      magmaMesh.position.set(0, topY + 2.8, 0);
      group.add(magmaMesh);

      // Glowing incandescent yellow core
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xffaa00,
        emissive: 0xffea00,
        emissiveIntensity: 3.8,
        roughness: 0.15,
      });
      const coreMesh = new THREE.Mesh(new THREE.CircleGeometry(0.65, 8), coreMat);
      coreMesh.rotateX(-Math.PI / 2);
      coreMesh.position.set(0, topY + 2.82, 0);
      group.add(coreMesh);

      // Explosive point light inside the crater
      const vl = new THREE.PointLight(0xff4500, 2.5, 24, 1.8);
      vl.position.set(0, topY + 3.2, 0);
      group.add(vl);
      this.volcanoLights.push({ light: vl, baseIntensity: 2.5 });

      // Active Lava Bomb Eruption System
      this.setupVolcanoEruption(islandPos, topY + 2.9, vl);
    } else if (biome === 'desert') {
      // Oasis turquoise pool nestled in the sand
      const poolGeom = new THREE.CircleGeometry(1.25, 16);
      poolGeom.rotateX(-Math.PI / 2);
      const poolMat = new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.88,
      });
      const poolMesh = new THREE.Mesh(poolGeom, poolMat);
      poolMesh.position.set(0.4, topY + 0.02, -0.4);
      group.add(poolMesh);
    } else if (biome === 'snow') {
      // Glacial ice crystals / spires jutting from the snow
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        roughness: 0.12,
        metalness: 0.25,
        transparent: true,
        opacity: 0.82,
        flatShading: true,
      });
      for (const [ix, iz, ih] of [
        [-1.3, -0.9, 2.3],
        [1.2, 0.8, 1.7],
        [0.8, -1.2, 1.4],
      ]) {
        const ice = new THREE.Mesh(new THREE.ConeGeometry(0.65, ih, 5), iceMat);
        ice.position.set(ix, topY + ih / 2, iz);
        ice.castShadow = true;
        group.add(ice);
      }
    }

    // Mount Hero Landmark
    const peakHolder = new THREE.Group();
    peakHolder.position.set(0, topY, 0);
    group.add(peakHolder);
    void this.loadHeroLandmark(biome, peakHolder);

    // Populate thematic nature & props
    this.populateOrganicIslandProps(group, biome, topY);

    // Coastal foam ring pulsing around the organic perimeter
    const foamGeo = new THREE.RingGeometry(islandBaseR * 1.05, islandBaseR * 1.35, 36);
    foamGeo.rotateX(-Math.PI / 2);
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const foamMesh = new THREE.Mesh(foamGeo, foamMat);
    foamMesh.position.set(0, 0.28, 0);
    group.add(foamMesh);
    this.coastalFoamRings.push({ mesh: foamMesh, baseScale: 1.0, phase: index * 0.9 });

    // Direction toward central navigation channel
    const channelTargetX = islandPos.x < 0 ? 1 : -1;
    const channelTargetZ = -islandPos.z * 0.4;
    const channelDist = Math.hypot(channelTargetX, channelTargetZ) || 1;
    const ncdX = channelTargetX / channelDist;
    const ncdZ = channelTargetZ / channelDist;
    const dockAngle = Math.atan2(ncdX, ncdZ);

    // Rustic wooden pier extending into the water
    const pierLength = 2.6;
    const pierStartX = ncdX * (islandBaseR * 0.88);
    const pierStartZ = ncdZ * (islandBaseR * 0.88);
    this.buildRusticDockAt(group, pierStartX, pierStartZ, dockAngle);

    // Multi-point physical colliders for smooth organic hull collision
    this.islandColliders.push(
      { x: islandPos.x, z: islandPos.z, r: 2.8 },
      { x: islandPos.x + ncdX * 2.2, z: islandPos.z + ncdZ * 2.2, r: 1.6 },
      { x: islandPos.x - ncdX * 2.2, z: islandPos.z - ncdZ * 2.2, r: 1.8 },
      { x: islandPos.x - ncdZ * 2.2, z: islandPos.z + ncdX * 2.2, r: 1.8 },
      { x: islandPos.x + ncdZ * 2.2, z: islandPos.z - ncdX * 2.2, r: 1.8 },
    );

    // Absolute docking coordinates of the little boat in front of the pier
    const dockWorldX = islandPos.x + pierStartX + Math.sin(dockAngle) * (pierLength + 1.2);
    const dockWorldZ = islandPos.z + pierStartZ + Math.cos(dockAngle) * (pierLength + 1.2);

    return {
      dockWorldX,
      dockWorldZ,
      dockHeading: dockAngle + Math.PI,
    };
  }

  // -------------------------------------------------------------
  // Thematic Organic Island Props Distribution
  // -------------------------------------------------------------
  private populateOrganicIslandProps(group: THREE.Group, biome: Biome, topY: number): void {
    if (biome === 'meadow') {
      this.addKenneyPine(group, -1.8, topY, -1.2, 1.2);
      this.addKenneyPine(group, 1.8, topY, 1.1, 1.0);
      this.addKenneyRoundTree(group, -1.4, topY, 1.4, 1.1);
    } else if (biome === 'desert') {
      this.addKenneyPalm(group, -1.5, topY, -1.2, 1.1);
      this.addKenneyPalm(group, 1.6, topY, 1.1, 0.95);
    } else if (biome === 'pirate') {
      this.addKenneyPalm(group, -1.6, topY, -1.0, 1.2);
      this.addKenneyPalm(group, 1.7, topY, 0.8, 1.05);
      this.addKenneyPalm(group, -0.6, topY, 1.8, 0.9);
    } else if (biome === 'snow') {
      this.addKenneyPine(group, -1.8, topY, 1.0, 1.15, true);
      this.addKenneyPine(group, 1.6, topY, -1.2, 0.95, true);
    } else if (biome === 'japan') {
      // 1. Serene Zen Garden Reflection Pond (Koi pond)
      const pondGeo = new THREE.CircleGeometry(0.85, 20);
      pondGeo.rotateX(-Math.PI / 2);
      const pondMat = new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        roughness: 0.15,
        metalness: 0.2,
        transparent: true,
        opacity: 0.88,
      });
      const pond = new THREE.Mesh(pondGeo, pondMat);
      pond.position.set(1.1, topY + 0.02, -0.6);
      group.add(pond);

      // Pond stone rim
      const pondRimGeo = new THREE.RingGeometry(0.82, 0.96, 20);
      pondRimGeo.rotateX(-Math.PI / 2);
      const pondRimMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.9,
        flatShading: true,
      });
      const pondRim = new THREE.Mesh(pondRimGeo, pondRimMat);
      pondRim.position.set(1.1, topY + 0.03, -0.6);
      group.add(pondRim);

      // 2. Traditional Curved Vermilion Wooden Bridge (Taiko-bashi) across the pond edge
      const bridgeGroup = new THREE.Group();
      bridgeGroup.position.set(1.1, topY + 0.08, -0.6);
      const bridgeArch = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.07, 6, 12, Math.PI * 0.7),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5, flatShading: true }),
      );
      bridgeArch.rotation.z = Math.PI * 0.15;
      bridgeArch.rotation.y = 0.4;
      bridgeArch.castShadow = true;
      bridgeGroup.add(bridgeArch);
      group.add(bridgeGroup);

      // 3. Cherry / Plum Blossom Trees (Sakura)
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3728, roughness: 0.9 });
      const sakuraMat1 = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        roughness: 0.6,
        flatShading: true,
      });
      const sakuraMat2 = new THREE.MeshStandardMaterial({
        color: 0xfb7185,
        roughness: 0.6,
        flatShading: true,
      });

      // Main sakura tree near the panda
      const trunk1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.2, 6), trunkMat);
      trunk1.position.set(-1.6, topY + 0.6, -1.0);
      trunk1.castShadow = true;
      group.add(trunk1);
      const foliage1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78, 0), sakuraMat1);
      foliage1.position.set(-1.6, topY + 1.45, -1.0);
      foliage1.castShadow = true;
      group.add(foliage1);

      // Second smaller sakura tree on the eastern cliff
      const trunk2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.9, 6), trunkMat);
      trunk2.position.set(1.7, topY + 0.45, 0.8);
      trunk2.castShadow = true;
      group.add(trunk2);
      const foliage2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), sakuraMat2);
      foliage2.position.set(1.7, topY + 1.05, 0.8);
      foliage2.castShadow = true;
      group.add(foliage2);

      // 4. Authentic Stone Tōrō Lanterns with Warm Paper Light
      const lanternMat = new THREE.MeshStandardMaterial({
        color: 0x9ca3af,
        roughness: 0.85,
        flatShading: true,
      });
      const glowWindowMat = new THREE.MeshBasicMaterial({ color: 0xffedd5 });

      for (const [lx, lz] of [
        [-0.8, 1.3],
        [0.8, 1.3],
        [1.8, -0.2],
      ]) {
        const lGroup = new THREE.Group();
        lGroup.position.set(lx, topY, lz);

        // Pedestal
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.3), lanternMat);
        base.position.y = 0.075;
        base.castShadow = true;
        lGroup.add(base);

        // Shaft
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.3, 6), lanternMat);
        shaft.position.y = 0.28;
        lGroup.add(shaft);

        // Light box with glowing window
        const lightBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), glowWindowMat);
        lightBox.position.y = 0.48;
        lGroup.add(lightBox);

        // Pagoda style stone roof
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.18, 4), lanternMat);
        roof.position.y = 0.65;
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        lGroup.add(roof);

        group.add(lGroup);
      }

      // 5. Zen Garden Stepping Stones (Tobi-ishi) connecting Torii to Pagoda
      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.9,
        flatShading: true,
      });
      for (const [sx, sz, sr] of [
        [0.0, 1.1, 0.22],
        [-0.1, 0.65, 0.2],
        [0.05, 0.2, 0.24],
        [-0.05, -0.2, 0.22],
      ]) {
        const stone = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 1.1, 0.06, 7), stoneMat);
        stone.position.set(sx, topY + 0.03, sz);
        stone.receiveShadow = true;
        group.add(stone);
      }
    } else if (biome === 'cemetery') {
      const graveMat = new THREE.MeshStandardMaterial({
        color: 0x9aa0ab,
        roughness: 0.9,
        flatShading: true,
      });
      for (const [dx, dz, h, tilt] of [
        [-1.6, -1.0, 0.6, 0.1],
        [1.5, 1.1, 0.5, -0.15],
        [1.3, -1.2, 0.45, 0.2],
      ]) {
        const grave = new THREE.Mesh(new THREE.BoxGeometry(0.36, h, 0.12), graveMat);
        grave.position.set(dx, topY + h / 2, dz);
        grave.rotation.z = tilt;
        grave.castShadow = true;
        group.add(grave);
      }
    } else if (biome === 'cyberpunk') {
      for (const [cx, cz] of [
        [-1.5, 1.2],
        [1.6, -1.1],
      ]) {
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 0.65, 0.65),
          new THREE.MeshStandardMaterial({
            color: 0x180033,
            emissive: 0xff007f,
            emissiveIntensity: 0.8,
            flatShading: true,
          }),
        );
        cube.position.set(cx, topY + 0.35, cz);
        cube.rotation.y = 0.5;
        cube.castShadow = true;
        group.add(cube);
      }

      // Futuristic Flying Speeder Ships
      const chassisMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.85,
        roughness: 0.25,
        flatShading: true,
      });
      const wingMat = new THREE.MeshStandardMaterial({
        color: 0x1e1b4b,
        emissive: 0x6366f1,
        emissiveIntensity: 0.6,
        flatShading: true,
      });
      const cockpitMat = new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x00e5ff,
        emissiveIntensity: 1.2,
        roughness: 0.1,
      });
      const thrusterMatMagenta = new THREE.MeshBasicMaterial({ color: 0xff007f });
      const thrusterMatCyan = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

      const shipConfigs = [
        { rX: 2.3, rZ: 1.9, altitude: 2.4, speed: 0.85, phase: 0.0 },
        { rX: 1.9, rZ: 2.5, altitude: 3.5, speed: -0.7, phase: 2.8 },
      ];

      for (const cfg of shipConfigs) {
        const ship = new THREE.Group();

        // Sleek aerodynamic nose / chassis
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 4), chassisMat);
        nose.rotation.x = Math.PI / 2;
        nose.castShadow = true;
        ship.add(nose);

        // Cockpit canopy
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.3), cockpitMat);
        canopy.position.set(0, 0.09, -0.05);
        ship.add(canopy);

        // Swept delta wings
        const wings = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.03, 0.32), wingMat);
        wings.position.set(0, 0, -0.2);
        wings.castShadow = true;
        ship.add(wings);

        // Dual rear neon thruster jets
        const t1 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.05, 0.14, 6),
          thrusterMatMagenta,
        );
        t1.rotation.x = Math.PI / 2;
        t1.position.set(-0.11, 0, -0.48);
        ship.add(t1);

        const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.14, 6), thrusterMatCyan);
        t2.rotation.x = Math.PI / 2;
        t2.position.set(0.11, 0, -0.48);
        ship.add(t2);

        group.add(ship);
        this.cyberpunkShips.push({
          group: ship,
          baseX: 0,
          baseZ: 0,
          topY,
          rX: cfg.rX,
          rZ: cfg.rZ,
          altitude: cfg.altitude,
          speed: cfg.speed,
          angle: cfg.phase,
        });
      }
    } else if (biome === 'zombie') {
      const drumMat = new THREE.MeshStandardMaterial({ color: 0x2f5d8a, flatShading: true });
      for (const [dx, dz] of [
        [-1.5, 1.0],
        [1.4, -1.2],
      ]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.65, 8), drumMat);
        drum.position.set(dx, topY + 0.32, dz);
        drum.castShadow = true;
        group.add(drum);
      }

      // Shambling Walking Zombies patrolling the island
      const skinMat = new THREE.MeshStandardMaterial({
        color: 0x4d7c0f,
        roughness: 0.9,
        flatShading: true,
      });
      const shirtMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a5f,
        roughness: 0.85,
        flatShading: true,
      });
      const pantsMat = new THREE.MeshStandardMaterial({
        color: 0x27272a,
        roughness: 0.9,
        flatShading: true,
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

      const zombieConfigs = [
        { rX: 1.8, rZ: 1.2, speed: 0.45, phase: 0.0 },
        { rX: 1.3, rZ: 1.7, speed: -0.4, phase: 2.1 },
        { rX: 2.1, rZ: 1.0, speed: 0.35, phase: 4.2 },
      ];

      for (const cfg of zombieConfigs) {
        const zRoot = new THREE.Group();
        zRoot.scale.setScalar(0.85);

        // Torso
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.22), shirtMat);
        torso.position.y = 0.58;
        torso.castShadow = true;
        zRoot.add(torso);

        // Head
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat);
        head.position.y = 0.94;
        head.castShadow = true;
        zRoot.add(head);

        // Sunken eyes
        for (const ex of [-0.07, 0.07]) {
          const eye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), eyeMat);
          eye.position.set(ex, 0.96, 0.15);
          zRoot.add(eye);
        }

        // Outstretched undead arms (classic zombie reach)
        const armsGroup = new THREE.Group();
        armsGroup.position.set(0, 0.68, 0);
        for (const ax of [-0.22, 0.22]) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.38), skinMat);
          arm.position.set(ax, 0, 0.18);
          arm.castShadow = true;
          armsGroup.add(arm);
        }
        zRoot.add(armsGroup);

        // Shambling legs
        const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.12), pantsMat);
        leftLeg.position.set(-0.1, 0.18, 0);
        leftLeg.castShadow = true;
        zRoot.add(leftLeg);

        const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.12), pantsMat);
        rightLeg.position.set(0.1, 0.18, 0);
        rightLeg.castShadow = true;
        zRoot.add(rightLeg);

        group.add(zRoot);
        this.zombies.push({
          group: zRoot,
          baseX: 0,
          baseZ: 0,
          topY,
          rX: cfg.rX,
          rZ: cfg.rZ,
          speed: cfg.speed,
          angle: cfg.phase,
          phase: cfg.phase,
          leftLeg,
          rightLeg,
          arms: armsGroup,
        });
      }
    } else if (biome === 'space') {
      const moonRockMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, flatShading: true });
      for (const [dx, dz, r] of [
        [-1.6, -1.0, 0.45],
        [1.5, 1.2, 0.35],
      ]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), moonRockMat);
        rock.position.set(dx, topY + r * 0.6, dz);
        rock.castShadow = true;
        group.add(rock);
      }
    }
  }

  // -------------------------------------------------------------
  // Active Volcano Eruption System (Shooting Ballistic Lava Bombs)
  // -------------------------------------------------------------
  private setupVolcanoEruption(
    islandPos: THREE.Vector3,
    topY: number,
    light: THREE.PointLight,
  ): void {
    const bombMat = new THREE.MeshStandardMaterial({
      color: 0x1f0e08,
      emissive: 0xff3b00,
      emissiveIntensity: 3.0,
      roughness: 0.5,
      flatShading: true,
    });
    const bombGeo = new THREE.DodecahedronGeometry(0.16, 0);
    const bombs: LavaBomb[] = [];
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(bombGeo, bombMat);
      mesh.visible = false;
      mesh.castShadow = true;
      this.scene.add(mesh);
      bombs.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
      });
    }

    this.volcanoEruptions.push({
      center: islandPos.clone(),
      topY,
      timer: 0.5,
      nextBurst: 2.0,
      light,
      bombs,
    });
  }

  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // Golden Selection Aura Halo Encircling Active Island
  // -------------------------------------------------------------
  private setupQuestBeacon(): void {
    if (this.questBeaconGroup) {
      this.disposeObjectTree(this.questBeaconGroup);
      this.scene.remove(this.questBeaconGroup);
      this.questBeaconGroup = undefined;
    }
    this.questBeaconRings = [];

    const group = new THREE.Group();
    group.name = 'quest-beacon';

    // 1. Clean crisp primary gold selection ring encircling the island perimeter
    const ringGeo = new THREE.RingGeometry(5.08, 5.28, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.31;
    group.add(ring);
    this.questBeaconRings.push(ring);

    // 2. Soft golden outer accent glow lying strictly flat on the water
    const glowGeo = new THREE.RingGeometry(4.96, 5.42, 64);
    glowGeo.rotateX(-Math.PI / 2);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.y = 0.305;
    group.add(glow);
    this.questBeaconRings.push(glow);

    // Subtle warm golden beacon light at water level
    const auraLight = new THREE.PointLight(0xf59e0b, 1.2, 12, 1.8);
    auraLight.position.set(0, 0.6, 0);
    group.add(auraLight);

    this.scene.add(group);
    this.questBeaconGroup = group;
    this.updateQuestBeaconPosition();
  }

  private updateQuestBeaconPosition(): void {
    if (!this.questBeaconGroup) return;
    const active = this.islands.find(isl => isl.id === this.currentDockedId) ?? this.islands[0];
    if (active) {
      this.questBeaconGroup.position.set(active.x, 0, active.z);
      this.questBeaconGroup.visible = true;
    } else {
      this.questBeaconGroup.visible = false;
    }
  }

  // -------------------------------------------------------------
  // Particle Systems for Biomes (Sakura, Snow, Lava)
  // -------------------------------------------------------------
  private createSakuraParticles(center: THREE.Vector3): void {
    if (this.sakuraPoints) return;
    const count = 35;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const origY = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = center.x + (Math.random() - 0.5) * 4.5;
      origY[i] = 1.5 + Math.random() * 4.5;
      positions[i * 3 + 1] = origY[i];
      positions[i * 3 + 2] = center.z + (Math.random() - 0.5) * 4.5;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0xf472b6,
      size: 0.3,
      transparent: true,
      opacity: 0.85,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.sakuraPoints = { points, origY };
  }

  private createSnowParticles(center: THREE.Vector3): void {
    if (this.snowPoints) return;
    const count = 40;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const origY = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = center.x + (Math.random() - 0.5) * 5.0;
      origY[i] = 2.0 + Math.random() * 5.0;
      positions[i * 3 + 1] = origY[i];
      positions[i * 3 + 2] = center.z + (Math.random() - 0.5) * 5.0;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0xe0f2fe,
      size: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.snowPoints = { points, origY };
  }

  private createLavaParticles(center: THREE.Vector3): void {
    if (this.lavaPoints) return;
    const count = 30;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const origY = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = center.x + (Math.random() - 0.5) * 1.5;
      origY[i] = 2.0 + Math.random() * 3.5;
      positions[i * 3 + 1] = origY[i];
      positions[i * 3 + 2] = center.z + (Math.random() - 0.5) * 1.5;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0xf97316,
      size: 0.28,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.lavaPoints = { points, origY };
  }

  private clearHolderPlaceholders(holder: THREE.Group): void {
    const toRemove = holder.children.filter(c => c.name === 'placeholder');
    for (const c of toRemove) {
      holder.remove(c);
      if ((c as THREE.Mesh).isMesh) {
        (c as THREE.Mesh).geometry?.dispose();
      }
    }
  }

  private applyShadows(root: THREE.Object3D): void {
    root.traverse(c => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
  }

  private spawnCemeteryGhosts(center: THREE.Vector3, topY: number): void {
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x99f6e4,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.76,
      roughness: 0.2,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x042f2e });

    const ghostConfigs = [
      { rX: 1.6, rZ: 1.3, baseY: topY + 1.4, speed: 0.65, phase: 0.0 },
      { rX: 1.2, rZ: 1.8, baseY: topY + 1.8, speed: -0.55, phase: 1.8 },
      { rX: 2.1, rZ: 1.1, baseY: topY + 2.1, speed: 0.5, phase: 3.4 },
      { rX: 1.4, rZ: 1.5, baseY: topY + 1.3, speed: -0.7, phase: 4.8 },
    ];

    for (let i = 0; i < ghostConfigs.length; i++) {
      const cfg = ghostConfigs[i];
      const ghostGroup = new THREE.Group();

      // Rounded ghost head
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), ghostMat);
      head.position.y = 0.32;
      ghostGroup.add(head);

      // Flowing wavy ghost skirt/tail
      const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.46, 8), ghostMat);
      skirt.rotation.x = Math.PI;
      skirt.position.y = 0.12;
      ghostGroup.add(skirt);

      // Hollow spooky eyes
      for (const ex of [-0.07, 0.07]) {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.04), eyeMat);
        eye.position.set(ex, 0.34, 0.22);
        ghostGroup.add(eye);
      }

      let ghostLight: THREE.PointLight | undefined;
      if (i === 0) {
        ghostLight = new THREE.PointLight(0x2dd4bf, 1.4, 7, 2);
        ghostGroup.add(ghostLight);
      }

      ghostGroup.position.set(
        center.x + Math.cos(cfg.phase) * cfg.rX,
        cfg.baseY,
        center.z + Math.sin(cfg.phase) * cfg.rZ,
      );
      this.scene.add(ghostGroup);

      this.cemeteryGhosts.push({
        group: ghostGroup,
        light: ghostLight,
        baseX: center.x,
        baseZ: center.z,
        baseY: cfg.baseY,
        radiusX: cfg.rX,
        radiusZ: cfg.rZ,
        speed: cfg.speed,
        angle: cfg.phase,
        phase: cfg.phase,
      });
    }

    // Ghostly floating spirit wisps (floating ectoplasm particles)
    const count = 28;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const origY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = center.x + (Math.random() - 0.5) * 3.4;
      origY[i] = topY + 0.3 + Math.random() * 2.4;
      positions[i * 3 + 1] = origY[i];
      positions[i * 3 + 2] = center.z + (Math.random() - 0.5) * 3.4;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x5eead4,
      size: 0.32,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.cemeteryPoints = { points, origY, topY };
  }

  private createCampfire(): THREE.Group {
    const group = new THREE.Group();
    // Fire stones ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.08, 6, 8),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    // Glowing flame mesh
    const flameGeo = new THREE.ConeGeometry(0.2, 0.45, 6);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = 0.28;
    group.add(flame);

    // Warm flickering point light
    const fireLight = new THREE.PointLight(0xf97316, 2.0, 10, 2);
    fireLight.position.set(0, 0.4, 0);
    group.add(fireLight);

    this.survivorCampfires.push({ light: fireLight, flame, phase: Math.random() * Math.PI });
    return group;
  }

  private async loadHeroLandmark(biome: Biome, holder: THREE.Group): Promise<void> {
    const gen = this.buildGen;
    const isAlive = (): boolean =>
      gen === this.buildGen && this.running && !!this.scene && !!holder.parent;
    const worldPos = holder.getWorldPosition(new THREE.Vector3());

    if (biome === 'japan') {
      this.createSakuraParticles(worldPos);
      try {
        const pagoda = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/japan/pagoda.glb',
        );
        if (!isAlive()) return;
        // pagoda.glb has raw vertices with origin offset (-20245, 5772) and vertex extent >4000
        for (const c of pagoda.children) {
          c.position.x += 20245;
          c.position.z += -5772;
        }
        pagoda.scale.setScalar(0.00034);
        pagoda.position.set(0, 0, -0.4);
        this.applyShadows(pagoda);
        this.clearHolderPlaceholders(holder);
        holder.add(pagoda);

        const torii = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/japan/torii_gate.glb',
        );
        if (!isAlive()) return;
        torii.scale.setScalar(0.42);
        torii.position.set(0, 0, 1.6);
        this.applyShadows(torii);
        holder.add(torii);

        // Cute authentic panda resting under the sakura
        const panda = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/japan/panda.glb',
        );
        if (!isAlive()) return;
        panda.scale.setScalar(0.0042);
        panda.position.set(-1.3, 0, -0.7);
        panda.rotation.y = 0.8;
        this.applyShadows(panda);
        holder.add(panda);
      } catch (e) {
        this.logger.warn('[Archipelago3D] Error loading Japan hero landmark:', e);
      }
    } else if (biome === 'meadow') {
      try {
        const castle = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/buildings/blue/building_castle_blue.gltf',
        );
        if (!isAlive()) return;
        castle.scale.setScalar(1.0);
        castle.position.set(0, 0, 0);
        this.applyShadows(castle);
        this.clearHolderPlaceholders(holder);
        holder.add(castle);
      } catch (e) {
        this.logger.warn('[Archipelago3D] Error loading Meadow hero landmark:', e);
      }
    } else if (biome === 'space') {
      try {
        const dome = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/space/geodesic_dome_1.glb',
        );
        if (!isAlive()) return;
        dome.scale.setScalar(0.95);
        dome.position.set(0, 0, 0);
        this.applyShadows(dome);
        this.clearHolderPlaceholders(holder);
        holder.add(dome);

        const rover = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/space/rover_1.glb',
        );
        if (!isAlive()) return;
        rover.scale.setScalar(0.5);
        rover.position.set(1.1, 0, 0.8);
        this.applyShadows(rover);
        holder.add(rover);

        const p1 = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/space/planet_2.glb',
        );
        if (!isAlive()) return;
        p1.scale.setScalar(0.3);
        holder.add(p1);
        this.spaceOrbiters.push({ group: p1, radius: 2.1, speed: 0.8, angle: 0, y: 3.2 });

        const p2 = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/space/planet_8.glb',
        );
        if (!isAlive()) return;
        p2.scale.setScalar(0.24);
        holder.add(p2);
        this.spaceOrbiters.push({ group: p2, radius: 2.8, speed: -0.6, angle: Math.PI, y: 3.8 });
      } catch (e) {
        this.logger.warn('[Archipelago3D] Error loading Space hero landmark:', e);
      }
    } else if (biome === 'cemetery') {
      this.spawnCemeteryGhosts(worldPos, 1.4);
      try {
        const crypt = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/cemetery/crypt.glb',
        );
        if (!isAlive()) return;
        crypt.scale.setScalar(1.05);
        crypt.position.set(0, 0, 0);
        this.applyShadows(crypt);
        this.clearHolderPlaceholders(holder);
        holder.add(crypt);
      } catch (e) {
        this.logger.warn('[Archipelago3D] Error loading Cemetery hero landmark:', e);
      }
    } else if (biome === 'cyberpunk') {
      try {
        const plat = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/cyberpunk/platform-a.glb',
        );
        if (!isAlive()) return;
        plat.scale.setScalar(0.95);
        plat.position.set(0, 0, 0);
        this.applyShadows(plat);
        this.clearHolderPlaceholders(holder);
        holder.add(plat);

        const turret = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/cyberpunk/turret-cannon.glb',
        );
        if (!isAlive()) return;
        turret.scale.setScalar(0.85);
        turret.position.set(0, 0.8, 0);
        this.applyShadows(turret);
        holder.add(turret);
      } catch (e) {
        this.logger.warn('[Archipelago3D] Error loading Cyberpunk hero landmark:', e);
      }
    } else if (biome === 'zombie') {
      const fire = this.createCampfire();
      fire.position.set(1.1, 0, 0.9);
      holder.add(fire);
      try {
        const skyscraper = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/zombie/city/building-skyscraper-a.glb',
        );
        if (!isAlive()) return;
        skyscraper.scale.setScalar(0.72);
        skyscraper.position.set(0, 0, 0);
        this.applyShadows(skyscraper);
        this.clearHolderPlaceholders(holder);
        holder.add(skyscraper);
      } catch (e) {
        this.logger.warn('[Archipelago3D] Error loading Zombie hero landmark:', e);
      }
    } else if (biome === 'snow') {
      this.createSnowParticles(worldPos);
      try {
        const pine = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/nature/pine_snow.glb',
        );
        if (!isAlive()) return;
        pine.scale.setScalar(1.2);
        pine.position.set(-0.5, 0, -0.4);
        this.applyShadows(pine);
        holder.add(pine);

        const snowman = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/nature/snowman.glb',
        );
        if (!isAlive()) return;
        snowman.scale.setScalar(0.7);
        snowman.position.set(0.6, 0, 0.5);
        this.applyShadows(snowman);
        holder.add(snowman);
      } catch (e) {
        this.logger.warn('[Archipelago3D] Error loading Snow hero landmark:', e);
      }
    } else if (biome === 'desert') {
      try {
        const cactus = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/nature/cactus_1.glb',
        );
        if (!isAlive()) return;
        cactus.scale.setScalar(0.2);
        cactus.position.set(0.65, 0, 0.65);
        this.applyShadows(cactus);
        holder.add(cactus);

        const cactus2 = SkeletonUtils.clone(cactus) as THREE.Group;
        cactus2.scale.setScalar(0.14);
        cactus2.position.set(-0.55, 0, 0.35);
        cactus2.rotation.y = 1.35;
        this.applyShadows(cactus2);
        holder.add(cactus2);
      } catch (e) {
        this.logger.warn('[Archipelago3D] Error loading Desert hero landmark:', e);
      }
    } else if (biome === 'pirate') {
      try {
        const chest = await this.assetCache.load(
          '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/pirate/chest_closed.glb',
        );
        if (!isAlive()) return;
        chest.scale.setScalar(0.48);
        chest.position.set(0.4, 0, 0.4);
        this.applyShadows(chest);
        holder.add(chest);
      } catch (e) {
        this.logger.warn('[Archipelago3D] Error loading Pirate hero landmark:', e);
      }
    } else if (biome === 'lava') {
      this.createLavaParticles(worldPos);
    }
  }

  // -------------------------------------------------------------
  // Decoration of each Hexagon according to its Role and Biome
  // -------------------------------------------------------------
  private populateHexTile(
    group: THREE.Group,
    biome: Biome,
    tile: HexTileDef,
    x: number,
    y: number,
    z: number,
    complete: boolean,
  ): void {
    if (tile.role === 'peak') {
      const peakHolder = new THREE.Group();
      peakHolder.position.set(x, y, z);
      group.add(peakHolder);

      if (biome === 'meadow') {
        const tower = new THREE.Mesh(
          new THREE.CylinderGeometry(0.7, 0.85, 2.2, 6),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8, flatShading: true }),
        );
        tower.position.set(0, 1.1, 0);
        tower.name = 'placeholder';
        tower.castShadow = true;
        peakHolder.add(tower);

        const battlement = new THREE.Mesh(
          new THREE.CylinderGeometry(0.9, 0.9, 0.4, 6),
          new THREE.MeshStandardMaterial({ color: 0x64748b, flatShading: true }),
        );
        battlement.position.set(0, 2.3, 0);
        battlement.name = 'placeholder';
        battlement.castShadow = true;
        peakHolder.add(battlement);

        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 1.2, 4),
          new THREE.MeshStandardMaterial({ color: 0x78350f }),
        );
        pole.position.set(0, 2.9, 0);
        pole.name = 'placeholder';
        peakHolder.add(pole);

        const flag = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.35, 0.04),
          new THREE.MeshStandardMaterial({
            color: complete ? 0x10b981 : 0x2563eb,
            flatShading: true,
          }),
        );
        flag.position.set(0.25, 3.2, 0);
        flag.name = 'placeholder';
        peakHolder.add(flag);
      } else if (biome === 'desert') {
        const pyrMat = new THREE.MeshStandardMaterial({
          color: 0xd97706,
          flatShading: true,
          roughness: 0.85,
        });
        for (let s = 0; s < 3; s++) {
          const step = new THREE.Mesh(
            new THREE.BoxGeometry(2.1 - s * 0.6, 0.45, 2.1 - s * 0.6),
            pyrMat,
          );
          step.position.set(0, 0.22 + s * 0.42, 0);
          step.name = 'placeholder';
          step.castShadow = true;
          peakHolder.add(step);
        }
      } else if (biome === 'zombie') {
        const greenMat = new THREE.MeshStandardMaterial({ color: 0x4d6b2f, flatShading: true });
        const redMat = new THREE.MeshStandardMaterial({ color: 0x9f2f25, flatShading: true });
        const low = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.8, 0.9), greenMat);
        low.position.set(0, 0.4, 0);
        low.name = 'placeholder';
        low.castShadow = true;
        peakHolder.add(low);
        const high = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 2.1), redMat);
        high.position.set(0, 1.2, 0);
        high.name = 'placeholder';
        high.castShadow = true;
        peakHolder.add(high);
      } else if (biome === 'snow') {
        const iceMat = new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          roughness: 0.2,
          metalness: 0.3,
          flatShading: true,
        });
        const peak = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 6), iceMat);
        peak.position.set(0, 1.2, 0);
        peak.name = 'placeholder';
        peak.castShadow = true;
        peakHolder.add(peak);
      } else if (biome === 'space') {
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(1.0, 1.1, 0.3, 8),
          new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.4, flatShading: true }),
        );
        ring.position.set(0, 0.15, 0);
        ring.name = 'placeholder';
        ring.castShadow = true;
        peakHolder.add(ring);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.9, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshStandardMaterial({
            color: 0x67e8f9,
            transparent: true,
            opacity: 0.75,
            roughness: 0.1,
            metalness: 0.3,
            flatShading: true,
          }),
        );
        dome.position.set(0, 0.3, 0);
        dome.name = 'placeholder';
        dome.castShadow = true;
        peakHolder.add(dome);
      } else if (biome === 'cyberpunk') {
        const pylon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.35, 0.6, 2.6, 6),
          new THREE.MeshStandardMaterial({
            color: 0x0b1f4d,
            emissive: 0x00e5ff,
            emissiveIntensity: 0.9,
            flatShading: true,
          }),
        );
        pylon.position.set(0, 1.3, 0);
        pylon.name = 'placeholder';
        pylon.castShadow = true;
        peakHolder.add(pylon);
      } else if (biome === 'japan') {
        const pagodaMat = new THREE.MeshStandardMaterial({
          color: 0xef4444,
          roughness: 0.5,
          flatShading: true,
        });
        const roofMat = new THREE.MeshStandardMaterial({
          color: 0x1f2937,
          roughness: 0.6,
          flatShading: true,
        });
        for (let tier = 0; tier < 3; tier++) {
          const body = new THREE.Mesh(
            new THREE.BoxGeometry(1.2 - tier * 0.3, 0.45, 1.2 - tier * 0.3),
            pagodaMat,
          );
          body.position.set(0, 0.22 + tier * 0.6, 0);
          body.name = 'placeholder';
          body.castShadow = true;
          peakHolder.add(body);

          const roof = new THREE.Mesh(new THREE.ConeGeometry(1.0 - tier * 0.25, 0.3, 4), roofMat);
          roof.position.set(0, 0.55 + tier * 0.6, 0);
          roof.rotation.y = Math.PI / 4;
          roof.name = 'placeholder';
          roof.castShadow = true;
          peakHolder.add(roof);
        }
      } else if (biome === 'cemetery') {
        const stoneMat = new THREE.MeshStandardMaterial({
          color: 0x8a8f9c,
          roughness: 0.9,
          flatShading: true,
        });
        const crypt = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 1.9), stoneMat);
        crypt.position.set(0, 0.65, 0);
        crypt.name = 'placeholder';
        crypt.castShadow = true;
        peakHolder.add(crypt);

        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(1.35, 0.7, 4),
          new THREE.MeshStandardMaterial({ color: 0x3d4450, flatShading: true }),
        );
        roof.position.set(0, 1.65, 0);
        roof.rotation.y = Math.PI / 4;
        roof.name = 'placeholder';
        roof.castShadow = true;
        peakHolder.add(roof);
      } else if (biome === 'pirate') {
        const mound = new THREE.Mesh(
          new THREE.ConeGeometry(1.1, 1.6, 7),
          new THREE.MeshStandardMaterial({ color: 0xe8d8a0, flatShading: true, roughness: 0.9 }),
        );
        mound.position.set(0, 0.8, 0);
        mound.name = 'placeholder';
        mound.castShadow = true;
        peakHolder.add(mound);
        this.addKenneyPalm(peakHolder, 0, 1.6, 0, 1.0);
      } else {
        // Lava volcano
        const magma = new THREE.Mesh(
          new THREE.CircleGeometry(0.5, 6),
          new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: 0xea580c,
            emissiveIntensity: 1.5,
            roughness: 0.25,
          }),
        );
        magma.rotateX(-Math.PI / 2);
        magma.position.set(0, 1.72, 0);
        peakHolder.add(magma);

        const vl = new THREE.PointLight(0xf97316, 1.6, 16);
        vl.position.set(0, 1.88, 0);
        peakHolder.add(vl);
        this.volcanoLights.push({ light: vl, baseIntensity: 1.6 });

        if (this.volcanoTemplate) {
          const vol = SkeletonUtils.clone(this.volcanoTemplate) as THREE.Group;
          vol.position.set(0, 0.614, 0);
          vol.scale.setScalar(2.0);
          this.applyShadows(vol);
          peakHolder.add(vol);
        } else {
          const placeholder = new THREE.Mesh(
            new THREE.ConeGeometry(1.6, 2.2, 7),
            new THREE.MeshStandardMaterial({ color: 0x1c1917, flatShading: true, roughness: 0.9 }),
          );
          placeholder.position.set(0, 1.1, 0);
          placeholder.name = 'placeholder';
          placeholder.castShadow = true;
          peakHolder.add(placeholder);
          this.volcanoHolders.push({ holder: peakHolder, placeholder });
        }
      }

      // Asynchronously load and mount the real Hero 3D GLTF asset
      void this.loadHeroLandmark(biome, peakHolder);
    } else if (tile.role === 'nature') {
      if (biome === 'meadow') {
        this.addKenneyPine(group, x - 0.4, y, z - 0.3, 1.2);
        this.addKenneyRoundTree(group, x + 0.4, y, z + 0.2, 1.0);
      } else if (biome === 'desert') {
        this.addKenneyPalm(group, x, y, z, 1.15);
      } else if (biome === 'pirate') {
        this.addKenneyPalm(group, x, y, z, 1.15);
      } else if (biome === 'snow') {
        this.addKenneyPine(group, x - 0.3, y, z - 0.2, 1.2, true);
        this.addKenneyPine(group, x + 0.4, y, z + 0.3, 0.9, true);
      } else if (biome === 'space') {
        // Moon rocks
        const moonRockMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, flatShading: true });
        for (const [dx, dz, r] of [
          [-0.3, -0.2, 0.45],
          [0.4, 0.3, 0.3],
        ]) {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), moonRockMat);
          rock.position.set(x + dx, y + r * 0.6, z + dz);
          rock.castShadow = true;
          group.add(rock);
        }
      } else if (biome === 'zombie') {
        // Oil drums and a traffic cone
        const drumMat = new THREE.MeshStandardMaterial({ color: 0x2f5d8a, flatShading: true });
        for (const [dx, dz] of [
          [-0.35, -0.2],
          [0.3, 0.25],
        ]) {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 8), drumMat);
          drum.position.set(x + dx, y + 0.35, z + dz);
          drum.castShadow = true;
          group.add(drum);
        }
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.16, 0.45, 8),
          new THREE.MeshStandardMaterial({ color: 0xea580c, flatShading: true }),
        );
        cone.position.set(x + 0.05, y + 0.22, z - 0.45);
        group.add(cone);
      } else if (biome === 'cyberpunk') {
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(0.7, 0.7, 0.7),
          new THREE.MeshStandardMaterial({
            color: 0x2b0a4a,
            emissive: 0xff2bd6,
            emissiveIntensity: 0.7,
            flatShading: true,
          }),
        );
        cube.position.set(x, y + 0.4, z);
        cube.rotation.y = 0.6;
        cube.castShadow = true;
        group.add(cube);
      } else if (biome === 'japan') {
        // Japanese cherry / plum blossom tree + stone lantern
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3728, roughness: 0.9 });
        const foliageMat = new THREE.MeshStandardMaterial({
          color: 0xf43f5e,
          roughness: 0.6,
          flatShading: true,
        });
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.0, 6), trunkMat);
        trunk.position.set(x - 0.25, y + 0.5, z - 0.2);
        trunk.castShadow = true;
        group.add(trunk);
        const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), foliageMat);
        foliage.position.set(x - 0.25, y + 1.25, z - 0.2);
        foliage.castShadow = true;
        group.add(foliage);

        // Stone lantern
        const lanternMat = new THREE.MeshStandardMaterial({
          color: 0x9ca3af,
          roughness: 0.8,
          flatShading: true,
        });
        const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), lanternMat);
        lantern.position.set(x + 0.35, y + 0.25, z + 0.25);
        lantern.castShadow = true;
        group.add(lantern);
      } else if (biome === 'cemetery') {
        // Three gravestones, the last one leaning
        const graveMat = new THREE.MeshStandardMaterial({
          color: 0x9aa0ab,
          roughness: 0.9,
          flatShading: true,
        });
        for (const [dx, dz, h, tilt] of [
          [-0.4, -0.15, 0.6, 0],
          [0.15, 0.3, 0.5, 0],
          [0.5, -0.3, 0.45, 0.25],
        ]) {
          const grave = new THREE.Mesh(new THREE.BoxGeometry(0.36, h, 0.12), graveMat);
          grave.position.set(x + dx, y + h / 2, z + dz);
          grave.rotation.z = tilt;
          grave.castShadow = true;
          group.add(grave);
        }
      } else {
        // Basalt rocks
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.55, 0),
          new THREE.MeshStandardMaterial({ color: 0x27272a, flatShading: true }),
        );
        rock.position.set(x, y + 0.4, z);
        rock.castShadow = true;
        group.add(rock);
      }
    } else if (tile.role === 'camp') {
      this.addCampTent(group, x, y, z);
    } else if (tile.role === 'road') {
      // Dirt path / cobblestones connecting the hexagon
      const pathMat = new THREE.MeshStandardMaterial({
        color:
          biome === 'snow'
            ? 0x94a3b8
            : biome === 'zombie'
              ? 0x959380
              : biome === 'space'
                ? 0x6b7280
                : biome === 'japan'
                  ? 0x69584b
                  : biome === 'cemetery'
                    ? 0x2e2a26
                    : biome === 'pirate'
                      ? 0x8a5a2b
                      : 0x78350f,
        roughness: 0.9,
        flatShading: true,
      });
      const path = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 1.6), pathMat);
      path.position.set(x, y + 0.04, z);
      path.rotation.y = 0.4;
      group.add(path);
    } else if (tile.role === 'core' && biome === 'meadow') {
      // Windmill on the secondary hexagon
      const millBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.75, 1.8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true }),
      );
      millBase.position.set(x, y + 0.9, z);
      millBase.castShadow = true;
      group.add(millBase);

      const millRoof = new THREE.Mesh(
        new THREE.ConeGeometry(0.7, 0.75, 6),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, flatShading: true }),
      );
      millRoof.position.set(x, y + 2.15, z);
      millRoof.castShadow = true;
      group.add(millRoof);

      const bladesGroup = new THREE.Group();
      bladesGroup.position.set(x, y + 1.6, z + 0.58);
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, flatShading: true });
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.3, 0.04), bladeMat);
        blade.position.y = 0.65;
        blade.rotation.z = (i * Math.PI) / 2;
        bladesGroup.add(blade);
      }
      group.add(bladesGroup);
      this.windmills.push({ blades: bladesGroup });
    }
  }

  // -------------------------------------------------------------
  // Rustic Wooden Pier attached to the edge of a Hexagon (No X)
  // -------------------------------------------------------------
  private buildRusticDockAt(
    group: THREE.Group,
    startX: number,
    startZ: number,
    dockAngle: number,
  ): void {
    const dockGroup = new THREE.Group();
    dockGroup.position.set(startX, 0.62, startZ);
    dockGroup.rotation.y = dockAngle;

    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.85,
      flatShading: true,
    });

    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      roughness: 0.9,
      flatShading: true,
    });

    // Ramp / connection plank toward the hexagon's terrain
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 1.2), woodMat);
    ramp.position.set(0, -0.04, -0.4);
    ramp.rotation.x = -0.12;
    ramp.receiveShadow = true;
    dockGroup.add(ramp);

    // Lower main support beams
    for (const bx of [-0.55, 0.55]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 2.9), darkWoodMat);
      beam.position.set(bx, -0.12, 1.45);
      dockGroup.add(beam);
    }

    // Main deck of wooden planks
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 2.8), woodMat);
    deck.position.set(0, 0, 1.4);
    deck.castShadow = true;
    deck.receiveShadow = true;
    dockGroup.add(deck);

    // Wooden piles sinking into the seabed under the water
    for (const sx of [-0.62, 0.62]) {
      for (const sz of [0.4, 1.5, 2.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.5, 6), darkWoodMat);
        post.position.set(sx, -0.55, sz);
        post.castShadow = true;
        dockGroup.add(post);

        // Pile head protruding above the pier
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 6), darkWoodMat);
        cap.position.set(sx, 0.18, sz);
        dockGroup.add(cap);
      }
    }

    // Nautical wooden mooring bollards with rope at the tip of the pier (without the X cross)
    for (const bx of [-0.48, 0.48]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.42, 6), darkWoodMat);
      bollard.position.set(bx, 0.28, 2.45);
      bollard.castShadow = true;
      dockGroup.add(bollard);

      // Hemp rope coiled on the bollard
      const rope = new THREE.Mesh(
        new THREE.TorusGeometry(0.12, 0.035, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.95 }),
      );
      rope.rotation.x = Math.PI / 2;
      rope.position.set(bx, 0.2, 2.45);
      dockGroup.add(rope);
    }

    // Post with a nautical lantern on the outer corner
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.4, 6), darkWoodMat);
    pole.position.set(-0.62, 0.7, 2.6);
    dockGroup.add(pole);

    const lantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.36, 0.26),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.95,
        flatShading: true,
      }),
    );
    lantern.position.set(-0.62, 1.35, 2.6);
    dockGroup.add(lantern);

    group.add(dockGroup);
  }

  // -------------------------------------------------------------
  // Kenney-style Prop Helpers (Trees, Palms, Tents)
  // -------------------------------------------------------------
  private addCampTent(group: THREE.Group, x: number, y: number, z: number): void {
    const tentGeom = new THREE.ConeGeometry(0.85, 1.1, 4);
    tentGeom.rotateY(Math.PI / 4);
    const tentMat = new THREE.MeshStandardMaterial({ color: 0xef4444, flatShading: true });
    const tent = new THREE.Mesh(tentGeom, tentMat);
    tent.position.set(x, y + 0.55, z);
    tent.castShadow = true;
    group.add(tent);
  }

  private addKenneyPine(
    group: THREE.Group,
    x: number,
    y: number,
    z: number,
    scale = 1.0,
    snow = false,
  ): void {
    const pGroup = new THREE.Group();
    pGroup.position.set(x, y, z);
    pGroup.scale.set(scale, scale, scale);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 0.65, 5),
      new THREE.MeshStandardMaterial({ color: 0x78350f, flatShading: true }),
    );
    trunk.position.y = 0.32;
    trunk.castShadow = true;
    pGroup.add(trunk);

    const leafMat = new THREE.MeshStandardMaterial({
      color: snow ? 0xe2e8f0 : 0x059669,
      flatShading: true,
    });
    for (let c = 0; c < 3; c++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.65 - c * 0.15, 0.65, 6), leafMat);
      cone.position.y = 0.6 + c * 0.42;
      cone.castShadow = true;
      pGroup.add(cone);
    }
    group.add(pGroup);
  }

  private addKenneyRoundTree(
    group: THREE.Group,
    x: number,
    y: number,
    z: number,
    scale = 1.0,
  ): void {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, y, z);
    tGroup.scale.set(scale, scale, scale);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 0.75, 5),
      new THREE.MeshStandardMaterial({ color: 0x78350f, flatShading: true }),
    );
    trunk.position.y = 0.38;
    tGroup.add(trunk);

    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.6, 0),
      new THREE.MeshStandardMaterial({ color: 0x10b981, flatShading: true }),
    );
    foliage.position.y = 0.95;
    foliage.castShadow = true;
    tGroup.add(foliage);

    group.add(tGroup);
  }

  private addKenneyPalm(group: THREE.Group, x: number, y: number, z: number, scale = 1.0): void {
    const pGroup = new THREE.Group();
    pGroup.position.set(x, y, z);
    pGroup.scale.set(scale, scale, scale);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xa16207, flatShading: true });
    for (let s = 0; s < 4; s++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11 - s * 0.015, 0.13 - s * 0.015, 0.42, 5),
        trunkMat,
      );
      seg.position.set(Math.sin(s * 0.3) * 0.07, 0.21 + s * 0.38, 0);
      seg.rotation.z = -0.07;
      pGroup.add(seg);
    }

    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x65a30d,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    for (let f = 0; f < 5; f++) {
      const angle = (f / 5) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.1, 3), frondMat);
      frond.position.set(Math.cos(angle) * 0.38, 1.7, Math.sin(angle) * 0.38);
      frond.rotation.z = Math.cos(angle) * 0.8;
      frond.rotation.x = Math.sin(angle) * 0.8;
      pGroup.add(frond);
    }
    group.add(pGroup);
  }

  // -------------------------------------------------------------
  // 3D Glowing Nautical Treasure Routes with Lantern Buoys & Kraken
  // -------------------------------------------------------------
  private setupTreasureRoutes(): void {
    if (this.islands.length < 2) return;

    const dashMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.3,
      metalness: 0.5,
    });

    for (let i = 0; i < this.islands.length - 1; i++) {
      const a = this.islands[i];
      const b = this.islands[i + 1];

      const start = new THREE.Vector3(a.dockX, 0.35, a.dockZ);
      const end = new THREE.Vector3(b.dockX, 0.35, b.dockZ);
      const mid = new THREE.Vector3((start.x + end.x) / 2, 0.55, (start.z + end.z) / 2);

      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const points = curve.getSpacedPoints(16);

      // 1. 3D Pill dashes along the route
      for (let p = 1; p < points.length - 1; p += 2) {
        const pt = points[p];
        const nextPt = points[p + 1] ?? points[p];
        const dashGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.75, 8);
        dashGeo.rotateX(Math.PI / 2);
        const dash = new THREE.Mesh(dashGeo, dashMat);
        dash.position.copy(pt);
        dash.lookAt(nextPt);
        dash.castShadow = false;
        dash.receiveShadow = false;
        this.routesGroup.add(dash);
      }

      // 2. Floating Lantern Buoy at the route midpoint
      const buoyGroup = new THREE.Group();
      buoyGroup.position.set(mid.x, 0.28, mid.z);

      // Buoy red and white striped sphere
      const buoyBase = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
      );
      buoyBase.position.y = 0.1;
      buoyBase.scale.set(1, 0.7, 1);
      buoyGroup.add(buoyBase);

      const buoyStripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.39, 0.39, 0.12, 12),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
      );
      buoyStripe.position.y = 0.1;
      buoyGroup.add(buoyStripe);

      // Amber glass lantern on top of the buoy
      const buoyLantern = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 0.3, 8),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
      );
      buoyLantern.position.y = 0.4;
      buoyGroup.add(buoyLantern);

      // Warm beacon point light on the buoy
      const buoyLight = new THREE.PointLight(0xf59e0b, 1.2, 9, 2);
      buoyLight.position.set(0, 0.45, 0);
      buoyGroup.add(buoyLight);

      this.routesGroup.add(buoyGroup);
      this.lanternBuoys.push({
        group: buoyGroup,
        light: buoyLight,
        baseX: mid.x,
        baseZ: mid.z,
        phase: i * 1.3,
      });
    }

    // 3. Kraken Tentacles emerging from the water surrounding Pirate Island
    const pirateIsland =
      this.islands.find(isl => isl.biome === 'pirate') ?? this.islands[this.islands.length - 1];
    if (pirateIsland) {
      void this.spawnKrakenTentacles(pirateIsland.x, pirateIsland.z);
    }
  }

  private async spawnKrakenTentacles(islandX: number, islandZ: number): Promise<void> {
    const gen = this.buildGen;
    const tentacleConfigs = [
      { dx: 5.6, dz: 1.8, scale: 0.25, phase: 0.0, rotY: 0.6 },
      { dx: -4.8, dz: 3.6, scale: 0.23, phase: 1.8, rotY: 2.4 },
      { dx: -2.2, dz: -5.4, scale: 0.24, phase: 3.5, rotY: 4.2 },
    ];
    try {
      const tentacleModel = await this.assetCache.load(
        '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/pirate/tentacle.glb',
      );
      if (gen !== this.buildGen || !this.running || !this.scene) return;
      for (const cfg of tentacleConfigs) {
        const tRoot = SkeletonUtils.clone(tentacleModel) as THREE.Group;
        tRoot.position.set(islandX + cfg.dx, 0.12, islandZ + cfg.dz);
        tRoot.scale.setScalar(cfg.scale);
        tRoot.rotation.y = cfg.rotY;
        tRoot.traverse(obj => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
          }
        });
        this.scene.add(tRoot);
        this.krakenTentacles.push({
          group: tRoot,
          baseY: 0.12,
          phase: cfg.phase,
        });
      }
    } catch {
      if (gen !== this.buildGen || !this.running || !this.scene) return;
      // Procedural curved tentacle fallback
      const tentacleMat = new THREE.MeshStandardMaterial({
        color: 0x7c3aed,
        roughness: 0.4,
        metalness: 0.1,
      });
      for (const cfg of tentacleConfigs) {
        const tGroup = new THREE.Group();
        tGroup.position.set(islandX + cfg.dx, 0.1, islandZ + cfg.dz);
        tGroup.rotation.y = cfg.rotY;
        for (let s = 0; s < 5; s++) {
          const seg = new THREE.Mesh(
            new THREE.CylinderGeometry((0.18 - s * 0.03) * 0.4, (0.22 - s * 0.03) * 0.4, 0.2, 8),
            tentacleMat,
          );
          seg.position.set(Math.sin(s * 0.4) * 0.08, 0.1 + s * 0.18, 0);
          seg.rotation.z = -0.15 * s;
          seg.castShadow = true;
          tGroup.add(seg);
        }
        this.scene.add(tGroup);
        this.krakenTentacles.push({
          group: tGroup,
          baseY: 0.1,
          phase: cfg.phase,
        });
      }
    }
  }

  // -------------------------------------------------------------
  // 3D Boat (ship-large.glb) and Navigation
  // -------------------------------------------------------------
  private setupBoat(): void {
    this.boatGroup = new THREE.Group();
    this.scene.add(this.boatGroup);

    // Procedural placeholder while the 3D GLB model finishes loading
    this.boatPlaceholder = this.createBoatPlaceholder();
    this.boatGroup.add(this.boatPlaceholder);

    // Load 3D model ship-large.glb (src/assets/roadmap/world-3d/Assets/Vehicles/ship-large.glb)
    void this.loadShipModel();
  }

  private createBoatPlaceholder(): THREE.Group {
    const holder = new THREE.Group();

    // Faceted noble wood hull
    const hullGeom = new THREE.BufferGeometry();
    const hullVertices = new Float32Array([
      0, -0.3, 1.9, 0.75, 0.45, 0.4, -0.75, 0.45, 0.4, 0, -0.3, 1.9, -0.75, 0.45, 0.4, 0, 0.5, 2.0,
      0, -0.3, 1.9, 0, 0.5, 2.0, 0.75, 0.45, 0.4, 0.65, 0.45, -1.5, -0.65, 0.45, -1.5, 0, -0.25,
      -1.4, 0, -0.25, -1.4, 0.65, 0.45, -1.5, 0.75, 0.45, 0.4, 0, -0.25, -1.4, -0.75, 0.45, 0.4,
      -0.65, 0.45, -1.5,
    ]);
    hullGeom.setAttribute('position', new THREE.BufferAttribute(hullVertices, 3));
    hullGeom.computeVertexNormals();

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x854d0e,
      roughness: 0.75,
      metalness: 0.1,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const hull = new THREE.Mesh(hullGeom, hullMat);
    hull.castShadow = true;
    holder.add(hull);

    // Noble wood inner deck
    const deckGeom = new THREE.BufferGeometry();
    const deckVertices = new Float32Array([
      0, 0.44, 2.0, -0.75, 0.44, 0.4, 0.75, 0.44, 0.4, -0.75, 0.44, 0.4, -0.65, 0.44, -1.5, 0.75,
      0.44, 0.4, 0.75, 0.44, 0.4, -0.65, 0.44, -1.5, 0.65, 0.44, -1.5,
    ]);
    deckGeom.setAttribute('position', new THREE.BufferAttribute(deckVertices, 3));
    deckGeom.computeVertexNormals();
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x6b3b14,
      roughness: 0.8,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const boatDeck = new THREE.Mesh(deckGeom, deckMat);
    boatDeck.receiveShadow = true;
    holder.add(boatDeck);

    // Mast
    const mastGeom = new THREE.CylinderGeometry(0.08, 0.11, 4.4, 6);
    const mastMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    const mast = new THREE.Mesh(mastGeom, mastMat);
    mast.position.set(0, 2.1, 0.15);
    mast.castShadow = true;
    holder.add(mast);

    // Main sail
    const sailMainGeom = new THREE.BufferGeometry();
    const sailVertices = new Float32Array([
      0, 4.2, 0.15, 0, 1.2, 0.15, 1.8, 1.4, 0.1, 0, 4.2, 0.15, 1.8, 1.4, 0.1, 0, 1.2, 0.15,
    ]);
    sailMainGeom.setAttribute('position', new THREE.BufferAttribute(sailVertices, 3));
    sailMainGeom.computeVertexNormals();

    const sailMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    const sailMain = new THREE.Mesh(sailMainGeom, sailMat);
    sailMain.castShadow = true;
    holder.add(sailMain);

    // Jib / Bow sail
    const jibGeom = new THREE.BufferGeometry();
    const jibVertices = new Float32Array([
      0, 3.6, 0.2, 0, 1.1, 1.5, 0, 1.2, 0.2, 0, 3.6, 0.2, 0, 1.2, 0.2, 0, 1.1, 1.5,
    ]);
    jibGeom.setAttribute('position', new THREE.BufferAttribute(jibVertices, 3));
    jibGeom.computeVertexNormals();
    const jib = new THREE.Mesh(jibGeom, sailMat);
    jib.castShadow = true;
    holder.add(jib);

    // Pennant
    const pennant = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.75, 3),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, flatShading: true }),
    );
    pennant.rotateZ(-Math.PI / 2);
    pennant.position.set(0.38, 4.3, 0.15);
    holder.add(pennant);

    return holder;
  }

  private async loadShipModel(): Promise<void> {
    try {
      // Load the pirate fleet's specific colormap texture (Kenney pirate kit)
      const textureLoader = new THREE.TextureLoader();
      const colormapTex = await new Promise<THREE.Texture | null>(resolve => {
        textureLoader.load(
          '/assets/roadmap/world-3d/Assets/Vehicles/Textures/colormap.png',
          tex => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.flipY = false;
            resolve(tex);
          },
          undefined,
          () => resolve(null),
        );
      });

      const gltf = await this.loadGltfSafe(
        '/assets/roadmap/world-3d/Assets/Vehicles/ship-large.glb',
        '/assets/roadmap/world-3d/Assets/Vehicles/ship-large.glb',
      );
      if (!this.running || !this.scene) return;

      const shipScene = gltf.scene;
      if (!shipScene) return;

      // Scale and position to align the waterline with the ocean
      shipScene.scale.setScalar(0.28);
      shipScene.position.set(0, -0.32, 0);

      shipScene.traverse((child: THREE.Object3D) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;

          if (mesh.material) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach(m => {
              if (m instanceof THREE.MeshStandardMaterial) {
                if (colormapTex) {
                  m.map = colormapTex;
                } else if (m.map) {
                  m.map.colorSpace = THREE.SRGBColorSpace;
                  m.map.flipY = false;
                }
                m.side = THREE.DoubleSide;
                m.roughness = 0.85;
                m.metalness = 0.05;
                m.needsUpdate = true;
              }
            });
          }
        }
      });

      // Remove and free the procedural placeholder
      if (this.boatPlaceholder) {
        this.boatGroup.remove(this.boatPlaceholder);
        this.boatPlaceholder.traverse(c => {
          if ((c as THREE.Mesh).isMesh) {
            (c as THREE.Mesh).geometry?.dispose();
            const mat = (c as THREE.Mesh).material;
            if (Array.isArray(mat)) {
              mat.forEach(m => m.dispose());
            } else {
              mat?.dispose();
            }
          }
        });
        this.boatPlaceholder = null;
      }

      this.boatGroup.add(shipScene);
    } catch (err) {
      this.logger.warn(
        '[Archipelago3D] Could not load ship-large.glb, keeping the procedural boat:',
        err,
      );
    }
  }

  // -------------------------------------------------------------
  // Render and Animation Loop
  // -------------------------------------------------------------
  private loop = (time: number): void => {
    if (!this.running) return;

    const t = time * 0.001;
    const rawDt =
      this.lastFrameTime === null ? 0.016 : Math.min(0.05, (time - this.lastFrameTime) / 1000);
    this.lastFrameTime = time;
    const dt = Math.max(0, rawDt);
    const animDt = this.reducedMotion ? 0 : dt;

    // 1. Crystalline Sea Wave Dynamics (Fluid physical movement and sun glints on crests)
    const pos = this.oceanGeom.attributes['position'] as THREE.BufferAttribute;
    const colAttr = this.oceanGeom.attributes['color'] as THREE.BufferAttribute;
    const colors = colAttr.array as Float32Array;

    if (this.oceanOrigPositions && this.oceanBaseColors && !this.reducedMotion) {
      for (let i = 0; i < pos.count; i++) {
        const ox = this.oceanOrigPositions[i * 3];
        const oz = this.oceanOrigPositions[i * 3 + 2];
        const { x, y, z, normHeight } = this.getGerstnerWave(ox, oz, t);
        pos.setXYZ(i, x, y, z);

        const idx = i * 3;
        const baseR = this.oceanBaseColors[idx];
        const baseG = this.oceanBaseColors[idx + 1];
        const baseB = this.oceanBaseColors[idx + 2];

        // Clean sun glint on the crests (never darkening the water troughs)
        if (normHeight > 0.8) {
          const glint = ((normHeight - 0.8) / 0.2) * 0.18;
          colors[idx] = Math.min(1.0, baseR + glint * 1.1);
          colors[idx + 1] = Math.min(1.0, baseG + glint * 0.9);
          colors[idx + 2] = Math.min(1.0, baseB + glint * 0.6);
        } else {
          colors[idx] = baseR;
          colors[idx + 1] = baseG;
          colors[idx + 2] = baseB;
        }
      }
      pos.needsUpdate = true;
      colAttr.needsUpdate = true;
      this.oceanGeom.computeVertexNormals();
    }

    if (!this.reducedMotion) {
      // 2. Fluffy Haze on the Edges (Floating, oscillating mist)
      for (const f of this.fogPuffs) {
        f.sprite.position.x = f.baseX + Math.sin(t * 0.3 + f.phase) * 0.8;
        f.sprite.position.y = f.baseY + Math.cos(t * 0.45 + f.phase) * 0.2;
        f.sprite.position.z = f.baseZ + Math.sin(t * 0.25 + f.phase) * 0.5;
        const s = f.baseScale * (1 + Math.sin(t * 0.5 + f.phase) * 0.05);
        f.sprite.scale.set(s * 1.35, s * 0.85, 1);
        f.sprite.material.rotation += f.rotSpeed * animDt;
      }

      // 3. Windmill blades
      for (const wm of this.windmills) {
        wm.blades.rotation.z += 0.42 * animDt;
      }

      // 4. Magma pulse on volcanoes
      for (const vl of this.volcanoLights) {
        vl.light.intensity = vl.baseIntensity + Math.sin(t * 1.5) * 0.5;
      }

      // 4.1 Candle light flicker on the Captain's Table
      for (const c of this.candles) {
        c.light.intensity =
          c.baseIntensity + Math.sin(t * 8 + c.phase) * 0.45 + Math.cos(t * 15) * 0.2;
        const fScale = 1.0 + Math.sin(t * 12 + c.phase) * 0.12;
        c.flame.scale.set(fScale, 1.0 + Math.cos(t * 14) * 0.15, fScale);
      }

      // 4.2 Brass Compass Rose oscillation
      if (this.compassGroup) {
        this.compassGroup.rotation.y = Math.sin(t * 0.5) * 0.08;
      }

      // 4.3 Lantern Buoys bobbing on waves
      for (const b of this.lanternBuoys) {
        const waveH = this.getWaveHeight(b.baseX, b.baseZ, t);
        b.group.position.y = 0.28 + waveH;
        b.group.rotation.z = Math.sin(t * 2.0 + b.phase) * 0.12;
        b.group.rotation.x = Math.cos(t * 1.8 + b.phase) * 0.12;
        b.light.intensity = 1.0 + Math.sin(t * 6.0 + b.phase) * 0.3;
      }

      // 4.4 Kraken Tentacles undulating in pirate waters
      for (const k of this.krakenTentacles) {
        k.group.rotation.z = Math.sin(t * 1.4 + k.phase) * 0.22;
        k.group.rotation.x = Math.cos(t * 1.1 + k.phase) * 0.15;
        k.group.position.y = k.baseY + Math.sin(t * 0.8 + k.phase) * 0.12;
      }

      // 4.5 Coastal Shoreline Foam breathing
      for (const foam of this.coastalFoamRings) {
        const s = foam.baseScale * (1.0 + Math.sin(t * 1.8 + foam.phase) * 0.08);
        foam.mesh.scale.set(s, 1, s);
        (foam.mesh.material as THREE.MeshBasicMaterial).opacity =
          0.4 + Math.sin(t * 1.8 + foam.phase) * 0.15;
      }

      // 4.6 Golden Island Selection Circle breathing pulse (kept strictly flat on water)
      if (this.questBeaconRings.length >= 2) {
        const pulse = 1.0 + Math.sin(t * 2.5) * 0.025;
        this.questBeaconRings[0].scale.set(pulse, 1.0, pulse);
        const glowPulse = 1.0 + Math.sin(t * 2.5 + 0.5) * 0.035;
        this.questBeaconRings[1].scale.set(glowPulse, 1.0, glowPulse);
        (this.questBeaconRings[0].material as THREE.MeshBasicMaterial).opacity =
          0.85 + Math.sin(t * 2.5) * 0.1;
        (this.questBeaconRings[1].material as THREE.MeshBasicMaterial).opacity =
          0.35 + Math.sin(t * 2.5) * 0.15;
      }

      // 4.7 3D Volumetric Clouds drifting along the perimeter
      for (const c of this.clouds3d) {
        c.group.position.x += c.speed * animDt;
        if (c.group.position.x > c.maxX) c.group.position.x = c.minX;
        if (c.group.position.x < c.minX) c.group.position.x = c.maxX;
      }

      // 4.8 Space Orbiting mini planets
      for (const orb of this.spaceOrbiters) {
        orb.angle += orb.speed * animDt;
        orb.group.position.x = Math.cos(orb.angle) * orb.radius;
        orb.group.position.z = Math.sin(orb.angle) * orb.radius;
        orb.group.position.y = orb.y + Math.sin(orb.angle * 2) * 0.2;
      }

      // 4.9 Cemetery floating ghosts and spectral spirit particles
      for (const g of this.cemeteryGhosts) {
        g.angle += g.speed * animDt;
        g.group.position.x = g.baseX + Math.cos(g.angle) * g.radiusX;
        g.group.position.z = g.baseZ + Math.sin(g.angle) * g.radiusZ;
        g.group.position.y = g.baseY + Math.sin(t * 2.8 + g.phase) * 0.28;
        g.group.rotation.y =
          Math.atan2(-Math.sin(g.angle) * g.radiusX, Math.cos(g.angle) * g.radiusZ) - Math.PI / 2;
        g.group.rotation.z = Math.sin(t * 3.2 + g.phase) * 0.18;
        g.group.rotation.x = Math.cos(t * 2.2 + g.phase) * 0.12;
      }
      if (this.cemeteryPoints) {
        const p = this.cemeteryPoints.points.geometry.attributes[
          'position'
        ] as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          let py = p.getY(i) + 0.9 * animDt;
          if (py > this.cemeteryPoints.topY + 3.2) py = this.cemeteryPoints.origY[i];
          p.setY(i, py);
          p.setX(i, p.getX(i) + Math.sin(t * 2.5 + i) * 0.006);
        }
        p.needsUpdate = true;
      }

      // 4.10 Shambling Zombies walking around Zombie Island
      for (const z of this.zombies) {
        z.angle += z.speed * animDt;
        z.group.position.x = Math.cos(z.angle) * z.rX;
        z.group.position.z = Math.sin(z.angle) * z.rZ;
        z.group.position.y = z.topY + 0.38 + Math.abs(Math.sin(t * 4.5 + z.phase)) * 0.08;
        z.group.rotation.y =
          Math.atan2(-Math.sin(z.angle) * z.rX, Math.cos(z.angle) * z.rZ) - Math.PI / 2;
        z.group.rotation.z = Math.sin(t * 4.5 + z.phase) * 0.14;
        z.group.rotation.x = 0.18 + Math.sin(t * 2.2 + z.phase) * 0.05;
        z.leftLeg.rotation.x = Math.sin(t * 4.5 + z.phase) * 0.35;
        z.rightLeg.rotation.x = -Math.sin(t * 4.5 + z.phase) * 0.35;
        z.arms.rotation.x = Math.sin(t * 2.2 + z.phase) * 0.1;
      }

      // 4.11 Cyberpunk Flying Speeder Ships soaring over Cyberpunk Island
      for (const s of this.cyberpunkShips) {
        s.angle += s.speed * animDt;
        s.group.position.x = Math.cos(s.angle) * s.rX;
        s.group.position.z = Math.sin(s.angle) * s.rZ;
        s.group.position.y = s.topY + s.altitude + Math.sin(s.angle * 2.5) * 0.32;
        s.group.rotation.y =
          Math.atan2(-Math.sin(s.angle) * s.rX, Math.cos(s.angle) * s.rZ) - Math.PI / 2;
        s.group.rotation.z = -Math.sin(s.angle) * 0.38;
        s.group.rotation.x = Math.cos(s.angle * 2.5) * 0.12;
      }

      // 4.12 Active Volcano Eruptions (shooting ballistic lava bombs into the sky)
      for (const erup of this.volcanoEruptions) {
        erup.timer += animDt;
        if (erup.timer >= erup.nextBurst) {
          erup.timer = 0;
          erup.nextBurst = 2.0 + Math.random() * 1.5;
          erup.light.intensity = 4.2;

          let launched = 0;
          for (const b of erup.bombs) {
            if (!b.active && launched < 5) {
              b.active = true;
              b.mesh.visible = true;
              b.mesh.position.set(
                erup.center.x + (Math.random() - 0.5) * 0.5,
                erup.topY + 0.1,
                erup.center.z + (Math.random() - 0.5) * 0.5,
              );
              b.vx = (Math.random() - 0.5) * 3.4;
              b.vy = 5.2 + Math.random() * 3.6;
              b.vz = (Math.random() - 0.5) * 3.4;
              b.rotX = (Math.random() - 0.5) * 12;
              b.rotY = (Math.random() - 0.5) * 12;
              launched++;
            }
          }
        } else {
          erup.light.intensity = Math.max(2.2, erup.light.intensity - animDt * 2.5);
        }

        for (const b of erup.bombs) {
          if (!b.active) continue;
          b.mesh.position.x += b.vx * animDt;
          b.mesh.position.y += b.vy * animDt;
          b.mesh.position.z += b.vz * animDt;
          b.vy -= 9.8 * animDt;
          b.mesh.rotation.x += b.rotX * animDt;
          b.mesh.rotation.y += b.rotY * animDt;

          if (b.mesh.position.y < 0.2) {
            b.active = false;
            b.mesh.visible = false;
          }
        }
      }

      // 4.13 Survivor campfire flicker
      for (const fire of this.survivorCampfires) {
        fire.light.intensity = 1.8 + Math.sin(t * 10 + fire.phase) * 0.6 + Math.cos(t * 17) * 0.3;
        const s = 1.0 + Math.sin(t * 14 + fire.phase) * 0.18;
        fire.flame.scale.set(s, 1.0 + Math.cos(t * 18) * 0.25, s);
      }

      // 4.12 Biome Particle Systems (Sakura, Snow, Lava)
      if (this.sakuraPoints) {
        const p = this.sakuraPoints.points.geometry.attributes['position'] as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          let py = p.getY(i) - 1.5 * animDt;
          if (py < 0.3) py = this.sakuraPoints.origY[i];
          p.setY(i, py);
        }
        p.needsUpdate = true;
      }
      if (this.snowPoints) {
        const p = this.snowPoints.points.geometry.attributes['position'] as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          let py = p.getY(i) - 2.1 * animDt;
          if (py < 0.3) py = this.snowPoints.origY[i];
          p.setY(i, py);
        }
        p.needsUpdate = true;
      }
      if (this.lavaPoints) {
        const p = this.lavaPoints.points.geometry.attributes['position'] as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          let py = p.getY(i) + 2.7 * animDt;
          if (py > 4.5) py = 1.6;
          p.setY(i, py);
        }
        p.needsUpdate = true;
      }
    }

    // 5. Smooth elevation and scale on hover over an island
    for (const group of this.islandGroups) {
      const isHovered = group.userData['sectionId'] === this.currentHoveredId;
      const targetScale = isHovered ? 1.06 : 1.0;
      const targetY = isHovered ? 0.45 : 0.0;
      group.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.14);
      group.position.y += (targetY - group.position.y) * 0.14;
    }

    // 6. Marine and aerial fauna (Seagulls, Dolphins and a Whale with a water spout)
    if (!this.reducedMotion) {
      this.updateWildlife(t, animDt);
    }

    // 7. Nautical destination marker
    if (this.targetMarker.visible) {
      this.targetMarker.rotation.y += 1.5 * animDt;
      this.targetMarker.position.y =
        0.35 + this.getWaveHeight(this.targetMarker.position.x, this.targetMarker.position.z, t);
    }

    // 8. Physical navigation of the little boat over the swell. It moves by the real time since
    // the last frame (capped, so a background tab does not teleport it): on a slow machine the
    // trip to an island takes the same seconds instead of stretching with the frame rate.
    this.updateBoatNavigation(t, dt);

    // 9. V-shaped water wake
    this.updateWake(t);

    this.renderer.render(this.scene, this.camera);
    this.animId = requestAnimationFrame(this.loop);
  };

  // -------------------------------------------------------------
  // Little Boat Movement with Physical Tilt from Waves
  // -------------------------------------------------------------
  private updateBoatNavigation(t: number, dt: number): void {
    if (this.mouseTarget) {
      this.isSailing = true;
      const dx = this.mouseTarget.x - this.boatPos.x;
      const dz = this.mouseTarget.z - this.boatPos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 1.2) {
        const targetHeading = Math.atan2(dx, dz);
        let diff = targetHeading - this.boatHeading;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.boatHeading += diff * this.frameEase(0.12, dt);

        const targetSpeed = Math.min(10.5, Math.max(2.0, dist * 0.85));
        this.boatSpeed += (targetSpeed - this.boatSpeed) * this.frameEase(0.08, dt);

        this.boatPos.x += Math.sin(this.boatHeading) * this.boatSpeed * dt;
        this.boatPos.z += Math.cos(this.boatHeading) * this.boatSpeed * dt;
      } else {
        this.boatSpeed *= 1 - this.frameEase(0.15, dt);
        if (this.boatSpeed < 0.1) {
          this.boatSpeed = 0;
          this.mouseTarget = null;
          this.targetMarker.visible = false;
          this.isSailing = false;
        }
      }
    } else if (this.autoPilotTarget && this.autoPilotPath.length > 0) {
      this.isSailing = true;
      const targetWp = this.autoPilotPath[this.autoPilotIndex];

      if (targetWp) {
        const dx = targetWp.x - this.boatPos.x;
        const dz = targetWp.z - this.boatPos.z;
        const distReal = Math.hypot(dx, dz);

        const targetHeading = Math.atan2(dx, dz);
        let diff = targetHeading - this.boatHeading;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.boatHeading += diff * this.frameEase(0.12, dt);

        const remainingToFinal = Math.hypot(
          this.autoPilotTarget.dockX - this.boatPos.x,
          this.autoPilotTarget.dockZ - this.boatPos.z,
        );
        const desiredSpeed = Math.min(10.0, Math.max(2.0, remainingToFinal * 0.85));
        this.boatSpeed += (desiredSpeed - this.boatSpeed) * this.frameEase(0.08, dt);

        this.boatPos.x += Math.sin(this.boatHeading) * this.boatSpeed * dt;
        this.boatPos.z += Math.cos(this.boatHeading) * this.boatSpeed * dt;

        // The curve is not collision-aware: an island on the way (or the map edge) can hold the
        // boat away from a waypoint forever, leaving "Atracando en el puerto..." stuck. When the
        // boat stops getting closer to the pier, skip the waypoint; past a time limit, just dock.
        this.autoPilotElapsed += dt;
        if (remainingToFinal < this.autoPilotBestDist - 0.5) {
          this.autoPilotBestDist = remainingToFinal;
          this.autoPilotStall = 0;
        } else {
          this.autoPilotStall += dt;
        }

        if (remainingToFinal < 2.5 || this.autoPilotElapsed > AUTOPILOT_MAX_SECONDS) {
          this.finishAutoPilot();
        } else if (distReal < 2.5 || this.autoPilotStall > AUTOPILOT_STALL_SECONDS) {
          this.autoPilotStall = 0;
          this.autoPilotIndex++;
          if (this.autoPilotIndex >= this.autoPilotPath.length) this.finishAutoPilot();
        }
      } else {
        this.finishAutoPilot();
      }
    } else if (this.keys.forward || this.keys.backward || this.keys.left || this.keys.right) {
      this.isSailing = true;
      if (this.keys.left) this.boatHeading += 2.0 * dt;
      if (this.keys.right) this.boatHeading -= 2.0 * dt;

      if (this.keys.forward) {
        this.boatSpeed = Math.min(10.5, this.boatSpeed + 14 * dt);
      } else if (this.keys.backward) {
        this.boatSpeed = Math.max(-4, this.boatSpeed - 10 * dt);
      } else {
        this.boatSpeed *= 1 - this.frameEase(0.06, dt);
      }

      this.boatPos.x += Math.sin(this.boatHeading) * this.boatSpeed * dt;
      this.boatPos.z += Math.cos(this.boatHeading) * this.boatSpeed * dt;
    } else {
      this.boatSpeed = 0;
      this.isSailing = false;
    }

    this.boatPos.x = Math.max(-48, Math.min(48, this.boatPos.x));
    this.boatPos.z = Math.max(-33, Math.min(33, this.boatPos.z));

    // Physical collision resolution against islands (prevents the boat from penetrating or crossing land)
    this.resolveBoatCollisions();

    // Only auto-dock when navigating manually (mouse or keyboard), never mid-autopilot
    if (!this.autoPilotTarget) {
      for (const isl of this.islands) {
        const distDock = Math.hypot(this.boatPos.x - isl.dockX, this.boatPos.z - isl.dockZ);
        if (distDock < 3.8 && this.currentDockedId !== isl.id) {
          this.currentDockedId = isl.id;
          this.callbacks?.onDock(isl.id);
          this.updateQuestBeaconPosition();
        }
      }
    }

    const waveH = this.getWaveHeight(this.boatPos.x, this.boatPos.z, t);
    const delta = 1.0;
    const waveHX = this.getWaveHeight(this.boatPos.x + delta, this.boatPos.z, t);
    const waveHZ = this.getWaveHeight(this.boatPos.x, this.boatPos.z + delta, t);
    const slopeX = (waveHX - waveH) / delta;
    const slopeZ = (waveHZ - waveH) / delta;

    const pitch = Math.max(
      -0.16,
      Math.min(0.16, -slopeZ * 0.35 + (this.boatSpeed > 0 ? -0.03 : 0)),
    );
    const roll = Math.max(-0.14, Math.min(0.14, -slopeX * 0.35));

    this.boatGroup.position.set(this.boatPos.x, 0.44 + waveH, this.boatPos.z);
    this.boatGroup.rotation.y = this.boatHeading;
    this.boatGroup.rotation.x = pitch;
    this.boatGroup.rotation.z = roll;

    const camTargetX = this.boatPos.x * 0.2;
    const camTargetZ = this.boatPos.z * 0.2;
    const baseCamY = 68;
    const baseCamZ = 62;
    this.camera.position.x += (camTargetX - this.camera.position.x) * 0.05;
    this.camera.position.y += (baseCamY - this.camera.position.y) * 0.08;
    this.camera.position.z += (baseCamZ + camTargetZ - this.camera.position.z) * 0.05;
    this.camera.lookAt(camTargetX, 0, camTargetZ);
  }

  // -------------------------------------------------------------
  // V-shaped Water Wake
  // -------------------------------------------------------------
  private updateWake(t: number): void {
    if (Math.abs(this.boatSpeed) > 1.2 && t - this.lastWakeTime > 0.08) {
      this.lastWakeTime = t;

      for (const side of [-1, 1]) {
        const streakGeom = new THREE.PlaneGeometry(0.25, 1.1);
        streakGeom.rotateX(-Math.PI / 2);
        const streakMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        });
        const streak = new THREE.Mesh(streakGeom, streakMat);
        const heading = this.boatHeading;
        const angle = heading + (side * Math.PI) / 6;
        streak.rotation.y = angle;

        const waveH = this.getWaveHeight(this.boatPos.x, this.boatPos.z, t);
        streak.position.set(
          this.boatPos.x - Math.sin(heading) * 1.5 + side * Math.cos(heading) * 0.55,
          0.29 + waveH,
          this.boatPos.z - Math.cos(heading) * 1.5 - side * Math.sin(heading) * 0.55,
        );

        this.wakeGroup.add(streak);
        this.wakeParticles.push({ mesh: streak, life: 0, maxLife: 0.85 });
      }
    }

    for (let i = this.wakeParticles.length - 1; i >= 0; i--) {
      const wp = this.wakeParticles[i];
      wp.life += 0.016;
      const progress = wp.life / wp.maxLife;

      if (progress >= 1.0) {
        this.wakeGroup.remove(wp.mesh);
        wp.mesh.geometry.dispose();
        (wp.mesh.material as THREE.Material).dispose();
        this.wakeParticles.splice(i, 1);
      } else {
        const scale = 1.0 + progress * 1.5;
        wp.mesh.scale.set(scale, 1, scale);
        (wp.mesh.material as THREE.MeshBasicMaterial).opacity = (1.0 - progress) * 0.55;
      }
    }
  }

  // -------------------------------------------------------------
  // Physical Collision Resolution of the Little Boat with the Islands
  // -------------------------------------------------------------
  private resolveBoatCollisions(): void {
    const boatRadius = 1.25;
    for (const col of this.islandColliders) {
      const dx = this.boatPos.x - col.x;
      const dz = this.boatPos.z - col.z;
      const minDist = col.r + boatRadius;
      const distSq = dx * dx + dz * dz;

      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const overlap = minDist - dist;
        const nx = dx / dist;
        const nz = dz / dist;

        // Gently push the boat out of the land
        this.boatPos.x += nx * overlap;
        this.boatPos.z += nz * overlap;

        // Tangential sliding: if it advanced head-on into the rock, dampen speed
        const hx = Math.sin(this.boatHeading);
        const hz = Math.cos(this.boatHeading);
        const forwardDotObstacle = hx * -nx + hz * -nz;
        if (forwardDotObstacle > 0) {
          this.boatSpeed *= Math.max(0, 1 - forwardDotObstacle * 0.75);
        }
      }
    }
  }

  // -------------------------------------------------------------
  // Creation of Low-Poly Fauna Models (Seagulls, Dolphins and Whale)
  // -------------------------------------------------------------
  private createSeagullMesh(): { group: THREE.Group; wingL: THREE.Group; wingR: THREE.Group } {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.7,
      flatShading: true,
    });
    const beakMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.6,
      flatShading: true,
    });
    const wingTipMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
      flatShading: true,
    });

    // Fuselage
    const bodyGeom = new THREE.ConeGeometry(0.18, 0.95, 4);
    bodyGeom.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(bodyGeom, bodyMat);
    body.castShadow = true;
    group.add(body);

    // Yellow beak
    const beakGeom = new THREE.ConeGeometry(0.07, 0.32, 4);
    beakGeom.rotateX(-Math.PI / 2);
    const beak = new THREE.Mesh(beakGeom, beakMat);
    beak.position.set(0, 0.02, 0.58);
    group.add(beak);

    // Tail
    const tailGeom = new THREE.BoxGeometry(0.25, 0.02, 0.35);
    const tail = new THREE.Mesh(tailGeom, wingTipMat);
    tail.position.set(0, 0.03, -0.48);
    group.add(tail);

    // Left wing with pivot at the root
    const wingL = new THREE.Group();
    wingL.position.set(-0.12, 0.06, 0.05);

    const wingBladeGeomL = new THREE.BoxGeometry(0.85, 0.025, 0.3);
    const wingBladeL = new THREE.Mesh(wingBladeGeomL, bodyMat);
    wingBladeL.position.set(-0.42, 0, 0);
    wingBladeL.castShadow = true;
    wingL.add(wingBladeL);

    const tipGeomL = new THREE.BoxGeometry(0.24, 0.026, 0.22);
    const tipL = new THREE.Mesh(tipGeomL, wingTipMat);
    tipL.position.set(-0.84, 0, -0.04);
    wingL.add(tipL);

    group.add(wingL);

    // Right wing with pivot at the root
    const wingR = new THREE.Group();
    wingR.position.set(0.12, 0.06, 0.05);

    const wingBladeGeomR = new THREE.BoxGeometry(0.85, 0.025, 0.3);
    const wingBladeR = new THREE.Mesh(wingBladeGeomR, bodyMat);
    wingBladeR.position.set(0.42, 0, 0);
    wingBladeR.castShadow = true;
    wingR.add(wingBladeR);

    const tipGeomR = new THREE.BoxGeometry(0.24, 0.026, 0.22);
    const tipR = new THREE.Mesh(tipGeomR, wingTipMat);
    tipR.position.set(0.84, 0, -0.04);
    wingR.add(tipR);

    group.add(wingR);

    return { group, wingL, wingR };
  }

  /** Frees the geometries and materials of every mesh under `root`. */
  private disposeMeshes(root: THREE.Object3D): void {
    root.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mesh = obj as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach(m => m.dispose());
      } else {
        mesh.material?.dispose();
      }
    });
  }

  private async loadGltfSafe(primaryUrl: string, fallbackUrl?: string): Promise<GLTF> {
    try {
      return await this.gltfLoader.loadAsync(primaryUrl);
    } catch (err) {
      if (fallbackUrl) {
        return await this.gltfLoader.loadAsync(fallbackUrl);
      }
      throw err;
    }
  }

  private async loadWildlifeModels(): Promise<void> {
    // 1. Load Dolphins (Dolphin.glb)
    try {
      const dolphinGltf = await this.loadGltfSafe(
        '/assets/roadmap/world-3d/Dolphin.glb',
        '/assets/roadmap/world-3d/dolphin.glb',
      );
      const dolphinClip =
        THREE.AnimationClip.findByName(dolphinGltf.animations, 'Armature|Swim') ??
        dolphinGltf.animations[0];

      // Lead Dolphin
      const d1Root = SkeletonUtils.clone(dolphinGltf.scene) as THREE.Group;
      d1Root.scale.setScalar(0.26);
      d1Root.traverse(obj => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          (obj as THREE.Mesh).frustumCulled = false;
        }
      });
      const d1Mixer = new THREE.AnimationMixer(d1Root);
      if (dolphinClip) {
        const action = d1Mixer.clipAction(dolphinClip);
        action.play();
      }
      this.wildlifeMixers.push(d1Mixer);
      this.wildlifeGroup.add(d1Root);

      // Companion Dolphin
      const d2Root = SkeletonUtils.clone(dolphinGltf.scene) as THREE.Group;
      d2Root.scale.setScalar(0.24);
      d2Root.traverse(obj => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          (obj as THREE.Mesh).frustumCulled = false;
        }
      });
      const d2Mixer = new THREE.AnimationMixer(d2Root);
      if (dolphinClip) {
        const action = d2Mixer.clipAction(dolphinClip);
        action.time = 0.5; // Natural rhythmic offset between the pair of dolphins
        action.play();
      }
      this.wildlifeMixers.push(d2Mixer);
      this.wildlifeGroup.add(d2Root);

      this.dolphins = [
        {
          group: d1Root,
          curve: Archipelago3dService.dolphinCurve1,
          progress: 0.05,
          speed: 6.8 / 197.0,
          timer: 2.0,
          cycleDuration: 11.5,
          jumpDuration: 2.2,
          submergedDuration: 9.3,
          isLead: true,
          mixer: d1Mixer,
        },
        {
          group: d2Root,
          curve: Archipelago3dService.dolphinCurve2,
          progress: 0.55,
          speed: 6.4 / 197.0,
          timer: 8.5,
          cycleDuration: 13.8,
          jumpDuration: 2.2,
          submergedDuration: 11.6,
          isLead: false,
          mixer: d2Mixer,
        },
      ];
    } catch (err) {
      this.logger.warn('[Archipelago3D] Could not load Dolphin.glb:', err);
    }

    // 2. Load Whale (Whale.glb)
    try {
      const whaleGltf = await this.loadGltfSafe(
        '/assets/roadmap/world-3d/Whale.glb',
        '/assets/roadmap/world-3d/whale.glb',
      );
      const whaleClip =
        THREE.AnimationClip.findByName(whaleGltf.animations, 'Armature|Swim') ??
        whaleGltf.animations[0];

      const whaleRoot = SkeletonUtils.clone(whaleGltf.scene) as THREE.Group;
      whaleRoot.scale.setScalar(0.68);
      whaleRoot.traverse(obj => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          (obj as THREE.Mesh).frustumCulled = false;
        }
      });

      const whaleMixer = new THREE.AnimationMixer(whaleRoot);
      if (whaleClip) {
        const action = whaleMixer.clipAction(whaleClip);
        action.play();
      }
      this.wildlifeMixers.push(whaleMixer);

      // Blowhole steam spout integrated into the whale's back
      const spoutGroup = new THREE.Group();
      spoutGroup.position.set(0, 0.92, 0.85);
      spoutGroup.visible = false;

      const spoutParticles: THREE.Mesh[] = [];
      const spoutPartGeom = new THREE.TetrahedronGeometry(0.18);
      const spoutPartMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
      });

      for (let i = 0; i < 20; i++) {
        const pMesh = new THREE.Mesh(spoutPartGeom, spoutPartMat.clone());
        spoutGroup.add(pMesh);
        spoutParticles.push(pMesh);
      }
      whaleRoot.add(spoutGroup);

      this.wildlifeGroup.add(whaleRoot);

      this.whale = {
        group: whaleRoot,
        spoutGroup,
        spoutParticles,
        baseX: 0,
        baseZ: -2,
        heading: 0,
        cycleTimer: 0,
        mixer: whaleMixer,
      };
    } catch (err) {
      this.logger.warn('[Archipelago3D] Could not load Whale.glb:', err);
    }
  }

  private async loadVolcanoModel(): Promise<void> {
    try {
      const gltf = await this.loadGltfSafe(
        '/assets/roadmap/world/Hexagon/Assets/gltf/decoration/nature/volcano.glb',
      );
      this.volcanoTemplate = gltf.scene;
      if (!this.volcanoTemplate) return;

      // Update all volcanoes on the islands that were waiting with a placeholder
      for (const item of this.volcanoHolders) {
        item.holder.remove(item.placeholder);
        if ((item.placeholder as THREE.Mesh).geometry) {
          (item.placeholder as THREE.Mesh).geometry.dispose();
        }
        const vol = SkeletonUtils.clone(this.volcanoTemplate) as THREE.Group;
        vol.position.set(0, 0.614, 0);
        vol.scale.setScalar(2.0);
        vol.traverse(c => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        item.holder.add(vol);
      }
      this.volcanoHolders = [];
    } catch (err) {
      this.logger.warn('[Archipelago3D] Could not load volcano.glb:', err);
    }
  }

  private spawnSplashRing(x: number, z: number, maxScale = 2.0): void {
    const ringGeom = new THREE.RingGeometry(0.25, 0.45, 16);
    ringGeom.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(ringGeom, ringMat);
    mesh.position.set(x, 0.28, z);
    this.wildlifeGroup.add(mesh);
    this.splashRings.push({ mesh, life: 0, maxLife: 0.95, maxScale });
  }

  private setupWildlife(): void {
    this.wildlifeGroup = new THREE.Group();
    this.wildlifeGroup.name = 'wildlife';
    this.scene.add(this.wildlifeGroup);

    // 1. Seagulls (4 birds in slow, serene and majestic orbital flight)
    const seagullConfigs = [
      { cx: -10, cz: -8, r: 14, alt: 11.2, speed: 0.18, angle: 0.0, phase: 0.0 },
      { cx: -6, cz: -14, r: 17, alt: 12.5, speed: 0.16, angle: 2.2, phase: 1.3 },
      { cx: 8, cz: 10, r: 15, alt: 11.8, speed: 0.19, angle: 1.1, phase: 2.5 },
      { cx: 12, cz: 6, r: 18, alt: 13.2, speed: 0.15, angle: 4.0, phase: 3.8 },
    ];

    this.seagulls = seagullConfigs.map(cfg => {
      const g = this.createSeagullMesh();
      this.wildlifeGroup.add(g.group);
      return {
        group: g.group,
        wingL: g.wingL,
        wingR: g.wingR,
        orbitCenter: new THREE.Vector2(cfg.cx, cfg.cz),
        orbitRadius: cfg.r,
        speed: cfg.speed,
        altitude: cfg.alt,
        angle: cfg.angle,
        phase: cfg.phase,
      };
    });

    // 2. Dolphins and Whale with 3D models and skeletal animations (Dolphin.glb and Whale.glb)
    void this.loadWildlifeModels();
  }

  private updateWildlife(t: number, dt: number): void {
    // 0. Update skeletal animation mixers (Dolphin and whale Swim)
    for (const mixer of this.wildlifeMixers) {
      mixer.update(dt);
    }

    // A. Seagulls: Slow and serene flight with 75% smooth gliding
    for (const g of this.seagulls) {
      g.angle += g.speed * dt;
      const x = g.orbitCenter.x + Math.cos(g.angle) * g.orbitRadius;
      const z = g.orbitCenter.y + Math.sin(g.angle) * g.orbitRadius;
      const y = g.altitude + Math.sin(t * 0.6 + g.phase) * 0.35;

      g.group.position.set(x, y, z);
      const tangentX = -Math.sin(g.angle);
      const tangentZ = Math.cos(g.angle);
      g.group.rotation.y = Math.atan2(tangentX, tangentZ);
      g.group.rotation.z = -0.12;

      // Glide most of the time, soft and slow flapping
      const glideSignal = Math.sin(t * 0.6 + g.phase);
      if (glideSignal > 0.05) {
        g.wingL.rotation.z = 0.08;
        g.wingR.rotation.z = -0.08;
      } else {
        const flap = Math.sin(t * 2.8 + g.phase) * 0.32;
        g.wingL.rotation.z = flap;
        g.wingR.rotation.z = -flap;
      }
    }

    // B. Dolphins: Wide navigation across the 4 corners and desynchronized fluid arc jumps
    for (const d of this.dolphins) {
      d.progress = (d.progress + d.speed * dt) % 1.0;
      const pt = d.curve.getPointAt(d.progress);
      const tangent = d.curve.getTangentAt(d.progress);
      const heading = Math.atan2(tangent.x, tangent.z);

      const waveH = this.getWaveHeight(pt.x, pt.z, t);

      d.timer = (d.timer + dt) % d.cycleDuration;

      if (d.timer >= d.submergedDuration) {
        // In the air: majestic arched parabolic jump with a long range
        const p = (d.timer - d.submergedDuration) / d.jumpDuration;
        const jumpH = Math.sin(p * Math.PI) * 2.85;
        const y = 0.2 + waveH + jumpH;

        d.group.position.set(pt.x, y, pt.z);
        d.group.rotation.y = heading;

        // Arched pitch that faithfully follows the parabolic trajectory:
        // - Takeoff: rises with the head tilted toward the sky (~ -41°)
        // - Zenith (p = 0.5): body perfectly horizontal
        // - Re-entry (p = 1.0): enters cleanly head-first in a dive (~ +41°)
        const pitch = -Math.cos(p * Math.PI) * 0.72;
        d.group.rotation.x = pitch;

        if (p > 0.03 && p < 0.07) {
          this.spawnSplashRing(pt.x, pt.z, 2.2);
        } else if (p > 0.93 && p < 0.97) {
          this.spawnSplashRing(pt.x, pt.z, 2.2);
        }
      } else {
        // Fluid submerged navigation under the water
        d.group.position.set(pt.x, -0.65 + waveH * 0.4, pt.z);
        d.group.rotation.y = heading;
        d.group.rotation.x = 0;
      }
    }

    // C. Whale: Majestic dive, double spout and giant tail fin toward the sky
    if (this.whale) {
      this.whale.cycleTimer = (this.whale.cycleTimer + dt) % 24;
      const c = this.whale.cycleTimer;

      const wx = this.whale.baseX + Math.sin(t * 0.12) * 3.5;
      const wz = this.whale.baseZ + Math.cos(t * 0.12) * 6.5;
      this.whale.group.position.x = wx;
      this.whale.group.position.z = wz;

      const velX = Math.cos(t * 0.12) * 3.5;
      const velZ = -Math.sin(t * 0.12) * 6.5;
      this.whale.group.rotation.y = Math.atan2(velX, velZ);

      const waveH = this.getWaveHeight(wx, wz, t);

      if (c < 9.0) {
        // Submerged in the abyss
        this.whale.group.position.y = -2.8;
        this.whale.group.rotation.x = 0;
        this.whale.spoutGroup.visible = false;
      } else if (c < 12.0) {
        // Gentle emergence cutting through the waves
        const progress = (c - 9.0) / 3.0;
        this.whale.group.position.y = -2.8 + progress * (0.36 + waveH - -2.8);
        this.whale.group.rotation.x = -(1 - progress) * 0.16;
        this.whale.spoutGroup.visible = false;
      } else if (c < 15.5) {
        // Blowhole steam jet
        const spoutProg = (c - 12.0) / 3.5;
        this.whale.group.position.y = 0.36 + waveH;
        this.whale.group.rotation.x = 0.0;

        this.whale.spoutGroup.visible = true;
        for (let i = 0; i < this.whale.spoutParticles.length; i++) {
          const p = this.whale.spoutParticles[i];
          const partOffset = i / this.whale.spoutParticles.length;
          const pLife = (spoutProg * 4.0 + partOffset) % 1.0;
          const py = pLife * 4.6;
          // Double V-shaped spout
          const side = i % 2 === 0 ? -1 : 1;
          const spreadX = side * (0.12 + pLife * 0.6) + Math.sin(i * 1.4) * 0.12;
          const spreadZ = pLife * 0.3 * Math.cos(i);
          p.position.set(spreadX, py, spreadZ);
          const s = (1.0 - pLife * 0.35) * (0.9 + 0.4 * Math.sin(i));
          p.scale.set(s, s * 1.4, s);
          (p.material as THREE.MeshBasicMaterial).opacity = Math.max(
            0,
            0.88 * (1.0 - pLife * pLife),
          );
        }

        if (spoutProg < 0.05) {
          this.spawnSplashRing(wx, wz, 3.8);
        }
      } else if (c < 19.5) {
        // Dive: head down and tail rises when submerging
        this.whale.spoutGroup.visible = false;
        const diveProg = (c - 15.5) / 4.0;
        this.whale.group.position.y = 0.36 + waveH - diveProg * 3.2;
        // Head points downward
        this.whale.group.rotation.x = 0.32 * Math.sin(diveProg * Math.PI);

        if (diveProg > 0.48 && diveProg < 0.54) {
          this.spawnSplashRing(wx, wz - 1.8, 3.2);
        }
      } else {
        this.whale.group.position.y = -2.8;
        this.whale.group.rotation.x = 0;
        this.whale.spoutGroup.visible = false;
      }
    }

    // D. Foam rings
    for (let i = this.splashRings.length - 1; i >= 0; i--) {
      const ring = this.splashRings[i];
      ring.life += dt;
      const prog = ring.life / ring.maxLife;

      if (prog >= 1.0) {
        this.wildlifeGroup.remove(ring.mesh);
        ring.mesh.geometry.dispose();
        (ring.mesh.material as THREE.Material).dispose();
        this.splashRings.splice(i, 1);
      } else {
        const scale = 1.0 + prog * ring.maxScale;
        ring.mesh.scale.set(scale, scale, scale);
        (ring.mesh.material as THREE.MeshBasicMaterial).opacity = (1.0 - prog) * 0.82;
      }
    }
  }

  // -------------------------------------------------------------
  // Sail toward an Island and Execute Callback on Docking
  // -------------------------------------------------------------
  sailToward(sectionId: string): void {
    this.sailYDock(sectionId);
  }

  sailYDock(sectionId: string, onDock?: () => void): void {
    const target = this.islands.find(isl => isl.id === sectionId);
    if (!target) {
      onDock?.();
      return;
    }

    // A trip that opens an island when it docks is already under way: a plain "sail toward" (a
    // click on another island) would drop its callback and leave the UI docking forever.
    if (this.onDockCallback && !onDock) return;

    if (this.currentDockedId === sectionId && !this.isSailing) {
      onDock?.();
      return;
    }

    this.mouseTarget = null;
    this.targetMarker.visible = false;
    this.autoPilotTarget = target;
    this.onDockCallback = onDock ?? null;
    this.isSailing = true;
    this.autoPilotElapsed = 0;
    this.autoPilotBestDist = Infinity;
    this.autoPilotStall = 0;

    const start = new THREE.Vector3(this.boatPos.x, 0.44, this.boatPos.z);
    const end = new THREE.Vector3(target.dockX, 0.44, target.dockZ);

    // Exit vector toward open sea moving away from the origin pier
    const startExit = new THREE.Vector3(
      start.x + Math.sin(this.boatHeading) * 4.2,
      0.44,
      start.z + Math.cos(this.boatHeading) * 4.2,
    );

    // Approach vector toward the destination pier from open sea
    const endApproach = new THREE.Vector3(
      end.x + Math.sin(target.dockHeading - Math.PI) * 4.2,
      0.44,
      end.z + Math.cos(target.dockHeading - Math.PI) * 4.2,
    );

    // Central sea channel clear of islands (X around the center)
    const midZ = (startExit.z + endApproach.z) * 0.5;
    const canalWaypoint = new THREE.Vector3((startExit.x + endApproach.x) * 0.18, 0.44, midZ);

    const waypoints = [start, startExit, canalWaypoint, endApproach, end];
    const curve = new THREE.CatmullRomCurve3(waypoints, false, 'catmullrom', 0.25);
    // Keep every point inside the sea the boat can reach (updateBoatNavigation clamps it there):
    // a pier near the edge used to put the exit point out of reach.
    this.autoPilotPath = curve
      .getPoints(32)
      .map(p => p.set(Math.max(-47, Math.min(47, p.x)), p.y, Math.max(-32, Math.min(32, p.z))));
    this.autoPilotIndex = 1;
  }

  /** Ends the autopilot at the target pier and runs the pending "open the island" callback. */
  private finishAutoPilot(): void {
    const target = this.autoPilotTarget;
    this.autoPilotTarget = null;
    this.autoPilotPath = [];
    this.boatSpeed = 0;
    this.isSailing = false;
    if (target) {
      this.currentDockedId = target.id;
      this.boatPos.set(target.dockX, 0.44, target.dockZ);
      this.boatHeading = target.dockHeading;
      this.callbacks?.onDock(target.id);
      this.updateQuestBeaconPosition();
    }
    if (this.onDockCallback) {
      const cb = this.onDockCallback;
      this.onDockCallback = null;
      this.ngZone.run(() => cb());
    }
  }

  /**
   * Per-frame smoothing factor `perFrame` (tuned at 60 fps) scaled to a frame of `dt` seconds,
   * so turning and speeding up feel the same at any frame rate.
   */
  private frameEase(perFrame: number, dt: number): number {
    return 1 - Math.pow(1 - perFrame, dt / 0.016);
  }

  // -------------------------------------------------------------
  // Mouse and Keyboard Event Handling
  // -------------------------------------------------------------
  private setupEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') this.keys.forward = true;
    if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') this.keys.backward = true;
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') this.keys.left = true;
    if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') this.keys.right = true;
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') this.keys.forward = false;
    if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') this.keys.backward = false;
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') this.keys.left = false;
    if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') this.keys.right = false;
  };

  private updateMouseCoords(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.camera);
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.isPointerDown = true;
    this.updateMouseCoords(e);
    // Docking to open an island: a click on the sea or on another island would cancel the trip
    // or drop its callback, and the island would never open.
    if (this.onDockCallback) return;

    const islandHits = this.raycaster.intersectObjects(this.islandGroups, true);
    if (islandHits.length > 0) {
      let obj: THREE.Object3D | null = islandHits[0].object;
      while (obj && !obj.userData['sectionId'] && obj.parent) {
        obj = obj.parent;
      }
      if (obj?.userData['sectionId']) {
        const id = obj.userData['sectionId'] as string;
        this.ngZone.run(() => {
          this.callbacks?.onSelect(id);
          this.sailToward(id);
        });
        return;
      }
    }

    // Anywhere but an island closes the unit's card (the boat still sails where the sea was hit)
    this.ngZone.run(() => this.callbacks?.onDeselect?.());

    const oceanHits = this.raycaster.intersectObject(this.oceanMesh, false);
    if (oceanHits.length > 0) {
      const hit = oceanHits[0].point;
      this.mouseTarget = new THREE.Vector3(hit.x, 0.44, hit.z);
      this.autoPilotTarget = null;
      this.autoPilotPath = [];

      this.targetMarker.position.set(hit.x, 0.35, hit.z);
      this.targetMarker.visible = true;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updateMouseCoords(e);

    if (this.isPointerDown) {
      const oceanHits = this.raycaster.intersectObject(this.oceanMesh, false);
      if (oceanHits.length > 0) {
        const hit = oceanHits[0].point;
        this.mouseTarget = new THREE.Vector3(hit.x, 0.44, hit.z);
        this.targetMarker.position.set(hit.x, 0.35, hit.z);
        this.targetMarker.visible = true;
      }
    } else {
      const hits = this.raycaster.intersectObjects(this.islandGroups, true);
      let hoveredId: string | null = null;
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData['sectionId'] && obj.parent) {
          obj = obj.parent;
        }
        if (obj?.userData['sectionId']) {
          hoveredId = obj.userData['sectionId'] as string;
        }
      }

      this.canvas.style.cursor = hoveredId ? 'pointer' : 'crosshair';

      if (hoveredId !== this.currentHoveredId) {
        this.currentHoveredId = hoveredId;
        this.ngZone.run(() => {
          this.callbacks?.onHover?.(hoveredId, e.clientX, e.clientY);
        });
      } else if (hoveredId) {
        this.ngZone.run(() => {
          this.callbacks?.onHover?.(hoveredId, e.clientX, e.clientY);
        });
      }
    }
  };

  private onPointerLeave = (): void => {
    if (this.currentHoveredId !== null) {
      this.currentHoveredId = null;
      this.ngZone.run(() => {
        this.callbacks?.onHover?.(null, 0, 0);
      });
    }
  };

  private onPointerUp = (): void => {
    this.isPointerDown = false;
  };

  // Prevent accidental page scroll when cursor is over the 3D diorama canvas
  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
  };

  resize(w: number, h: number): void {
    if (!this.renderer || !this.camera) return;
    const aspect = w / (h || 1);
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1.3 ? 34 + (1.3 - aspect) * 16 : 34;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  destroy(): void {
    this.running = false;
    this.sceneGen++;
    cancelAnimationFrame(this.animId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerup', this.onPointerUp);
    if (this.canvas) {
      this.canvas.removeEventListener('pointerdown', this.onPointerDown);
      this.canvas.removeEventListener('pointermove', this.onPointerMove);
      this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
      this.canvas.removeEventListener('wheel', this.onWheel);
    }

    this.clearSectionObjectsAndVfx();

    if (this.questBeaconGroup) {
      this.disposeObjectTree(this.questBeaconGroup);
      this.scene?.remove(this.questBeaconGroup);
      this.questBeaconGroup = undefined;
    }
    this.questBeaconRings = [];

    for (const c of this.clouds3d) {
      this.disposeObjectTree(c.group);
      this.scene?.remove(c.group);
    }
    this.clouds3d = [];
    this.candles = [];
    this.compassGroup = undefined;

    if (this.wildlifeGroup) {
      this.disposeMeshes(this.wildlifeGroup);
      this.wildlifeGroup.clear();
      this.scene?.remove(this.wildlifeGroup);
    }

    for (const mixer of this.wildlifeMixers) {
      mixer.stopAllAction();
      mixer.uncacheRoot(mixer.getRoot());
    }
    this.wildlifeMixers = [];
    this.seagulls = [];
    this.dolphins = [];
    this.whale = null;
    this.volcanoHolders = [];
    this.volcanoLights = [];
    this.splashRings = [];
    this.islandColliders = [];
    this.oceanOrigPositions = null;
    this.oceanBaseColors = null;
    if (this.boatGroup) {
      this.disposeMeshes(this.boatGroup);
      this.boatGroup.clear();
      this.scene?.remove(this.boatGroup);
    }
    this.boatPlaceholder = null;

    if (this.renderer) {
      this.renderer.dispose();
    }
    if (this.scene) {
      this.scene.clear();
    }
  }
}
