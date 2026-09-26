import { HttpResourceRequest } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import {
  BANK_PAGE_SIZE,
  BankPage,
  TheoryItem,
  TheoryItemRequest,
  TheoryItemSummary,
  TheoryItemType,
} from './theory-bank.models';

/**
 * API path of the theoretical-challenge microservice. `HttpGenericService`
 * prefixes it with `environment.apiUrl` (`/api`), and the dev proxy / gateway
 * routes it to the service. The gateway does not rewrite the path.
 */
export const THEORETICAL_CHALLENGE_API_PATH = '/theoretical-challenge';

/** Endpoint that lists the professor's bank. */
export const ITEMS_PATH = `${THEORETICAL_CHALLENGE_API_PATH}/items`;

/** Which page of the bank to ask for (HU58). */
export interface BankPageQuery {
  /** Question type to filter by, or undefined for every type. */
  type?: TheoryItemType;
  /** Zero-based page number. */
  page: number;
  /** Questions per page, 1 to 50. */
  size: number;
}

/**
 * Builds the request of one page of the professor's bank. The backend
 * paginates and filters, newest questions first.
 * @param query the page, its size and the optional type filter
 * @returns the bank listing request
 */
export const bankPageRequest = ({ type, page, size }: BankPageQuery): HttpResourceRequest => ({
  url: ITEMS_PATH,
  params: type ? { page, size, type } : { page, size },
});

/**
 * Access to the professor's theory question bank.
 *
 * The listing is a declarative `httpResource` paginated on the server: changing
 * the page or the type filter re-fetches it. The backend scopes the bank to the
 * authenticated professor, so the request carries no author id.
 */
@Injectable({ providedIn: 'root' })
export class TheoryBankService {
  private readonly httpService = inject(HttpGenericService);
  private readonly typeFilter = signal<TheoryItemType | undefined>(undefined);
  private readonly pageIndex = signal(0);

  /** Question type currently used to filter the bank, if any. */
  readonly selectedType = this.typeFilter.asReadonly();

  /** Zero-based page of the bank currently listed. */
  readonly currentPage = this.pageIndex.asReadonly();

  /** One page of the professor's bank with the current version of each question. */
  readonly items = this.httpService.resource<BankPage<TheoryItemSummary>>(() =>
    bankPageRequest({ type: this.typeFilter(), page: this.pageIndex(), size: BANK_PAGE_SIZE }),
  );

  /**
   * Filters the bank by question type, starting again from the first page.
   * @param type question type to keep, or undefined to list every type
   */
  filterByType(type: TheoryItemType | undefined): void {
    this.typeFilter.set(type);
    this.pageIndex.set(0);
  }

  /**
   * Lists another page of the bank.
   * @param page zero-based page number; negative values are ignored
   */
  goToPage(page: number): void {
    if (page >= 0) {
      this.pageIndex.set(page);
    }
  }

  /**
   * Fetches an individual question by its itemId.
   * @param itemId the ID of the item
   * @returns observable with the question details
   */
  getItem(itemId: number): Observable<TheoryItem> {
    return this.httpService.get<TheoryItem>(`${THEORETICAL_CHALLENGE_API_PATH}/items/${itemId}`);
  }

  /**
   * Creates a new question in the theory bank.
   * @param request the question creation payload
   * @returns observable with the created question
   */
  createItem(request: TheoryItemRequest): Observable<TheoryItem> {
    return this.httpService.post<TheoryItem>(`${THEORETICAL_CHALLENGE_API_PATH}/items`, request);
  }

  /**
   * Updates an existing question, creating a new immutable version in the bank.
   * @param itemId the ID of the item to update
   * @param request the new question data
   * @returns observable with the updated question
   */
  updateItem(itemId: number, request: TheoryItemRequest): Observable<TheoryItem> {
    return this.httpService.put<TheoryItem>(
      `${THEORETICAL_CHALLENGE_API_PATH}/items/${itemId}`,
      request,
    );
  }

  /**
   * Logically deletes a question from the bank.
   * @param itemId the ID of the item to delete
   * @returns observable that completes upon deletion
   */
  deleteItem(itemId: number): Observable<void> {
    return this.httpService.delete<void>(`${THEORETICAL_CHALLENGE_API_PATH}/items/${itemId}`);
  }
}
