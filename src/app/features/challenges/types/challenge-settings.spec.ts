import { describe, expect, it } from 'vitest';

import {
  CHALLENGE_SETTINGS_DEFAULTS,
  ChallengeSettings,
  resolveChallengeSettings,
  unknownItemEffects,
} from './challenge-settings';

describe('resolveChallengeSettings', () => {
  it('falls back to the engine defaults when the version has no settings', () => {
    expect(resolveChallengeSettings(undefined)).toEqual(CHALLENGE_SETTINGS_DEFAULTS);
  });

  it('keeps every saved effect name, so an old restriction never turns into "every effect"', () => {
    const saved: ChallengeSettings = {
      ...CHALLENGE_SETTINGS_DEFAULTS,
      allowedItemEffects: ['SHIELD', 'XP_MULTIPLIER', 'PROTECT_LIFE', 'BOOST_COINS'],
    };

    expect(resolveChallengeSettings(saved).allowedItemEffects).toEqual([
      'SHIELD',
      'XP_MULTIPLIER',
      'PROTECT_LIFE',
      'BOOST_COINS',
    ]);
  });
});

describe('unknownItemEffects', () => {
  it('lists the names the engine no longer accepts, keeping aliases and Accounting codes out', () => {
    expect(
      unknownItemEffects(['SHIELD', 'XP_MULTIPLIER', 'PROTECT_LIFE', 'BOOST_COINS', 'DOUBLE']),
    ).toEqual(['PROTECT_LIFE', 'DOUBLE']);
    expect(unknownItemEffects([])).toEqual([]);
  });
});
