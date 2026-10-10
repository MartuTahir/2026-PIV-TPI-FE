import { HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, computed, inject, linkedSignal } from '@angular/core';

import { AuthService } from '../../../core/auth/auth.service';
import { AccountingApiService } from './accounting-http/accounting-api.service';
import { toCourseAccounting } from './accounting-http/accounting-mapper';
import { equipInCourse, unequipInCourse } from './accounting-equip';
import {
  CourseAccounting,
  CourseRef,
  EquipItemRequest,
  EquippedSlotRef,
} from './accounting.models';
import { enrollmentToCourseRef } from './course-http/course-enrollment-mapper';
import {
  BackendCourseEnrollment,
  CourseEnrollmentsApiService,
} from './course-http/course-enrollments-api.service';
import { RoadmapProgressApiService } from './roadmap-http/roadmap-progress-api.service';

/** Value of a resource, or `undefined` while it has none (idle, loading or failed). */
function valueOf<T>(resource: HttpResourceRef<T | undefined>): T | undefined {
  return resource.hasValue() ? resource.value() : undefined;
}

/**
 * Accounting of the course the page shows, read with `httpResource`. `value` is set only
 * once Accounting answered both the account and the inventory; nothing is ever assumed in
 * their place. A failed Roadmap call does not block it: the course is marked
 * `xpUnavailable` instead.
 */
export interface CourseAccountingRef {
  readonly value: Signal<CourseAccounting | undefined>;
  readonly isLoading: Signal<boolean>;
  /** Error of the account or inventory request, the ones the course cannot do without. */
  readonly error: Signal<unknown>;
  reload(): void;
  /** Equips locally; see `equipInCourse`. @returns whether the item was equipped. */
  equipItem(request: EquipItemRequest): boolean;
  /** Frees a slot locally; see `unequipInCourse`. @returns whether a slot was freed. */
  unequipItem(ref: EquippedSlotRef): boolean;
}

/**
 * Data access of the economy page: the courses of the signed-in student, from Course, and
 * the accounting of one of them, from Accounting and Roadmap. When a service fails its
 * error is exposed, never replaced by sample data.
 */
@Injectable({ providedIn: 'root' })
export class CourseAccountingService {
  private readonly api = inject(AccountingApiService);
  private readonly roadmap = inject(RoadmapProgressApiService);
  private readonly enrollmentsApi = inject(CourseEnrollmentsApiService);
  private readonly auth = inject(AuthService);

  /** Signed-in student; `undefined` while nobody is, which skips every request. */
  private readonly studentId = computed(() => this.auth.currentUser()?.id);

  /** Active enrollments of the signed-in student. */
  readonly enrollments: HttpResourceRef<BackendCourseEnrollment[] | undefined> =
    this.enrollmentsApi.myEnrollmentsResource(() => this.studentId() !== undefined);

  /** Courses of the student, in Course order; empty while the enrollments are not read. */
  readonly courses = computed<CourseRef[]>(() =>
    (valueOf(this.enrollments) ?? []).map(enrollmentToCourseRef),
  );

  /**
   * Accounting of the course `courseId` names, refetched whenever it changes. Must be
   * called in an injection context (a field initializer of the page).
   */
  courseAccounting(courseId: () => string | undefined): CourseAccountingRef {
    const course = computed(() => this.courses().find(c => c.courseId === courseId()));
    const ref = computed(() => {
      const id = course()?.courseId;
      const studentId = this.studentId();
      return id && studentId ? { courseId: id, studentId } : undefined;
    });
    const account = this.api.myAccountResource(() => ref()?.courseId);
    const items = this.api.myItemsResource(() => ref()?.courseId);
    const xp = this.roadmap.courseXpResource(() => ref());

    const loaded = computed((): CourseAccounting | undefined => {
      const current = course();
      const state = valueOf(account);
      const inventory = valueOf(items);
      if (!current || !state || !inventory || xp.isLoading()) {
        return undefined;
      }
      return toCourseAccounting(current, state, inventory.items, valueOf(xp) ?? null);
    });
    // Local equip state on top of what was loaded; reset whenever the data changes.
    const value = linkedSignal(() => loaded());

    const apply = (next: CourseAccounting | undefined): boolean => {
      if (!next) {
        return false;
      }
      value.set(next);
      return true;
    };

    return {
      value: value.asReadonly(),
      isLoading: computed(() => account.isLoading() || items.isLoading() || xp.isLoading()),
      error: computed(() => account.error() ?? items.error()),
      reload: (): void => {
        account.reload();
        items.reload();
        xp.reload();
      },
      equipItem: (request: EquipItemRequest): boolean => {
        const current = value();
        return apply(current && equipInCourse(current, request));
      },
      unequipItem: (slot: EquippedSlotRef): boolean => {
        const current = value();
        return apply(current && unequipInCourse(current, slot));
      },
    };
  }
}
