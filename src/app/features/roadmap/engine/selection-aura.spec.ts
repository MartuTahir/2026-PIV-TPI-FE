import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { addSelectionAura, animateSelectionAura } from './selection-aura';

describe('selection aura', () => {
  it('stays low around the coast and suppresses flames with reduced motion', () => {
    const group = new THREE.Group();
    addSelectionAura(group, 5);
    expect(group.children).toHaveLength(24);
    animateSelectionAura(group, 1, false);
    for (const flame of group.children) {
      expect(flame.visible).toBe(true);
      expect(flame.position.y).toBeLessThan(2);
      expect(Math.hypot(flame.position.x, flame.position.z)).toBeGreaterThan(5);
    }
    animateSelectionAura(group, 2, true);
    expect(group.children.every(flame => !flame.visible)).toBe(true);
    animateSelectionAura(group, 3, false);
    expect(group.children.every(flame => flame.visible)).toBe(true);
  });
});
