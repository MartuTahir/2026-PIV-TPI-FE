import { Challenge } from '../types/challenge-response';
import { canManageChallenge, formatChallengeDate } from './challenge-authoring.util';

describe('canManageChallenge', () => {
  const challenge: Challenge = {
    id: 'ch-1',
    authorId: 'user-100',
    title: 'Test',
    description: null,
    type: 'PRACTICAL',
    status: 'DRAFT',
    incomplete: false,
    currentVersion: 1,
    difficulty: 'BASIC',
    mandatory: true,
    retries: 2,
    approvalThreshold: 70,
    createdAt: '2026-10-01T00:00:00Z',
  };

  it('returns true if the user is an admin', () => {
    expect(canManageChallenge(challenge, 'user-999', true)).toBe(true);
  });

  it('returns true if the user is the author', () => {
    expect(canManageChallenge(challenge, 'user-100', false)).toBe(true);
  });

  it('returns false if the user is neither admin nor the author', () => {
    expect(canManageChallenge(challenge, 'user-200', false)).toBe(false);
  });

  it('returns false if currentUserId is null and user is not admin', () => {
    expect(canManageChallenge(challenge, null, false)).toBe(false);
  });
});

describe('formatChallengeDate', () => {
  it('returns emptyFallback when value is empty or undefined', () => {
    expect(formatChallengeDate(null, 'Sin fecha', 'No disponible', 'es')).toBe('Sin fecha');
    expect(formatChallengeDate('', 'Sin fecha', 'No disponible', 'es')).toBe('Sin fecha');
    expect(formatChallengeDate(undefined, 'Sin fecha', 'No disponible', 'es')).toBe('Sin fecha');
  });

  it('returns unavailableFallback when value is not a valid date', () => {
    expect(formatChallengeDate('invalid-date', 'Sin fecha', 'No disponible', 'es')).toBe(
      'No disponible',
    );
  });

  it('formats valid ISO date properly', () => {
    const formatted = formatChallengeDate(
      '2026-10-15T14:30:00Z',
      'Sin fecha',
      'No disponible',
      'es',
    );
    expect(formatted).toContain('15');
    expect(formatted).toContain('10');
    expect(formatted).toContain('2026');
  });
});
