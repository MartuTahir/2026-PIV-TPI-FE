import { TestBed } from '@angular/core/testing';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetCacheService } from './asset-cache.service';
import { AvatarModularService } from './avatar-modular.service';
import { World3dService } from './world-3d.service';

// HU-55 scenario 2: the X key turns the cyberpunk ambience off (neon halo and cloud sea).
describe('World3dService cyberpunk effects', () => {
  it('hides the neon halo and the clouds with X and shows them again', () => {
    TestBed.configureTestingModule({
      providers: [
        World3dService,
        { provide: AssetCacheService, useValue: {} },
        { provide: AvatarModularService, useValue: {} },
      ],
    });
    const world = TestBed.inject(World3dService);
    const glow = new THREE.MeshBasicMaterial();
    const cloud = new THREE.Sprite();
    const fx = world as unknown as { neonGlow: THREE.Material[]; skylineClouds: THREE.Sprite[] };
    fx.neonGlow = [glow];
    fx.skylineClouds = [cloud];

    world.setEffectsEnabled(false);
    expect(glow.visible).toBe(false);
    expect(cloud.visible).toBe(false);

    world.setEffectsEnabled(true);
    expect(glow.visible).toBe(true);
    expect(cloud.visible).toBe(true);
  });
});
