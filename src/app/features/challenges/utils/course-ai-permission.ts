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
