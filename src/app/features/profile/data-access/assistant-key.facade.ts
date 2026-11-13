import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, switchMap } from 'rxjs';

import { onSessionReset } from '../../../core/auth/session-reset';
import {
  errorBody,
  errorCode,
  errorReason,
  errorStatus,
  isStudentKeyReason,
} from '../../../core/http';
import { CoursesService } from '../../courses/data-access/courses.service';
import { AssistantKeyService } from './assistant-key.service';
import {
  ASSISTANT_KEY_ERROR_REASONS,
  ASSISTANT_KEY_FIELD_CODES,
  AssistantKeyCourse,
  AssistantKeyCourseView,
  AssistantKeyItem,
  AssistantKeyOverview,
} from './assistant-key.models';

export type AssistantKeyLoadStatus = 'loading' | 'ready' | 'unavailable' | 'error';
export type AssistantKeyOperation = 'save' | 'test' | 'remove' | 'reorder';
export type AssistantKeyCoursesStatus = 'loading' | 'ready' | 'error';

/** What the last operation told the person: a dictionary key, never raw backend text. */
export interface AssistantKeyFeedback {
  readonly tone: 'success' | 'danger';
  readonly key: string;
  readonly params?: Readonly<Record<string, string | number>>;
}

/** A course of the student, with the name the courses service gives it. */
export interface AssistantKeyCourseRow extends AssistantKeyCourse {
  /** `null` while the courses service did not name it. */
  readonly name: string | null;
}

const FEEDBACK_ROOT = 'profile.assistantKey.feedback';
const ERRORS = `${FEEDBACK_ROOT}.errors`;
const MINUTE_SECONDS = 60;

/**
 * State of the student's "Mi key de IA" screen. It holds the stored keys (masked), the view of
 * which key each course uses and the outcome of each operation, and nothing else: the typed key
 * goes through the methods straight to the request and is never kept here, in a signal or in a log.
 */
@Injectable({ providedIn: 'root' })
export class AssistantKeyFacade {
  private readonly service = inject(AssistantKeyService);
  private readonly courseService = inject(CoursesService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    onSessionReset(() => this.reset());
  }

  readonly status = signal<AssistantKeyLoadStatus>('loading');
  readonly overview = signal<AssistantKeyOverview | null>(null);
  readonly busy = signal<AssistantKeyOperation | null>(null);
  readonly feedback = signal<AssistantKeyFeedback | null>(null);

  readonly coursesStatus = signal<AssistantKeyCoursesStatus>('loading');
  private readonly courseView = signal<AssistantKeyCourseView | null>(null);
  private readonly courseNames = signal<Readonly<Record<string, string>>>({});
  private courseIds: readonly string[] = [];

  /** Every provider the organization admits (the catalog). */
  readonly providers = computed(() => this.overview()?.admittedProviders ?? []);
  /** Stored keys, primary first. */
  readonly keys = computed(() => this.overview()?.keys ?? []);

  /**
   * Providers a key can be loaded for: the ones some course of the student admits. Empty while
   * the course view is not ready, so nothing is offered that a course would skip.
   */
  readonly offeredProviders = computed(() => {
    const offered = this.courseView()?.offeredProviders;
    return offered ? this.providers().filter(item => offered.includes(item.provider)) : [];
  });

  readonly courses = computed<readonly AssistantKeyCourseRow[]>(() => {
    const names = this.courseNames();
    return (this.courseView()?.courses ?? []).map(course => ({
      ...course,
      name: names[course.courseId] ?? null,
    }));
  });

  /** Stored key of a provider, if any. */
  keyOf(provider: string): AssistantKeyItem | undefined {
    return this.keys().find(item => item.provider === provider);
  }

  /** Label the backend gives a provider, or its id while the list is not loaded. */
  labelOf(provider: string): string {
    return this.providers().find(item => item.provider === provider)?.label ?? provider;
  }

  /** Whether a course of the student admits the provider, so its key can be loaded or replaced. */
  isOffered(provider: string): boolean {
    return this.courseView()?.offeredProviders.includes(provider) ?? false;
  }

  private hasLoaded = false;

