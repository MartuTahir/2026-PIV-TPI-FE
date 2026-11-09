import '@angular/compiler';
import { createEnvironmentInjector, runInInjectionContext, NgZone } from '@angular/core';
import * as THREE from 'three';
import { World3dService } from '../../src/app/features/roadmap/engine/world-3d.service.ts';
import { AssetCacheService } from '../../src/app/features/roadmap/engine/asset-cache.service.ts';
import { AvatarModularService } from '../../src/app/features/roadmap/engine/avatar-modular.service.ts';
import { AudioService } from '../../src/app/features/roadmap/engine/audio.service.ts';
import { LoggerService } from '../../src/app/core/logger/logger.service.ts';
import { genSectionWorld } from '../../src/app/features/roadmap/domain/world-gen/world-gen.ts';

const assets = new AssetCacheService();
const avatars = {
  read: () => null,
  resetCaches: () => undefined,
  async buildAvatar() {
    const body = await assets.load('/assets/roadmap/world/characters/Knight.glb');
    body.scale.setScalar(0.32);
    const group = new THREE.Group();
    group.add(body);
    return {
      group,
      body,
      baseHeight: new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3()).y,
      groundPet: null,
      tick() {},
      detach() {},
    };
  },
};
const injector = createEnvironmentInjector([
  { provide: AssetCacheService, useValue: assets },
  { provide: AvatarModularService, useValue: avatars },
  { provide: AudioService, useValue: { playFootstep() {} } },
  { provide: LoggerService, useValue: console },
  { provide: NgZone, useValue: { runOutsideAngular: fn => fn(), run: fn => fn() } },
]);
const world = runInInjectionContext(injector, () => new World3dService());
const biome = new URLSearchParams(location.search).get('biome') ?? 'japan';
const layout = genSectionWorld(
  {
    id: 'reward-chest-review',
    title: 'Japón',
    description: '',
    order: 1,
    biome,
    modules: [
      {
        id: 'node',
        title: 'Nodo',
        description: '',
        order: 1,
        iconKey: 'generic_sword',
        attachments: [],
        challenge: 'theoretical',
      },
    ],
  },
  'reward-chest-review',
);
await world.init(document.querySelector('canvas'), layout, 'Knight', {
  onProgress() {},
  onNearAttachment() {},
  onNearTower() {},
  onNearMarket(market) {
    window.nearMarket = Boolean(market);
  },
  onNearRewardChest(near) {
    window.nearRewardChest = near;
  },
  onAtCastle() {},
  isOpenNode: () => true,
});

world.setRewardChestAvailable(true);
world.setEffectsEnabled(true);
const door = world.ax(-2, -1);
world.placeCharacter(door[0], door[1]);
world.camController.dist = 19;
world.camController.height = 12;
world.camController.yaw = 0.45;
window.chestPreview = {
  world,
  layout,
  ready: true,
  frameArea() {
    const market = layout.modules.find(m => m.moduleId.startsWith('__market'));
    const [mx, mz] = world.ax(market.q, market.r);
    const [cx, cz] = world.ax(layout.rewardChestArea.chest.q, layout.rewardChestArea.chest.r);
    const scale = Math.max(1, 1.4 / (window.innerWidth / window.innerHeight));
    world.camController.dist = 15 * scale;
    world.camController.height = 11 * scale;
    world.camController.yaw = 0.15;
    world.camController.focusOn(new THREE.Vector3((mx + cx) / 2, 0, (mz + cz) / 2), {
      duration: 0,
      hold: 600,
    });
  },
};
