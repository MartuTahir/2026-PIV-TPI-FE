import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssetCacheService } from './asset-cache.service';

describe('AssetCacheService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shares one GLTF request between model and animation loads', async () => {
    const gltf: GLTF = {
      scene: new THREE.Group(),
      scenes: [],
      animations: [new THREE.AnimationClip('idle', 1, [])],
      cameras: [],
      asset: { version: '2.0' },
      parser: {} as GLTF['parser'],
      userData: {},
    };
    const loadAsync = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(gltf);
    const assets = new AssetCacheService();

    const [model, clips] = await Promise.all([
      assets.load('/assets/roadmap/world/characters/keeper.glb'),
      assets.loadClips('/assets/roadmap/world/characters/keeper.glb'),
    ]);

    expect(model).not.toBe(gltf.scene);
    expect(clips).toBe(gltf.animations);
    expect(loadAsync).toHaveBeenCalledTimes(1);
  });
});
