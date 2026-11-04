import { TestBed } from '@angular/core/testing';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LoggerService } from '../../../core/logger/logger.service';
import { AssetCacheService } from './asset-cache.service';
import { JAPAN_KIT, JAPAN_FIT } from '../domain/world-gen/japan-kit';
import { ADVENTURER_NPC_MODEL } from '../domain/world-gen/world-gen';
import type { NpcKind } from '../domain/npc/npc-dialogue';
import { AvatarModularService } from './avatar-modular.service';
import { World3dService } from './world-3d.service';

interface JapanInternals {
  biome: string;
  scene: THREE.Scene;
  inStore: boolean;
  lastNearMarketId: string | null;
  japanCityGroup: THREE.Group | null;
  japanApartmentGroup: THREE.Group | null;
  japanCloudGroup: THREE.Group | null;
  environmentGroup: THREE.Group | null;
  tabletopBg: THREE.Texture | null;
  arcadeBg: THREE.Texture | null;
  currentTheme: 'tabletop' | 'arcade';
  ocean: { mesh: THREE.Mesh } | null;
  addDistantCities(cx: number, cz: number, islandR: number): Promise<void>;
  resetJapanState(): void;
  npcBaseScale(kind: NpcKind, model: string): number | undefined;
}

function setup(load: () => Promise<THREE.Group>): {
  world: World3dService;
  internals: JapanInternals;
  logger: { error: ReturnType<typeof vi.fn> };
} {
  const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      World3dService,
      { provide: AssetCacheService, useValue: { load } },
      { provide: AvatarModularService, useValue: {} },
      { provide: LoggerService, useValue: logger },
    ],
  });
  const world = TestBed.inject(World3dService);
  const internals = world as unknown as JapanInternals;
  internals.biome = 'japan';
  return { world, internals, logger };
}

