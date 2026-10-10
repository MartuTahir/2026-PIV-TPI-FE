/** A point on the ground plane (world units). */
export interface GroundPoint {
  x: number;
  z: number;
}

/** A circular obstacle the character cannot step into (a tower, a chest). */
export interface GroundCircle extends GroundPoint {
  r: number;
}

/** Candidate points tried around the target, one every 30°. */
const TRIES = 12;

/**
 * Where the character can stand at `ring` from `center`: the first candidate that `isFree`
 * accepts, starting on the side that faces `from` and turning both ways from there, so the walk
 * does not go round the target. Null when none of them is free.
 */
export function standSpot(
  center: GroundPoint,
  ring: number,
  from: GroundPoint,
  isFree: (p: GroundPoint) => boolean,
): GroundPoint | null {
  const facing = Math.atan2(from.z - center.z, from.x - center.x);
  for (let i = 0; i < TRIES; i++) {
    // 0, +1, -1, +2, -2, ... steps away from the facing side
    const step = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
    const angle = facing + (step * 2 * Math.PI) / TRIES;
    const p = { x: center.x + Math.cos(angle) * ring, z: center.z + Math.sin(angle) * ring };
    if (isFree(p)) return p;
  }
  return null;
}

/**
 * Whether a point falls inside any obstacle, each one grown by `pad` (the character's own radius:
 * the collision pushes the character out to `r + pad`, so a point closer than that is never reached).
 */
export function insideAny(p: GroundPoint, circles: readonly GroundCircle[], pad: number): boolean {
  return circles.some(c => Math.hypot(p.x - c.x, p.z - c.z) < c.r + pad);
}
