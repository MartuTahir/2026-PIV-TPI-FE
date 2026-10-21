import { describe, expect, it } from 'vitest';

import { ITEM_SCOPE_SECTIONS } from './accounting.models';

describe('ITEM_SCOPE_SECTIONS', () => {
  const sections = [...ITEM_SCOPE_SECTIONS];

  it('paints only Prácticos red, as the kit marks practical items on their tiles', () => {
    const red = sections.filter(section => section.tone === 'danger').map(s => s.scope);

    expect(red).toEqual(['PRACTICAL_ONLY']);
  });

  it('gives every category a distinct tone + appearance', () => {
    const looks = sections.map(section => `${section.tone}/${section.appearance}`);

    expect(new Set(looks).size).toBe(looks.length);
  });
});
