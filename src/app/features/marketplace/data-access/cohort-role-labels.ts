import { CohortProfessorRole, CohortRole } from '../../courses/data-access/course-cohort.models';

/** Short Spanish label of the professor's role in a cohort, shown on the marketplace cards. */
export const ROLE_LABELS: Record<CohortProfessorRole, string> = {
  [CohortRole.Manager]: 'Gestor',
  [CohortRole.Professor]: 'Profesor',
  [CohortRole.ReadOnlyProfessor]: 'Profesor · lectura',
};
