import { TestBed } from '@angular/core/testing';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { LoggerService } from '../../../core/logger/logger.service';
import { AssetCacheService } from './asset-cache.service';
import { AvatarModularService } from './avatar-modular.service';
import { buildFire } from './zombie-props';
import { World3dService } from './world-3d.service';

interface Disposable {
  dispose(): void;
}

/** The private zombie-backdrop state and methods under test. */
interface ZombieInternals {
  scene: THREE.Scene;
  zombieSkyline: THREE.Group | null;
  zombieOwned: Set<Disposable>;
  zombieActors: unknown[];
  campfires: unknown[];
  stormSkyTime: THREE.IUniform<number> | null;
  disposeZombieBackdrop(): void;
  applyZombieBackdrop(): void;
  buildStormSky(owned: Set<Disposable>): THREE.Mesh;
  buildZombieSkyline(
    root: THREE.Group,
    radius: number,
    islandR: number,
    owned: Set<Disposable>,
  ): Promise<void>;
  registerCampfire(g: THREE.Object3D, owner?: THREE.Object3D): void;
}

type SpiedDisposable = Disposable & { dispose: Mock<() => void> };

function spied(): SpiedDisposable {
  return { dispose: vi.fn<() => void>() };
}

describe('World3dService zombie biome teardown', () => {
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const assets = { load: vi.fn(), loadClips: vi.fn(), dispose: vi.fn() };
  let world: World3dService;
  let internals: ZombieInternals;

  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom has no 2D canvas: the textures are created, just not painted
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    TestBed.configureTestingModule({
      providers: [
        World3dService,
        { provide: AssetCacheService, useValue: assets },
        { provide: AvatarModularService, useValue: {} },
        { provide: LoggerService, useValue: logger },
      ],
    });
    world = TestBed.inject(World3dService);
    internals = world as unknown as ZombieInternals;
  });

  /** A skyline group in the scene with a fire (owned by it) and tracked resources. */
  function seedBackdrop(): {
    root: THREE.Group;
    owned: SpiedDisposable;
    fire: THREE.Group;
  } {
    const root = new THREE.Group();
    const fire = buildFire(1, true, true);
    root.add(fire);
    internals.scene.add(root);
    internals.zombieSkyline = root;
    const owned = spied();
    internals.zombieOwned = new Set<Disposable>([owned]);
    internals.registerCampfire(fire, root);
    return { root, owned, fire };
  }

  describe('disposeZombieBackdrop', () => {
    it('takes the skyline out of the scene and releases what it built', () => {
      const { root, owned } = seedBackdrop();

      internals.disposeZombieBackdrop();

      expect(internals.scene.children).not.toContain(root);
      expect(internals.zombieSkyline).toBeNull();
      expect(owned.dispose).toHaveBeenCalledTimes(1);
      expect(internals.zombieOwned.size).toBe(0);
    });

    it('drops its campfires and frees their light, flames and particles', () => {
      const { fire } = seedBackdrop();
      const parts: { dispose: Mock<() => void> }[] = [];
      let light: THREE.PointLight | undefined;
      fire.traverse(o => {
        if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) {
          const part = o as THREE.Mesh | THREE.Points;
          parts.push({ dispose: vi.spyOn(part.geometry, 'dispose') });
        }
        if ((o as THREE.PointLight).isPointLight) light = o as THREE.PointLight;
      });
      const lightDispose = vi.spyOn(light!, 'dispose');
      expect(internals.campfires).toHaveLength(1);

      internals.disposeZombieBackdrop();

      expect(internals.campfires).toHaveLength(0);
      expect(parts.length).toBeGreaterThan(0);
      for (const p of parts) expect(p.dispose).toHaveBeenCalled();
      expect(lightDispose).toHaveBeenCalled();
    });

    it('keeps the fires of other owners', () => {
      seedBackdrop();
      internals.registerCampfire(buildFire(1, false, false));

      internals.disposeZombieBackdrop();

      expect(internals.campfires).toHaveLength(1);
    });

    it('forgets the storm sky clock', () => {
      internals.stormSkyTime = { value: 3 };
      internals.disposeZombieBackdrop();
      expect(internals.stormSkyTime).toBeNull();
    });

    it('is safe to call when there is no backdrop', () => {
      expect(() => internals.disposeZombieBackdrop()).not.toThrow();
    });
  });

  describe('storm sky', () => {
    it('exposes the time uniform so the render loop can drift the clouds', () => {
      const owned = new Set<Disposable>();
      const sky = internals.buildStormSky(owned);

      const material = sky.material as THREE.ShaderMaterial;
      expect(internals.stormSkyTime).toBe(material.uniforms['uTime']);
      internals.stormSkyTime!.value = 12;
      expect(material.uniforms['uTime'].value).toBe(12);
      expect(owned.has(sky.geometry)).toBe(true);
      expect(owned.has(material)).toBe(true);
    });
  });

  describe('applyZombieBackdrop', () => {
    it('replaces a previous skyline instead of leaving it behind', () => {
      const { root, owned } = seedBackdrop();
      assets.load.mockRejectedValue(new Error('offline'));

      internals.applyZombieBackdrop();

      expect(internals.scene.children).not.toContain(root);
      expect(owned.dispose).toHaveBeenCalled();
      expect(internals.zombieSkyline).not.toBe(root);
      expect(internals.scene.children).toContain(internals.zombieSkyline);
    });

    it('logs a build that rejects instead of leaving an unhandled rejection', async () => {
      const boom = new Error('boom');
      vi.spyOn(
        world as unknown as { buildZombieSkyline: () => Promise<void> },
        'buildZombieSkyline',
      ).mockRejectedValue(boom);

      internals.applyZombieBackdrop();
      await Promise.resolve();
      await Promise.resolve();

      expect(logger.error).toHaveBeenCalledWith('Zombie skyline could not be built', boom);
    });
  });

  describe('buildZombieSkyline', () => {
    /** A one-box model like the loaded GLBs: every clone shares the geometry and material. */
    function stubModels(): { geometry: THREE.BufferGeometry; material: THREE.Material } {
      const geometry = new THREE.BoxGeometry(1, 1, 1);
      const material = new THREE.MeshStandardMaterial();
      assets.load.mockImplementation(() => {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(geometry, material));
        return Promise.resolve(g);
      });
      return { geometry, material };
    }

    function build(): { root: THREE.Group; owned: Set<Disposable>; done: Promise<void> } {
      const root = new THREE.Group();
      internals.scene.add(root);
      internals.zombieSkyline = root;
      const owned = new Set<Disposable>();
      internals.zombieOwned = owned;
      return { root, owned, done: internals.buildZombieSkyline(root, 30, 14, owned) };
    }

    it('draws the repeated pieces as a few instanced meshes, not hundreds of loose ones', async () => {
      stubModels();
      const { root, done } = build();
      await done;

      const instanced = root.children.filter(c => (c as THREE.InstancedMesh).isInstancedMesh);
      expect(instanced.length).toBeGreaterThanOrEqual(2);
      expect(instanced.length).toBeLessThanOrEqual(4);
      const total = instanced.reduce((n, c) => n + (c as THREE.InstancedMesh).count, 0);
      expect(total).toBeGreaterThan(100);
      // blocks + props + roads + plain + mist + instanced: far below the old ~1,800 meshes
      expect(root.children.length).toBeLessThan(350);
    });

    it('never frees what the asset cache shares, only what it built', async () => {
      const { geometry, material } = stubModels();
      const geometryDispose = vi.spyOn(geometry, 'dispose');
      const materialDispose = vi.spyOn(material, 'dispose');
      const { done } = build();
      await done;

      internals.disposeZombieBackdrop();

      expect(geometryDispose).not.toHaveBeenCalled();
      expect(materialDispose).not.toHaveBeenCalled();
    });

    it('tracks the canvas textures and releases them with the backdrop', async () => {
      stubModels();
      const { owned, done } = build();
      await done;

      const textures = [...owned].filter(o => (o as THREE.Texture).isTexture);
      expect(textures.length).toBeGreaterThanOrEqual(4); // asphalt, avenue, shadow, mist
      const disposers = textures.map(t => vi.spyOn(t, 'dispose'));

      internals.disposeZombieBackdrop();

      for (const d of disposers) expect(d).toHaveBeenCalled();
    });

    it('skips a model that fails to load and keeps building the rest', async () => {
      const failing = 'broken.glb';
      const geometry = new THREE.BoxGeometry(1, 1, 1);
      const material = new THREE.MeshStandardMaterial();
      let first = true;
      assets.load.mockImplementation(() => {
        if (first) {
          first = false;
          return Promise.reject(new Error(`404 ${failing}`));
        }
        const g = new THREE.Group();
        g.add(new THREE.Mesh(geometry, material));
        return Promise.resolve(g);
      });
      const { root, done } = build();

      await expect(done).resolves.toBeUndefined();

      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(root.children.length).toBeGreaterThan(10);
    });

    it('survives every model failing, logging each one once', async () => {
      assets.load.mockRejectedValue(new Error('offline'));
      const { root, done } = build();

      await expect(done).resolves.toBeUndefined();

      const urls = logger.warn.mock.calls.map(c => c[0] as string);
      expect(new Set(urls).size).toBe(urls.length);
      // the procedural wasteland (wrecks, dead trees) and the mist still stand
      expect(root.children.length).toBeGreaterThan(5);
    });

    it('frees its work when the backdrop is replaced while it loads', async () => {
      stubModels();
      const { root, owned, done } = build();
      internals.zombieSkyline = null; // replaced by another build
      const probe = spied();
      owned.add(probe);

      await done;

      expect(probe.dispose).toHaveBeenCalled();
      expect(root.children.filter(c => (c as THREE.InstancedMesh).isInstancedMesh)).toHaveLength(0);
    });
  });

  describe('destroy', () => {
    it('stops and uncaches the animation mixers of the zombies', () => {
      const root = new THREE.Group();
      const mixer = new THREE.AnimationMixer(root);
      const stop = vi.spyOn(mixer, 'stopAllAction');
      const uncache = vi.spyOn(mixer, 'uncacheRoot');
      internals.zombieActors = [{ root, mixer }];

      world.destroy();

      expect(stop).toHaveBeenCalledTimes(1);
      expect(uncache).toHaveBeenCalledWith(root);
      expect(internals.zombieActors).toHaveLength(0);
    });

    it('removes the skyline and frees campfires, even those that no backdrop owns', () => {
      const { root, owned } = seedBackdrop();
      const loose = buildFire(1, true, true);
      internals.scene.add(loose);
      internals.registerCampfire(loose);
      const looseLight = loose.children.find(c => (c as THREE.PointLight).isPointLight);
      const lightDispose = vi.spyOn(looseLight as THREE.PointLight, 'dispose');

      world.destroy();

      expect(owned.dispose).toHaveBeenCalled();
      expect(lightDispose).toHaveBeenCalled();
      expect(internals.campfires).toHaveLength(0);
      expect(internals.zombieSkyline).toBeNull();
      expect(root.parent).toBeNull();
      expect(assets.dispose).toHaveBeenCalled();
    });
  });
});
