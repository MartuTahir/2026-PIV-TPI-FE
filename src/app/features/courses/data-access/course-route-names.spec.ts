import { courseNameSlug, courseRouteNames } from './course-route-names';
import type { MyCohortSummary } from './course-cohort.models';

const course = (
  id: string,
  name = 'Programación III',
  startDate = '2026-03-01',
): MyCohortSummary => ({
  id,
  courseBaseName: name,
  startDate,
  endDate: '2026-07-01',
  status: 'ACTIVE',
});

describe('courseRouteNames', () => {
  it('uses the subject name without accents, spaces or technical IDs', () => {
    expect(courseNameSlug('  Programación III / Noche  ')).toBe('programacion-iii-noche');
    const [entry] = courseRouteNames([course('uuid-1')]);
    expect(entry.name).toMatch(/^programacion-iii-[a-z0-9]+$/);
    expect(entry.name).not.toContain('uuid-1');
  });

  it('uses the subject name consistently when students do not receive cohort settings', () => {
    expect(
      courseRouteNames([{ ...course('uuid-1'), settings: { displayName: 'Progra 3 Noche' } }]),
    ).toEqual(courseRouteNames([course('uuid-1')]));
  });

  it('keeps a shared course URL identical for members of different course directories', () => {
    const together = courseRouteNames([course('a'), course('b')]);
    expect(together[0]).toEqual(courseRouteNames([course('a')])[0]);
    expect(together[1]).toEqual(courseRouteNames([course('b')])[0]);
    expect(together[0].name).not.toBe(together[1].name);
  });

  it('keeps same-period names unique and independent of directory order', () => {
    const courses = [course('a'), course('b')];
    const names = courseRouteNames(courses);
    expect(new Set(names.map(entry => entry.name)).size).toBe(2);
    expect(courseRouteNames([...courses].reverse())).toEqual([...names].reverse());
    expect(names.every(entry => entry.name.startsWith('programacion-iii-'))).toBe(true);
  });

  it('does not shadow fixed routes and tolerates missing names', () => {
    expect(courseRouteNames([course('a', 'Surveys')])[0].name).toMatch(/^surveys-[a-z0-9]+$/);
    expect(courseRouteNames([course('a', '')])[0].name).toMatch(/^course-[a-z0-9]+$/);
  });
});
