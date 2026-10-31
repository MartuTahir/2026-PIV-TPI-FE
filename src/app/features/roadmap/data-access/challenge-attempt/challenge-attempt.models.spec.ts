import { describe, expect, it } from 'vitest';

import { attemptKindOf } from './challenge-attempt.models';

describe('attemptKindOf', () => {
  it('types an exam as EXAM: it is taken without putting a life at stake', () => {
    expect(attemptKindOf(undefined, true)).toBe('EXAM');
    expect(attemptKindOf('STANDARD', true)).toBe('EXAM');
  });

  it('follows the lives policy of a challenge', () => {
    expect(attemptKindOf(undefined)).toBe('NORMAL');
    expect(attemptKindOf('STANDARD')).toBe('NORMAL');
    expect(attemptKindOf('RECOVERY')).toBe('LIVES');
    expect(attemptKindOf('LLM')).toBe('LLM');
  });
});
