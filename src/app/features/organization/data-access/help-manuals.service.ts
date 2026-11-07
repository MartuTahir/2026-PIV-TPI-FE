import { HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService, skipErrorToast } from '../../../core/http';
import {
  HelpManual,
  HelpManualDto,
  toHelpManual,
  UploadHelpManualRequest,
} from './help-manuals.models';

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
    return this.http.resource<HelpManual[]>(
      () => ({
        url: API.helpManuals,
        context: skipErrorToast(),
      }),
      { parse: raw => (raw as HelpManualDto[]).map(toHelpManual) },
    );
  }

  /** Sube una nueva versión (multipart: `file` + `audience`). El backend indexa y activa. */
  upload(request: UploadHelpManualRequest): Observable<HelpManual> {
    const body = new FormData();
    body.append('file', request.file);
    body.append('audience', request.audience);
    return this.http
      .post<HelpManualDto, FormData>(API.helpManuals, body, { context: skipErrorToast() })
      .pipe(map(toHelpManual));
  }

  /**
   * El PDF original de un manual, en cualquier estado. Se pide como `blob` por el cliente HTTP
   * (lleva la sesión del gateway, que una navegación del navegador no manda) y se muestra con una
   * URL de objeto. Es callada: la vista previa muestra su propio fallo.
   */
  file(id: string): Observable<Blob> {
    return this.http.getBlob(API.helpManualFile(id), { context: skipErrorToast() });
  }

  /** Descarta un intento `FAILED`. Un manual activo no se borra: el backend responde 409. */
  discard(id: string): Observable<void> {
    return this.http.delete<void>(API.helpManual(id), { context: skipErrorToast() });
  }
}
