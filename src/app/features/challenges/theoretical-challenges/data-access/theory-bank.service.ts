import { Injectable, inject, signal } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';

import { TheoryItem, TheoryItemType } from './theory-bank.models';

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
}
