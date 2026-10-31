import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { NodeBarriers } from './node-barriers';
import type { Biome } from '../domain/world-gen/world-types';

const biomes: Biome[] = [
  'desert',
  'meadow',
  'pirate',
  'snow',
  'lava',
  'space',
  'japan',
  'cyberpunk',
  'zombie',
  'cemetery',
];

function fixture(): {
  scene: THREE.Scene;
  model: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  icon: THREE.Group;
} {
  const scene = new THREE.Scene();
  const model = new THREE.Mesh(new THREE.BoxGeometry(2, 5, 3), new THREE.MeshBasicMaterial());
  model.position.set(7, 2.5, -4);
  const icon = new THREE.Group();
  scene.add(model, icon);
  return { scene, model, icon };
}

describe('thematic node barriers', () => {
  it('shows a muted building silhouette through translucent ice without changing or disposing the source asset', () => {
    const { scene, model } = fixture();
    const originalMaterial = model.material;
    const sourceGeometry = vi.spyOn(model.geometry, 'dispose');
    const barriers = new NodeBarriers(scene);
    barriers.sync('snow', [{ id: 'node', nodeId: 'node', model }], () => false, false);
    const cover = scene.getObjectByName('node-barrier:node')!;
    const silhouette = cover.getObjectByName('barrier-silhouette');
    expect(silhouette).toBeDefined();
    expect(silhouette!.visible).toBe(true);
    const ice = cover.getObjectByName('barrier-ice') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.Material
    >;
    expect(ice).toBeDefined();
    expect(ice.material.transparent).toBe(true);
    expect(ice.material.opacity).toBeLessThan(0.6);
    expect(model.material).toBe(originalMaterial);
    barriers.dispose();
    expect(sourceGeometry).not.toHaveBeenCalled();
    expect(model.visible).toBe(true);
  });
  it('draws cemetery as soft spectral mist rather than a solid rock and freezes its drift in reduced motion', () => {
    const { scene, model } = fixture();
    const barriers = new NodeBarriers(scene);
    barriers.sync('cemetery', [{ id: 'node', nodeId: 'node', model }], () => false, false);
    const mist: THREE.ShaderMaterial[] = [];
    scene.getObjectByName('node-barrier:node')!.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const material = object.material as THREE.Material;
      if (material instanceof THREE.ShaderMaterial) mist.push(material);
    });
    expect(mist.length).toBeGreaterThan(0);
    expect(mist[0].transparent).toBe(true);
    barriers.update(1, new THREE.PerspectiveCamera(), false);
    expect(mist[0].uniforms['uTime'].value).toBe(0);
    barriers.update(1, new THREE.PerspectiveCamera(), true);
    expect(mist[0].uniforms['uTime'].value).toBeGreaterThan(0);
    barriers.dispose();
  });
  it('conceals a blocked building and its active icon, then restores both on unlock', () => {
    const { scene, model, icon } = fixture();
    const barriers = new NodeBarriers(scene);
    const target = { id: 'tower', nodeId: 'tower', model, adornments: [icon] };
    barriers.sync('snow', [target], () => false, false);
    expect(model.visible).toBe(false);
    expect(icon.visible).toBe(false);
    const cover = scene.getObjectByName('node-barrier:tower')!;
    expect(cover).toBeDefined();
    const box = new THREE.Box3().setFromObject(cover);
    expect(box.min.y).toBeLessThanOrEqual(0);
    expect(box.max.y).toBeGreaterThanOrEqual(5);
    expect(box.min.x).toBeLessThan(6);
    expect(box.max.x).toBeGreaterThan(8);
    barriers.sync('snow', [target], () => true, false);
    expect(model.visible).toBe(true);
    expect(icon.visible).toBe(true);
    expect(scene.getObjectByName('node-barrier:tower')).toBeUndefined();
    barriers.dispose();
  });

  it('follows each attachment rule independently of the tower and leaves roads untouched', () => {
    const { scene, model } = fixture();
    const chest = model.clone();
    const road = new THREE.Group();
    scene.add(chest, road);
    const barriers = new NodeBarriers(scene);
    barriers.sync(
      'meadow',
      [
        { id: 'tower', nodeId: 'tower', model },
        { id: 'chest', nodeId: 'content', model: chest },
      ],
      id => id === 'content',
      false,
    );
    expect(model.visible).toBe(false);
    expect(chest.visible).toBe(true);
    expect(road.visible).toBe(true);
    barriers.dispose();
  });

  it('uses ten different barrier constructions and keeps the lock visible without motion or FX', () => {
    const constructions = new Set<string>();
    for (const biome of biomes) {
      const { scene, model } = fixture();
      const barriers = new NodeBarriers(scene);
      barriers.sync(biome, [{ id: 'node', nodeId: 'node', model }], () => false, false);
      const cover = scene.getObjectByName('node-barrier:node')!;
      constructions.add(cover.userData['theme'] as string);
      expect(cover.getObjectByName('barrier-lock')).toBeDefined();
      const before = cover.scale.clone();
      barriers.update(10, new THREE.PerspectiveCamera(), false);
      expect(cover.scale.equals(before)).toBe(true);
      expect(model.visible).toBe(false);
      barriers.dispose();
    }
    expect(constructions.size).toBe(10);
  });

  it('reuses locked covers across refreshes and releases only its own resources once', () => {
    const { scene, model } = fixture();
    const sharedGeometry = vi.spyOn(model.geometry, 'dispose');
    const sharedMaterial = vi.spyOn(model.material, 'dispose');
    const barriers = new NodeBarriers(scene);
    const targets = [{ id: 'node', nodeId: 'node', model }];
    barriers.sync('lava', targets, () => false, true);
    const cover = scene.getObjectByName('node-barrier:node')!;
    const mesh = cover.getObjectByProperty('isMesh', true) as THREE.Mesh;
    const geometryDispose = vi.spyOn(mesh.geometry, 'dispose');
    barriers.sync('lava', targets, () => false, true);
    expect(scene.getObjectByName('node-barrier:node')).toBe(cover);
    barriers.dispose();
    barriers.dispose();
    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(sharedGeometry).not.toHaveBeenCalled();
    expect(sharedMaterial).not.toHaveBeenCalled();
    expect(model.visible).toBe(true);
  });

  it('finishes the unlock transition and handles relocking and biome replacement', () => {
    const { scene, model } = fixture();
    const barriers = new NodeBarriers(scene);
    const targets = [{ id: 'node', nodeId: 'node', model }];
    barriers.sync('space', targets, () => false, true);
    barriers.sync('space', targets, () => true, true);
    expect(model.visible).toBe(true);
    barriers.update(0.2, new THREE.PerspectiveCamera(), true);
    barriers.sync('space', targets, () => false, true);
    expect(model.visible).toBe(false);
    barriers.sync('japan', targets, () => false, false);
    expect(scene.getObjectByName('node-barrier:node')!.userData['theme']).toBe('japan');
    barriers.sync('japan', targets, () => true, true);
    barriers.update(1, new THREE.PerspectiveCamera(), true);
    expect(scene.getObjectByName('node-barrier:node')).toBeUndefined();
    barriers.dispose();
  });
});
