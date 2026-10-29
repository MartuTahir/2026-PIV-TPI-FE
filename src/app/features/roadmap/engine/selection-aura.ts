import * as THREE from 'three';

export const SELECTION_GOLD = 0xf6ce65;

/** Short tapered tongues of energy outside the coast, leaving the island's centre clear. */
export function addSelectionAura(
  group: THREE.Group,
  radius: number,
  radiusAt: (angle: number) => number = () => radius,
): void {
  const shape = new THREE.Shape();
  shape.moveTo(-0.26, 0);
  shape.quadraticCurveTo(-0.36, 0.65, 0.1, 1.8);
  shape.quadraticCurveTo(0.04, 0.85, 0.28, 0);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  const material = new THREE.MeshBasicMaterial({
    color: SELECTION_GOLD,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const flame = new THREE.Mesh(geometry, material);
    flame.name = 'selection-energy';
    const distance = radiusAt(angle) + 0.65;
    flame.position.set(Math.cos(angle) * distance, 0.35, Math.sin(angle) * distance);
    flame.rotation.y = -angle + Math.PI / 2;
    flame.userData['phase'] = i * 2.4;
    group.add(flame);
  }
}

export function animateSelectionAura(
  group: THREE.Group,
  time: number,
  reducedMotion: boolean,
): void {
  for (const flame of group.children) {
    if (flame.name !== 'selection-energy') continue;
    flame.visible = !reducedMotion;
    if (reducedMotion) continue;
    const phase = flame.userData['phase'] as number;
    flame.scale.y = 0.6 + (Math.sin(time * 3 + phase) + 1) * 0.2;
    flame.position.y = 0.35 + (Math.sin(time * 2 + phase) + 1) * 0.15;
  }
}
