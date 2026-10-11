import { StudentCourse, filterStudentCourses, toStudentCourse } from './student-courses.models';

function course(partial: Partial<StudentCourse> & { id: string }): StudentCourse {
  return {
    name: partial.id,
    period: '01/03/2026 – 30/06/2026',
    active: true,
    ...partial,
  };
}

describe('toStudentCourse', () => {
  it('maps the cohort id, name, period and active status', () => {
    expect(
      toStudentCourse({
        id: 'c-1',
        courseBaseName: 'Programación IV',
        status: 'ACTIVE',
        startDate: '2026-03-01',
        endDate: '2026-06-30',
      }),
    ).toEqual({
      id: 'c-1',
      name: 'Programación IV',
      period: '1/3/2026 – 30/6/2026',
      active: true,
    });
  });

  it('treats non-active cohorts as history', () => {
    const archived = toStudentCourse({
      id: 'c-2',
      courseBaseName: 'Legislación',
      status: 'ARCHIVED',
      startDate: '2025-03-01',
      endDate: '2025-06-30',
    });

    expect(archived.active).toBe(false);
  });

  it('keeps an unparseable date as received', () => {
    const mapped = toStudentCourse({
      id: 'c-3',
      courseBaseName: 'X',
      status: 'ACTIVE',
      startDate: 'sin fecha',
      endDate: '2026-06-30',
    });

    expect(mapped.period).toBe('sin fecha – 30/6/2026');
  });
});

describe('filterStudentCourses', () => {
  const courses: readonly StudentCourse[] = [
    course({ id: 'b', name: 'Metodología de Sistemas II', active: true }),
    course({ id: 'a', name: 'Gestión de Desarrollo de Software', active: true }),
    course({ id: 'o', name: 'Curso Viejo', active: false }),
  ];

  const ids = (list: readonly StudentCourse[]): string[] => list.map(item => item.id);

  it('keeps active courses on the En curso tab', () => {
    expect(ids(filterStudentCourses(courses, 'active', 'recent', ''))).toEqual(['b', 'a']);
  });

  it('keeps inactive courses on the Historial tab', () => {
    expect(ids(filterStudentCourses(courses, 'history', 'recent', ''))).toEqual(['o']);
  });

  it('keeps everything on the Todas tab', () => {
    expect(ids(filterStudentCourses(courses, 'all', 'recent', ''))).toEqual(['b', 'a', 'o']);
  });

  it('matches the query against the name', () => {
    expect(ids(filterStudentCourses(courses, 'all', 'recent', '  metodología '))).toEqual(['b']);
  });

  it('sorts by name', () => {
    expect(ids(filterStudentCourses(courses, 'all', 'name', ''))).toEqual(['o', 'a', 'b']);
  });
});
