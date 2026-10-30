import { Injectable, inject } from '@angular/core';
import { HttpContext, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';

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
        map(dto => ({
          totalCoins: dto.coins?.inCirculation ?? 0,
          totalLives: dto.lives?.lostTotal ?? 0,
          courseBalances: [],
          coinsEarned: dto.coins?.earned ?? 0,
          coinsSpent: dto.coins?.spent ?? 0,
          coinsInCirculation: dto.coins?.inCirculation ?? 0,
          coinsReserved: dto.coins?.reserved ?? 0,
          avgCoinsPerStudent: dto.coins?.averagePerStudent ?? 0,
          livesLost: dto.lives?.lostTotal ?? 0,
          studentsWithoutLives: dto.lives?.studentsWithoutLives ?? 0,
          cohortsWithAccounts: dto.cohorts?.withAccounts ?? 0,
        })),
        catchError(() =>
          of({
            totalCoins: 0,
            totalLives: 0,
            courseBalances: [],
            coinsEarned: 0,
            coinsSpent: 0,
            coinsInCirculation: 0,
            coinsReserved: 0,
            avgCoinsPerStudent: 0,
            livesLost: 0,
            studentsWithoutLives: 0,
            cohortsWithAccounts: 0,
          }),
        ),
      );
  }
}
