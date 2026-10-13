import { describe, expect, it } from 'vitest';

import {
  CHALLENGE_SETTINGS_DEFAULTS,
  ChallengeSettings,
  resolveChallengeSettings,
} from './challenge-settings';

describe('resolveChallengeSettings', () => {
  it('falls back to the engine defaults when the version has no settings', () => {
    expect(resolveChallengeSettings(undefined)).toEqual(CHALLENGE_SETTINGS_DEFAULTS);
  });

  it('keeps aliases and Accounting codes and drops effect names the engine no longer accepts', () => {
    const saved: ChallengeSettings = {
      ...CHALLENGE_SETTINGS_DEFAULTS,
      allowedItemEffects: ['SHIELD', 'XP_MULTIPLIER', 'PROTECT_LIFE', 'BOOST_COINS'],
    };

    expect(resolveChallengeSettings(saved).allowedItemEffects).toEqual([
      'SHIELD',
      'XP_MULTIPLIER',
      'BOOST_COINS',
    ]);
  });
});
