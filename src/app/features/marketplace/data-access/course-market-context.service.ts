import {
  Injectable,
  Signal,
  WritableSignal,
  computed,
  inject,
  signal,
  untracked,
} from '@angular/core';

import { PermissionsService } from '../../../core/services/permissions.service';

import { CohortRole } from '../../courses/data-access/course-cohort.models';
import { cohortDisplayName } from '../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../courses/data-access/courses.service';

import { isCohortClosed } from './catalog-manage-eligibility';

/** What the market hub knows about a course, from its cohort. */
interface CourseContext {
  readonly name: string;
  readonly endDate: string;
  readonly closed: boolean;
  readonly readOnlyProfessor: boolean;
}

/**
 * Course-cohort the user is browsing in the course market (vitrina, auctions,
 * collaborative goals), to show its name in the hub header.
 *
 * Every hub section is its own route, so the header is created again on each
 * tab change. Name and closed state are cached per course for the whole session: each
 * course is fetched once, so switching tabs neither repeats the request nor makes
 * the name flicker back to the "Curso" placeholder.
 */
@Injectable({ providedIn: 'root' })
export class CourseMarketContextService {
  private readonly courses = inject(CoursesService);
  private readonly permissions = inject(PermissionsService);

  /** Whether the hub offers the own-inventory section (students only). */
  readonly canSeeOwnInventory = computed(() => this.permissions.can('viewOwnInventory'));

  /** Whether the hub offers the catalog management screens (professors). */
  readonly canManageCatalog = computed(() => this.permissions.can('manageCourseCatalog'));

  /** Courses whose lookup failed and has not been retried or answered since. */
  private readonly failures = signal<ReadonlySet<string>>(new Set());

  /** Bumped by `retryCourse`, so every derived signal looks the course up again. */
  private readonly retries = signal(0);

  private readonly contexts = new Map<string, WritableSignal<CourseContext | null>>();

  /** Calendar end date from the same cached cohort lookup. */
  courseEndDate(courseId: () => string | undefined): Signal<string | null> {
    return this.fromContext(courseId, context => context?.endDate ?? null);
  }

  /**
   * Display name of the course of `courseId()` (its configured name, or the
   * course base name), or `null` while unknown: loading, failed, or no id.
   * `getCohortById` already falls back to `course-cohorts/me`, which answers
   * every role. A failed lookup is retried the next time the course is shown.
   */
  courseName(courseId: () => string | undefined): Signal<string | null> {
    return this.fromContext(courseId, context => context?.name ?? null);
  }

  /**
   * Whether Courses archived the course of `courseId()`, so its market is read-only.
   * `false` while unknown (loading, failed, or no id): the backend still rejects
   * any purchase, publication or edition in a closed course with a 403, so a
   * stale or missing answer never lets a change through. It comes from the same
   * cached lookup as `courseName`, so a closure after the first visit shows up
   * on the next session.
   */
  courseClosed(courseId: () => string | undefined): Signal<boolean> {
    return this.fromContext(courseId, context => context?.closed ?? false);
  }

  /**
   * Whether the signed-in professor holds read-only access to the cohort of
   * `courseId()`: they see its vitrina but cannot publish or edit. `false` while
   * unknown, like `courseClosed`; the backend still rejects their writes.
   */
  professorReadOnly(courseId: () => string | undefined): Signal<boolean> {
    return this.fromContext(courseId, context => context?.readOnlyProfessor ?? false);
  }

  /**
   * Whether the market UI may offer changes (publish, edit, pause) in the course
   * of `courseId()`. Unlike `courseClosed` and `professorReadOnly` it fails
   * closed: `false` until the cohort lookup answers and for good if it fails,
   * so a read-only professor never sees actions flash while the role loads.
   */
  canMutate(courseId: () => string | undefined): Signal<boolean> {
    return this.fromContext(
      courseId,
      context => context !== null && !context.closed && !context.readOnlyProfessor,
    );
  }

  /**
   * Whether the lookup of the course of `courseId()` failed, so the market cannot tell
   * what the user may do there. `canMutate` stays false meanwhile: show the failure and
   * offer `retryCourse` instead of waiting for an answer that is not coming.
   */
  courseFailed(courseId: () => string | undefined): Signal<boolean> {
    const context = this.fromContext(courseId, current => current);
    return computed(() => {
      context(); // asks for the lookup, so a failure can come out of it
      const id = courseId();
      return id !== undefined && this.failures().has(id);
    });
  }

  /** Asks for the course's cohort again after a failed lookup. */
  retryCourse(courseId: string): void {
    this.failures.update(current => {
      const next = new Set(current);
      next.delete(courseId);
      return next;
    });
    this.retries.update(count => count + 1);
  }

  private fromContext<T>(
    courseId: () => string | undefined,
    pick: (context: CourseContext | null) => T,
  ): Signal<T> {
    return computed(() => {
      this.retries();
      const id = courseId();
      if (id === undefined || id === '') {
        return pick(null);
      }
      return pick(untracked(() => this.contextOf(id))());
    });
  }

  private contextOf(courseId: string): Signal<CourseContext | null> {
    const cached = this.contexts.get(courseId);
    if (cached) {
      return cached;
    }
    const context = signal<CourseContext | null>(null);
    this.contexts.set(courseId, context);
    this.courses.getCohortById(courseId).subscribe({
      next: cohort => {
        this.setFailed(courseId, false);
        context.set({
          name: cohortDisplayName(cohort),
          endDate: cohort.endDate,
          closed: isCohortClosed(cohort),
          readOnlyProfessor: cohort.professorRole === CohortRole.ReadOnlyProfessor,
        });
      },
      error: () => {
        this.contexts.delete(courseId);
        this.setFailed(courseId, true);
      },
    });
    return context;
  }

  private setFailed(courseId: string, failed: boolean): void {
    this.failures.update(current => {
      if (current.has(courseId) === failed) {
        return current;
      }
      const next = new Set(current);
      if (failed) {
        next.add(courseId);
      } else {
        next.delete(courseId);
      }
      return next;
    });
  }
}
