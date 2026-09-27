import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, resource } from '@angular/core';

import { Observable, catchError, firstValueFrom, forkJoin, map, of } from 'rxjs';

import { LoggerService } from '../../../core/logger/logger.service';
import { AccountingApiService } from './accounting-http/accounting-api.service';
import { applyAccountingData } from './accounting-http/accounting-mapper';
import { canEquipItem, getAvailableQuantity } from './accounting-stock';
import { USER_ACCOUNTING_MOCK } from './accounting.mock';
import {
  CourseAccounting,
  EquipItemRequest,
  EquippedSlotRef,
  AccountingItem,
  UserAccounting,
} from './accounting.models';

/**
 * Data-access service for the Accounting feature.
 *
 * `userAccounting` starts from the local mock (course list, names, XP, level and
 * backpack are not owned by Accounting) and, for every course, overlays what the
 * Accounting microservice returns: balance and lives from `/me`, and the inventory
 * from `/me/items`. A course whose endpoints fail keeps its mock values, so the page
 * keeps working while the backend flags are still off. Consumers only read `value()`,
 * `isLoading()`, `error()` and `reload()`.
 *
 * TODO: take the course list from Courses (Tema 02) instead of the mock.
 */
@Injectable({ providedIn: 'root' })
export class AccountingService {
  private readonly api = inject(AccountingApiService);
  private readonly logger = inject(LoggerService);

  /** Accounting of the current user across all of their courses. */
  readonly userAccounting = resource<UserAccounting, unknown>({
    loader: () => this.loadUserAccounting(),
  });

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

  /** Mock base with each course overlaid by its real Accounting data, when available. */
  private async loadUserAccounting(): Promise<UserAccounting> {
    const base = structuredClone(USER_ACCOUNTING_MOCK);
    const courses = await Promise.all(base.courses.map(course => this.loadCourse(course)));
    return { ...base, courses, coins: courses.reduce((total, c) => total + c.coins, 0) };
  }

  /** Fetches `/me` and `/me/items` of one course; a failed call falls back to the mock. */
  private loadCourse(course: CourseAccounting): Promise<CourseAccounting> {
    const account$ = this.api
      .getMyAccount(course.courseId)
      .pipe(catchError((error: unknown) => this.unavailable('account', course.courseId, error)));
    const items$ = this.api.getMyItems(course.courseId).pipe(
      map(inventory => inventory.items),
      catchError((error: unknown) => this.unavailable('items', course.courseId, error)),
    );
    return firstValueFrom(
      forkJoin([account$, items$]).pipe(
        map(([account, items]) => applyAccountingData(course, account, items)),
      ),
    );
  }

  private unavailable(resourceName: string, courseId: string, error: unknown): Observable<null> {
    const status = error instanceof HttpErrorResponse ? error.status : undefined;
    this.logger.warn(`Accounting ${resourceName} unavailable, using mock`, { courseId, status });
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
