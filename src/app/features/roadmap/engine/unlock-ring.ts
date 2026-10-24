import * as THREE from 'three';

/** How long the unlocked target pulses its ring before the celebration ends (2-3 s). */
export const UNLOCK_PULSE_SECONDS = 2.6;
/** How long the camera takes to reach the target of an unlock. */
export const UNLOCK_TRAVEL_SECONDS = 0.9;

/** Green of the unlock ring: the same in both worlds, never the only signal (there is a sign). */
const RING_COLOR = 0x22c55e;

/** Blue of the selection ring: an element that stays selected keeps it, in both worlds. */
const SELECTION_RING_COLOR = 0x38bdf8;

/** Green ring on the base of an unlocked target, pulsing while the sign is on screen. */
export interface UnlockRing {
  readonly mesh: THREE.Mesh;
  /** Seconds it has been pulsing. */
  life: number;
}

/** Blue ring on the base of the selected element; it stays while the selection does. */
export interface SelectionRing {
  readonly mesh: THREE.Mesh;
}

/**
 * Size and opacity of the ring at `progress` (0 at its start, 1 at its end): two slow pulses and a
 * fade at the very end. Motion is decorative: `prefers-reduced-motion` keeps the ring (it is the
 * mark of the unlocked target) but the world can draw it without the camera trip.
 */
export function unlockRingPulse(progress: number): { scale: number; opacity: number } {
  const clamped = Math.min(1, Math.max(0, progress));
  const beat = 0.5 - 0.5 * Math.cos(clamped * Math.PI * 4);
  const scale = 1 + 0.18 * beat;
  const opacity = clamped < 0.8 ? 0.9 : 0.9 * (1 - (clamped - 0.8) / 0.2);
  return { scale, opacity: Math.max(0, opacity) };
}

/** Creates the ring lying on the ground at `point`; it must be added to the scene by the caller. */
export function createUnlockRing(point: THREE.Vector3, radius: number): UnlockRing {
  const mesh = groundRing(point, radius, RING_COLOR, 0.9);
  return { mesh, life: 0 };
}

/**
 * Creates the persistent selection ring at `point`; it must be added to the scene by the caller and
 * disposed with `disposeSelectionRing`. It does not pulse: the selection stays until it changes.
 */
export function createSelectionRing(point: THREE.Vector3, radius: number): SelectionRing {
  const mesh = groundRing(point, radius, SELECTION_RING_COLOR, 0.85);
  mesh.scale.set(1.05, 1.05, 1.05);
  return { mesh };
}

/** Thin ring lying on the ground, centred at `point`. */
function groundRing(
  point: THREE.Vector3,
  radius: number,
  color: number,
  opacity: number,
): THREE.Mesh {
  const geometry = new THREE.RingGeometry(radius * 0.86, radius, 48);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(point.x, point.y + 0.07, point.z);
  mesh.renderOrder = 26;
  return mesh;
}

/** Advances the pulse; returns true once the ring finished its time. */
export function advanceUnlockRing(ring: UnlockRing, dt: number): boolean {
  ring.life += dt;
  const { scale, opacity } = unlockRingPulse(ring.life / UNLOCK_PULSE_SECONDS);
  ring.mesh.scale.set(scale, scale, scale);
  (ring.mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
  return ring.life >= UNLOCK_PULSE_SECONDS;
}

/** Releases the ring and takes it out of its scene. */
export function disposeUnlockRing(ring: UnlockRing): void {
  disposeGroundRing(ring.mesh);
}

/** Releases the selection ring and takes it out of its scene. */
export function disposeSelectionRing(ring: SelectionRing): void {
  disposeGroundRing(ring.mesh);
}

/** Releases a ring mesh built by this module. */
function disposeGroundRing(mesh: THREE.Mesh): void {
  mesh.removeFromParent();
  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
}

/**
 * Screen position (canvas pixels) of a world point, to anchor the DOM sign over its target.
 * Null when the point is behind the camera or outside its frustum.
 */
export function projectToCanvas(
  camera: THREE.PerspectiveCamera,
  point: THREE.Vector3,
  width: number,
  height: number,
): { x: number; y: number } | null {
  if (width <= 0 || height <= 0) return null;
  const projected = point.clone().project(camera);
  if (projected.z < -1 || projected.z > 1) return null;
  return {
    x: Math.round((projected.x * 0.5 + 0.5) * width),
    y: Math.round((-projected.y * 0.5 + 0.5) * height),
  };
}
