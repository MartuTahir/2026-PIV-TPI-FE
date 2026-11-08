import { describe, expect, it } from 'vitest';

import { parseSeenLevels, risenCourse } from './level-memory';

describe('risenCourse', () => {
  it('finds nothing on a first visit', () => {
    expect(risenCourse({}, [{ id: 'a', level: 4 }])).toBeNull();
  });

  it('finds nothing when no level went up', () => {
    expect(risenCourse({ a: 4 }, [{ id: 'a', level: 4 }])).toBeNull();
  });

  it('picks the highest new level', () => {
    const courses = [
      { id: 'a', level: 3 },
      { id: 'b', level: 6 },
    ];
    expect(risenCourse({ a: 2, b: 5 }, courses)?.id).toBe('b');
  });
});

describe('parseSeenLevels', () => {
  it('survives unreadable text', () => {
    expect(parseSeenLevels('{oops')).toEqual({});
    expect(parseSeenLevels(null)).toEqual({});
  });
});
