import { Injectable } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

@Injectable({
  providedIn: 'root',
})
export class AssetCacheService {
  private disposed = false;
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, THREE.Group>();
  private readonly clipCache = new Map<string, THREE.AnimationClip[]>();
  private readonly inFlightLoads = new Map<string, Promise<THREE.Group>>();
  private readonly inFlightClips = new Map<string, Promise<THREE.AnimationClip[]>>();

  private normalizeUrl(url: string): string {
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/')) {
      return url;
    }
    return '/' + url;
  }

  async load(url: string): Promise<THREE.Group> {
    const normUrl = this.normalizeUrl(url);
    const hit = this.cache.get(normUrl);
    if (hit) {
      return SkeletonUtils.clone(hit) as THREE.Group;
    }
    let pending = this.inFlightLoads.get(normUrl);
    if (!pending) {
      pending = this.loader
        .loadAsync(normUrl)
        .then(gltf => {
          this.inFlightLoads.delete(normUrl);
          if (this.disposed) return gltf.scene;
          this.cache.set(normUrl, gltf.scene);
          return gltf.scene;
        })
        .catch(err => {
          this.inFlightLoads.delete(normUrl);
          throw err;
        });
      this.inFlightLoads.set(normUrl, pending);
    }
    const scene = await pending;
    return SkeletonUtils.clone(scene) as THREE.Group;
  }

  async loadClips(url: string): Promise<THREE.AnimationClip[]> {
    const normUrl = this.normalizeUrl(url);
    const hit = this.clipCache.get(normUrl);
    if (hit) return hit;
    let pending = this.inFlightClips.get(normUrl);
    if (!pending) {
      pending = this.loader
        .loadAsync(normUrl)
        .then(gltf => {
          this.inFlightClips.delete(normUrl);
          if (this.disposed) return gltf.animations;
          this.clipCache.set(normUrl, gltf.animations);
          return gltf.animations;
        })
        .catch(() => {
          this.inFlightClips.delete(normUrl);
          return [];
        });
      this.inFlightClips.set(normUrl, pending);
    }
    return pending;
  }

  dispose(): void {
    this.disposed = true;
    for (const group of this.cache.values()) {
      group.traverse(obj => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach(m => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        }
      });
    }
    this.cache.clear();
    this.clipCache.clear();
    this.inFlightLoads.clear();
    this.inFlightClips.clear();
  }
}
