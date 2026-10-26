import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { mapBlobProblem } from '../../../../core/http/blob-problem';
import { I18nPort } from '../../../../core/i18n';
import { inlineErrors } from '../../data-access/challenge-error-message';
import { ITEMS_PATH } from './theory-bank.service';

/** Formats produced by the question bank backend. */
export const QUESTION_EXPORT_FORMATS = ['json', 'xlsx', 'csv', 'gift', 'xml'] as const;
export type QuestionExportFormat = (typeof QUESTION_EXPORT_FORMATS)[number];

/** Downloads the complete course bank through the authenticated HTTP client. */
@Injectable({ providedIn: 'root' })
export class QuestionFileExportService {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  exportFile(cohortId: string, format: QuestionExportFormat): Observable<Blob> {
    return mapBlobProblem(
      this.http.getBlob(`${ITEMS_PATH}/export`, {
        params: { cohortId, format },
        context: inlineErrors(),
      }),
      this.i18n,
    );
  }
}
