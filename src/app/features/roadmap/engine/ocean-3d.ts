import * as THREE from 'three';

/**
 * Independent low-poly ocean that replaces the store table under the map.
 * Pure geometry + math (no renderer access), so it stays unit-testable like
 * the rest of the procedural scenery. It sits above the hex water tiles and
 * acts as the single visible water surface.
 */

/** Height of the ocean surface, between the sand and water hex levels. */
export const OCEAN_Y = -0.2;

/** Edge length of the square plane; the fog hides the rim. */
export const OCEAN_SPAN = 160;

/** Grid resolution; coarse on purpose to keep the low-poly look. */
export const OCEAN_SEGMENTS = 48;

/** Radial color bands, as fractions of the half-span. */
const SHORE_BAND_END = 0.45;
const MID_BAND_END = 0.75;

/** Per-vertex palette of the pirate sea. */
export interface OceanPalette {
  shore: number;
  mid: number;
  deep: number;
}

export const PIRATE_OCEAN_PALETTE: OceanPalette = {
  shore: 0x7fd4f2,
  mid: 0x1fb6c9,
  deep: 0x0a6b7d,
};

export const MEADOW_LAKE_PALETTE: OceanPalette = {
  shore: 0x4dd8e6,
  mid: 0x1a98c7,
  deep: 0x0c5478,
};

/** Live ocean instance owned by the 3D service. */
export interface Ocean {
  mesh: THREE.Mesh;
  update: (t: number) => void;
}

/**
 * Gentle idle swell: two crossing trains plus a slow diagonal drift.
 * Bounded by construction well under the hex water level.
 */
export function oceanWaveHeight(x: number, z: number, t: number): number {
  return (
    0.07 * Math.sin(x * 0.25 + t * 1.1) +
    0.05 * Math.sin(z * 0.31 - t * 0.8) +
    0.03 * Math.sin((x + z) * 0.12 + t * 0.5)
  );
}

/** Flat band color by radial distance from the island center. */
export function oceanColorAt(dist: number, span: number, palette: OceanPalette): THREE.Color {
  const r = dist / (span / 2);
  const color = new THREE.Color();
  if (r < SHORE_BAND_END) color.setHex(palette.shore);
  else if (r < MID_BAND_END) color.setHex(palette.mid);
  else color.setHex(palette.deep);
  return color;
}

/** Builds the ocean mesh; call `update(t)` every frame to animate it. */
export function buildOcean(
  span: number = OCEAN_SPAN,
  palette: OceanPalette = PIRATE_OCEAN_PALETTE,
): Ocean {
  const geo = new THREE.PlaneGeometry(span, span, OCEAN_SEGMENTS, OCEAN_SEGMENTS);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const col = oceanColorAt(Math.hypot(pos.getX(i), pos.getZ(i)), span, palette);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.6,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = OCEAN_Y;
  mesh.receiveShadow = true;
  const update = (t: number): void => {
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, oceanWaveHeight(pos.getX(i) + mesh.position.x, pos.getZ(i) + mesh.position.z, t));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };
  return { mesh, update };
}

/** Arrival distance: reaching the waypoint picks a new one. */
export const WANDER_ARRIVE_DIST = 1.5;

/** Max turn rate of the wandering ship, radians per second. */
export const WANDER_TURN_RATE = 1.2;

/** Step result of the ship steering. */
export interface ShipStep {
  x: number;
  z: number;
  heading: number;
  arrived: boolean;
}

/**
 * Random waypoint on the ring around the island, away from playable water.
 * `rand` is injectable so tests stay deterministic.
 */
export function pickWanderTarget(
  cx: number,
  cz: number,
  minR: number,
  maxR: number,
  rand: () => number = Math.random,
): [number, number] {
  const angle = rand() * Math.PI * 2;
  const radius = minR + rand() * Math.max(0, maxR - minR);
  return [cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius];
}

/** Max angular step between consecutive waypoints, so paths hug the ring. */
export const WANDER_ARC_SWING = 1.1;

/**
 * Next waypoint near the current bearing: same ring, at most `maxSwing`
 * radians away, in the `atan2(dx, dz)` bearing convention the ship steers
 * with. Keeps consecutive legs on the ring instead of crossing the middle.
 */
export function pickWanderTargetArc(
  cx: number,
  cz: number,
  minR: number,
  maxR: number,
  fromBearing: number,
  maxSwing: number = WANDER_ARC_SWING,
  rand: () => number = Math.random,
): [number, number] {
  const bearing = fromBearing + (rand() * 2 - 1) * maxSwing;
  const radius = minR + rand() * Math.max(0, maxR - minR);
  return [cx + Math.sin(bearing) * radius, cz + Math.cos(bearing) * radius];
}

/**
 * Steers toward the waypoint bow-first: turns toward it (clamped) and advances
 * along the new heading. Forward is (sin h, cos h), matching the boat code.
 */
export function stepShipToward(
  x: number,
  z: number,
  heading: number,
  tx: number,
  tz: number,
  speed: number,
  dt: number,
  turnRate: number = WANDER_TURN_RATE,
): ShipStep {
  const dx = tx - x;
  const dz = tz - z;
  const dist = Math.hypot(dx, dz);
  if (dist < WANDER_ARRIVE_DIST) return { x, z, heading, arrived: true };
  const want = Math.atan2(dx, dz);
  let diff = want - heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
  const next = heading + turn;
  const step = Math.min(speed * dt, dist);
  return {
    x: x + Math.sin(next) * step,
    z: z + Math.cos(next) * step,
    heading: next,
    arrived: false,
  };
}
