import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nPort } from '../../../core/i18n';
import { FakeI18nPort } from '../../../core/i18n/i18n-testing';
import { LoggerService } from '../../../core/logger/logger.service';
import type { Biome } from '../domain/world-gen/world-gen';
import { Archipelago3dService, type ArchipelagoSection } from './archipelago-3d.service';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // The Angular test builder initializes this environment for the full suite.
}

interface ArchipelagoInternals {
  scene: THREE.Scene;
  cloneShipScene(source: THREE.Group): THREE.Group;
  disposeMeshes(root: THREE.Object3D): void;
  dolphins: {
    group: THREE.Group;
    progress: number;
    timer: number;
    submergedDuration: number;
  }[];
  whale: {
    group: THREE.Group;
    spoutGroup: THREE.Group;
    cycleTimer: number;
  } | null;
  buildHexCluster(
    group: THREE.Group,
    section: ArchipelagoSection,
    index: number,
    islandPos: THREE.Vector3,
  ): unknown;
  spawnKrakenTentacles(islandX: number, islandZ: number): void;
  setupWildlife(): void;
  updateWildlife(time: number, delta: number): void;
}

describe('Archipelago3dService asset loading', () => {
  let archipelago: ArchipelagoInternals;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        Archipelago3dService,
        {
          provide: LoggerService,
          useValue: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        },
        { provide: I18nPort, useValue: new FakeI18nPort() },
      ],
    });
    archipelago = TestBed.inject(Archipelago3dService) as unknown as ArchipelagoInternals;
    archipelago.scene = new THREE.Scene();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('clones cached ship geometry and materials before disposing an instance', () => {
    const sourceGeometry = new THREE.BoxGeometry();
    const sourceMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const source = new THREE.Group();
    source.add(new THREE.Mesh(sourceGeometry, sourceMaterial));
    const geometryDispose = vi.spyOn(sourceGeometry, 'dispose');
    const materialDispose = vi.spyOn(sourceMaterial, 'dispose');

    const instance = archipelago.cloneShipScene(source);
    const instanceMesh = instance.children[0] as THREE.Mesh;
    expect(instanceMesh.geometry).not.toBe(sourceGeometry);
    expect(instanceMesh.material).not.toBe(sourceMaterial);

    archipelago.disposeMeshes(instance);

    expect(geometryDispose).not.toHaveBeenCalled();
    expect(materialDispose).not.toHaveBeenCalled();
  });

  it('builds biome island previews without requesting biome models', () => {
    const loadAsync = vi.spyOn(GLTFLoader.prototype, 'loadAsync');
    const biomes: Biome[] = [
      'meadow',
      'desert',
      'pirate',
      'snow',
      'japan',
      'space',
      'cemetery',
      'cyberpunk',
      'zombie',
      'lava',
    ];
    biomes.forEach((biome, index) => {
      archipelago.buildHexCluster(
        new THREE.Group(),
        {
          id: `${biome}-${index}`,
          title: biome,
          biome,
          attachments: 0,
          visited: 0,
          complete: false,
        },
        index,
        new THREE.Vector3(index * 10, 0, 0),
      );
    });

    expect(loadAsync).not.toHaveBeenCalled();
  });

  it('keeps archipelago wildlife procedural without downloading animal models', () => {
    const loadAsync = vi.spyOn(GLTFLoader.prototype, 'loadAsync');

    archipelago.setupWildlife();

    expect(loadAsync).not.toHaveBeenCalled();
    expect(archipelago.dolphins).toHaveLength(2);
    expect(archipelago.whale).not.toBeNull();
  });

  it('keeps procedural dolphins jumping and the whale spout animated', () => {
    archipelago.setupWildlife();
    const dolphin = archipelago.dolphins[0];
    const whale = archipelago.whale;
    expect(whale).not.toBeNull();
    if (!whale) throw new Error('Expected a procedural whale');

    dolphin.timer = dolphin.submergedDuration - 0.01;
    whale.cycleTimer = 11.95;
    archipelago.updateWildlife(1, 0.1);

    expect(dolphin.group.position.y).toBeGreaterThan(0.2);
    expect(whale.spoutGroup.visible).toBe(true);
  });

  it('builds pirate island tentacles procedurally without downloading the pirate model', () => {
    const loadAsync = vi.spyOn(GLTFLoader.prototype, 'loadAsync');

    archipelago.spawnKrakenTentacles(0, 0);

    expect(loadAsync).not.toHaveBeenCalled();
    expect(archipelago.scene.children).toHaveLength(3);
  });
});
