import { describe, expect, it } from 'vitest';

import en from '../../../../assets/i18n/en.json';
import es from '../../../../assets/i18n/es.json';
import { SHARING_REFUSALS, isSharingRefusal } from './challenge-marketplace';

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
