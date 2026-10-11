import { TestBed } from '@angular/core/testing';
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { BIOME_BUILDINGS } from '../domain/world-gen/world-gen';
import { AssetCacheService } from './asset-cache.service';
import { AvatarModularService } from './avatar-modular.service';
import { World3dService } from './world-3d.service';

// HU-52 (T-52.3): the graveyard kit buildings are scaled to fit a tile like the medieval ones.
describe('World3dService cemetery buildings', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        World3dService,
        { provide: AssetCacheService, useValue: {} },
        { provide: AvatarModularService, useValue: {} },
      ],
    });
  });

  function fit(model: string): number {
    const world = TestBed.inject(World3dService);
    const g = new THREE.Group();
    (world as unknown as { fitCemetery(g: THREE.Group, model: string): void }).fitCemetery(
      g,
      model,
    );
    return g.scale.x;
  }

  it('gives every cemetery node building its own scale', () => {
    const kit = BIOME_BUILDINGS.cemetery!;
    // 1.5u wide with its roof: shrunk to the footprint of a medieval tower
    expect(fit(kit.tower!.model)).toBeLessThan(1);
    for (const annex of kit.annexes!) expect(fit(annex)).toBeGreaterThan(1);
  });

  it('leaves the buildings of the other packs untouched', () => {
    expect(fit('/gltf/buildings/blue/building_tower_A_blue.gltf')).toBe(1);
  });
});
