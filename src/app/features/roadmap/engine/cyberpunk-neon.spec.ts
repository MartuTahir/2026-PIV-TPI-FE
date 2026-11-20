import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildNeonOutlines } from './cyberpunk-neon';
import type { WorldLayout } from '../domain/world-gen/world-gen';

describe('elevated cyberpunk hex outlines', () => {
  it('keeps the neon borders on the raised hex surface', () => {
    const context = {
      scene: new THREE.Scene(),
      layout: { tiles: [{ q: 0, r: 0 }], roads: [], islets: [] } as unknown as WorldLayout,
      ax: (q: number, r: number): [number, number] => [2 * (q + r / 2), Math.sqrt(3) * r],
      radius: 1.15,
      tileTop: 0.15,
      groundHeight: (): number => 3,
    };
    const result = buildNeonOutlines(context);
    const bounds = new THREE.Box3().setFromObject(context.scene);
    expect(bounds.min.y).toBeGreaterThan(3);
    expect(result.objs.length).toBeGreaterThan(0);
    result.objs.forEach(object => {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => material.dispose());
    });
  });
});
