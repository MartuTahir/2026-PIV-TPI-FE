import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildCemeteryScenery } from './cemetery-scenery';

const land = Array.from({ length: 22 }, (_, i) => ({ x: i * 2, z: Math.sin(i / 4) * 5 }));

describe('Cemetery landscape', () => {
  it('fills the surroundings without placing scenery over playable hexes', () => {
    const scenery = buildCemeteryScenery(land, 2);
    expect(scenery.placements.length).toBeGreaterThan(100);
    expect(new Set(scenery.placements.map(p => p.kind))).toEqual(
      new Set(['district', 'graveyard', 'cypress', 'lantern', 'haunted-tree', 'ruin']),
    );
    for (const p of scenery.placements) {
      for (const tile of land) {
        expect(Math.hypot(p.x - tile.x, p.z - tile.z)).toBeGreaterThan(p.radius + 2.5);
      }
    }
    const ground = scenery.group.getObjectByName('cemetery-ground') as THREE.Mesh;
    expect(new THREE.Box3().setFromObject(ground).getSize(new THREE.Vector3()).x).toBeGreaterThan(
      500,
    );
    expect(scenery.group.children.length).toBeLessThanOrEqual(9);
    const terrain = ground.geometry.getAttribute('position');
    const heights = Array.from({ length: terrain.count }, (_, i) => terrain.getZ(i));
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1);
    expect(scenery.group.getObjectByName('cemetery-spirits')).toBeDefined();
    expect(scenery.group.getObjectByName('cemetery-ground-fog')).toBeDefined();
    scenery.dispose();
  });

  it('is deterministic, freezes ambient motion and releases owned resources once', () => {
    const a = buildCemeteryScenery(land, 2);
    const b = buildCemeteryScenery(land, 2);
    expect(a.placements).toEqual(b.placements);
    const wisps = a.group.getObjectByName('cemetery-fireflies') as THREE.Points;
    const start = Array.from(wisps.geometry.attributes['position'].array);
    a.update(1, true);
    expect(Array.from(wisps.geometry.attributes['position'].array)).toEqual(start);
    a.group.visible = false;
    a.update(1);
    expect(Array.from(wisps.geometry.attributes['position'].array)).toEqual(start);
    a.group.visible = true;
    a.update(1);
    expect(Array.from(wisps.geometry.attributes['position'].array)).not.toEqual(start);
    const released = vi.fn();
    wisps.geometry.addEventListener('dispose', released);
    a.dispose();
    a.dispose();
    expect(released).toHaveBeenCalledTimes(1);
    expect(a.group.children).toHaveLength(0);
    b.dispose();
  });
});
