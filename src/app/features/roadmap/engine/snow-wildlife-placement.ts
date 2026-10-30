import * as THREE from 'three';

/** Six-unit rink plus the animated silhouettes and a two-unit margin. */
export const SNOW_POND_CLEARANCE = 8;

export function findSnowPonds(
  cx: number,
  cz: number,
  radius: number,
  obstacles: readonly THREE.Box3[],
): THREE.Vector2[] {
  const ponds: THREE.Vector2[] = [];
  const footprints = obstacles
    .filter(b => !b.isEmpty())
    .map(
      b => new THREE.Box2(new THREE.Vector2(b.min.x, b.min.z), new THREE.Vector2(b.max.x, b.max.z)),
    );
  for (let slot = 0; slot < 3; slot++) {
    let found = false;
    for (const offset of [10, 17, 24]) {
      for (let step = 0; step < 96; step++) {
        const angle = (slot * Math.PI * 2) / 3 + 0.4 + (step * Math.PI * 2) / 96;
        const point = new THREE.Vector2(
          cx + Math.cos(angle) * (radius + offset),
          cz + Math.sin(angle) * (radius + offset),
        );
        if (footprints.some(b => b.distanceToPoint(point) < SNOW_POND_CLEARANCE)) continue;
        if (ponds.some(p => p.distanceTo(point) < SNOW_POND_CLEARANCE * 2)) continue;
        ponds.push(point);
        found = true;
        break;
      }
      if (found) break;
    }
  }
  return ponds;
}
