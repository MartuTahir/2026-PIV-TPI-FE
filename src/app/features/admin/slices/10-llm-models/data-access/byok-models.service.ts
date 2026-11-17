import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { ByokModel, byokListOf, ByokModelsRequest } from './byok-models.models';

type ByokList =
  | readonly ByokModel[]
  | { readonly items: readonly ByokModel[] }
  | { readonly models: readonly ByokModel[] };

const BYOK_MODELS_URL = '/llm/admin/byok-models';

/** The screen shows these failures itself, so they raise no global toast. */
const quiet = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/** The models the ADMIN enables for students' own keys (`/llm/admin/byok-models`). */
@Injectable({ providedIn: 'root' })
export class ByokModelsService {
  private readonly http = inject(HttpGenericService);

  /**
   * @param when whether to fetch (platform scope only)
   * @returns the models with their marks
   */
  resource(when: () => boolean): HttpResourceRef<ByokList | undefined> {
    return this.http.resource<ByokList>(() =>
      when() ? { url: BYOK_MODELS_URL, context: quiet() } : undefined,
    );
  }

  /**
   * @param request the marks of every model
   * @returns the models as saved
   */
  save(request: ByokModelsRequest): Observable<readonly ByokModel[]> {
    return this.http
      .put<ByokList, ByokModelsRequest>(BYOK_MODELS_URL, request, { context: quiet() })
      .pipe(map(byokListOf));
  }
}
