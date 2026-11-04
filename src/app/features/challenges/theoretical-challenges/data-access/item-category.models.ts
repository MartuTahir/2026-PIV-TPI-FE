import { errorStatus } from '../../../../core/http';

/** Longest name of a category, once trimmed (`ItemCategoryEntity.NAME_MAX_LENGTH`). */
export const CATEGORY_NAME_MAX_LENGTH = 60;

/** Most categories a question can be in; past it the backend answers 422. */
export const MAX_CATEGORIES_PER_ITEM = 20;

/** Filter value of every question, with or without categories. */
export const ALL_CATEGORIES = 'ALL';

/**
 * Filter value of the questions without any category. "Sin categoría" is not a stored
 * category: it is `uncategorized=true`, so it cannot be renamed nor deleted.
 */
export const UNCATEGORIZED = 'NONE';

/** A category of the bank (HU110), with how many live questions are in it. */
export interface ItemCategory {
  id: number;
  name: string;
  itemCount: number;
}

/** A category of one question, as each row of the bank and the question itself carry it. */
export interface ItemCategorySummary {
  id: number;
  name: string;
}

/**
 * The query parameters of a category filter value. They stay in camelCase: the interceptor does
 * not convert query parameters and the backend reads `categoryId` and `uncategorized` as they are.
 * @param filter {@link ALL_CATEGORIES}, {@link UNCATEGORIZED} or a category id
 * @returns the parameters to add to `GET /items`; none for every question
 */
export const categoryFilterParams = (filter: string | undefined): Record<string, string> => {
  if (!filter || filter === ALL_CATEGORIES) {
    return {};
  }
  return filter === UNCATEGORIZED ? { uncategorized: 'true' } : { categoryId: filter };
};

/** i18n key of the message for a read-only professor who tries to change the categories of a course. */
export const CATEGORY_READ_ONLY_KEY = 'theoryBankUi.categories.readOnly';

/**
 * Whether a create, rename, delete or assign was refused because the professor only reads the
 * course (403). Those calls skip the error toast, so the screen has to say it.
 * @param error the failed call
 * @returns true for a 403
 */
export const isCategoryReadOnly = (error: unknown): boolean => errorStatus(error) === 403;
