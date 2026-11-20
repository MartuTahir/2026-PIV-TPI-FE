import { RouletteColor } from '../../data-access/casino-play.models';

/** Number of pockets on a European single-zero roulette wheel (0 through 36). */
export const ROULETTE_POCKET_COUNT = 37;

/** Angular span of one pocket in radians. */
export const ROULETTE_POCKET_ARC = (Math.PI * 2) / ROULETTE_POCKET_COUNT;

/**
 * Exact clockwise pocket sequence of a European single-zero roulette wheel,
 * starting at 0.
 */
export const EUROPEAN_WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

/** Red numbers of a European single-zero roulette wheel. */
export const ROULETTE_RED_NUMBERS: ReadonlySet<number> = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

/** Fast index lookup table built once from {@link EUROPEAN_WHEEL_ORDER}. */
const POCKET_INDEX_BY_NUMBER: ReadonlyMap<number, number> = new Map(
  EUROPEAN_WHEEL_ORDER.map((num, idx) => [num, idx]),
);

/** Normal spin animation duration in seconds (~5.4 s). */
export const WHEEL_SPIN_DURATION_SECONDS = 5.4;

/** Reduced-motion spin reveal duration in seconds (~0.3 s). */
export const WHEEL_SPIN_REDUCED_DURATION_SECONDS = 0.3;

/** Normalizes any angle in radians into `[0, 2π)`. */
export function normalizeAngle(radians: number): number {
  const twoPi = Math.PI * 2;
  const mod = radians % twoPi;
  return mod < 0 ? mod + twoPi : mod;
}

/** Returns the pocket color (`GREEN` for 0, `RED` or `BLACK` for 1–36). */
export function rouletteColorOf(number: number): RouletteColor {
  assertValidPocket(number);
  if (number === 0) return 'GREEN';
  return ROULETTE_RED_NUMBERS.has(number) ? 'RED' : 'BLACK';
}

/** Returns the 0-based index of `number` in {@link EUROPEAN_WHEEL_ORDER}. */
export function pocketIndex(number: number): number {
  assertValidPocket(number);
  const index = POCKET_INDEX_BY_NUMBER.get(number);
  if (index === undefined) {
    throw new RangeError(`Not a European roulette number: ${number}`);
  }
  return index;
}

/**
 * Pure angular center of pocket `number` in the rotor's local frame (radians in `[0, 2π)`).
 * Pocket `0` sits at angle `0`, advancing by `2π / 37` per step in {@link EUROPEAN_WHEEL_ORDER}.
 */
export function pocketAngle(number: number): number {
  return pocketIndex(number) * ROULETTE_POCKET_ARC;
}

/**
 * Computes the world-space polar angle `(x = r * sin(θ), z = r * cos(θ))` of pocket `number`
 * when the rotor group is rotated around `+Y` by `rotorRotationY`.
 *
 * Three.js rotates a local point `(sin(α), 0, cos(α))` around `+Y` by `ry` to
 * `(sin(α + ry), 0, cos(α + ry))`, so world angle is simply `pocketAngle(number) + rotorRotationY`.
 */
export function pocketWorldAngle(number: number, rotorRotationY: number): number {
  return normalizeAngle(pocketAngle(number) + rotorRotationY);
}

/** Precomputed deterministic spin trajectory for rotor and ball. */
export interface WheelSpinPlan {
  readonly targetNumber: number;
  readonly durationSeconds: number;
  readonly reducedMotion: boolean;
  readonly rotorStartAngle: number;
  readonly rotorTotalDelta: number;
  readonly ballStartAngle: number;
  readonly ballFinalWorldAngle: number;
  readonly ballTravelDelta: number;
  readonly deflectorAngle: number;
  readonly bounceCount: number;
  readonly bounceSign: 1 | -1;
}

