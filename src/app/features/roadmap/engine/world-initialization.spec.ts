import { describe, expect, it, vi } from 'vitest';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { AssetCacheService } from './asset-cache.service';
import { completeWorldInitialization } from './world-initialization';

describe('world initialization boundary', () => {
  it('settles a real asset cancellation without showing a failure or marking the world ready', async () => {
    let finish!: (gltf: GLTF) => void;
    const spy = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockReturnValueOnce(
      new Promise<GLTF>(resolve => {
        finish = resolve;
      }),
    );
    const assets = new AssetCacheService();
    const ready = vi.fn();
    const failed = vi.fn();
    const initialization = assets.load('/cancelled.glb').then(() => undefined);
    const settled = completeWorldInitialization(initialization, ready, failed);
    assets.dispose();
    finish({ scene: new THREE.Group() } as GLTF);
    await settled;
    expect(ready).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
    spy.mockRestore();
  });
  it('reports genuine failures and only marks successful initialization ready', async () => {
    const ready = vi.fn();
    const failed = vi.fn();
    const error = new Error('broken asset');
    await completeWorldInitialization(Promise.reject(error), ready, failed);
    expect(failed).toHaveBeenCalledWith(error);
    expect(ready).not.toHaveBeenCalled();
    await completeWorldInitialization(Promise.resolve(), ready, failed);
    expect(ready).toHaveBeenCalledOnce();
  });
});
