import { describe, expect, it } from 'vitest';

import { ITEM_SCOPE_SECTIONS } from './accounting.models';

describe('ITEM_SCOPE_SECTIONS', () => {
  const sections = [...ITEM_SCOPE_SECTIONS];

  it('paints only Prácticos red, as the kit marks practical items on their tiles', () => {
    const red = sections.filter(section => section.tone === 'danger').map(s => s.scope);

    expect(red).toEqual(['PRACTICAL_ONLY']);
  });

  it('paints Teóricos green, a fill that does not change hue with the palette', () => {
    const theory = sections.find(section => section.scope === 'THEORETICAL_ONLY');

    expect(theory?.tone).toBe('success');
    expect(theory?.appearance).toBe('solid');
  });

  it('gives every category a distinct tone + appearance, except exercises-only, which shares the general gold', () => {
    const look = (scope: string): string => {
      const section = sections.find(candidate => candidate.scope === scope);
      return `${section?.tone}/${section?.appearance}`;
    };
    const looks = sections
      .filter(section => section.scope !== 'NO_EXAMS')
      .map(section => `${section.tone}/${section.appearance}`);

    expect(new Set(looks).size).toBe(looks.length);
    expect(look('NO_EXAMS')).toBe(look('ALL'));
  });
});
