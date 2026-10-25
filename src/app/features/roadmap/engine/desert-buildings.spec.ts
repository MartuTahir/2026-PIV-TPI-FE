import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIOME_BUILDINGS } from '../domain/world-gen/world-gen';
import { DESERT_KIT } from '../domain/world-gen/desert-kit';
import { fitDesertBuilding, batchDesertBuilding } from './desert-buildings';

describe('desert buildings', () => {
  it('uses the western assets for annexes, challenges and the final building', () => {
    expect(BIOME_BUILDINGS.desert).toMatchObject({
      tower: { model: DESERT_KIT.tower },
      annexes: [DESERT_KIT.annex],
      castle: DESERT_KIT.castle,
      castleScale: 1,
    });
  });

  it('centres rotated off-origin buildings and seats their lowest point on the tile', () => {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 5, 6));
    mesh.position.set(3, 2, -4);
    group.add(mesh);
    group.position.set(12, 0, -6);
    group.rotation.y = Math.PI / 3;
    fitDesertBuilding(group, DESERT_KIT.annex);
    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    expect(center.x).toBeCloseTo(12);
    expect(center.z).toBeCloseTo(-6);
    expect(box.min.y).toBeCloseTo(0.02);
    expect(group.rotation.y).toBeCloseTo(Math.PI / 3 + Math.PI);
  });

  it('batches static colours without changing shape, shading or cached source resources', () => {
    const group = new THREE.Group();
    const geometry = new THREE.BoxGeometry(1, 2, 3);
    const red = new THREE.MeshStandardMaterial({ color: 'red', roughness: 0.85 });
    const blue = new THREE.MeshStandardMaterial({ color: 'blue', roughness: 0.85 });
    const a = new THREE.Mesh(geometry, red);
    const b = new THREE.Mesh(geometry, blue);
    b.position.x = 4;
    group.add(a, b);
    const bounds = new THREE.Box3().setFromObject(group);
    batchDesertBuilding(group);
    const meshes: THREE.Mesh[] = [];
    group.traverse(o => {
      if (o instanceof THREE.Mesh) meshes.push(o as THREE.Mesh);
    });
    expect(meshes).toHaveLength(1);
    expect(new THREE.Box3().setFromObject(group)).toEqual(bounds);
    const material = meshes[0].material as THREE.MeshStandardMaterial;
    expect(material.color.getHex()).toBe(0xffffff);
    expect(material.vertexColors).toBe(true);
    expect(material.roughness).toBe(0.85);
    const colours = meshes[0].geometry.getAttribute('color');
    expect(colours.getX(0)).toBe(1);
    expect(colours.getZ(colours.count - 1)).toBe(1);
    expect(geometry.getAttribute('color')).toBeUndefined();
    expect(red.vertexColors).toBe(false);
  });
});
