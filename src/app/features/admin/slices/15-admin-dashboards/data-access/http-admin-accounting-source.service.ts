import { Injectable, inject } from '@angular/core';
import { HttpContext, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import type {
  AccountingMetricsData,
  AdminAccountingSource,
  EconomySummaryDto,
} from './admin-dashboards.models';

@Injectable({ providedIn: 'root' })
export class HttpAdminAccountingSource implements AdminAccountingSource {
  private readonly http = inject(HttpGenericService);

  getAccountingData(
    from?: string,
    to?: string,
    courseId?: string,
  ): Observable<AccountingMetricsData> {
    let params = new HttpParams();
    if (from) {
      params = params.set('from', from);
    }
    if (to) {
      params = params.set('to', to);
    }
    if (courseId) {
      params = params.set('courseId', courseId);
    }

    return this.http
      .get<EconomySummaryDto>(API.accountingEconomySummary, {
        params,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        // A failure (403, 503...) is not mapped to figures: it reaches the page, which shows its
        // error state. A field the backend omits is unavailable (null); a reported 0 stays 0.
        map(dto => ({
          totalCoins: dto.coins?.inCirculation ?? null,
          totalLives: dto.lives?.lostTotal ?? null,
          courseBalances: [],
          coinsEarned: dto.coins?.earned ?? null,
          coinsSpent: dto.coins?.spent ?? null,
          coinsInCirculation: dto.coins?.inCirculation ?? null,
          coinsReserved: dto.coins?.reserved ?? null,
          avgCoinsPerStudent: dto.coins?.averagePerStudent ?? null,
          livesLost: dto.lives?.lostTotal ?? null,
          studentsWithoutLives: dto.lives?.studentsWithoutLives ?? null,
          cohortsWithAccounts: dto.cohorts?.withAccounts ?? null,
        })),
      );
  }
}
