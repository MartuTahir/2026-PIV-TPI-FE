/**
 * Pure spatial layout helpers for round (Truco) and semicircular (Blackjack) casino tables.
 *
 * World-space convention shared across the 3D kit:
 * - Felt top plane lies at `y = 0`.
 * - `+Z` points toward the local player / camera.
 * - `-Z` points toward the dealer / opposite side of the table.
 * - `+X` points to the viewer's right; `-X` points to the viewer's left.
 * - `rotationY = 0` means the seat faces `-Z` (inward from the front of the table).
 */

/** Plain 3D coordinate compatible with `THREE.Vector3Like`. */
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Spatial anchors for one seated player around a casino table. */
export interface SeatAnchor {
  /** 1-based seat number (`1..seatCount`), matching backend `seatNo`. */
  readonly seatNo: number;
  /** 0-based layout slot index (`0..seatCount - 1`). */
  readonly index: number;
  /** Polar angle in radians where `0` is directly at `+Z` (front / viewer). */
  readonly angle: number;
  /** Player seat anchor near the outer edge of the felt. */
  readonly position: Vec3;
  /** Rotation around Y so the seat faces the table center. */
  readonly rotationY: number;
  /** Felt anchor where cards dealt to this seat are placed. */
  readonly cardAnchor: Vec3;
  /** Felt anchor where this seat's active bet / chip stack sits. */
  readonly chipAnchor: Vec3;
  /** Felt anchor near the rail for the player's bankroll / reserve stack. */
  readonly reserveChipAnchor: Vec3;
}

/** Options for {@link layoutRoundTable}. */
export interface RoundTableLayoutOptions {
  /** Felt inner radius in world units (default `2.9`). */
  readonly radius?: number;
  /** Seat number anchored at the front (`+Z`) facing the camera (default `1`). */
  readonly viewerSeatNo?: number;
  /** Fractional radius for player hand / cards (default `0.72`). */
  readonly cardRadiusRatio?: number;
  /** Fractional radius for bet / pot chips (default `0.56`). */
  readonly chipRadiusRatio?: number;
  /** Fractional radius for reserve chips near the rail (default `0.85`). */
  readonly reserveRadiusRatio?: number;
  /** Fractional radius for played trick cards near the center (default `0.3`). */
  readonly trickRadiusRatio?: number;
  /** Surface elevation Y (default `0`). */
  readonly surfaceY?: number;
}

/** Complete anchor map for a round casino table (e.g. Truco 2/4/6 seats). */
export interface RoundTableLayout {
  readonly seats: readonly SeatAnchor[];
  /** Center of the felt (e.g. trick area or pot). */
  readonly centerAnchor: Vec3;
  /** Returns where a card played by `seatNo` should land in the center trick area. */
  readonly trickCardAnchor: (seatNo: number) => Vec3;
}

/** Options for {@link layoutSemicircleTable}. */
export interface SemicircleTableLayoutOptions {
  /** Semicircle felt radius in world units (default `3.2`). */
  readonly radius?: number;
  /** Total angular span across the front arc in radians (default `Math.PI * 0.72`). */
  readonly arcSpan?: number;
  /**
   * Order of seat numbers along the front arc:
   * - `'dealer-left-to-right'` (default): seat 1 on the dealer's left (viewer's right, `+X`),
   *   sweeping clockwise toward viewer's left (`-X`), matching real European blackjack tables.
   * - `'viewer-left-to-right'`: seat 1 on the viewer's left (`-X`) to viewer's right (`+X`).
   */
  readonly seatOrder?: 'dealer-left-to-right' | 'viewer-left-to-right';
  /** Fractional radius for seat card zone (default `0.56`). */
  readonly cardRadiusRatio?: number;
  /** Fractional radius for seat betting circle (default `0.74`). */
  readonly chipRadiusRatio?: number;
  /** Fractional radius for reserve chip stack near the rail (default `0.88`). */
  readonly reserveRadiusRatio?: number;
  /** Surface elevation Y (default `0`). */
  readonly surfaceY?: number;
}

