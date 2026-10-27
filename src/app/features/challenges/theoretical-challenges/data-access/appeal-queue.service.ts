import { Injectable, inject } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

import { PendingAppeal, ResolveAppealRequest, ResolvedAppeal } from './appeal.models';
import { CORRECTIONS_PATH } from './manual-correction.service';

/** Base path of the professor's appeals (HU122). */
export const APPEALS_PATH = `${CORRECTIONS_PATH}/appeals`;

/** How many appeals wait for the professor; read by `AppealsCountService`, per content. */
export const APPEALS_COUNT_PATH = `${APPEALS_PATH}/count`;

/**
 * Builds the endpoint that resolves one appeal (HU122).
 * @param appealId the appeal, as the queue returned it
 * @returns the `POST /corrections/appeals/{appealId}/resolve` endpoint
 */
export const resolveAppealEndpoint = (appealId: string): string =>
  `${APPEALS_PATH}/${appealId}/resolve`;

/**
 * Access to the professor's appeals (HU122). Like the correction queue it is anonymous (HU56):
 * nothing here reads or sends who the student is nor which attempt the answer came from.
 */
@Injectable({ providedIn: 'root' })
export class AppealQueueService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * The pending appeals of the professor's contents, oldest first. The inbox shows a failed read in
   * its own error state, so it raises no global toast.
   */
  readonly pending = this.httpService.resource<PendingAppeal[]>(() => ({
    url: APPEALS_PATH,
    context: new HttpContext().set(SKIP_ERROR_TOAST, true),
  }));

  /**
   * Resolves an appeal: keeps the grade or changes it, always with an answer for the student.
   * The screen shows the failure next to the form, so it raises no global toast.
   * @param appealId the appeal to resolve
   * @param request the decision, the new grade (only when modifying) and the answer
   * @returns the resolved appeal
   */
  resolve(appealId: string, request: ResolveAppealRequest): Observable<ResolvedAppeal> {
    return this.httpService.post<ResolvedAppeal, ResolveAppealRequest>(
      resolveAppealEndpoint(appealId),
      request,
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /** Reloads the list after an appeal is resolved. */
  reload(): void {
    this.pending.reload();
  }
}
