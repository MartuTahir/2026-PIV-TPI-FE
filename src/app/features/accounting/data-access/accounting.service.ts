import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, resource } from '@angular/core';

import { Observable, catchError, firstValueFrom, forkJoin, map, of } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { LoggerService } from '../../../core/logger/logger.service';
import { AccountingApiService } from './accounting-http/accounting-api.service';
import { applyAccountingData } from './accounting-http/accounting-mapper';
import { canEquipItem, getAvailableQuantity } from './accounting-stock';
import { USER_ACCOUNTING_MOCK } from './accounting.mock';
import { enrollmentToCourseAccounting } from './course-http/course-enrollment-mapper';
import { CourseEnrollmentsApiService } from './course-http/course-enrollments-api.service';
import {
  CourseAccounting,
  EquipItemRequest,
  EquippedSlotRef,
  AccountingItem,
  UserAccounting,
} from './accounting.models';
import { levelFromXp } from './level-curve';
import { RoadmapProgressApiService } from './roadmap-http/roadmap-progress-api.service';

/** Signed-in student the accounting is loaded for; both `undefined` when nobody is. */
interface StudentIdentity {
  studentId: string | undefined;
  name: string | undefined;
}

/**
 * Short display name, e.g. `Melina A.`: first given name plus the last-name initial;
 * `undefined` when there is no first name.
 */
function toDisplayName(firstName: string, lastName: string): string | undefined {
  const first = firstName.trim().split(/\s+/)[0];
  if (!first) {
    return undefined;
  }
  const initial = lastName.trim().charAt(0).toUpperCase();
  return initial ? `${first} ${initial}.` : first;
}

/**
 * Data-access service for the Accounting feature.
 *
 * `userAccounting` takes the courses from the student's enrollments in Course
 * (`/enrollments/me`, cohort id and name) and, for every course, overlays the real data
 * it can get: balance, lives and max lives from Accounting `/me`, the inventory from
 * Accounting `/me/items` and the course XP from Roadmap `progress`, from which the course
 * level is derived with the PAR-09 curve (`levelFromXp`); the user level is the highest
 * course level. The user id and name come from the signed-in user. The identity when
 * nobody is signed in and, when Course is not reachable, the whole course list come from
 * the local mock; a course whose endpoints fail keeps its starting values, so the page keeps
 * working while those services are not reachable.
 * Consumers only read `value()`, `isLoading()`, `error()` and `reload()`; the data is
 * fetched again when the signed-in user changes.
 */
@Injectable({ providedIn: 'root' })
export class AccountingService {
  private readonly api = inject(AccountingApiService);
  private readonly roadmap = inject(RoadmapProgressApiService);
  private readonly enrollments = inject(CourseEnrollmentsApiService);
  private readonly auth = inject(AuthService);
  private readonly logger = inject(LoggerService);

  /** Accounting of the current user across all of their courses. */
  readonly userAccounting = resource<UserAccounting, StudentIdentity>({
    params: () => {
      const user = this.auth.currentUser();
      return {
        studentId: user?.id,
        name: user ? toDisplayName(user.firstName, user.lastName) : undefined,
      };
    },
    loader: ({ params }) => this.loadUserAccounting(params),
  });

  /** XP, coins and lives per course (cohort id); empty until the accounting loads. */
  readonly statsByCourse = computed(
    () =>
      new Map(
        (this.userAccounting.hasValue() ? this.userAccounting.value().courses : []).map(course => [
          course.courseId,
          {
            xp: course.totalXp,
            coins: course.coins,
            lives: course.lives,
            maxLives: course.maxLives,
          },
        ]),
      ),
  );

  /**
   * Equips one unit of an owned item into a free slot (local state only for now).
   * The owned `quantity` is never modified: available units are derived from the
   * equipped slots. The request is ignored, leaving the state unchanged, when the
   * slot is not free, no unit is available, the item is already equipped for
   * that challenge type, or its type is not compatible with it (`canEquipItem`).
   *
   * TODO: call the Accounting equip endpoint once it exists and reconcile
   * the local state with its response.
   *
   * @returns whether the item was equipped.
   */
  equipItem(request: EquipItemRequest): boolean {
    return this.updateSlot(request, (course, slots) => {
      const item = course.unlockedItems.find(i => i.id === request.itemId);
      const hasStock = getAvailableQuantity(course, request.itemId) > 0;
      const alreadyInRow = slots.some(slot => slot?.id === request.itemId);
      const compatible = !!item && canEquipItem(item.type, request.challengeType);
      return slots[request.slotIndex] === null && item && hasStock && !alreadyInRow && compatible
        ? item
        : undefined;
    });
  }

