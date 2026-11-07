import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { HttpGenericService, skipErrorToast } from '../../../../../core/http';
import { ACCOUNTING_ENDPOINTS } from '../../../../accounting/data-access/accounting-http/accounting-endpoints';
import type { CoinGrantEntriesPage, CoinGrantsAuditQuery } from './coin-grants-audit.models';

/**
 * Reads the manual coin adjustments of the organization for the audit tab. Quiet: the tab tells a
 * failure in its own region, with the filters still in reach.
 */
@Injectable({ providedIn: 'root' })
export class CoinGrantsAuditService {
  private readonly http = inject(HttpGenericService);

  /** One page of entries, newest first; asks again whenever the query changes. */
  entriesResource(
    query: () => CoinGrantsAuditQuery | undefined,
  ): ResourceRef<CoinGrantEntriesPage | undefined> {
    return rxResource({
      params: query,
      stream: ({ params }) =>
        this.http.get<CoinGrantEntriesPage>(ACCOUNTING_ENDPOINTS.organizationCoinGrantEntries(), {
          params: wireParams(params),
          context: skipErrorToast(),
        }),
    });
  }
}

/** Query params in snake_case (the interceptor converts bodies, not params); empty ones left out. */
function wireParams(query: CoinGrantsAuditQuery): Record<string, string | number> {
  const params: Record<string, string | number> = { page: query.page, size: query.pageSize };
  const optional: [string, string][] = [
    ['course_id', query.courseId],
    ['requested_by', query.requestedBy],
    ['student_id', query.studentId],
    ['from', query.from],
    ['to', query.to],
  ];
  for (const [key, value] of optional) {
    if (value) params[key] = value;
  }
  return params;
}
