import { Challenge } from '../types/challenge-response';
import { canManageChallenge } from './challenge-authoring.util';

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
