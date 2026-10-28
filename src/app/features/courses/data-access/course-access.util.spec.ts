import { lastAccessed } from './course-access.util';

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
