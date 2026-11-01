import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LAVA_KIT } from '../domain/world-gen/lava-kit';
import { fitLavaBuilding } from './lava-buildings';

describe('lava building placement', () => {
  it.each([
    [LAVA_KIT.annex, 1.6],
    [LAVA_KIT.tower, 1.9],
    [LAVA_KIT.castle, 3.2],
  ] as const)(
    'fits %s to its footprint and seats an off-center base without cumulative scaling',
    (model, width) => {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(6, 8, 10));
      mesh.position.set(3, -1, -4);
      group.add(mesh);
      group.position.set(12, 2, -6);
      fitLavaBuilding(group, model);
      const box = new THREE.Box3().setFromObject(group);
      const size = box.getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.z)).toBeCloseTo(width);
      expect(box.min.y).toBeCloseTo(2.02);
      expect(box.getCenter(new THREE.Vector3()).x).toBeCloseTo(12);
      expect(box.getCenter(new THREE.Vector3()).z).toBeCloseTo(-6);
      fitLavaBuilding(group, model);
      expect(new THREE.Box3().setFromObject(group)).toEqual(box);
      group.position.set(4, 1, 7);
      group.rotation.y = Math.PI / 3;
      fitLavaBuilding(group, model);
      const moved = new THREE.Box3().setFromObject(group);
      expect(moved.min.y).toBeCloseTo(1.02);
      expect(moved.getCenter(new THREE.Vector3()).x).toBeCloseTo(4);
      expect(moved.getCenter(new THREE.Vector3()).z).toBeCloseTo(7);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
  );

  it('does not wrap or modify buildings from another biome', () => {
    const group = new THREE.Group();
    const child = new THREE.Group();
    group.add(child);
    fitLavaBuilding(group, 'toString');
    expect(group.children).toEqual([child]);
    expect(group.scale.toArray()).toEqual([1, 1, 1]);
  });
});
