import { describe, expect, it } from 'vitest';

import {
  CohortGitConfigResponse,
  GIT_PROVIDER_OPTIONS,
  isCohortGitConfigured,
} from './cohort-git.models';

describe('cohort-git.models', () => {
  it('defines the standard Git provider options with GitHub and empty default', () => {
    expect(GIT_PROVIDER_OPTIONS).toEqual([
      { value: '', label: 'Sin integración Git' },
      { value: 'GITHUB', label: 'GitHub' },
    ]);
  });

  describe('isCohortGitConfigured', () => {
    it('returns false for null or undefined config', () => {
      expect(isCohortGitConfigured(null)).toBe(false);
      expect(isCohortGitConfigured(undefined)).toBe(false);
    });

    it('returns false when configured flag is false', () => {
      const config: CohortGitConfigResponse = {
        provider: 'GITHUB',
        organization: 'org-test',
        configured: false,
        enabled: false,
      };
      expect(isCohortGitConfigured(config)).toBe(false);
    });

    it('returns false when organization is missing or empty', () => {
      expect(
        isCohortGitConfigured({
          provider: 'GITHUB',
          organization: null,
          configured: true,
          enabled: true,
        }),
      ).toBe(false);

      expect(
        isCohortGitConfigured({
          provider: 'GITHUB',
          organization: '   ',
          configured: true,
          enabled: true,
        }),
      ).toBe(false);
    });

    it('returns true when configured with valid organization', () => {
      const config: CohortGitConfigResponse = {
        provider: 'GITHUB',
        organization: 'utn-frc-piv',
        configured: true,
        enabled: true,
      };
      expect(isCohortGitConfigured(config)).toBe(true);
    });
  });
});
