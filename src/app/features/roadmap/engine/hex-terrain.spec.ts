import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildHexTerrain, organicGroundHeight } from './hex-terrain';
import { genOrganicSectionWorld } from '../domain/world-gen/organic-world';

describe('original hex terrain renderer', () => {
  it('uses cached hex geometry, batches repeated pieces, and releases only owned buffers', async () => {
    const layout = genOrganicSectionWorld(
      {
        id: 'pilot',
        title: 'Pilot',
        description: '',
        order: 1,
        biome: 'japan',
        modules: [
          {
            id: 'a',
            title: 'Node',
            description: '',
            order: 1,
            attachments: [],
            iconKey: 'generic_sword',
          },
        ],
      },
      'course',
    );
    const geometry = new THREE.CylinderGeometry(1.15, 1.15, 0.3, 6),
      material = new THREE.MeshStandardMaterial();
    const releaseGeometry = vi.spyOn(geometry, 'dispose'),
      releaseMaterial = vi.spyOn(material, 'dispose');
    const load = vi.fn(() => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(geometry, material));
      return Promise.resolve(group);
    });
    const result = await buildHexTerrain(layout, 2, Math.sqrt(3), load, vi.fn());
    expect(load.mock.calls.length).toBeLessThan(20);
    const meshes: THREE.Mesh[] = [];
    result.group.traverse(o => {
      if (o instanceof THREE.Mesh) meshes.push(o as THREE.Mesh);
    });
    expect(meshes.some(m => m instanceof THREE.InstancedMesh && m.geometry === geometry)).toBe(
      true,
    );
    expect(result.group.getObjectByName('city-walkable-surface')).toBeDefined();
    expect(result.group.getObjectByName('organic-hex-stairs')).toBeDefined();
    expect(new THREE.Box3().setFromObject(result.group).isEmpty()).toBe(false);
    const tile = layout.tiles[0],
      x = 2 * (tile.q + tile.r / 2),
      z = Math.sqrt(3) * tile.r;
    expect(Number.isFinite(organicGroundHeight(layout, x, z, 2, Math.sqrt(3)))).toBe(true);
    result.dispose();
    result.dispose();
    expect(releaseGeometry).not.toHaveBeenCalled();
    expect(releaseMaterial).not.toHaveBeenCalled();
  });
});
