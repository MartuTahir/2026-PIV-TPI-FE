import { TestBed } from '@angular/core/testing';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { sanitizeModularConfig } from './avatar-config';
import { AvatarModularService } from './avatar-modular.service';
import { accessorySurfaceBounds } from './avatar-accessory-fit';

interface CosmeticsAccess {
  applyCosmetics(
    model: THREE.Group,
    config: ReturnType<typeof sanitizeModularConfig>,
    rgb: Set<THREE.Object3D>,
  ): Promise<void>;
}

function fixture(): {
  service: CosmeticsAccess;
  model: THREE.Group;
  head: THREE.Bone;
  chest: THREE.Bone;
} {
  TestBed.configureTestingModule({
    providers: [
      provideSpanishI18n(),
      {
        provide: TokenStoreService,
        useValue: { userId: (): null => null, hasAnyRole: (): boolean => false },
      },
    ],
  });
  const service = TestBed.inject(AvatarModularService) as unknown as CosmeticsAccess;
  const model = new THREE.Group();
  const head = new THREE.Bone();
  head.name = 'head';
  const chest = new THREE.Bone();
  chest.name = 'chest';
  model.add(head, chest);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16));
  skull.name = 'modular_head';
  skull.position.y = 0.5;
  head.add(skull);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.9));
  torso.name = 'Knight_Body';
  chest.add(torso);
  return { service, model, head, chest };
}

describe('avatar accessory surface clearance', () => {
  it('measures a skinned head in bone units when the preview scales the model to 0.32', () => {
    const model = new THREE.Group();
    const head = new THREE.Bone();
    model.add(head);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute(
      'skinIndex',
      new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4),
    );
    const weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) weights[i * 4] = 1;
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    const mesh = new THREE.SkinnedMesh(geometry);
    mesh.name = 'modular_head';
    model.add(mesh);
    mesh.bind(new THREE.Skeleton([head]));
    model.scale.setScalar(0.32);

    const box = accessorySurfaceBounds(model, head, name => name === 'modular_head');
    expect(box.min.x).toBeCloseTo(-0.5);
    expect(box.max.y).toBeCloseTo(0.5);
  });

  it('hides the native Ranger quiver while a back item is equipped and restores it on unequip', async () => {
    const { service, model } = fixture();
    const quiver = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.2));
    quiver.name = 'Ranger_Quiver';
    model.add(quiver);

    await service.applyCosmetics(model, sanitizeModularConfig({ backItem: 'cape' }), new Set());
    expect(quiver.visible).toBe(false);
    await service.applyCosmetics(model, sanitizeModularConfig({ backItem: 'none' }), new Set());
    expect(quiver.visible).toBe(true);
  });

  it('places every part of the cape behind a bulky torso instead of through its surface', async () => {
    const { service, model, chest } = fixture();
    await service.applyCosmetics(model, sanitizeModularConfig({ backItem: 'cape' }), new Set());
    model.updateMatrixWorld(true);
    const cape = chest.getObjectByName('custom_back_item');
    expect(cape).toBeDefined();
    const bounds = new THREE.Box3().setFromObject(cape!);
    expect(bounds.max.z).toBeLessThanOrEqual(-0.47);
  });

  it('keeps the glasses bridge in front of the face even with a smaller Mannequin accessory scale', async () => {
    const { service, model, head } = fixture();
    await service.applyCosmetics(
      model,
      sanitizeModularConfig({ headStyle: 'Mannequin', headItem: 'gamer_glasses' }),
      new Set(),
    );
    const glasses = head.getObjectByName('custom_head_item')!;
    model.updateMatrixWorld(true);
    const bridge = glasses.children[4];
    expect(new THREE.Box3().setFromObject(bridge).min.z).toBeGreaterThan(0.5);
  });

  it('fits the propeller dome outside the upper head rather than hiding its panels inside it', async () => {
    const { service, model, head } = fixture();
    await service.applyCosmetics(
      model,
      sanitizeModularConfig({ headItem: 'propeller_hat' }),
      new Set(),
    );
    const hat = head.getObjectByName('custom_head_item')!;
    model.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 0.95, 2), new THREE.Vector3(0, 0, -1));
    const domeHits = ray.intersectObjects(hat.children.slice(0, 4), true);
    expect(domeHits.length).toBeGreaterThan(0);
    // A radius-0.5 skull centred at y=0.5 reaches z=0.218 here.
    expect(domeHits[0].point.z).toBeGreaterThan(0.24);
  });
});
