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

import { cohortDisplayName } from '../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../courses/data-access/courses.service';

/**
 * Course-cohort the user is browsing in the course market (vitrina, auctions,
 * collaborative goals), to show its name in the hub header.
 *
 * Every hub section is its own route, so the header is created again on each
 * tab change. Names are cached per course for the whole session: each course
 * is fetched once, so switching tabs neither repeats the request nor makes the
 * name flicker back to the "Curso" placeholder.
 */
@Injectable({ providedIn: 'root' })
export class CourseMarketContextService {
  private readonly courses = inject(CoursesService);
  private readonly permissions = inject(PermissionsService);

  /** Whether the hub offers the own-inventory section (students only). */
  readonly canSeeOwnInventory = computed(() => this.permissions.can('viewOwnInventory'));

  private readonly names = new Map<string, WritableSignal<string | null>>();

  /**
   * Display name of the course of `courseId()` (its configured name, or the
   * course base name), or `null` while unknown: loading, failed, or no id.
   * `getCohortById` already falls back to `course-cohorts/me`, which answers
   * every role. A failed lookup is retried the next time the course is shown.
   */
  courseName(courseId: () => string | undefined): Signal<string | null> {
    return computed(() => {
      const id = courseId();
      if (id === undefined || id === '') {
        return null;
      }
      return untracked(() => this.nameOf(id))();
    });
  }

  private nameOf(courseId: string): Signal<string | null> {
    const cached = this.names.get(courseId);
    if (cached) {
      return cached;
    }
    const name = signal<string | null>(null);
    this.names.set(courseId, name);
    this.courses.getCohortById(courseId).subscribe({
      next: cohort => name.set(cohortDisplayName(cohort)),
      error: () => this.names.delete(courseId),
    });
    return name;
  }
}
