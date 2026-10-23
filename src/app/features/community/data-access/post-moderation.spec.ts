import type { PostStatus } from './community.models';
import { acceptsAnswers, availableStatusActions } from './post-moderation';

describe('availableStatusActions', () => {
  const both = { canCloseQuestions: true, canLockPosts: true };

  it('offers close and lock on an open question', () => {
    expect(availableStatusActions('OPEN', both)).toEqual(['CLOSE', 'LOCK']);
  });

  it('offers reopen and lock on a closed question', () => {
    expect(availableStatusActions('CLOSED', both)).toEqual(['REOPEN', 'LOCK']);
  });

  it('offers only unlock on a locked question', () => {
    expect(availableStatusActions('LOCKED', both)).toEqual(['UNLOCK']);
  });

  it('offers nothing the backend would reject', () => {
    const none: PostStatus[] = ['ANSWERED', 'SOLVED', 'DUPLICATE'];
    for (const status of none) {
      expect(availableStatusActions(status, both)).toEqual([]);
    }
  });

  it('follows each permission on its own', () => {
    const onlyClose = { canCloseQuestions: true, canLockPosts: false };
    const onlyLock = { canCloseQuestions: false, canLockPosts: true };
    const neither = { canCloseQuestions: false, canLockPosts: false };

    expect(availableStatusActions('OPEN', onlyClose)).toEqual(['CLOSE']);
    expect(availableStatusActions('OPEN', onlyLock)).toEqual(['LOCK']);
    expect(availableStatusActions('LOCKED', onlyClose)).toEqual([]);
    expect(availableStatusActions('OPEN', neither)).toEqual([]);
  });
});

describe('acceptsAnswers', () => {
  it('stops at closed, locked, duplicated and hidden questions', () => {
    expect(acceptsAnswers('OPEN')).toBe(true);
    expect(acceptsAnswers('ANSWERED')).toBe(true);
    expect(acceptsAnswers('SOLVED')).toBe(true);
    expect(acceptsAnswers('CLOSED')).toBe(false);
    expect(acceptsAnswers('LOCKED')).toBe(false);
    expect(acceptsAnswers('DUPLICATE')).toBe(false);
    expect(acceptsAnswers('HIDDEN')).toBe(false);
  });
});