describe('World3dService Japan scenery', () => {
  it('shares one tinted material per source and frees only what it cloned', async () => {
    const shared = new THREE.MeshStandardMaterial({ color: 0x808080 });
    const second = new THREE.MeshStandardMaterial({ color: 0x404040 });
    const geometry = new THREE.BoxGeometry();
    const geometryDispose = vi.spyOn(geometry, 'dispose');
    const sharedDispose = vi.spyOn(shared, 'dispose');
    const city = (): Promise<THREE.Group> => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geometry, shared));
      // A mesh with a material array must not break the build
      g.add(new THREE.Mesh(geometry, [shared, second]));
      return Promise.resolve(g);
    };
    const { internals } = setup(city);

    await internals.addDistantCities(0, 0, 10);

    const group = internals.japanCityGroup!;
    expect(group).not.toBeNull();
    const used = new Set<THREE.Material>();
    group.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) used.add(m);
    });
    // 24 clusters, two source materials: two tinted copies in total, neither of them the source
    expect(used.size).toBe(2);
    expect(used.has(shared)).toBe(false);
    expect(shared.color.getHex()).toBe(0x808080);

    const tintedDispose = [...used].map(m => vi.spyOn(m, 'dispose'));
    internals.resetJapanState();

    tintedDispose.forEach(spy => expect(spy).toHaveBeenCalledTimes(1));
    // Geometry and the original material belong to the asset cache
    expect(geometryDispose).not.toHaveBeenCalled();
    expect(sharedDispose).not.toHaveBeenCalled();
    expect(internals.japanCityGroup).toBeNull();
  });

  it('keeps the world alive and logs when the skyline model fails to load', async () => {
    const { internals, logger } = setup(() => Promise.reject(new Error('404')));

    await expect(internals.addDistantCities(0, 0, 10)).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(internals.japanCityGroup).toBeNull();
  });

  it('goes back outside when the apartment fails and tries again on the next entry', async () => {
    let calls = 0;
    const load = (): Promise<THREE.Group> => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error('boom')) : Promise.resolve(new THREE.Group());
    };
    const { world, internals, logger } = setup(load);

    await expect(world.setInStore(true)).resolves.toBeUndefined();
    expect(internals.inStore).toBe(false);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(internals.japanApartmentGroup).toBeNull();

    await world.setInStore(true);
    expect(internals.inStore).toBe(true);
    expect(internals.japanApartmentGroup).not.toBeNull();
    expect(calls).toBe(2);
  });

  it('forgets the store, the market and the scenery of the previous world', async () => {
    const { world, internals } = setup(() => Promise.resolve(new THREE.Group()));
    await world.setInStore(true);
    internals.lastNearMarketId = 'm1';
    expect(internals.japanApartmentGroup).not.toBeNull();

    internals.resetJapanState();

    expect(internals.inStore).toBe(false);
    expect(internals.lastNearMarketId).toBeNull();
    expect(internals.japanApartmentGroup).toBeNull();
    expect(internals.japanCityGroup).toBeNull();
  });

  it('takes the panda scale from the Japan kit and leaves the librarian rig alone', () => {
    const { internals } = setup(() => Promise.resolve(new THREE.Group()));

    expect(internals.npcBaseScale('adventurer', JAPAN_KIT.panda)).toBe(
      JAPAN_FIT[JAPAN_KIT.panda].s,
    );
    expect(internals.npcBaseScale('adventurer', ADVENTURER_NPC_MODEL)).toBeUndefined();
    expect(internals.npcBaseScale('alien', 'assets/space/alien.glb')).toBe(0.38);
  });

  it('shows the skyline outside and the apartment inside, and hides both with the X key', async () => {
    const model = (): Promise<THREE.Group> => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
      return Promise.resolve(g);
    };
    const { world, internals } = setup(model);
    await internals.addDistantCities(0, 0, 10);
    await world.setInStore(true);
    const city = internals.japanCityGroup!;
    const apartment = internals.japanApartmentGroup!;

    expect([city.visible, apartment.visible]).toEqual([false, true]);

    world.setEffectsEnabled(false);
    expect([city.visible, apartment.visible]).toEqual([false, false]);

    await world.setInStore(false);
    expect([city.visible, apartment.visible]).toEqual([false, false]);

    world.setEffectsEnabled(true);
    expect([city.visible, apartment.visible]).toEqual([true, false]);
  });

  it('restores the tabletop environment on FX OFF and open-water sky on FX ON', () => {
    const { world, internals } = setup(() => Promise.resolve(new THREE.Group()));
    internals.environmentGroup = new THREE.Group();
    internals.scene.add(internals.environmentGroup);
    internals.tabletopBg = new THREE.Texture();
    internals.ocean = { mesh: new THREE.Mesh() };
    internals.scene.add(internals.ocean.mesh);
    internals.japanCloudGroup = new THREE.Group();
    internals.scene.add(internals.japanCloudGroup);

    world.setEffectsEnabled(true);
    expect(internals.environmentGroup.visible).toBe(false);
    expect(internals.ocean.mesh.visible).toBe(true);
    expect(internals.japanCloudGroup.visible).toBe(true);

    world.setEffectsEnabled(false);
    expect(internals.environmentGroup.visible).toBe(true);
    expect(internals.ocean.mesh.visible).toBe(false);
    expect(internals.japanCloudGroup.visible).toBe(false);
    expect(internals.scene.background).toBe(internals.tabletopBg);

    world.setEffectsEnabled(true);
    expect(internals.environmentGroup.visible).toBe(false);
    expect(internals.ocean.mesh.visible).toBe(true);
    expect(internals.japanCloudGroup.visible).toBe(true);
    expect((internals.scene.background as THREE.Color).getHex()).toBe(0x9fd8f5);
  });
  it('does not let a delayed room texture overwrite the active Japan sky when FX is ON', () => {
    const { world, internals } = setup(() => Promise.resolve(new THREE.Group()));
    world.setEffectsEnabled(true);

    let finishLoad: Parameters<THREE.TextureLoader['load']>[1];
    vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation((_url, onLoad) => {
      finishLoad = onLoad;
      return new THREE.Texture();
    });

    (world as unknown as { loadBackground(theme: string): void }).loadBackground('tabletop');
    const loadedTexture = new THREE.Texture(document.createElement('img'));
    expect(finishLoad).toBeDefined();
    finishLoad!(loadedTexture);

    expect((internals.scene.background as THREE.Color).getHex()).toBe(0x9fd8f5);

    world.setEffectsEnabled(false);
    expect(internals.scene.background).toBe(loadedTexture);
  });
});