/** Instantaneous wheel & ball state sampled at normalized progress `t ∈ [0, 1]`. */
export interface WheelSpinSample {
  /** Rotor Y rotation in radians. */
  readonly rotorAngle: number;
  /** Ball world polar angle in radians (`x = r * sin(θ), z = r * cos(θ)`). */
  readonly ballAngle: number;
  /** Normalized radial position: `1` = outer ball track, `0` = seated inside the pocket. */
  readonly ballRadiusFactor: number;
  /** Ball vertical hop offset in world units (`0` = resting on surface/pocket floor). */
  readonly ballBounceHeight: number;
  /** True once the ball has settled into the winning pocket. */
  readonly settled: boolean;
}

/**
 * Plans a realistic European roulette spin whose ball circles opposite to the rotor,
 * decelerates, drops off the track past a diamond deflector, bounces 3 times between pockets,
 * and settles dead-center inside `targetNumber`.
 */
export function planWheelSpin(
  targetNumber: number,
  options: {
    readonly rotorStartAngle?: number;
    readonly ballStartAngle?: number;
    readonly reducedMotion?: boolean;
  } = {},
): WheelSpinPlan {
  assertValidPocket(targetNumber);
  const reducedMotion = options.reducedMotion ?? false;
  const rotorStartAngle = options.rotorStartAngle ?? 0;
  const ballStartAngle = options.ballStartAngle ?? 0;
  const idx = pocketIndex(targetNumber);

  // Rotor turns counter-clockwise (+Y), ~2.4–3.1 revolutions over the spin.
  const rotorRevolutions = reducedMotion ? 0.12 : 2.35 + (idx % 7) * 0.11;
  const rotorTotalDelta = rotorRevolutions * Math.PI * 2;
  const finalRotorAngle = rotorStartAngle + rotorTotalDelta;
  const targetLocal = pocketAngle(targetNumber);
  const ballFinalWorldAngle = normalizeAngle(targetLocal + finalRotorAngle);

  // Ball launches clockwise (-Y, opposite to rotor) for ~6–7 revolutions before dropping.
  const ballRevolutions = reducedMotion ? 0 : 6 + (idx % 2);
  const startNorm = normalizeAngle(ballStartAngle);
  let cwOffset = ballFinalWorldAngle - startNorm;
  if (cwOffset > 0) cwOffset -= Math.PI * 2;
  const ballTravelDelta = reducedMotion ? cwOffset : cwOffset - ballRevolutions * Math.PI * 2;

  // Pick one of the 8 diamond deflectors (every π/4) for the drop-off kick.
  const deflectorIndex = idx % 8;
  const deflectorAngle = deflectorIndex * (Math.PI / 4);
  const bounceCount = 3;
  const bounceSign: 1 | -1 = idx % 2 === 0 ? 1 : -1;

  return {
    targetNumber,
    durationSeconds: reducedMotion
      ? WHEEL_SPIN_REDUCED_DURATION_SECONDS
      : WHEEL_SPIN_DURATION_SECONDS,
    reducedMotion,
    rotorStartAngle,
    rotorTotalDelta,
    ballStartAngle,
    ballFinalWorldAngle,
    ballTravelDelta,
    deflectorAngle,
    bounceCount,
    bounceSign,
  };
}

/**
 * Evaluates a {@link WheelSpinPlan} at normalized progress `t` in `[0, 1]`.
 * Guarantees exact settlement in `pocketWorldAngle(plan.targetNumber, sample.rotorAngle)` at `t = 1`.
 */