/** Complete anchor map for a semicircular blackjack table (1–5 seats + dealer). */
export interface SemicircleTableLayout {
  readonly seats: readonly SeatAnchor[];
  /** Center of the dealer's hand along the straight back edge (`-Z`). */
  readonly dealerCardAnchor: Vec3;
  /** Dealing shoe position on the dealer's left-back corner. */
  readonly shoeAnchor: Vec3;
  /** Discard tray position on the opposite back corner. */
  readonly discardAnchor: Vec3;
  /** Dealer chip rack / losing-chip rake destination. */
  readonly dealerChipAnchor: Vec3;
}

/** Pose of an individual card inside a fan or cascade. */
export interface CardSlotPose {
  readonly position: Vec3;
  readonly rotationY: number;
  /** Small Y elevation offset so overlapping cards never z-fight. */
  readonly elevation: number;
}

/** Options for {@link layoutCardFan}. */
export interface CardFanOptions {
  /** Horizontal spacing along the seat's local right axis (default `0.28`). */
  readonly spacing?: number;
  /** Forward offset per card for blackjack diagonal cascades (default `0`). */
  readonly staggerZ?: number;
  /** Total angular spread across the fan in radians (default `0`). */
  readonly fanAngle?: number;
  /** Vertical step per card to avoid z-fighting (default `0.004`). */
  readonly elevationStep?: number;
}

/**
 * Computes evenly spaced seats around a round table (e.g. Truco 2, 4 or 6 seats).
 *
 * `viewerSeatNo` is placed directly in front of the camera (`+Z`, `angle = 0`);
 * subsequent seats proceed clockwise around the table (`-X -> -Z -> +X`).
 */
export function layoutRoundTable(
  seatCount: number,
  options: RoundTableLayoutOptions = {},
): RoundTableLayout {
  const count = Math.max(0, Math.floor(seatCount));
  const radius = options.radius ?? 2.9;
  const viewerSeatNo = clampSeatNo(options.viewerSeatNo ?? 1, count);
  const cardRatio = options.cardRadiusRatio ?? 0.72;
  const chipRatio = options.chipRadiusRatio ?? 0.56;
  const reserveRatio = options.reserveRadiusRatio ?? 0.85;
  const trickRatio = options.trickRadiusRatio ?? 0.3;
  const y = options.surfaceY ?? 0;

  const seats: SeatAnchor[] = [];
  const step = count > 0 ? (Math.PI * 2) / count : 0;

  for (let index = 0; index < count; index++) {
    const seatNo = index + 1;
    // Clockwise from the viewer (+Z -> -X -> -Z -> +X) corresponds to decreasing polar angle
    // where x = sin(angle) and z = cos(angle).
    const relativeSteps = (seatNo - viewerSeatNo + count) % count;
    const angle = normalizeAngle(-relativeSteps * step);
    seats.push(
      buildSeatAnchor(seatNo, index, angle, radius, cardRatio, chipRatio, reserveRatio, y, 0.22),
    );
  }

  const centerAnchor: Vec3 = { x: 0, y, z: 0 };

  const trickCardAnchor = (seatNo: number): Vec3 => {
    const seat = seats.find(item => item.seatNo === seatNo);
    if (!seat) return centerAnchor;
    return polarPoint(seat.angle, radius * trickRatio, y);
  };

  return { seats, centerAnchor, trickCardAnchor };
}

/**
 * Computes 1–5 seats arranged along the front arc of a semicircular blackjack table,
 * plus the dealer hand, dealing shoe, discard tray, and chip rack anchors.
 */
