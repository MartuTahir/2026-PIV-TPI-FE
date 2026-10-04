import { describe, expect, it } from 'vitest';

import {
  PENDING_BY_CONTENT_PATH,
  PENDING_CORRECTIONS_PATH,
  settleCorrectionEndpoint,
  toGradeScale,
  toServiceScale,
} from './manual-correction.service';

describe('manual correction endpoints (HU36)', () => {
  it('reads the queue and the counts from the professor-only paths', () => {
    expect(PENDING_CORRECTIONS_PATH).toBe('/theoretical-challenge/corrections/pending');
    expect(PENDING_BY_CONTENT_PATH).toBe('/theoretical-challenge/corrections/pending/count');
  });

  it('settles an answer by its correctionId alone, with nothing about the student (HU56 CA2)', () => {
    expect(settleCorrectionEndpoint('5b1f0c2e')).toBe(
      '/theoretical-challenge/corrections/5b1f0c2e',
    );
  });
});

describe('grade scale conversion (HU71)', () => {
  it('sends a grade typed in scale 10 as its score out of 100', () => {
    expect(toServiceScale(7.5, 10)).toBe(75);
    expect(toServiceScale(2.25, 10)).toBe(22.5);
  });

  it('leaves a grade typed in scale 100 as it is', () => {
    expect(toServiceScale(17.5, 100)).toBe(17.5);
  });

  it('shows a score out of 100 in the content scale, with 2 decimals', () => {
    expect(toGradeScale(25, 10)).toBe(2.5);
    expect(toGradeScale(33.33, 10)).toBe(3.33);
    expect(toGradeScale(25, 100)).toBe(25);
  });
});