  /**
   * Frees an equipped slot, which returns that unit to the available stock.
   *
   * TODO: call the Accounting unequip endpoint once it exists.
   *
   * @returns whether a slot was freed.
   */
  unequipItem(ref: EquippedSlotRef): boolean {
    return this.updateSlot(ref, (_course, slots) => (slots[ref.slotIndex] ? null : undefined));
  }

  /**
   * Mock base with each course overlaid by its real data, when available. Without a
   * signed-in user the mock `userId` and name are used; the dev proxy sends that id as
   * identity.
   */
  private async loadUserAccounting({ studentId, name }: StudentIdentity): Promise<UserAccounting> {
    const base = structuredClone(USER_ACCOUNTING_MOCK);
    const userId = studentId ?? base.userId;
    const enrolled = await firstValueFrom(this.loadEnrolledCourses());
    const courses = await Promise.all(
      (enrolled ?? base.courses).map(course => this.loadCourse(course, userId)),
    );
    const level = courses.length > 0 ? Math.max(...courses.map(c => c.level)) : base.level;
    return { ...base, userId, name: name ?? base.name, level, courses };
  }

  /**
   * One empty course per active enrollment in Course; an empty list is a real answer.
   * `null` when Course is not reachable, so the mock courses are used instead.
   */
  private loadEnrolledCourses(): Observable<CourseAccounting[] | null> {
    return this.enrollments.getMyEnrollments().pipe(
      map(enrollments => enrollments.map(enrollmentToCourseAccounting)),
      catchError((error: unknown) => this.unavailable('Course enrollments', error)),
    );
  }

  /**
   * Fetches Accounting `/me` and `/me/items` and Roadmap `progress` of one course;
   * each failed call falls back to the mock values it would have replaced.
   */
  private loadCourse(course: CourseAccounting, studentId: string): Promise<CourseAccounting> {
    const { courseId } = course;
    const account$ = this.api
      .getMyAccount(courseId)
      .pipe(
        catchError((error: unknown) => this.unavailable('Accounting account', error, courseId)),
      );
    const items$ = this.api.getMyItems(courseId).pipe(
      map(inventory => inventory.items),
      catchError((error: unknown) => this.unavailable('Accounting items', error, courseId)),
    );
    const xp$ = this.roadmap
      .getCourseXp(courseId, studentId)
      .pipe(catchError((error: unknown) => this.unavailable('Roadmap XP', error, courseId)));
    return firstValueFrom(
      forkJoin([account$, items$, xp$]).pipe(
        map(([account, items, totalXp]) => {
          const withAccounting = applyAccountingData(course, account, items);
          return totalXp === null ? withAccounting : { ...withAccounting, ...levelFromXp(totalXp) };
        }),
      ),
    );
  }

  private unavailable(source: string, error: unknown, courseId?: string): Observable<null> {
    const status = error instanceof HttpErrorResponse ? error.status : undefined;
    this.logger.warn(`${source} unavailable, using fallback`, { courseId, status });
    return of(null);
  }

  /**
   * Replaces one slot with the value returned by `resolve`; `undefined` means
   * the change is not allowed and nothing is written.
   */
  private updateSlot(
    ref: EquippedSlotRef,
    resolve: (
      course: CourseAccounting,
      slots: (AccountingItem | null)[],
    ) => AccountingItem | null | undefined,
  ): boolean {
    const accounting = this.userAccounting.value();
    const course = accounting?.courses.find(c => c.courseId === ref.courseId);
    const group = course?.equippedItems.find(g => g.challengeType === ref.challengeType);
    if (!accounting || !course || !group || !(ref.slotIndex in group.slots)) {
      return false;
    }

    const next = resolve(course, group.slots);
    if (next === undefined) {
      return false;
    }

    const updatedCourse: CourseAccounting = {
      ...course,
      equippedItems: course.equippedItems.map(g =>
        g === group ? { ...g, slots: g.slots.map((s, i) => (i === ref.slotIndex ? next : s)) } : g,
      ),
    };
    this.userAccounting.set({
      ...accounting,
      courses: accounting.courses.map(c => (c === course ? updatedCourse : c)),
    });
    return true;
  }
}
