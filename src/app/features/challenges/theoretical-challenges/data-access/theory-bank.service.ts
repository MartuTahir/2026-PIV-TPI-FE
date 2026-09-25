import { Injectable, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import { TheoryItem, TheoryItemRequest, TheoryItemType } from './theory-bank.models';

/**
 * API path of the theoretical-challenge microservice. `HttpGenericService`
 * prefixes it with `environment.apiUrl` (`/api`), and the dev proxy / gateway
 * routes it to the service. The gateway does not rewrite the path.
 */
export const THEORETICAL_CHALLENGE_API_PATH = '/theoretical-challenge';

/**
 * Builds the endpoint that lists the professor's bank, optionally filtered by
 * question type.
 * @param type question type to filter by, or undefined for every type
 * @returns the bank listing endpoint
 */
export const itemsEndpoint = (type?: TheoryItemType): string =>
  type
    ? `${THEORETICAL_CHALLENGE_API_PATH}/items?type=${type}`
    : `${THEORETICAL_CHALLENGE_API_PATH}/items`;

/**
 * Access to the professor's theory question bank.
 *
 * The listing is a declarative `httpResource`: changing the type filter
 * re-fetches it. The backend scopes the bank to the authenticated professor,
 * so the request carries no author id.
 */
@Injectable({ providedIn: 'root' })
export class TheoryBankService {
  private readonly httpService = inject(HttpGenericService);
  private readonly typeFilter = signal<TheoryItemType | undefined>(undefined);

  /** Question type currently used to filter the bank, if any. */
  readonly selectedType = this.typeFilter.asReadonly();

  /** The professor's bank with the current version of each question. */
  readonly items = this.httpService.resource<TheoryItem[]>(() => itemsEndpoint(this.typeFilter()));

  /**
   * Filters the bank by question type.
   * @param type question type to keep, or undefined to list every type
   */
  filterByType(type: TheoryItemType | undefined): void {
    this.typeFilter.set(type);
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
