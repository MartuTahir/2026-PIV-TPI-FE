import { describe, expect, it } from 'vitest';

import { CHALLENGE_TYPE_META } from './accounting.models';

describe('CHALLENGE_TYPE_META', () => {
  it('never paints a content category with a status tone', () => {
    const tones = Object.values(CHALLENGE_TYPE_META).map(meta => meta.tone);

    expect(tones).not.toContain('danger');
    expect(tones).not.toContain('red');
  });
});