export function sampleWheelSpin(plan: WheelSpinPlan, rawT: number): WheelSpinSample {
  const t = rawT <= 0 ? 0 : rawT >= 1 ? 1 : rawT;

  if (plan.reducedMotion) {
    const eased = 1 - (1 - t) * (1 - t);
    const rotorAngle = plan.rotorStartAngle + plan.rotorTotalDelta * eased;
    const ballAngle = pocketAngle(plan.targetNumber) + rotorAngle;
    return {
      rotorAngle,
      ballAngle,
      ballRadiusFactor: 0,
      ballBounceHeight: 0,
      settled: t >= 1,
    };
  }

  // Rotor decelerates smoothly but still coasts gently when the ball lands.
  const rotorProgress = 1 - Math.pow(1 - t, 1.55);
  const rotorAngle = plan.rotorStartAngle + plan.rotorTotalDelta * rotorProgress;
  const currentTargetWorld = pocketAngle(plan.targetNumber) + rotorAngle;

  // Phase timings:
  //   0.00 - 0.50: high-speed outer ball track (opposite direction)
  //   0.50 - 0.68: drops down wooden apron, clips diamond deflector
  //   0.68 - 0.90: 3 damped pocket fret bounces converging into target pocket
  //   0.90 - 1.00: settled cleanly in target pocket, rotating with rotor
  if (t >= 0.9) {
    return {
      rotorAngle,
      ballAngle: currentTargetWorld,
      ballRadiusFactor: 0,
      ballBounceHeight: 0,
      settled: t >= 1,
    };
  }

  const flightT = t / 0.9;
  const angleEase = 1 - Math.pow(1 - flightT, 2.7);
  // Compute ball angle relative to the rotor's state at settlement (t = 0.9) so it lands seamlessly.
  const rotorAtSettle = plan.rotorStartAngle + plan.rotorTotalDelta * (1 - Math.pow(0.1, 1.55));
  const settleWorld = pocketAngle(plan.targetNumber) + rotorAtSettle;
  const startNorm = normalizeAngle(plan.ballStartAngle);
  let deltaToSettle = normalizeAngle(settleWorld) - startNorm;
  if (deltaToSettle > 0) deltaToSettle -= Math.PI * 2;
  const totalFlightDelta = deltaToSettle - (6 + (pocketIndex(plan.targetNumber) % 2)) * Math.PI * 2;
  let ballAngle = plan.ballStartAngle + totalFlightDelta * angleEase;

  let ballRadiusFactor: number;
  let ballBounceHeight: number;

  if (t < 0.5) {
    // High on the outer mahogany ball track.
    ballRadiusFactor = 1;
    ballBounceHeight = 0;
  } else if (t < 0.68) {
    // Leaves track and spirals down the sloped apron across a brass diamond deflector.
    const dropT = (t - 0.5) / 0.18;
    const dropEase = dropT * dropT * (3 - 2 * dropT);
    ballRadiusFactor = 1 - dropEase * 0.82;

    // Small crisp deflector kick right around dropT = 0.55.
    const deflectorBump = Math.exp(-Math.pow((dropT - 0.55) / 0.14, 2));
    ballBounceHeight = deflectorBump * 0.055;
    ballAngle += deflectorBump * 0.045 * plan.bounceSign;
  } else {
    // 3 damped bounces across the pocket frets before settling in the server's pocket.
    const bounceT = (t - 0.68) / 0.22;
    const remaining = 1 - bounceT;
    ballRadiusFactor = 0.18 * remaining * remaining;

    const bounceWave = Math.abs(Math.sin(bounceT * Math.PI * plan.bounceCount));
    const decay = remaining * remaining;
    ballBounceHeight = bounceWave * decay * 0.075;

    // Slight angular rattle across adjacent frets that vanishes at bounceT = 1.
    const fretJitter = Math.sin(bounceT * Math.PI * plan.bounceCount * 1.35) * decay;
    ballAngle += fretJitter * ROULETTE_POCKET_ARC * 0.9 * plan.bounceSign;
  }

  return {
    rotorAngle,
    ballAngle,
    ballRadiusFactor,
    ballBounceHeight,
    settled: false,
  };
}

function assertValidPocket(number: number): void {
  if (!Number.isInteger(number) || number < 0 || number >= ROULETTE_POCKET_COUNT) {
    throw new RangeError(`Not a European roulette number: ${number}`);
  }
}
