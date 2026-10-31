import { Criterion } from './authoring-criteria';

/**
 * A platform AI request still running, kept per course in this browser so the teacher can leave
 * or reload and pick it up from the calibration hub. It holds what the flow needs to rebuild the
 * screen; no account data. The server cannot list the active request yet (pending P4), so another
 * browser or device does not see it.
 */
export interface PendingAuthoringJob {
  kind: 'preflight' | 'proposal';
  id: string;
  /** The preflight the proposal came from, when `kind` is `proposal`. */
  preflightId?: string;
  rubricName: string;
  caseCount: number;
  userPrompt: string;
  criteria: Criterion[];
  templateId: string;
  startedAt: number;
}

const storageKey = (courseId: string): string => `tpi.calibration.aiRequest.${courseId}`;

/** Browser storage that may be missing or throw (private mode, blocked site data). */
type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStorage = (): StorageLike | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function savePendingJob(
  courseId: string,
  job: PendingAuthoringJob,
  storage: StorageLike | null = defaultStorage(),
): void {
  try {
    storage?.setItem(storageKey(courseId), JSON.stringify(job));
  } catch {
    // Without storage the request still runs; it just cannot be resumed after leaving.
  }
}

/** @returns the request left running in this course, or null (also when the data is damaged) */
export function readPendingJob(
  courseId: string,
  storage: StorageLike | null = defaultStorage(),
): PendingAuthoringJob | null {
  try {
    const raw = storage?.getItem(storageKey(courseId));
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return isPendingJob(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearPendingJob(
  courseId: string,
  storage: StorageLike | null = defaultStorage(),
): void {
  try {
    storage?.removeItem(storageKey(courseId));
  } catch {
    // Nothing to clean when storage is not available.
  }
}

function isPendingJob(value: unknown): value is PendingAuthoringJob {
  if (typeof value !== 'object' || value === null) return false;
  const job = value as Partial<PendingAuthoringJob>;
  return (
    (job.kind === 'preflight' || job.kind === 'proposal') &&
    typeof job.id === 'string' &&
    typeof job.rubricName === 'string' &&
    typeof job.caseCount === 'number' &&
    typeof job.userPrompt === 'string' &&
    Array.isArray(job.criteria)
  );
}
