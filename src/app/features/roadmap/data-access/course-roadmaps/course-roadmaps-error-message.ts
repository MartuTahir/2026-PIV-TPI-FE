import { cloneErrorKey, roadmapErrorKey } from './course-roadmaps.models';

/** The action stays separate from the status so both can be translated without server text. */
export type RoadmapManagementAction =
  'settings' | 'create' | 'update' | 'primary' | 'archive' | 'clone' | 'courses';

/** Keeps agreed business messages; unknown codes receive safe, actionable HTTP context. */
export function managementErrorKey(code: string, status: number, cloning = false): string {
  const known = cloning ? cloneErrorKey(code) : roadmapErrorKey(code);
  if (known !== 'courseRoadmaps.errors.unknown') return known;
  const statusKey =
    status === 0
      ? 'network'
      : status === 401
        ? 'session'
        : status === 403
          ? 'forbidden'
          : status === 404
            ? 'missing'
            : status === 409
              ? 'conflict'
              : status === 400 || status === 422
                ? 'validation'
                : status === 429
                  ? 'limited'
                  : status >= 500
                    ? 'server'
                    : 'unknown';
  return `courseRoadmaps.recovery.${statusKey}`;
}
