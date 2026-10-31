import * as THREE from 'three';
import { LAVA_KIT } from '../domain/world-gen/lava-kit';

const FOOTPRINTS = new Map<string, number>([
  [LAVA_KIT.annex, 1.6],
  [LAVA_KIT.tower, 1.9],
  [LAVA_KIT.castle, 3.2],
]);

export const isLavaBuilding = (model: string): boolean => FOOTPRINTS.has(model);

/** Keep the layout transform intact; normalize the supplied GLB inside one idempotent wrapper. */
export function fitLavaBuilding(group: THREE.Group, model: string): void {
  const footprint = FOOTPRINTS.get(model);
  if (!footprint) return;
  let fitted = group.children.find(child => child.name === 'lava-building-fit');
  if (!fitted) {
    fitted = new THREE.Group();
    fitted.name = 'lava-building-fit';
    fitted.add(...group.children.slice());
    // Measure before attaching to the caller: world rotation/scale must not affect normalization.
    const size = new THREE.Box3().setFromObject(fitted).getSize(new THREE.Vector3());
    const width = Math.max(size.x, size.z);
    if (width > 0 && Number.isFinite(width)) fitted.scale.setScalar(footprint / width);
    fitted.rotation.y = Math.PI;
    group.add(fitted);
  }
  group.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return;
  const spot = group.getWorldPosition(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const correction = new THREE.Vector3(
    spot.x - center.x,
    spot.y + 0.02 - box.min.y,
    spot.z - center.z,
  );
  correction.applyMatrix3(new THREE.Matrix3().setFromMatrix4(group.matrixWorld).invert());
  if (correction.lengthSq() > 1e-20) fitted.position.add(correction);
}
