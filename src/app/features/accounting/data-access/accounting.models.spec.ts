import { describe, expect, it } from 'vitest';

import { CHALLENGE_TYPE_META } from './accounting.models';

describe('CHALLENGE_TYPE_META', () => {
  const metas = Object.values(CHALLENGE_TYPE_META);

  it('never paints a content category with a status tone', () => {
    expect(metas.map(meta => meta.tone)).not.toContain('danger');
  });

  it('gives every category a distinct tone + appearance', () => {
    const looks = metas.map(meta => `${meta.tone}/${meta.appearance}`);

    expect(new Set(looks).size).toBe(looks.length);
  });
});
