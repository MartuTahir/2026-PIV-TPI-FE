import '@angular/compiler';
import { Injector, NgZone, runInInjectionContext } from '@angular/core';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LoggerService } from '../../../core/logger/logger.service';
import {
  genSectionWorld,
  type WorldLayout,
  type ModulePlaced,
} from '../domain/world-gen/world-gen';
import { AssetCacheService } from './asset-cache.service';
import { AudioService } from './audio.service';
import { AvatarModularService } from './avatar-modular.service';
import { RewardChestAura } from './reward-chest-aura';
import { World3dService } from './world-3d.service';

interface ChestState {
  scene: THREE.Scene;
  layout: WorldLayout;
  rewardChestAura: RewardChestAura | null;
  reducedMotion: boolean;
  addRewardChest(market: ModulePlaced): Promise<void>;
}

describe('reward chest asynchronous loading', () => {
  const setup = (): {
    world: World3dService;
    state: ChestState;
    resolve: (model: THREE.Group) => void;
  } => {
    let resolve!: (model: THREE.Group) => void;
    const loaded = new Promise<THREE.Group>(done => {
      resolve = done;
    });
    const injector = Injector.create({
      providers: [
        {
          provide: AssetCacheService,
          useValue: { load: () => loaded, loadClips: () => Promise.resolve([]) },
        },
        { provide: AvatarModularService, useValue: {} },
        { provide: AudioService, useValue: {} },
        { provide: LoggerService, useValue: { warn: vi.fn() } },
        { provide: NgZone, useValue: { run: (fn: () => void) => fn() } },
      ],
    });
    const world = runInInjectionContext(injector, () => new World3dService());
    const state = world as unknown as ChestState;
    state.scene = new THREE.Scene();
    state.layout = genSectionWorld(
      { id: 'unit', title: '', description: '', order: 0, modules: [] },
      'course',
    );
    return { world, state, resolve };
  };

  it('uses the latest availability even when it changes while the model loads', async () => {
    const { world, state, resolve } = setup();
    world.setRewardChestAvailable(true);
    const pending = state.addRewardChest(
      state.layout.modules.find(m => m.moduleId.startsWith('__market'))!,
    );
    world.setRewardChestAvailable(false);
    resolve(new THREE.Group());
    await pending;
    expect(state.rewardChestAura?.root.visible).toBe(false);
    world.setRewardChestAvailable(true);
    expect(state.rewardChestAura?.root.visible).toBe(true);
    state.rewardChestAura?.dispose();
  });

  it('shows readiness received before the model arrives at the reserved position', async () => {
    const { world, state, resolve } = setup();
    world.setRewardChestAvailable(true);
    const pending = state.addRewardChest(
      state.layout.modules.find(m => m.moduleId.startsWith('__market'))!,
    );
    resolve(new THREE.Group());
    await pending;
    expect(state.rewardChestAura?.root.visible).toBe(true);
    const spot = state.layout.rewardChestArea!.chest;
    const [x, z] = world.ax(spot.q, spot.r);
    expect(state.rewardChestAura?.root.position.x).toBe(x);
    expect(state.rewardChestAura?.root.position.z).toBe(z);
    state.rewardChestAura?.dispose();
  });

  it('rejects an obsolete model load after a layout change', async () => {
    const { state, resolve } = setup();
    const pending = state.addRewardChest(
      state.layout.modules.find(m => m.moduleId.startsWith('__market'))!,
    );
    state.layout = { ...state.layout };
    resolve(new THREE.Group());
    await pending;
    expect(state.rewardChestAura).toBeNull();
    expect(state.scene.children).toHaveLength(0);
  });
});
