import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../../core/http';
import { inlineErrors } from '../../data-access/challenge-error-message';

import { ItemCategory, ItemCategorySummary } from './item-category.models';
import { ITEMS_PATH, THEORETICAL_CHALLENGE_API_PATH } from './theory-bank.service';

/** HU110: the professor's own categories of the bank. */
export const ITEM_CATEGORIES_PATH = `${THEORETICAL_CHALLENGE_API_PATH}/item-categories`;

/**
 * The professor's categories of the bank (HU110). The backend scopes them to the authenticated
 * professor: a category of another one answers 404, as a question of another one does.
 */
@Injectable({ providedIn: 'root' })
export class ItemCategoryService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * The professor's categories by name, with their number of questions. The bank's category
   * manager shows a failed read in place, and the pickers that read it are secondary, so it
   * raises no global toast.
   */
  readonly categories = this.httpService.resource<ItemCategory[]>(() => ({
    url: ITEM_CATEGORIES_PATH,
    context: skipErrorToast(),
  }));

  /**
   * Creates a category. A repeated name answers 409 with `name: item.category.name_taken`.
   * @param name the name; the backend trims it
   * @returns the new category, without questions
   */
  create(name: string): Observable<ItemCategory> {
    // A refused name is shown on the name field.
    return this.httpService
      .post<ItemCategory>(ITEM_CATEGORIES_PATH, { name }, { context: inlineErrors() })
      .pipe(tap(() => this.reload()));
  }

  /**
   * Renames a category; its questions do not change.
   * @param id the category
   * @param name the new name
   * @returns the renamed category with its number of questions
   */
  rename(id: number, name: string): Observable<ItemCategory> {
    // A refused name is shown on the name field.
    return this.httpService
      .put<ItemCategory>(`${ITEM_CATEGORIES_PATH}/${id}`, { name }, { context: inlineErrors() })
      .pipe(tap(() => this.reload()));
  }

  /**
   * Deletes a category. Its questions stay in the bank; the ones that had only this one end up
   * without a category.
   * @param id the category
   * @returns completes once deleted
   */
  delete(id: number): Observable<void> {
    return this.httpService
      .delete<void>(`${ITEM_CATEGORIES_PATH}/${id}`)
      .pipe(tap(() => this.reload()));
  }

  /**
   * Replaces every category of a question. It does not create a version of the question.
   * @param itemId the question of the bank
   * @param categoryIds the whole set; empty leaves the question without a category
   * @returns the categories the question ended up in, by name
   */
  assign(itemId: number, categoryIds: readonly number[]): Observable<ItemCategorySummary[]> {
    // The bank's categories drawer and the question editor explain a failure in place.
    return this.httpService
      .put<ItemCategorySummary[]>(
        `${ITEMS_PATH}/${itemId}/categories`,
        { categoryIds },
        { context: inlineErrors() },
      )
      .pipe(tap(() => this.reload()));
  }

  /** Reloads the categories and their counts. */
  reload(): void {
    this.categories.reload?.();
  }
}
