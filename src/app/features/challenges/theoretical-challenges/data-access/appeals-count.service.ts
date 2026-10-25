import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';
import { inlineErrors } from '../../data-access/challenge-error-message';

export const APPEALS_COUNT_ENDPOINT = '/theoretical-challenge/corrections/appeals/count';

export interface AppealsCountResponse {
  readonly pending: number;
}

/**
 * Servicio para consultar el conteo de preguntas apeladas pendientes de revisión
 * en un cuestionario teórico.
 */
@Injectable({ providedIn: 'root' })
export class AppealsCountService {
  private readonly http = inject(HttpGenericService);

  /**
   * Consulta reactiva de apelaciones pendientes por content_id.
   * Utiliza HttpGenericService.resource() y silencia el toast global ante fallos.
   * Si contentId() es indefinido o vacío, no dispara ninguna petición HTTP.
   */
  resource(contentId: () => string | undefined): HttpResourceRef<AppealsCountResponse | undefined> {
    return this.http.resource<AppealsCountResponse>(() => {
      const id = contentId()?.trim();
      return id
        ? {
            url: APPEALS_COUNT_ENDPOINT,
            params: { content_id: id },
            context: inlineErrors(),
          }
        : undefined;
    });
  }
}
