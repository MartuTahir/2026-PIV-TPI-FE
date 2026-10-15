import { Challenge } from '../types/challenge-response';
import {
  canManageChallenge,
  dueDateProblem,
  dueDateToSend,
  formatChallengeDate,
  settingsContext,
  wholeNumberOrNull,
} from './challenge-authoring.util';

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

describe('dueDateProblem', () => {
  const now = new Date('2026-10-12T10:00').getTime();

  it('requires a due date even when the loaded version had none', () => {
    expect(dueDateProblem('', null, now)).toBe('deadlineRequired');
    expect(dueDateProblem('', '2026-10-20T18:00:00', now)).toBe('deadlineRequired');
  });

  it('accepts a new or moved due date only when it lies after now', () => {
    expect(dueDateProblem('2026-10-12T10:01', null, now)).toBe('');
    expect(dueDateProblem('2026-10-12T10:00', null, now)).toBe('deadlinePast');
    expect(dueDateProblem('2026-10-01T10:00', '2026-10-20T18:00:00', now)).toBe('deadlinePast');
    expect(dueDateProblem('not-a-date', null, now)).toBe('deadlinePast');
  });

  it('keeps the loaded due date even after it passed', () => {
    expect(dueDateProblem('2026-10-01T09:30', '2026-10-01T09:30:45', now)).toBe('');
  });
});

describe('dueDateToSend', () => {
  it('sends the loaded value while the input still shows it', () => {
    expect(dueDateToSend('2026-10-01T09:30', '2026-10-01T09:30:45')).toBe('2026-10-01T09:30:45');
  });

  it('sends the input once the professor moves it, and null when empty', () => {
    expect(dueDateToSend('2026-11-01T09:30', '2026-10-01T09:30:45')).toBe('2026-11-01T09:30');
    expect(dueDateToSend('2026-11-01T09:30', null)).toBe('2026-11-01T09:30');
    expect(dueDateToSend('', '2026-10-01T09:30:45')).toBeNull();
  });
});

describe('wholeNumberOrNull', () => {
  it('reads whole numbers, ignoring surrounding spaces', () => {
    expect(wholeNumberOrNull('0')).toBe(0);
    expect(wholeNumberOrNull(' 12 ')).toBe(12);
  });

  it('answers null for anything that is not a whole number', () => {
    for (const raw of ['', '   ', 'a', '1.5', '-1', '1e3', '2 3', '0x10']) {
      expect(wholeNumberOrNull(raw)).toBeNull();
    }
  });
});

describe('settingsContext', () => {
  it('turns the basic fields into the context the settings need', () => {
    expect(settingsContext('0', '70', false)).toEqual({
      retries: 0,
      approvalThreshold: 70,
      mandatory: false,
    });
  });

  it('keeps null for the fields that hold no number yet', () => {
    expect(settingsContext('', 'abc', true)).toEqual({
      retries: null,
      approvalThreshold: null,
      mandatory: true,
    });
  });
});
