import { HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService, skipErrorToast } from '../../../core/http';
import { HelpManual, UploadHelpManualRequest } from './help-manuals.models';

/**
 * Los manuales de ayuda del chatbot: un PDF por audiencia en un catálogo global.
 * Todas las peticiones van por el gateway (`environment.apiUrl`) bajo `/api/llm/v1/help`.
 *
 * Las lecturas y las mutaciones son "calladas" (`skipErrorToast`): la pantalla muestra cada
 * fallo ella misma (estado de error de la lista o error mapeado en el diálogo de subida), así
 * que el interceptor no debe tostar nada que el operador ya ve.
 */
@Injectable({ providedIn: 'root' })
export class HelpManualsService {
  private readonly http = inject(HttpGenericService);

  /** Lista de manuales del catálogo global, una por audiencia. Se re-lee tras cada cambio. */
  manuals(): HttpResourceRef<HelpManual[] | undefined> {
    return this.http.resource<HelpManual[]>(() => ({
      url: API.helpManuals,
      context: skipErrorToast(),
    }));
  }

  /** Sube una nueva versión (multipart: `file` + `audience`). El backend indexa y activa. */
  upload(request: UploadHelpManualRequest): Observable<HelpManual> {
    const body = new FormData();
    body.append('file', request.file);
    body.append('audience', request.audience);
    return this.http.post<HelpManual, FormData>(API.helpManuals, body, {
      context: skipErrorToast(),
    });
  }

  /** Retiro lógico: el manual pasa a `RETIRED` y su audiencia se queda sin manual. */
  retire(id: string): Observable<void> {
    return this.http.delete<void>(API.helpManual(id), { context: skipErrorToast() });
  }
}
