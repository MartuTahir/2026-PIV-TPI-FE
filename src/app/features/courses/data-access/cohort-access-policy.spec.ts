import { describe, expect, it } from 'vitest';

import { canUseCohortCapability, isCohortManager } from './cohort-access-policy';

describe('cohort access policy', () => {
  it('uses the capability snapshot once it is ready', () => {
    expect(canUseCohortCapability('ready', () => true, null)).toBe(true);
    expect(canUseCohortCapability('ready', () => false, 'GESTOR')).toBe(false);
  });

  it('uses only cohort staff roles while capabilities are loading or unavailable', () => {
    expect(canUseCohortCapability('loading', () => false, 'GESTOR')).toBe(true);
    expect(canUseCohortCapability('error', () => true, 'PROFESSOR')).toBe(true);
    expect(canUseCohortCapability('loading', () => true, 'STUDENT')).toBe(false);
    expect(canUseCohortCapability('error', () => true, null)).toBe(false);
  });

  it('recognizes manager status from the current membership or legacy cohort assignment', () => {
    expect(
      isCohortManager(
        { courseCohortId: 'cohort-1', role: 'GESTOR', canRead: true, canWrite: true },
        'PROFESSOR',
      ),
    ).toBe(true);
    expect(isCohortManager(null, 'GESTOR')).toBe(true);
    expect(
      isCohortManager(
        { courseCohortId: 'cohort-1', role: 'STUDENT', canRead: true, canWrite: false },
        'PROFESSOR',
      ),
    ).toBe(false);
  });
});