  /** Back to the initial state, so the next person on this tab never sees the previous one's keys. */
  private reset(): void {
    this.hasLoaded = false;
    this.courseIds = [];
    this.status.set('loading');
    this.overview.set(null);
    this.busy.set(null);
    this.feedback.set(null);
    this.coursesStatus.set('loading');
    this.courseView.set(null);
    this.courseNames.set({});
  }

  ensureLoaded(): void {
    if (!this.hasLoaded) this.load();
  }

  load(): void {
    this.hasLoaded = true;
    this.status.set('loading');
    this.service
      .load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: overview => {
          this.overview.set(withOrderedKeys(overview));
          this.status.set('ready');
        },
        error: (error: unknown) =>
          this.status.set(errorStatus(error) === 404 ? 'unavailable' : 'error'),
      });
  }

  /** Loads the courses the student is enrolled in and which key each one would use. */
  loadCourses(): void {
    this.coursesStatus.set('loading');
    this.courseService
      .getMyCohorts('ACTIVE', 100, { quiet: true })
      .pipe(
        switchMap(cohorts => {
          this.courseIds = cohorts.map(cohort => cohort.id);
          this.courseNames.set(
            Object.fromEntries(cohorts.map(cohort => [cohort.id, cohort.courseBaseName])),
          );
          return this.service.courses(this.courseIds);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: view => {
          this.courseView.set(view);
          this.coursesStatus.set('ready');
        },
        error: () => this.coursesStatus.set('error'),
      });
  }

  /**
   * Stores or rotates a key. The caller clears its input right after calling: the key lives only
   * in the request.
   */
  save(provider: string, apiKey: string, consentAccepted: boolean): void {
    const overview = this.overview();
    if (!overview || !consentAccepted || !apiKey.trim() || this.busy()) return;
    const rotating = this.keyOf(provider) !== undefined;
    this.run(
      'save',
      this.service.save(provider, apiKey, overview.consentVersion),
      item => {
        this.replaceKey(item);
        this.feedback.set({
          tone: 'success',
          key: `${FEEDBACK_ROOT}.${rotating ? 'rotated' : 'saved'}`,
        });
        this.refreshCourses();
      },
      this.refreshOverviewOn(404),
    );
  }

  /** Tests the typed key, or the stored one when `apiKey` is empty. */
  test(provider: string, apiKey: string): void {
    if (this.busy()) return;
    const typed = apiKey.trim() ? apiKey : undefined;
    this.run('test', this.service.test(provider, typed), result => {
      this.feedback.set({
        tone: 'success',
        key: `${FEEDBACK_ROOT}.tested`,
        params: { latency: result.latencyMs ?? 0 },
      });
    });
  }

  remove(provider: string): void {
    if (this.busy()) return;
    this.run(
      'remove',
      this.service.remove(provider),
      () => {
        // The server promotes the backup to primary when the primary goes.
        this.overview.update(current =>
          current
            ? {
                ...current,
                keys: current.keys
                  .filter(item => item.provider !== provider)
                  .map((item, index) => ({ ...item, priority: index === 0 ? 1 : 2 })),
              }
            : current,
        );
        this.feedback.set({ tone: 'success', key: `${FEEDBACK_ROOT}.removed` });
        this.refreshCourses();
      },
      this.refreshOverviewOn(404),
    );
  }

  /**
   * Sets the order of the stored keys, primary first. The answer carries the keys already
   * ordered, so nothing is reloaded.
   */
  reorder(providers: readonly string[]): void {
    if (this.busy() || providers.length < 2) return;
    this.run(
      'reorder',
      this.service.reorder(providers),
      overview => {
        this.overview.update(current =>
          current ? { ...current, keys: withOrderedKeys(overview).keys } : current,
        );
        this.feedback.set({ tone: 'success', key: `${FEEDBACK_ROOT}.reordered` });
        this.refreshCourses();
      },
      this.refreshOverviewOn(404, 422),
    );
  }

  dismissFeedback(): void {
    this.feedback.set(null);
  }

  private run<T>(
    operation: AssistantKeyOperation,
    request: Observable<T>,
    onDone: (value: T) => void,
    onFailed?: (error: unknown) => void,
  ): void {
    this.busy.set(operation);
    this.feedback.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        this.busy.set(null);
        onDone(value);
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.feedback.set({ tone: 'danger', ...errorFeedbackOf(error, operation) });
        onFailed?.(error);
      },
    });
  }

  /** The list on screen no longer matches the server: read the keys again, quietly. */
  private refreshOverviewOn(...statuses: number[]): (error: unknown) => void {
    return (error: unknown): void => {
      if (!statuses.includes(errorStatus(error))) return;
      this.service
        .load()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: overview => this.overview.set(withOrderedKeys(overview)),
          error: (failure: unknown) =>
            this.status.set(errorStatus(failure) === 404 ? 'unavailable' : 'error'),
        });
    };
  }

  /** Re-reads which key each course uses, with the ids already known and without a spinner. */
  private refreshCourses(): void {
    if (this.courseView() === null) return;
    this.service
      .courses(this.courseIds)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: view => this.courseView.set(view),
        error: () => this.coursesStatus.set('error'),
      });
  }

  private replaceKey(item: AssistantKeyItem): void {
    this.overview.update(current =>
      current
        ? {
            ...current,
            keys: [...current.keys.filter(key => key.provider !== item.provider), item].sort(
              (a, b) => a.priority - b.priority,
            ),
          }
        : current,
    );
  }
}

