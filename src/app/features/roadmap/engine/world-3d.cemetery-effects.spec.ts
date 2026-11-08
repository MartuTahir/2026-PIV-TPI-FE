import { TestBed } from '@angular/core/testing';
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { AssetCacheService } from './asset-cache.service';
import { AvatarModularService } from './avatar-modular.service';
import { World3dService } from './world-3d.service';
import { CEMETERY_ATMOSPHERE } from './cemetery-scenery';

interface CemeteryFx {
  mist: { s: THREE.Sprite; bx: number; bz: number; seed: number }[];
  wisps: THREE.Points | null;
  graveLights: { light: THREE.PointLight; glow: THREE.Sprite; seed: number }[];
}

// HU-52 scenario 2: the X key turns the cemetery ambience off (mist, wisps and lamp lights).
describe('World3dService cemetery effects', () => {
  let world: World3dService;
  let mist: THREE.Sprite;
  let wisps: THREE.Points;
  let light: THREE.PointLight;
  let glow: THREE.Sprite;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        World3dService,
        { provide: AssetCacheService, useValue: {} },
        { provide: AvatarModularService, useValue: {} },
      ],
    });
    world = TestBed.inject(World3dService);
    mist = new THREE.Sprite();
    wisps = new THREE.Points();
    light = new THREE.PointLight(0xffb060, 2.2);
    glow = new THREE.Sprite();
    const fx = world as unknown as CemeteryFx;
    fx.mist = [{ s: mist, bx: 0, bz: 0, seed: 1 }];
    fx.wisps = wisps;
    fx.graveLights = [{ light, glow, seed: 2 }];
  });

  it('hides the mist, the wisps and the lamp glow with X and shows them again', () => {
    world.setEffectsEnabled(false);
    expect(mist.visible).toBe(false);
    expect(wisps.visible).toBe(false);
    expect(glow.visible).toBe(false);

    world.setEffectsEnabled(true);
    expect(mist.visible).toBe(true);
    expect(wisps.visible).toBe(true);
    expect(glow.visible).toBe(true);
  });

  it('turns a lamp light off with its intensity, not its visibility', () => {
    world.setEffectsEnabled(false);
    expect(light.intensity).toBe(0);
    expect(light.visible).toBe(true);

    world.setEffectsEnabled(true);
    expect(light.intensity).toBeGreaterThan(0);
    expect(light.visible).toBe(true);
  });

  it('does nothing to a world without cemetery ambience', () => {
    const fx = world as unknown as CemeteryFx;
    fx.mist = [];
    fx.wisps = null;
    fx.graveLights = [];

    expect(() => {
      world.setEffectsEnabled(false);
      world.setEffectsEnabled(true);
    }).not.toThrow();
  });

  it('replaces the room and block skyline only while cemetery FX is on', () => {
    const state = world as unknown as {
      biome: string;
      scene: THREE.Scene;
      environmentGroup: THREE.Group;
      cemeteryScenery: { group: THREE.Group };
      cemeteryTabletopRidge: THREE.Object3D[];
      hasActiveImmersiveSky(): boolean;
    };
    state.biome = 'cemetery';
    state.scene = new THREE.Scene();
    state.environmentGroup = new THREE.Group();
    state.cemeteryScenery = { group: new THREE.Group() };
    state.cemeteryTabletopRidge = [new THREE.Group()];
    world.setEffectsEnabled(true);
    expect(state.environmentGroup.visible).toBe(false);
    expect(state.cemeteryScenery.group.visible).toBe(true);
    expect(state.cemeteryTabletopRidge[0].visible).toBe(false);
    expect((state.scene.background as THREE.Color).getHex()).toBe(CEMETERY_ATMOSPHERE.sky);
    expect(state.hasActiveImmersiveSky()).toBe(true);
    world.setEffectsEnabled(false);
    expect(state.environmentGroup.visible).toBe(true);
    expect(state.cemeteryScenery.group.visible).toBe(false);
    expect(state.cemeteryTabletopRidge[0].visible).toBe(true);
    expect(state.hasActiveImmersiveSky()).toBe(false);
  });
});