export function layoutSemicircleTable(
  seatCount: number,
  options: SemicircleTableLayoutOptions = {},
): SemicircleTableLayout {
  const count = Math.max(0, Math.floor(seatCount));
  const radius = options.radius ?? 3.2;
  const arcSpan = options.arcSpan ?? Math.PI * 0.72;
  const seatOrder = options.seatOrder ?? 'dealer-left-to-right';
  const cardRatio = options.cardRadiusRatio ?? 0.56;
  const chipRatio = options.chipRadiusRatio ?? 0.74;
  const reserveRatio = options.reserveRadiusRatio ?? 0.88;
  const y = options.surfaceY ?? 0;

  const seats: SeatAnchor[] = [];
  const halfArc = arcSpan / 2;

  for (let index = 0; index < count; index++) {
    const seatNo = index + 1;
    const fraction = count === 1 ? 0.5 : index / (count - 1);
    const angle =
      seatOrder === 'dealer-left-to-right'
        ? halfArc - fraction * arcSpan
        : -halfArc + fraction * arcSpan;

    seats.push(
      buildSeatAnchor(seatNo, index, angle, radius, cardRatio, chipRatio, reserveRatio, y, 0),
    );
  }

  return {
    seats,
    dealerCardAnchor: { x: 0, y, z: -radius * 0.22 },
    shoeAnchor: { x: radius * 0.68, y, z: -radius * 0.28 },
    discardAnchor: { x: -radius * 0.68, y, z: -radius * 0.28 },
    dealerChipAnchor: { x: 0, y, z: -radius * 0.44 },
  };
}

/**
 * Computes individual card poses for a multi-card hand (blackjack diagonal cascade
 * or Truco 3-card fan) centered on `anchor` and oriented by `rotationY`.
 */
export function layoutCardFan(
  anchor: Vec3,
  rotationY: number,
  count: number,
  options: CardFanOptions = {},
): readonly CardSlotPose[] {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) return [];

  const spacing = options.spacing ?? 0.28;
  const staggerZ = options.staggerZ ?? 0;
  const fanAngle = options.fanAngle ?? 0;
  const elevationStep = options.elevationStep ?? 0.004;

  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  const center = (safeCount - 1) / 2;

  const poses: CardSlotPose[] = [];
  for (let i = 0; i < safeCount; i++) {
    const offsetIndex = i - center;
    const localX = offsetIndex * spacing;
    const localZ = i * staggerZ;
    // Rotate local (localX, localZ) by rotationY around Y (right-handed Three.js convention).
    const worldX = anchor.x + localX * cos + localZ * sin;
    const worldZ = anchor.z - localX * sin + localZ * cos;
    const angleOffset = safeCount === 1 ? 0 : -(offsetIndex / center) * (fanAngle / 2);

    poses.push({
      position: {
        x: worldX,
        y: anchor.y + i * elevationStep,
        z: worldZ,
      },
      rotationY: rotationY + angleOffset,
      elevation: i * elevationStep,
    });
  }

  return poses;
}

function buildSeatAnchor(
  seatNo: number,
  index: number,
  angle: number,
  radius: number,
  cardRatio: number,
  chipRatio: number,
  reserveRatio: number,
  y: number,
  chipSideOffsetRad: number,
): SeatAnchor {
  // Position on the circle: x = sin(angle) * r, z = cos(angle) * r.
  // Facing inward from (sin a, cos a) toward (0, 0) requires rotationY = angle.
  const position = polarPoint(angle, radius, y);
  const cardAnchor = polarPoint(angle, radius * cardRatio, y);
  const chipAnchor = polarPoint(angle + chipSideOffsetRad, radius * chipRatio, y);
  const reserveChipAnchor = polarPoint(angle + chipSideOffsetRad * 1.15, radius * reserveRatio, y);

  return {
    seatNo,
    index,
    angle,
    position,
    rotationY: angle,
    cardAnchor,
    chipAnchor,
    reserveChipAnchor,
  };
}

function polarPoint(angle: number, r: number, y: number): Vec3 {
  return {
    x: roundZero(Math.sin(angle) * r),
    y,
    z: roundZero(Math.cos(angle) * r),
  };
}

function clampSeatNo(seatNo: number, count: number): number {
  if (count <= 0) return 1;
  const n = Math.floor(seatNo);
  if (n < 1) return 1;
  if (n > count) return count;
  return n;
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a <= -Math.PI) a += Math.PI * 2;
  while (a > Math.PI) a -= Math.PI * 2;
  return roundZero(a);
}

function roundZero(n: number): number {
  return Math.abs(n) < 1e-10 ? 0 : n;
}
