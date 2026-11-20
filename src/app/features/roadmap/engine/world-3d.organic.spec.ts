import { TestBed } from '@angular/core/testing';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { World3dService } from './world-3d.service';
import { AssetCacheService } from './asset-cache.service';
import { AvatarModularService } from './avatar-modular.service';
import { LoggerService } from '../../../core/logger/logger.service';
import { CharacterController, type Collider } from './character-controller';
import { genOrganicSectionWorld } from '../domain/world-gen/organic-world';
import { organicGroundHeight } from './hex-terrain';
import { dd, key } from '../domain/world-gen/hex-math';
import type { WorldLayout } from '../domain/world-gen/world-gen';
import { WORLD_BIOMES } from '../domain/world-gen/world-gen';
import { insideAny, type GroundPoint } from '../domain/world-gen/stand-spot';

interface OrganicInternals {
  layout: WorldLayout;
  sx: number;
  sz: number;
  charController: CharacterController;
  walk: Set<string>;
  roadKeys: Set<string>;
  colliders: Collider[];
  walkTo(x: number, z: number): void;
  standBy(x: number, z: number, ring: number): GroundPoint;
  interactionDistance(from: GroundPoint, x: number, z: number): number;
}
describe('organic pilot movement', () => {
  it.each(WORLD_BIOMES)('reaches varied elevations and building approaches in %s', biome => {
    TestBed.configureTestingModule({
      providers: [
        World3dService,
        { provide: AssetCacheService, useValue: {} },
        { provide: AvatarModularService, useValue: {} },
        { provide: LoggerService, useValue: { warn: vi.fn(), error: vi.fn() } },
      ],
    });
    const state = TestBed.inject(World3dService) as unknown as OrganicInternals;
    const layout = genOrganicSectionWorld(
      {
        id: 'organic',
        title: 'Pilot',
        description: '',
        order: 1,
        biome,
        modules: Array.from({ length: 30 }, (_, i) => ({
          id: `n${i}`,
          title: 'Node',
          description: '',
          order: i,
          attachments: [],
          iconKey: 'generic_sword',
        })),
      },
      'course',
    );
    state.layout = layout;
    state.sx = 2;
    state.sz = Math.sqrt(3);
    const controller = new CharacterController({} as never, 2, Math.sqrt(3));
    controller.char = new THREE.Group();
    state.charController = controller;
    controller.terrainHeight = (x: number, z: number): number =>
      organicGroundHeight(layout, x, z, 2, Math.sqrt(3));
    state.walk = new Set([...layout.tiles, ...layout.roads].map(p => key(p.q, p.r)));
    state.roadKeys = new Set(layout.roads.map(p => key(p.q, p.r)));
    state.colliders = [
      ...layout.modules.filter(m => !m.moduleId.startsWith('__flag')),
      ...layout.attachments,
      layout.castle,
    ].map(p => ({ x: 2 * (p.q + p.r / 2), z: Math.sqrt(3) * p.r, r: 0.84 }));
    const nodes = layout.modules.filter(m => !m.moduleId.startsWith('__'));
    for (const m of [nodes[0], nodes[15], nodes[29]]) {
      const door = layout.roads
        .filter(p => dd(p, m) === 1)
        .sort((a, b) => a.q - b.q || a.r - b.r)[0];
      const x = 2 * (door.q + door.r / 2),
        z = Math.sqrt(3) * door.r;
      state.walkTo(x, z);
      for (let frame = 0; frame < 4000; frame++)
        controller.update(0.05, frame * 0.05, 0, false, state.colliders, state.walk, 10000, null);
      expect(
        Math.hypot(controller.char.position.x - x, controller.char.position.z - z),
      ).toBeLessThan(0.31);
      expect(Math.abs(controller.char.position.y - controller.terrainHeight(x, z))).toBeLessThan(
        0.12,
      );
    }
    const building = state.colliders[0];
    building.bounds = { minX: -2, maxX: 2, minZ: -1, maxZ: 1 };
    const approach = state.standBy(building.x, building.z, 0.5);
    expect(insideAny(approach, state.colliders, 0.499)).toBe(false);
    expect(
      state.interactionDistance({ x: building.x + 2.6, z: building.z }, building.x, building.z),
    ).toBeLessThan(2);
  });
});
