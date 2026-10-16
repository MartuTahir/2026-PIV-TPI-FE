import { HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, computed, inject } from '@angular/core';

import { AuthService } from '../../../core/auth/auth.service';
import { AccountingApiService } from './accounting-http/accounting-api.service';
import {
  toCourseAccounting,
  toEquipSummary,
  toPendingPurchases,
} from './accounting-http/accounting-mapper';
import type { BackendItemStatus } from './accounting-http/backend-accounting.dto';
import { CourseAccounting, CourseRef, EquipSummary, PendingPurchase } from './accounting.models';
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
  /**
   * Marks as EQUIPPED exactly the instances Accounting says are equipped now, and the rest
   * that were as AVAILABLE, without asking again: only what changed is drawn again.
   */
  applyEquipped(equipped: readonly string[]): void;
  /** Asks for the inventory again, keeping what is shown until it answers. */
  reloadItems(): void;
}

/** Equipment summary of one course, read with `httpResource`. */
export interface EquipSummaryRef {
  readonly value: Signal<EquipSummary | undefined>;
  readonly isLoading: Signal<boolean>;
  readonly error: Signal<unknown>;
  reload(): void;
  /** Same as `CourseAccountingRef.applyEquipped`, for the summary. */
  applyEquipped(equipped: readonly string[]): void;
}

/**
 * The instances in their state after an equipment change: the listed ones become EQUIPPED
 * and an EQUIPPED one left out goes back to AVAILABLE. Reserved and consumed ones stay.
 */
export function withEquipped<T extends { itemInstanceId: string; status: BackendItemStatus }>(
  items: readonly T[],
  equipped: readonly string[],
): T[] {
  const on = new Set(equipped);
  return items.map(item => {
    if (item.status === 'AVAILABLE' && on.has(item.itemInstanceId)) {
      return { ...item, status: 'EQUIPPED' };
    }
    if (item.status === 'EQUIPPED' && !on.has(item.itemInstanceId)) {
      return { ...item, status: 'AVAILABLE' };
    }
    return item;
  });
}

/** Purchases in progress of one course, read with `httpResource`. */
export interface PendingPurchasesRef {
  readonly value: Signal<PendingPurchase[] | undefined>;
  readonly isLoading: Signal<boolean>;
  readonly error: Signal<unknown>;
  reload(): void;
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

    const value = computed((): CourseAccounting | undefined => {
      const current = course();
      const state = valueOf(account);
      const inventory = valueOf(items);
      if (!current || !state || !inventory || xp.isLoading()) {
        return undefined;
      }
      return toCourseAccounting(current, state, inventory.items, valueOf(xp) ?? null);
    });
    return {
      value,
      isLoading: computed(() => account.isLoading() || items.isLoading() || xp.isLoading()),
      error: computed(() => account.error() ?? items.error()),
      reload: (): void => {
        account.reload();
        items.reload();
        xp.reload();
      },
      applyEquipped: (equipped): void => {
        if (!items.hasValue()) return;
        items.value.update(inventory =>
          inventory ? { ...inventory, items: withEquipped(inventory.items, equipped) } : inventory,
        );
      },
      reloadItems: (): void => {
        items.reload();
      },
    };
  }

  /**
   * Equipment summary of the signed-in student in the course `courseId` names, from
   * Accounting `equip-summary` (the student may only ask for their own id). Like the course
   * accounting, it is only asked for a course the student is enrolled in, so a stale or
   * unrelated id never reaches Accounting. Must be called in an injection context.
   */
  equipSummary(courseId: () => string | undefined): EquipSummaryRef {
    const summary = this.api.studentEquipSummaryResource(() => {
      const id = this.courses().find(c => c.courseId === courseId())?.courseId;
      const studentId = this.studentId();
      return id && studentId ? { courseId: id, studentId } : undefined;
    });
    return {
      value: computed(() => {
        const raw = valueOf(summary);
        return raw ? toEquipSummary(raw) : undefined;
      }),
      isLoading: summary.isLoading,
      error: summary.error,
      reload: (): void => {
        summary.reload();
      },
      applyEquipped: (equipped): void => {
        if (!summary.hasValue()) return;
        summary.value.update(raw =>
          raw ? { ...raw, items: withEquipped(raw.items, equipped) } : raw,
        );
      },
    };
  }

  /**
   * Coins the signed-in student has reserved in the course `courseId` names for Market
   * orders still in progress (PENDING coin holds). Must be called in an injection context.
   */
  pendingPurchases(courseId: () => string | undefined): PendingPurchasesRef {
    const holds = this.api.myCoinHoldsResource(() =>
      this.studentId() !== undefined ? courseId() : undefined,
    );
    return {
      value: computed(() => {
        const raw = valueOf(holds);
        return raw ? toPendingPurchases(raw) : undefined;
      }),
      isLoading: holds.isLoading,
      error: holds.error,
      reload: (): void => {
        holds.reload();
      },
    };
  }
}
