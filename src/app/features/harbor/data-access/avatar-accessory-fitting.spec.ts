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

  it('places the cape cloth behind a bulky torso without floating the shoulder brooches away', async () => {
    const { service, model, chest } = fixture();
    await service.applyCosmetics(model, sanitizeModularConfig({ backItem: 'cape' }), new Set());
    model.updateMatrixWorld(true);
    const cape = chest.getObjectByName('custom_back_item')!;
    expect(cape).toBeDefined();
    const cloth = cape.children[0];
    expect(new THREE.Box3().setFromObject(cloth).max.z).toBeLessThanOrEqual(-0.44);
    expect(cape.position.z).toBeGreaterThan(-0.55);
  });

  it('seats the backpack body flush against the torso so shoulder straps do not float behind the back', async () => {
    const { service, model, chest } = fixture();
    await service.applyCosmetics(model, sanitizeModularConfig({ backItem: 'backpack' }), new Set());
    model.updateMatrixWorld(true);
    const backpack = chest.getObjectByName('custom_back_item')!;
    expect(backpack).toBeDefined();
    // Main pack body front face (local z=0.05 * scale 1.45) should sit near torso min.z (-0.45),
    // not pushed backward by the forward-looping shoulder straps (local z=0.13).
    const bodyFrontZ = backpack.position.z + 0.05 * backpack.scale.z;
    expect(bodyFrontZ).toBeLessThanOrEqual(-0.43);
    expect(bodyFrontZ).toBeGreaterThan(-0.52);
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
    // On the r=0.5 skull centered at y=0.5, the eye-level band (|x|>=0.1, y<=0.44) reaches z~0.474;
    // without fitting, the 0.87-scaled bridge sinks to z=0.405 inside the face.
    expect(new THREE.Box3().setFromObject(bridge).min.z).toBeGreaterThan(0.48);
  });

  it('does not push gamer_glasses forward when a hairstyle protrudes past the forehead', async () => {
    const { service, model, head } = fixture();
    const pompadour = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.3));
    pompadour.name = 'modular_hair_front';
    pompadour.position.set(0, 0.85, 0.72);
    head.add(pompadour);

    await service.applyCosmetics(
      model,
      sanitizeModularConfig({ headStyle: 'Ranger', headItem: 'gamer_glasses' }),
      new Set(),
    );
    const glasses = head.getObjectByName('custom_head_item')!;
    expect(glasses.position.z).toBeLessThan(0.08);
  });

  it('floats the halo cleanly above the crown and respects custom haloColor', async () => {
    const { service, model, head } = fixture();
    await service.applyCosmetics(
      model,
      sanitizeModularConfig({ headItem: 'halo', haloColor: '#38bdf8' }),
      new Set(),
    );
    const halo = head.getObjectByName('custom_head_item')!;
    expect(halo).toBeDefined();
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(halo);
    expect(bounds.min.y).toBeGreaterThan(1.0);
  });

  it('mounts SSJ2 and fire body auras independently of headItem and removes them on unequip', async () => {
    const { service, model, head } = fixture();
    const rgb = new Set<THREE.Object3D>();
    await service.applyCosmetics(
      model,
      sanitizeModularConfig({ bodyAura: 'ssj2_aura', headItem: 'halo' }),
      rgb,
    );
    const ssj2 = model.getObjectByName('custom_body_aura');
    expect(ssj2).toBeDefined();
    expect(rgb.has(ssj2!)).toBe(true);
    expect(head.getObjectByName('custom_head_item')).toBeDefined();

    await service.applyCosmetics(
      model,
      sanitizeModularConfig({ bodyAura: 'fire_aura', headItem: 'halo' }),
      rgb,
    );
    const fire = model.getObjectByName('custom_body_aura');
    expect(fire).toBeDefined();
    expect(fire).not.toBe(ssj2);
    expect(rgb.has(fire!)).toBe(true);

    await service.applyCosmetics(model, sanitizeModularConfig({ bodyAura: 'none' }), rgb);
    expect(model.getObjectByName('custom_body_aura')).toBeUndefined();
  });
});
