import { Injectable, inject } from '@angular/core';
import { catchError, Observable, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { ToastService } from '../../../core/services/toast.service';

/**
 * Survey payload type for mutation requests.
 */
export type SurveyResponsePayload = Record<string, unknown>;

/**
 * Example data-access service for the Surveys feature.
 *
 * This is intentionally a minimal scaffolding example. Replace the
 * placeholder endpoint and add real typed models once the actual API
 * contract for this feature is defined.
 */
@Injectable({ providedIn: 'root' })
export class SurveysService {
  private readonly httpService = inject(HttpGenericService);
  private readonly toast = inject(ToastService);

  /**
   * Example reactive query using httpResource. Replace '/v1/surveys'
   * with the real endpoint when it exists.
   */
  readonly items = this.httpService.resource<unknown[]>(() => '/v1/surveys');

  /**
   * Imperative mutation with user feedback on error.
   */
  exampleCreate(payload: SurveyResponsePayload): Observable<unknown> {
    return this.httpService.post<unknown>('/v1/surveys', payload).pipe(
      catchError((error: unknown) => {
        this.toast.error(
          'No se pudo registrar la respuesta de la encuesta. Verificá tu conexión e intentá enviar nuevamente.',
        );
        return throwError(() => (error instanceof Error ? error : new Error(String(error))));
      }),
    );
  }
}
