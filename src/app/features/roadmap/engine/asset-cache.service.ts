import { Injectable } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { batchDesertBuilding } from './desert-buildings';

@Injectable({
  providedIn: 'root',
})
export class AssetCacheService {
  private disposed = false;
  private generation = 0;
  private ownsThreeCache = false;
  private readonly loader = new GLTFLoader();
  private readonly gltfCache = new Map<string, GLTF>();
  private readonly inFlightGltfs = new Map<string, Promise<GLTF>>();
  private readonly cache = new Map<string, THREE.Group>();
  private readonly clipCache = new Map<string, THREE.AnimationClip[]>();

  private normalizeUrl(url: string): string {
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/')) {
      return url;
    }
    return '/' + url;
  }

  private loadGltf(url: string): Promise<GLTF> {
    this.disposed = false;
    const generation = this.generation;
    if (!THREE.Cache.enabled) {
      // Separate GLTFs often reference the same .bin or texture URL. Share those dependencies too.
      THREE.Cache.enabled = true;
      this.ownsThreeCache = true;
    }

    const hit = this.gltfCache.get(url);
    if (hit) return Promise.resolve(hit);
    let pending = this.inFlightGltfs.get(url);
    if (!pending) {
      pending = this.loader
        .loadAsync(url)
        .then(gltf => {
          if (this.inFlightGltfs.get(url) === pending) this.inFlightGltfs.delete(url);
          if (generation === this.generation && !this.disposed) this.gltfCache.set(url, gltf);
          return gltf;
        })
        .catch(error => {
          if (this.inFlightGltfs.get(url) === pending) this.inFlightGltfs.delete(url);
          throw error;
        });
      this.inFlightGltfs.set(url, pending);
    }
    return pending;
  }

  async load(url: string): Promise<THREE.Group> {
    const normUrl = this.normalizeUrl(url);
    const generation = this.generation;
    const hit = this.cache.get(normUrl);
    if (hit) {
      return SkeletonUtils.clone(hit) as THREE.Group;
    }
    const gltf = await this.loadGltf(normUrl);
    if (generation === this.generation && !this.disposed) this.cache.set(normUrl, gltf.scene);
    return SkeletonUtils.clone(gltf.scene) as THREE.Group;
  }

  async loadClips(url: string): Promise<THREE.AnimationClip[]> {
    const normUrl = this.normalizeUrl(url);
    const generation = this.generation;
    const hit = this.clipCache.get(normUrl);
    if (hit) return hit;
    try {
      const gltf = await this.loadGltf(normUrl);
      if (generation === this.generation && !this.disposed) {
        this.clipCache.set(normUrl, gltf.animations);
      }
      return gltf.animations;
    } catch {
      return [];
    }
  }

  async loadDesertBuilding(url: string): Promise<THREE.Group> {
    const normUrl = this.normalizeUrl(url);
    const generation = this.generation;
    const key = `western:${normUrl}`;
    const cached = this.cache.get(key);
    if (cached) return cached.clone(true);
    const gltf = await this.loadGltf(normUrl);
    if (generation !== this.generation || this.disposed) return gltf.scene.clone(true);
    // Recheck after awaiting: concurrent annexes must share one set of merged buffers.
    let model = this.cache.get(key);
    if (!model) {
      model = gltf.scene.clone(true);
      batchDesertBuilding(model);
      this.cache.set(key, model);
    }
    return model.clone(true);
  }

  dispose(): void {
    this.generation++;
    this.disposed = true;
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const groups = [
      ...this.cache.values(),
      ...[...this.gltfCache.values()].map(gltf => gltf.scene),
    ];
    for (const group of groups) {
      group.traverse(obj => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          geometries.add(mesh.geometry);
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach(m => materials.add(m));
          } else {
            materials.add(mesh.material);
          }
        }
      });
    }
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    this.cache.clear();
    this.gltfCache.clear();
    this.clipCache.clear();
    this.inFlightGltfs.clear();
    if (this.ownsThreeCache) {
      THREE.Cache.clear();
      THREE.Cache.enabled = false;
      this.ownsThreeCache = false;
    }
  }
}
