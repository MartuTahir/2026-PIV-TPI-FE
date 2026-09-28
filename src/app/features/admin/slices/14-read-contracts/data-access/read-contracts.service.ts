import { Injectable, inject } from '@angular/core';
import { HttpResourceRef } from '@angular/common/http';

import { HttpGenericService } from '../../../../../core/http';

import { READ_CONTRACTS_ENDPOINT, ReadContract } from './read-contract.model';

/**
 * Data-access service for the read contracts registry (S8, HT01 #3522).
 *
 * The endpoint returns a plain JSON array (no `ApiResponse` envelope).
 * Resources must be created from an injection context (e.g. a component
 * field initializer).
 */
@Injectable({ providedIn: 'root' })
export class ReadContractsService {
  private readonly httpService = inject(HttpGenericService);

  /** Reactive query for every read contract with its live ingestion state. */
  contractsResource(): HttpResourceRef<ReadContract[] | undefined> {
    return this.httpService.resource<ReadContract[]>(() => READ_CONTRACTS_ENDPOINT);
  }
}
