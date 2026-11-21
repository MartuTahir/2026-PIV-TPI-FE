import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../../../core/http';
import { NotebookSettings, NotebookSettingsValues, valuesOf } from './notebook-settings.models';

const SETTINGS_URL = '/llm/admin/notebook/settings';

/**
 * llm-service API of the student notebook for the whole organization. The screen tells every
 * failure itself, so the requests skip the global toast.
 */
@Injectable({ providedIn: 'root' })
export class NotebookSettingsService {
  private readonly http = inject(HttpGenericService);

  settings(): Observable<NotebookSettings> {
    return this.http.get<NotebookSettings>(SETTINGS_URL, { context: skipErrorToast() });
  }

  /** Replaces every value of the organization; the response is the same shape as the GET. */
  save(values: NotebookSettingsValues): Observable<NotebookSettings> {
    return this.http.put<NotebookSettings, NotebookSettingsValues>(SETTINGS_URL, valuesOf(values), {
      context: skipErrorToast(),
    });
  }
}
