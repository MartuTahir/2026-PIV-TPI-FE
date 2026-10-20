import { weightError, weightTotal } from './rubric-weights';

describe('rubric weights', () => {
  it('accepts only whole numbers from 1 to 100', () => {
    expect(weightError(1)).toBeNull();
    expect(weightError(50)).toBeNull();
    expect(weightError(100)).toBeNull();
  });

  it('says why a weight is rejected', () => {
    expect(weightError(null)).toBe('required');
    expect(weightError(undefined)).toBe('required');
    expect(weightError(Number.NaN)).toBe('required');
    expect(weightError(50.5)).toBe('notInteger');
    expect(weightError(0)).toBe('outOfRange');
    expect(weightError(-5)).toBe('outOfRange');
    expect(weightError(101)).toBe('outOfRange');
  });

  it('is valid only when every weight is valid and they add up to exactly 100', () => {
    const rubric = (weights: (number | null)[]): { weight: number | null }[] =>
      weights.map(weight => ({ weight }));

    expect(weightTotal(rubric([40, 30, 30]))).toEqual({ total: 100, missing: 0, valid: true });
    expect(weightTotal(rubric([40, 30, 29]))).toEqual({ total: 99, missing: 1, valid: false });
    expect(weightTotal(rubric([40, 30, 31]))).toEqual({ total: 101, missing: -1, valid: false });
    expect(weightTotal(rubric([100]))).toEqual({ total: 100, missing: 0, valid: true });
  });

  it('rejects a total of 100 reached with decimals, a zero or an empty weight', () => {
    const rubric = (weights: (number | null)[]): { weight: number | null }[] =>
      weights.map(weight => ({ weight }));

    expect(weightTotal(rubric([33.3, 33.3, 33.4]))).toEqual({
      total: 100,
      missing: 0,
      valid: false,
    });
    expect(weightTotal(rubric([0, 50, 50])).valid).toBe(false);
    expect(weightTotal(rubric([null, 50, 50])).valid).toBe(false);
  });

  it('never accepts a rubric without dimensions', () => {
    expect(weightTotal([])).toEqual({ total: 0, missing: 100, valid: false });
  });
});
