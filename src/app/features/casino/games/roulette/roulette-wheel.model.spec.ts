import { describe, expect, it } from 'vitest';

import {
  EUROPEAN_WHEEL_ORDER,
  ROULETTE_POCKET_ARC,
  ROULETTE_POCKET_COUNT,
  WHEEL_SPIN_DURATION_SECONDS,
  WHEEL_SPIN_REDUCED_DURATION_SECONDS,
  normalizeAngle,
  planWheelSpin,
  pocketAngle,
  pocketIndex,
  pocketWorldAngle,
  rouletteColorOf,
  sampleWheelSpin,
} from './roulette-wheel.model';

const EXPECTED_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

describe('roulette-wheel.model', () => {
  it('defines the exact 37-pocket European single-zero sequence', () => {
    expect(EUROPEAN_WHEEL_ORDER).toEqual(EXPECTED_ORDER);
    expect(EUROPEAN_WHEEL_ORDER).toHaveLength(ROULETTE_POCKET_COUNT);
    expect(new Set(EUROPEAN_WHEEL_ORDER).size).toBe(37);
    for (let n = 0; n <= 36; n++) {
      expect(EUROPEAN_WHEEL_ORDER).toContain(n);
    }
  });

  it('alternates red and black around zero in European wheel order', () => {
    expect(rouletteColorOf(0)).toBe('GREEN');
    for (let i = 1; i < EUROPEAN_WHEEL_ORDER.length; i++) {
      const expected = i % 2 === 1 ? 'RED' : 'BLACK';
      expect(rouletteColorOf(EUROPEAN_WHEEL_ORDER[i])).toBe(expected);
    }
  });

  it('computes pure pocketAngle spaced evenly by 2π / 37 around the wheel', () => {
    expect(pocketAngle(0)).toBe(0);
    expect(pocketIndex(32)).toBe(1);
    expect(pocketAngle(32)).toBeCloseTo(ROULETTE_POCKET_ARC, 10);
    expect(pocketIndex(26)).toBe(36);
    expect(pocketAngle(26)).toBeCloseTo(36 * ROULETTE_POCKET_ARC, 10);

    // Every pocket has a unique angle inside [0, 2π).
    const angles = EUROPEAN_WHEEL_ORDER.map(n => pocketAngle(n));
    for (let i = 1; i < angles.length; i++) {
      expect(angles[i] - angles[i - 1]).toBeCloseTo(ROULETTE_POCKET_ARC, 10);
    }
    expect(() => pocketAngle(-1)).toThrow(RangeError);
    expect(() => pocketAngle(37)).toThrow(RangeError);
    expect(() => pocketAngle(1.5)).toThrow(RangeError);
  });

  it('aligns pocketWorldAngle with rotor Y rotation', () => {
    const rotorY = 1.23;
    expect(pocketWorldAngle(17, rotorY)).toBeCloseTo(normalizeAngle(pocketAngle(17) + rotorY), 10);
  });

  it('launches ball opposite to rotor and settles dead-center in every pocket (0–36)', () => {
    for (let target = 0; target <= 36; target++) {
      const plan = planWheelSpin(target, {
        rotorStartAngle: 0.4,
        ballStartAngle: 2.1,
        reducedMotion: false,
      });

      expect(plan.durationSeconds).toBe(WHEEL_SPIN_DURATION_SECONDS);
      expect(plan.rotorTotalDelta).toBeGreaterThan(0);
      expect(plan.ballTravelDelta).toBeLessThan(0);

      const start = sampleWheelSpin(plan, 0);
      expect(start.ballRadiusFactor).toBe(1);
      expect(start.settled).toBe(false);

      const dropMid = sampleWheelSpin(plan, 0.58);
      expect(dropMid.ballRadiusFactor).toBeLessThan(1);
      expect(dropMid.ballRadiusFactor).toBeGreaterThan(0);

      const end = sampleWheelSpin(plan, 1);
      expect(end.settled).toBe(true);
      expect(end.ballRadiusFactor).toBe(0);
      expect(end.ballBounceHeight).toBe(0);
      expect(normalizeAngle(end.ballAngle)).toBeCloseTo(
        pocketWorldAngle(target, end.rotorAngle),
        6,
      );
    }
  });

  it('resolves quickly in ~0.3 s under reduced motion and lands in exact target pocket', () => {
    const plan = planWheelSpin(17, { rotorStartAngle: 0.5, reducedMotion: true });
    expect(plan.durationSeconds).toBe(WHEEL_SPIN_REDUCED_DURATION_SECONDS);

    const end = sampleWheelSpin(plan, 1);
    expect(end.settled).toBe(true);
    expect(end.ballRadiusFactor).toBe(0);
    expect(normalizeAngle(end.ballAngle)).toBeCloseTo(pocketWorldAngle(17, end.rotorAngle), 6);
  });
});