/** The overview with the keys primary first, whatever order the server listed them in. */
function withOrderedKeys(overview: AssistantKeyOverview): AssistantKeyOverview {
  return { ...overview, keys: [...overview.keys].sort((a, b) => a.priority - b.priority) };
}

/** Seconds the server asks to wait, from the body or the `Retry-After` header. */
function retryAfterOf(error: unknown): number | null {
  const body = errorBody(error);
  const value = body?.['retryAfter'] ?? body?.['retry_after'];
  const header = error instanceof HttpErrorResponse ? error.headers?.get('Retry-After') : null;
  const seconds = Number(value ?? header);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}

/** `errors[].code` of a validation problem. */
function fieldCodesOf(error: unknown): string[] {
  const errors = errorBody(error)?.['errors'];
  if (!Array.isArray(errors)) return [];
  return errors.flatMap(entry => {
    const code = (entry as { code?: unknown } | null)?.code;
    return typeof code === 'string' ? [code] : [];
  });
}

/**
 * Dictionary key (and params) of a failure. `code` and `reason` are different fields: a 424 is
 * told by its `reason`, a 429 by its `code` plus how long to wait, a 422 by the code of the field
 * that failed. A 404 or a 422 that has no field code is told by what the person was doing.
 */
export function errorFeedbackOf(
  error: unknown,
  operation: AssistantKeyOperation,
): Pick<AssistantKeyFeedback, 'key' | 'params'> {
  const status = errorStatus(error);
  const code = errorCode(error);
  const reason = errorReason(error);
  if (
    reason !== null &&
    (code === null || code === 'LLM_STUDENT_KEY' || status === 422) &&
    isStudentKeyReason(reason)
  ) {
    // The screen has its own copy for some reasons; the rest use the shared per-reason message.
    return {
      key: (ASSISTANT_KEY_ERROR_REASONS as readonly string[]).includes(reason)
        ? `${ERRORS}.${reason}`
        : `errors.byReason.${reason}`,
    };
  }
  if (status === 429 || code === 'LLM_STUDENT_KEY_RATE_LIMITED') {
    const action = operation === 'test' ? 'test' : 'save';
    const seconds = retryAfterOf(error);
    if (seconds === null) return { key: `${ERRORS}.rateLimited.${action}.unknown` };
    return seconds < MINUTE_SECONDS
      ? { key: `${ERRORS}.rateLimited.${action}.seconds`, params: { count: seconds } }
      : {
          key: `${ERRORS}.rateLimited.${action}.minutes`,
          params: { count: Math.ceil(seconds / MINUTE_SECONDS) },
        };
  }
  if (status === 422) {
    const field = fieldCodesOf(error).find(item =>
      (ASSISTANT_KEY_FIELD_CODES as readonly string[]).includes(item),
    );
    if (field) return { key: `${ERRORS}.${field}` };
    return { key: `${ERRORS}.unprocessable.${operation}` };
  }
  if (status === 404) return { key: `${ERRORS}.notFound.${operation}` };
  if (status === 0) return { key: `${ERRORS}.network` };
  return { key: `${ERRORS}.generic` };
}
