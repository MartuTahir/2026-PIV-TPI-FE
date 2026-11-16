import { describe, expect, it } from 'vitest';

import { SHARING_REFUSALS, isSharingRefusal } from './challenge-marketplace';
import { en, es } from '../../../core/i18n/dictionaries.testing';

describe('marketplace sharing refusals (G09-HU46)', () => {
  it.each([
    ['es', es],
    ['en', en],
  ])('has exactly one text per cause the engine names in %s', (_lang, dictionary) => {
    const refusals = dictionary.teacherCatalog.sharing.refusals as Record<string, string>;
    expect(Object.keys(refusals).sort()).toEqual([...SHARING_REFUSALS].sort());
  });

  it('explains only the causes it knows', () => {
    expect(isSharingRefusal('archived')).toBe(true);
    expect(isSharingRefusal('locked')).toBe(false);
    expect(isSharingRefusal(null)).toBe(false);
  });
});
