import { describe, expect, it } from 'vitest';

import { ITEM_SCOPE_SECTIONS } from './accounting.models';

describe('ITEM_SCOPE_SECTIONS', () => {
  const sections = [...ITEM_SCOPE_SECTIONS];

  it('never paints a content category with a status tone', () => {
    const tones = sections.map(section => section.tone);

    expect(tones).not.toContain('danger');
    expect(tones).not.toContain('red');
  });

  it('gives every category a distinct tone + appearance', () => {
    const looks = sections.map(section => `${section.tone}/${section.appearance}`);

    expect(new Set(looks).size).toBe(looks.length);
  });
});
