import { describe, expect, it } from 'vitest';

import { newlyEarned, readSeen, seenKey, writeSeen } from './badge-celebration';

describe('badge celebration', () => {
  describe('seenKey', () => {
    it('is one per student and course', () => {
      expect(seenKey('course-1', 'student-1')).toBe('tpi.badges.seen.course-1.student-1');
      expect(seenKey('course-2', 'student-1')).not.toBe(seenKey('course-1', 'student-1'));
    });
  });

  describe('readSeen', () => {
    it('is null the first time, when nothing was stored', () => {
      expect(readSeen({ getItem: () => null }, 'k')).toBeNull();
    });

    it('reads the ids that were stored', () => {
      expect(readSeen({ getItem: () => '["a","b"]' }, 'k')).toEqual(new Set(['a', 'b']));
    });

    it('is null for something that is not a list of ids, instead of breaking the page', () => {
      expect(readSeen({ getItem: () => '{"a":1}' }, 'k')).toBeNull();
      expect(readSeen({ getItem: () => 'no es json' }, 'k')).toBeNull();
    });

    it('is null when the storage cannot be read, or there is none', () => {
      const blocked = {
        getItem: (): string => {
          throw new Error('blocked');
        },
      };
      expect(readSeen(blocked, 'k')).toBeNull();
      expect(readSeen(undefined, 'k')).toBeNull();
    });
  });

  describe('writeSeen', () => {
    it('stores the ids as a list', () => {
      let stored = '';
      const ok = writeSeen(
        { setItem: (_k: string, v: string) => (stored = v) },
        'k',
        new Set(['a', 'b']),
      );

      expect(ok).toBe(true);
      expect(JSON.parse(stored)).toEqual(['a', 'b']);
    });

    it('says it could not when the storage is blocked or full', () => {
      const full = {
        setItem: (): void => {
          throw new Error('quota');
        },
      };
      expect(writeSeen(full, 'k', ['a'])).toBe(false);
      expect(writeSeen(undefined, 'k', ['a'])).toBe(false);
    });
  });

  describe('newlyEarned', () => {
    const earned = [{ badgeId: 'a' }, { badgeId: 'b' }, { badgeId: 'c' }];

    it('is none the first time, so the old ones are not all celebrated at once', () => {
      expect(newlyEarned(earned, null)).toEqual([]);
    });

    it('is the ones not seen yet, in order', () => {
      expect(newlyEarned(earned, new Set(['a']))).toEqual([{ badgeId: 'b' }, { badgeId: 'c' }]);
    });

    it('is none when everything was seen', () => {
      expect(newlyEarned(earned, new Set(['a', 'b', 'c']))).toEqual([]);
    });
  });
});
