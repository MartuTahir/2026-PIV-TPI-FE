import { CourseCohortDetail } from '../../courses/data-access/cohort-detail.models';

export type CourseAiPermission = 'none' | 'checking' | 'allowed' | 'denied' | 'unknown';

export interface CourseAiPermissionState {
  loading: boolean;
  error: unknown;
  value: CourseCohortDetail | undefined;
}

/**
 * Pure evaluation of the course AI permission based on the requested cohort id
 * and the reactive HTTP query state.
 */
export function courseAiPermission(
  requestedId: string | null | undefined,
  state: CourseAiPermissionState,
): CourseAiPermission {
  if (!requestedId) {
    return 'none';
  }
  if (state.loading) {
    return 'checking';
  }
  if (state.error != null) {
    return 'unknown';
  }
  if (state.value?.id !== requestedId) {
    return 'unknown';
  }
  if (typeof state.value.aiEnabled !== 'boolean') {
    return 'unknown';
  }
  return state.value.aiEnabled ? 'allowed' : 'denied';
}

/** The course context as {@link cohortContextAiPermission} reads it (`CohortContextFacade`). */
export interface CohortContextAiState {
  cohort: () => CourseCohortDetail | null;
  isLoading: () => boolean;
  error: () => unknown;
}

/**
 * HU123: the same evaluation, read from the course context the course guards load. Pages under a
 * course use it instead of reading the cohort again.
 * @param cohortId the course the page is about
 * @param context the course context
 * @returns the AI permission of that course
 */
export function cohortContextAiPermission(
  cohortId: string | null | undefined,
  context: CohortContextAiState,
): CourseAiPermission {
  return courseAiPermission(cohortId, {
    loading: context.isLoading(),
    error: context.error(),
    value: context.cohort() ?? undefined,
  });
}
