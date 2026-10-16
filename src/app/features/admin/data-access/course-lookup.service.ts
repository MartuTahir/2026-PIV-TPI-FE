import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, map, mergeMap, of, timeout } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { ApiError } from '../../../core/models/problem-details.model';
import { cohortDisplayName } from '../../courses/data-access/cohort-settings.models';

/** Lookups in flight at once: a screen with a dozen courses never sends a burst. */
export const COURSE_LOOKUP_CONCURRENCY = 4;

/** Characters of the id shown when a course has no readable name. */
export const COURSE_ID_VISIBLE = 8;

/** The part of a T02 cohort the screens read to name a course. */
interface CohortNameResponse {
  courseBaseName?: string | null;
  settings?: Record<string, unknown> | null;
}

/** Endpoint of one cohort of T02 (Cursos); the id goes encoded into the path. */
export const courseCohortEndpoint = (id: string): string =>
  `/course/course-cohorts/${encodeURIComponent(id)}`;

/**
 * Name of the course of a cohort, as every other screen names it: the display name configured for
 * the cohort (which tells the cohorts of one subject apart) or, without one, its course base name.
 * Empty when it has neither.
 */
function nameOf(cohort: CohortNameResponse): string {
  if (!cohort) {
    return '';
  }
  return cohortDisplayName({
    courseBaseName: cohort.courseBaseName ?? '',
    settings: cohort.settings,
  }).trim();
}

/**
 * Whether T02 (Cursos) gave a final answer for the course: any 4xx client error (400, 403, 404).
 * Transient client errors (408 Request Timeout, 429 Too Many Requests) and 5xx/network may pass, so it is asked again.
 */
function isFinalAnswer(error: unknown): boolean {
  const status =
    error instanceof ApiError
      ? error.problem.status
      : error instanceof HttpErrorResponse
        ? error.status
        : undefined;
  if (status === undefined || status === 408 || status === 429) {
    return false;
  }
  return status >= 400 && status < 500;
}

/**
 * Short form of a course id, for the course whose name cannot be read: the start of the id
 * followed by an ellipsis, so it still tells two courses apart.
 */
export function shortCourseId(id: string): string {
  return id.length > COURSE_ID_VISIBLE ? `${id.slice(0, COURSE_ID_VISIBLE)}…` : id;
}

/**
 * Resolves course ids into course names one id at a time (T02 `GET /course/course-cohorts/{id}`),
 * so a screen that holds only ids can show the name of each course.
 *
 * Every lookup is optional: it carries `SKIP_ERROR_TOAST`, and an id that cannot be read (404, a
 * 403 for a role T02 does not serve, 5xx, network) only falls back to a short form of the id while
 * the others keep their names. An id is asked for once when it is resolved or T02 gave a final answer
 * (403, 404); after a transient failure (5xx, network) the next `request` asks for it again.
 *
 * It is not provided in root on purpose: a page lists it in its own `providers`, so the cache lives
 * as long as that page and the pending lookups are dropped when the user leaves it.
 */
@Injectable()
export class CourseLookupService {
  private readonly httpService = inject(HttpGenericService);

  /** Ids already asked for, whatever came of them. */
  private readonly asked = new Set<string>();
  private readonly queue = new Subject<string>();
  private readonly resolvedNames = signal<ReadonlyMap<string, string>>(new Map());

  /** Names resolved so far, keyed by the id that was asked for. It only grows. */
  readonly names: Signal<ReadonlyMap<string, string>> = this.resolvedNames.asReadonly();

  constructor() {
    this.queue
      .pipe(
        mergeMap(
          id =>
            this.httpService
              .get<CohortNameResponse>(courseCohortEndpoint(id), {
                context: new HttpContext().set(SKIP_ERROR_TOAST, true),
              })
              .pipe(
                timeout(5000),
                map(cohort => ({ id, name: nameOf(cohort), retry: false })),
                catchError((error: unknown) => of({ id, name: '', retry: !isFinalAnswer(error) })),
              ),
          COURSE_LOOKUP_CONCURRENCY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ id, name, retry }) => {
        if (retry) {
          this.asked.delete(id);
        }
        if (name !== '') {
          this.resolvedNames.update(names => new Map(names).set(id, name));
        }
      });
  }

  /**
   * Asks for the names of the given courses. Blank ids and ids already asked for are skipped, so it
   * is safe to call with the same list again (e.g. from an effect).
   */
  request(ids: Iterable<string>): void {
    for (const rawId of ids) {
      const id = rawId?.trim() ?? '';
      if (id !== '' && id.toUpperCase() !== 'ALL' && !this.asked.has(id)) {
        this.asked.add(id);
        this.queue.next(id);
      }
    }
  }

  /**
   * What a screen shows for a course: its name once read, or the short form of its id until then
   * (and for good when the name cannot be read). Reads a signal, so a computed re-runs on arrival.
   */
  label(id: string): string {
    const trimmed = id?.trim() ?? '';
    if (trimmed === '') {
      return '';
    }
    if (trimmed.toUpperCase() === 'ALL') {
      return 'Todos los cursos';
    }
    return this.resolvedNames().get(trimmed) ?? shortCourseId(trimmed);
  }
}
