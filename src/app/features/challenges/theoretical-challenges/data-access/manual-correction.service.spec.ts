import { describe, expect, it } from 'vitest';

import {
  PENDING_BY_CONTENT_PATH,
  PENDING_CORRECTIONS_PATH,
  settleCorrectionEndpoint,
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
