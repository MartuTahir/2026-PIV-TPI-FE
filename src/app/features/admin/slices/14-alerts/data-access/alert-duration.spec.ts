import { describe, expect, it } from 'vitest';

import { stepDurationMinutes } from './alert-duration';

describe('stepDurationMinutes', () => {
  it.each([
    [null, 15],
    [0, 15],
    [7, 15],
    [9, 15],
    [15, 30],
    [16, 30],
    [44, 45],
    [45, 60],
    [-20, 15],
    [22.5, 30],
  ])('increase_from%s_goesToTheNextMultipleOf15 (%s)', (current, expected) => {
    // GIVEN the duration in the field
    // WHEN + is pressed
    const next = stepDurationMinutes(current, 1);

    // THEN it lands on the next multiple of 15, never below 15
    expect(next).toBe(expected);
  });

  it.each([
    [31, 30],
    [30, 15],
    [16, 15],
    [46, 45],
    [60, 45],
    [22.5, 15],
  ])('decrease_from%s_goesToThePreviousMultipleOf15 (%s)', (current, expected) => {
    // GIVEN the duration in the field
    // WHEN − is pressed
    const next = stepDurationMinutes(current, -1);

    // THEN it lands on the previous multiple of 15
    expect(next).toBe(expected);
  });

  it.each([[15], [14], [7], [1], [0], [-30], [null]])(
    'decrease_from%s_withNoValidPreviousMultiple_staysAtTheMinimum15',
    current => {
      // GIVEN a duration with no multiple of 15 at or above 15 below it (or an empty field)
      // WHEN − is pressed
      const next = stepDurationMinutes(current, -1);

      // THEN it gives the shortest valid duration, never 0 or an invalid value
      expect(next).toBe(15);
    },
  );

  it('step_unreadableValue_countsAsEmpty', () => {
    // GIVEN a value the field could not read as a number
    // WHEN + and − are pressed
    const up = stepDurationMinutes(Number.NaN, 1);
    const down = stepDurationMinutes(Number.NaN, -1);

    // THEN both give the shortest valid duration
    expect(up).toBe(15);
    expect(down).toBe(15);
  });

  it('increase_largeDuration_isNotCapped', () => {
    // GIVEN a long duration (the backend sets no maximum)
    // WHEN + is pressed
    const next = stepDurationMinutes(20_160, 1);

    // THEN it keeps going to the next multiple of 15
    expect(next).toBe(20_175);
  });
});
