import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { RewardChestDeck } from './reward-chest-deck';
import type { RewardChestArea } from '../domain/world-gen/world-gen';

describe('reward deck ownership', () => {
  it('shares one unit geometry and two materials, releasing each once', () => {
    const area: RewardChestArea = {
      entry: { q: 0, r: 0 },
      chest: { q: 5, r: 0 },
      tiles: [],
      connection: [1, 2, 3].map(q => ({ q, r: 0 })),
      surface: 'wood',
    };
    const deck = new RewardChestDeck(area, (q, r) => [q * 2, r * 1.73], 2, 1.73, 0.5, 0x777777);
    const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
    deck.root.traverse(object => {
      if (object instanceof THREE.Mesh) {
        meshes.push(object as THREE.Mesh<THREE.BufferGeometry, THREE.Material>);
      }
    });
    const geometries = new Set(meshes.map(mesh => mesh.geometry));
    const materials = new Set(meshes.map(mesh => mesh.material));
    expect(meshes.length).toBeGreaterThan(6);
    expect(geometries.size).toBe(1);
    expect(materials.size).toBe(2);
    const spies = [...geometries, ...materials].map(resource => vi.spyOn(resource, 'dispose'));
    new THREE.Scene().add(deck.root);
    deck.dispose();
    expect(deck.root.parent).toBeNull();
    deck.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalledOnce();
  });
});
