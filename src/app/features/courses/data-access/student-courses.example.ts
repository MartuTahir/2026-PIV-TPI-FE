import { StudentCourse } from './student-courses.models';

/**
 * Example snapshot of the student "Mis Cursos", transcribed from the
 * `screen-cursos-alumno` redesign mock (`mock-ui-tpi/tpi-redesign.html`:
 * `COURSES` + `ACTIVE_COURSE_CODES`).
 *
 * There is no student-courses backend contract yet, so the student variant
 * renders this snapshot. Replace it with the mapped API response once the
 * contract exists; the presentational components already take typed inputs
 * and need no changes.
 */
export const EXAMPLE_STUDENT_COURSES: readonly StudentCourse[] = [
  {
    code: 'MSI',
    name: 'MSI',
    fullName: '2026 - Metodología de Sistemas II',
    teacher: 'Fabio',
    period: '4to Cuatrimestre',
    completedPct: 83,
    level: 7,
    lives: 3,
    pendingCount: 2,
    active: true,
  },
  {
    code: 'GDS',
    name: 'GDS',
    fullName: '2026 - Gestión de Desarrollo de Software',
    teacher: 'Martín Rossi',
    period: '4to Cuatrimestre',
    completedPct: 45,
    level: 4,
    lives: 3,
    pendingCount: 0,
    active: true,
  },
  {
    code: 'ProgIV',
    name: 'ProgIV',
    fullName: '2026 - Programación IV',
    teacher: 'Carlos Gómez',
    period: '4to Cuatrimestre',
    completedPct: 64,
    level: 5,
    lives: 3,
    pendingCount: 1,
    active: true,
  },
  {
    code: 'IAD',
    name: 'IAD',
    fullName: '2026 - Introducción al Análisis de Datos',
    teacher: 'Sarah Jenkins',
    period: '4to Cuatrimestre',
    completedPct: 50,
    level: 3,
    lives: 3,
    pendingCount: 0,
    active: true,
  },
  {
    code: 'LEG',
    name: 'LEG',
    fullName: '2026 - Legislación',
    teacher: 'Roberto Domínguez',
    period: '4to Cuatrimestre',
    completedPct: 0,
    level: 1,
    lives: 3,
    pendingCount: 0,
    active: true,
  },
];
