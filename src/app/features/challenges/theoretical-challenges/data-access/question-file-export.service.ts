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

/**
 * Optional filters of the export: a theory item type, and the id of a category of the course.
 * The backend takes a numeric id only, so the "without category" choice is not a filter here.
 */
export interface QuestionExportFilters {
  type?: string;
  categoryId?: number;
}

/** Downloads the course bank, or the part the filters choose, through the authenticated HTTP client. */
@Injectable({ providedIn: 'root' })
export class QuestionFileExportService {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  exportFile(
    cohortId: string,
    format: QuestionExportFormat,
    filters: QuestionExportFilters = {},
  ): Observable<Blob> {
    const params: Record<string, string> = { cohortId, format };
    if (filters.type) params['type'] = filters.type;
    if (filters.categoryId !== undefined) params['categoryId'] = String(filters.categoryId);
    return mapBlobProblem(
      this.http.getBlob(`${ITEMS_PATH}/export`, {
        params,
        context: inlineErrors(),
      }),
      this.i18n,
    );
  }
}
