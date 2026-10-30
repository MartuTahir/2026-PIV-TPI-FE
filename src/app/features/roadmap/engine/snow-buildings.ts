import * as THREE from 'three';
import { SNOW_KIT } from '../domain/world-gen/snow-kit';

const FOOTPRINTS = new Map<string, number>([
  [SNOW_KIT.annex, 1.6],
  [SNOW_KIT.tower, 1.9],
  [SNOW_KIT.castle, 3.2],
]);

export const isSnowBuilding = (model: string): boolean => FOOTPRINTS.has(model);

/** Normalize within a wrapper so layout coordinates, rotation and scale remain authoritative. */
export function fitSnowBuilding(group: THREE.Group, model: string): void {
  const footprint = FOOTPRINTS.get(model);
  if (!footprint) return;
  let fitted = group.children.find(child => child.name === 'snow-building-fit');
  if (!fitted) {
    fitted = new THREE.Group();
    fitted.name = 'snow-building-fit';
    fitted.add(...group.children.slice());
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
