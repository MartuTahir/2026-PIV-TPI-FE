import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { AccessHistoryPage } from './access-history.models';

/** The caller's own login history (GET /api/users/me/access-history). */
@Injectable({ providedIn: 'root' })
export class AccessHistoryService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * One page of the caller's logins, newest first. Asks again when `page` or `size`
   * change. `page` is zero-based.
   */
  historyResource(
    page: () => number,
    size: () => number,
  ): HttpResourceRef<AccessHistoryPage | undefined> {
    return this.httpService.resource<AccessHistoryPage>(() => ({
      url: API.accessHistory,
      params: { page: page(), size: size() },
    }));
  }
}
