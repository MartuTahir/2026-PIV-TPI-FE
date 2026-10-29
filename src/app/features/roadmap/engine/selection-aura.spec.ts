import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { addSelectionAura, animateSelectionAura } from './selection-aura';

describe('selection aura', () => {
  it('stays low around the coast and suppresses flames with reduced motion', () => {
    const group = new THREE.Group();
    addSelectionAura(group, 5);
    const shells = group.children.filter(child => child.name === 'selection-aura-shell');
    expect(shells).toHaveLength(2);
    const flames = group.children.filter(child => child.name === 'selection-energy');
    expect(flames).toHaveLength(24);
    animateSelectionAura(group, 1, false);
    for (const flame of flames) {
      expect(flame.visible).toBe(true);
      expect(flame.position.y).toBeLessThan(2);
      expect(Math.hypot(flame.position.x, flame.position.z)).toBeGreaterThan(5);
    }
    animateSelectionAura(group, 2, true);
    expect(flames.every(flame => !flame.visible)).toBe(true);
    for (const shell of shells) {
      expect(shell.visible).toBe(true);
      const mesh = shell as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingBox!.max.y).toBeLessThan(3.5);
      expect(mesh.material.uniforms['uMotion'].value).toBe(0);
    }
    animateSelectionAura(group, 3, false);
    expect(group.children.every(flame => flame.visible)).toBe(true);
  });
});
