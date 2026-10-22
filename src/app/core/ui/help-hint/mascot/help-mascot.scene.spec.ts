import * as THREE from 'three';

import { createFlyingOwl, enhancePetMaterial, ProceduralAnimTick } from './help-mascot.scene';

describe('help mascot scene helpers', () => {
  describe('createFlyingOwl', () => {
    it('builds the procedural owl with an updateAnim hook that respects flapBoost and lookFixed', () => {
      const owl = createFlyingOwl(THREE);
      const tick = owl.userData['updateAnim'] as ProceduralAnimTick | undefined;

      expect(owl.name).toBe('pet_owl');
      expect(typeof tick).toBe('function');

      owl.userData['flapBoost'] = 1.9;
      owl.userData['lookFixed'] = 0.5;
      tick!(1.2, 0.05);

      expect(owl.userData['lookTarget']).toBe(0.5);
    });
  });

  describe('enhancePetMaterial', () => {
    it('paints robot variant A in blue and variant B in red without mutating the source material', () => {
      const source = new THREE.MeshStandardMaterial({ color: 0x000000 });
      source.name = 'Robot_Main';
      const meshA = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), source);
      const meshB = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), source);

      enhancePetMaterial('robot', meshA, 'A');
      enhancePetMaterial('robot', meshB, 'B');

      expect(source.color.getHex()).toBe(0x000000);
      expect(meshA.material.color.getHex()).toBe(0x3b82f6);
      expect(meshB.material.color.getHex()).toBe(0xef4444);
    });

    it('makes ghost primary material translucent so MaterialFade can fade it', () => {
      const mat = new THREE.MeshStandardMaterial({ color: 0x000000 });
      mat.name = 'Ghost_Primary';
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);

      enhancePetMaterial('ghost', mesh);

      expect(mesh.material.transparent).toBe(true);
      expect(mesh.material.opacity).toBeCloseTo(0.9);
    });
  });
});
