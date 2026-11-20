import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { RouletteBetDraft, RouletteSpinResult } from './casino-play.models';

/** Every casino screen shows its own failure, so requests suppress the global error toast. */
const QUIET = (): { context: HttpContext } => ({
  context: new HttpContext().set(SKIP_ERROR_TOAST, true),
});

/** Single-player roulette spins for an active student session. */
@Injectable({ providedIn: 'root' })
export class CasinoRouletteService {
  private readonly http = inject(HttpGenericService);

  /** Places the spin bets and resolves the pocket, payouts and remaining chips. */
  spin(
    courseId: string,
    sessionId: number | string,
    bets: readonly RouletteBetDraft[],
  ): Observable<RouletteSpinResult> {
    const sanitized = bets.map(bet =>
      bet.selection === undefined || bet.selection === null
        ? { type: bet.type, amount: bet.amount }
        : { type: bet.type, selection: bet.selection, amount: bet.amount },
    );
    return this.http.post(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/roulette/spins`,
      { bets: sanitized },
      QUIET(),
    );
  }
}
