// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { SNOW_KIT } from '../../src/app/features/roadmap/domain/world-gen/snow-kit.ts';
import {
  fitSnowBuilding,
  stripSnowBuildingScenery,
} from '../../src/app/features/roadmap/engine/snow-buildings.ts';
import { batchDesertBuilding } from '../../src/app/features/roadmap/engine/desert-buildings.ts';

function meshStats(group) {
  let meshes = 0;
  let triangles = 0;
  group.traverse(object => {
    if (!object.isMesh) return;
    meshes++;
    triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
  });
  return { meshes, triangles };
}

/** Validate the shipped files, not synthetic boxes: packaging and semantic mesh names are contracts. */
describe('shipped snow buildings', () => {
  it.each([
    [SNOW_KIT.annex, 1.92],
    [SNOW_KIT.tower, 2.28],
    [SNOW_KIT.castle, 3.84],
  ])('loads, cleans, batches and seats %s without damaging its source', async (url, width) => {
    const bytes = readFileSync(`src${url}`);
    expect(bytes.readUInt32LE(0)).toBe(0x46546c67); // glTF binary header
    expect(bytes.readUInt32LE(4)).toBe(2);
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const gltf = await new GLTFLoader().parseAsync(data, '');
    expect(gltf.animations).toHaveLength(0);
    const source = gltf.scene;
    const original = meshStats(source);
    const model = source.clone(true);
    const geometries = new Set();
    const materials = new Set();
    const own = group =>
      group.traverse(object => {
        if (!object.isMesh) return;
        geometries.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material])
          materials.add(material);
      });
    own(source);
    try {
      stripSnowBuildingScenery(model, url);
      const architecture = meshStats(model);
      expect(architecture.meshes).toBeGreaterThan(100);
      expect(architecture.meshes).toBeLessThan(original.meshes);
      model.traverse(object => expect(/^(Isla|Puente|Grua)_/.test(object.name)).toBe(false));
      expect(meshStats(source)).toEqual(original);
      batchDesertBuilding(model);
      own(model);
      const batched = meshStats(model);
      expect(batched.triangles).toBe(architecture.triangles);
      expect(batched.meshes).toBeLessThan(20);
      fitSnowBuilding(model, url, 0.5);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.z)).toBeCloseTo(width, 4);
      const support = model
        .getObjectByName('snow-building-fit')
        .localToWorld(new THREE.Vector3(0, 0.075, 0));
      expect(support.y).toBeCloseTo(0.48);
      expect(bounds.getCenter(new THREE.Vector3()).x).toBeCloseTo(0);
      expect(bounds.getCenter(new THREE.Vector3()).z).toBeCloseTo(0);
      fitSnowBuilding(model, url, 0.5);
      expect(new THREE.Box3().setFromObject(model)).toEqual(bounds);
    } finally {
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
    }
  });
});
