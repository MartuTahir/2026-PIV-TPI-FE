import { describe, expect, it, beforeEach, vi } from 'vitest';

import {
  COURSE_LAST_ACCESS_KEY,
  getCourseAccessTimestamps,
  lastAccessed,
  recordCourseAccess,
} from './course-access.util';

describe('course-access.util', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('getCourseAccessTimestamps', () => {
    it('returns empty object when storage is empty', () => {
      expect(getCourseAccessTimestamps()).toEqual({});
    });

    it('returns parsed record of cohort timestamps when valid JSON is present', () => {
      const data = { 'cohort-1': 1600000000000, 'cohort-2': 1700000000000 };
      localStorage.setItem(COURSE_LAST_ACCESS_KEY, JSON.stringify(data));

      expect(getCourseAccessTimestamps()).toEqual(data);
    });

    it('returns empty object when stored value is invalid JSON', () => {
      localStorage.setItem(COURSE_LAST_ACCESS_KEY, '{invalid-json');

      expect(getCourseAccessTimestamps()).toEqual({});
    });

    it('returns empty object when stored value is not an object (e.g. primitive number or null)', () => {
      localStorage.setItem(COURSE_LAST_ACCESS_KEY, '12345');
      expect(getCourseAccessTimestamps()).toEqual({});

      localStorage.setItem(COURSE_LAST_ACCESS_KEY, 'null');
      expect(getCourseAccessTimestamps()).toEqual({});
    });

    it('gracefully handles localStorage throwing an exception (e.g. SecurityError in iframe)', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('Access denied');
      });

      expect(getCourseAccessTimestamps()).toEqual({});
    });
  });

  describe('recordCourseAccess', () => {
    it('does nothing if cohortId is empty string or falsy', () => {
      recordCourseAccess('');
      expect(localStorage.getItem(COURSE_LAST_ACCESS_KEY)).toBeNull();
    });

    it('records current timestamp for new cohortId', () => {
      const now = 1710000000000;
      vi.spyOn(Date, 'now').mockReturnValue(now);

      recordCourseAccess('cohort-abc');

      const saved: unknown = JSON.parse(localStorage.getItem(COURSE_LAST_ACCESS_KEY) ?? '{}');
      expect(saved).toEqual({ 'cohort-abc': now });
    });

    it('updates timestamp without wiping previously recorded cohort accesses', () => {
      const time1 = 1710000000000;
      const time2 = 1710000050000;
      vi.spyOn(Date, 'now').mockReturnValue(time1);
      recordCourseAccess('cohort-1');

      vi.spyOn(Date, 'now').mockReturnValue(time2);
      recordCourseAccess('cohort-2');

      const saved: unknown = JSON.parse(localStorage.getItem(COURSE_LAST_ACCESS_KEY) ?? '{}');
      expect(saved).toEqual({
        'cohort-1': time1,
        'cohort-2': time2,
      });
    });

    it('gracefully handles localStorage throwing on setItem (e.g. QuotaExceededError)', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('Quota exceeded');
      });

      expect(() => recordCourseAccess('cohort-error')).not.toThrow();
    });
  });
});

describe('lastAccessed', () => {
  const courses = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const idOf = (course: { id: string }): string => course.id;

  it('returns the course opened last', () => {
    expect(lastAccessed(courses, idOf, { a: 10, b: 30, c: 20 })).toEqual({ id: 'b' });
  });

  it('ignores accesses to courses that are not candidates', () => {
    expect(lastAccessed(courses, idOf, { x: 99, c: 5 })).toEqual({ id: 'c' });
  });

  it('returns undefined when no candidate was opened', () => {
    expect(lastAccessed(courses, idOf, {})).toBeUndefined();
  });
});
