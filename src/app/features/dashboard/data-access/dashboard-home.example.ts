import { RecentCourseCard, TimelineActivity } from './dashboard-home.models';

/**
 * Example snapshot of the student home, transcribed from the
 * `screen-dashboard-alumno` redesign mock (`mock-ui-tpi/tpi-redesign.html`).
 *
 * There is no dashboard backend contract yet (see `DashboardService`), so the
 * home renders this snapshot. Replace it with the mapped API response once
 * the contract exists; the presentational components already take typed
 * inputs and need no changes.
 */
export const EXAMPLE_RECENT_COURSES: readonly RecentCourseCard[] = [
  {
    code: 'MSI',
    fullName: '2026 - Metodología de Sistemas II',
    teacher: 'Fabio',
    period: '4to Cuatrimestre',
    completedPct: 83,
    pendingCount: 2,
  },
  {
    code: 'GDS',
    fullName: '2026 - Gestión de Desarrollo de Software',
    teacher: 'Martín Rossi',
    period: '4to Cuatrimestre',
    completedPct: 45,
    pendingCount: 0,
  },
  {
    code: 'ProgIV',
    fullName: '2026 - Programación IV',
    teacher: 'Carlos Gómez',
    period: '4to Cuatrimestre',
    completedPct: 64,
    pendingCount: 1,
  },
  {
    code: 'IAD',
    fullName: '2026 - Introducción al Análisis de Datos',
    teacher: 'Sarah Jenkins',
    period: '4to Cuatrimestre',
    completedPct: 50,
    pendingCount: 0,
  },
  {
    code: 'LEG',
    fullName: '2026 - Legislación',
    teacher: 'Roberto Domínguez',
    period: '4to Cuatrimestre',
    completedPct: 0,
    pendingCount: 0,
  },
];

/** Example deadlines transcribed from `TIMELINE_ACTIVITIES` in the mock. */
export const EXAMPLE_TIMELINE: readonly TimelineActivity[] = [
  {
    id: 'act-1',
    dateLabel: 'jueves, 24 de septiembre de 2026',
    title: 'T1',
    courseName: '2026 - Metodología de Sistemas II',
    status: 'overdue',
    statusLabel: 'Atrasados',
    kind: 'Vencimiento de Tarea',
    reward: 'Misión Crítica · ¡Riesgo de perder 1 Vida!',
    actionLabel: 'Resolver Misión',
  },
  {
    id: 'act-2',
    dateLabel: 'martes, 6 de octubre de 2026',
    title: 'Sprint 1 - Retrospectiva',
    courseName: '2026 - Metodología de Sistemas II',
    status: 'open',
    statusLabel: 'Abierto',
    kind: 'Vencimiento de Tarea',
    reward: '+15 Monedas TPI · +40 XP',
    actionLabel: 'Resolver Misión',
  },
  {
    id: 'act-3',
    dateLabel: 'jueves, 15 de octubre de 2026',
    title: 'TP1: Concurrencia y Sockets TCP',
    courseName: '2026 - Programación IV',
    status: 'urgent',
    statusLabel: 'Próximo a vencer',
    kind: 'Desafío Obligatorio de Código',
    reward: '+30 Monedas TPI · +100 XP',
    actionLabel: 'Subir Código',
  },
  {
    id: 'act-4',
    dateLabel: 'lunes, 19 de octubre de 2026',
    title: 'Estimación y Poker Planning',
    courseName: '2026 - Gestión de Desarrollo de Software',
    status: 'open',
    statusLabel: 'En curso',
    kind: 'Cuestionario Práctico',
    reward: '+10 Monedas TPI · +30 XP',
    actionLabel: 'Resolver Quiz',
  },
];
