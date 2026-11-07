import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap, throwError } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../../core/http';

import { ItemCategory, ItemCategorySummary } from './item-category.models';
import { COHORT_PARAM } from './course-bank';
import { ITEMS_PATH, THEORETICAL_CHALLENGE_API_PATH } from './theory-bank.service';

/** HU110: the categories of the bank of a course. */
export const ITEM_CATEGORIES_PATH = `${THEORETICAL_CHALLENGE_API_PATH}/item-categories`;

/**
 * The categories of the bank of a course (HU110). They belong to the course and all its professors
 * share them; list and create ask for the course (`?cohortId=`, 400 without it). Rename, delete and
 * assign do not: the backend takes the course from the category or the question. A read-only
 * professor lists them, but create, rename, delete and assign answer 403.
 */
@Injectable({ providedIn: 'root' })
export class ItemCategoryService {
  private readonly httpService = inject(HttpGenericService);

  private readonly course = signal<string | undefined>(undefined);

  /** The course whose categories are listed, or undefined outside a course. */
  readonly cohortId = this.course.asReadonly();

  /** The categories of the course by name, with their number of questions; nothing without a course. */
  readonly categories = this.httpService.resource<ItemCategory[]>(() => {
    const cohortId = this.course();
    return cohortId
      ? { url: ITEM_CATEGORIES_PATH, params: { [COHORT_PARAM]: cohortId } }
      : undefined;
  });

  /**
   * Works on the categories of a course, as `TheoryBankService.useCourse` does for the bank.
   * @param cohortId the course, or undefined outside a course (nothing is requested)
   */
  useCourse(cohortId: string | undefined): void {
    this.course.set(cohortId);
  }

  /**
   * Creates a category in the course in use, or a subcategory of one. A repeated name among its
   * siblings answers 409 with `name: item.category.name_taken`; past the limit, 422; a parent that
   * is a subcategory, 422 `parent_id: item.category.too_deep`; a missing parent, 404.
   * @param name the name; the backend trims it
   * @param parentId the first-level category it goes in; none creates a first-level category
   * @returns the new category, without questions
   */
  create(name: string, parentId?: number): Observable<ItemCategory> {
    const cohortId = this.course();
    if (!cohortId) {
      // Without the course the backend would answer 400: better to say what is missing.
      return throwError(() => new Error('A category is created in a course: call useCourse first'));
    }
    const params: Record<string, string> = { [COHORT_PARAM]: cohortId };
    if (parentId !== undefined) {
      params['parentId'] = String(parentId);
    }
    return this.httpService
      .post<ItemCategory>(ITEM_CATEGORIES_PATH, { name }, { params, context: skipErrorToast() })
      .pipe(tap(() => this.reload()));
  }

  /**
   * Renames a category or a subcategory; its questions do not change.
   * @param id the category
   * @param name the new name
   * @returns the renamed category with its number of questions
   */
  rename(id: number, name: string): Observable<ItemCategory> {
    return this.httpService
      .put<ItemCategory>(`${ITEM_CATEGORIES_PATH}/${id}`, { name }, { context: skipErrorToast() })
      .pipe(tap(() => this.reload()));
  }

  /**
   * Deletes a category, and its subcategories with it. Its questions stay in the bank; the ones
   * that had only these end up without a category.
   * @param id the category
   * @returns completes once deleted
   */
  delete(id: number): Observable<void> {
    return this.httpService
      .delete<void>(`${ITEM_CATEGORIES_PATH}/${id}`, { context: skipErrorToast() })
      .pipe(tap(() => this.reload()));
  }

  /**
   * Replaces every category of a question. It does not create a version of the question.
   * @param itemId the question of the bank
   * @param categoryIds the whole set; empty leaves the question without a category
   * @returns the categories the question ended up in, by name
   */
  assign(itemId: number, categoryIds: readonly number[]): Observable<ItemCategorySummary[]> {
    return this.httpService
      .put<ItemCategorySummary[]>(
        `${ITEMS_PATH}/${itemId}/categories`,
        { categoryIds },
        { context: skipErrorToast() },
      )
      .pipe(tap(() => this.reload()));
  }

  /** Reloads the categories and their counts. */
  reload(): void {
    this.categories.reload?.();
  }
}
