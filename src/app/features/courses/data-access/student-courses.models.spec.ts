import { StudentCourse, filterStudentCourses } from './student-courses.models';

function course(partial: Partial<StudentCourse> & { code: string }): StudentCourse {
  return {
    name: partial.code,
    fullName: `2026 - ${partial.code}`,
    teacher: 'Docente',
    period: '4to Cuatrimestre',
    completedPct: 0,
    level: 1,
    lives: 3,
    pendingCount: 0,
    active: true,
    ...partial,
  };
}

describe('filterStudentCourses', () => {
  const courses: readonly StudentCourse[] = [
    course({
      code: 'MSI',
      fullName: '2026 - Metodología de Sistemas II',
      completedPct: 83,
      pendingCount: 2,
      active: true,
    }),
    course({
      code: 'GDS',
      fullName: '2026 - Gestión de Desarrollo de Software',
      completedPct: 45,
      pendingCount: 0,
      active: true,
    }),
    course({
      code: 'OLD',
      fullName: '2025 - Curso Viejo',
      completedPct: 100,
      pendingCount: 0,
      active: false,
    }),
  ];

  it('keeps active courses on the En curso tab', () => {
    expect(
      filterStudentCourses(courses, 'active', 'all', 'recent', '').map(item => item.code),
    ).toEqual(['MSI', 'GDS']);
  });

  it('keeps inactive courses on the Historial tab', () => {
    expect(
      filterStudentCourses(courses, 'history', 'all', 'recent', '').map(item => item.code),
    ).toEqual(['OLD']);
  });

  it('keeps everything on the Todas tab', () => {
    expect(
      filterStudentCourses(courses, 'all', 'all', 'recent', '').map(item => item.code),
    ).toEqual(['MSI', 'GDS', 'OLD']);
  });

  it('keeps only courses with pending items', () => {
    expect(
      filterStudentCourses(courses, 'all', 'pending', 'recent', '').map(item => item.code),
    ).toEqual(['MSI']);
  });

  it('matches the query against name and teacher', () => {
    expect(
      filterStudentCourses(courses, 'all', 'all', 'recent', 'metodología').map(item => item.code),
    ).toEqual(['MSI']);
    expect(
      filterStudentCourses(courses, 'all', 'all', 'recent', '  gds ').map(item => item.code),
    ).toEqual(['GDS']);
  });

  it('sorts by name and by progress', () => {
    expect(filterStudentCourses(courses, 'all', 'all', 'name', '').map(item => item.code)).toEqual([
      'GDS',
      'MSI',
      'OLD',
    ]);
    expect(
      filterStudentCourses(courses, 'all', 'all', 'progress', '').map(item => item.code),
    ).toEqual(['OLD', 'MSI', 'GDS']);
  });
});
