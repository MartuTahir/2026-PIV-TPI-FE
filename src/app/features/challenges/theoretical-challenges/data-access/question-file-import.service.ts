import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { inlineErrors } from '../../data-access/challenge-error-message';

import {
  QuestionImportResult,
  QuestionImportTemplateFormat,
  RawQuestionImportResult,
  normalizeImportResult,
} from './question-file-import.models';
import { ITEMS_PATH } from './theory-bank.service';

/** Endpoint of the import (HU93 spike, HU108). */
export const QUESTION_IMPORT_PATH = `${ITEMS_PATH}/imports`;

/** Endpoint of the template (HU108, #8206): only a professor can download it. */
export const QUESTION_IMPORT_TEMPLATE_PATH = `${QUESTION_IMPORT_PATH}/template`;

/** Multipart part the backend reads the file from (`ItemFileImportService.FILE_FIELD`). */
export const QUESTION_IMPORT_FILE_FIELD = 'file';

/**
 * HU108: sends a file of questions to the bank of a course.
 *
 * The body is `FormData`, which the case-converter interceptor leaves untouched; the course goes
 * as the `cohortId` query parameter, like every write of the bank since HU111. Errors are shown
 * inline by the import screen, so the global toast is off.
 */
@Injectable({ providedIn: 'root' })
export class QuestionFileImportService {
  private readonly http = inject(HttpGenericService);

  /**
   * Imports the questions of a file into the bank of a course.
   * @param cohortId the course whose bank receives the questions
   * @param file the file picked by the professor
   * @returns what happened with every row
   */
  importFile(cohortId: string, file: File): Observable<QuestionImportResult> {
    const body = new FormData();
    body.append(QUESTION_IMPORT_FILE_FIELD, file, file.name);
    return this.http
      .post<RawQuestionImportResult | null>(QUESTION_IMPORT_PATH, body, {
        params: { cohortId },
        context: inlineErrors(),
      })
      .pipe(map(normalizeImportResult));
  }

  /**
   * Downloads the template. It goes through the HTTP client, not a link, because the endpoint needs the
   * session of the professor; the page shows a failure inline, so the global toast is off.
   * @param format the format of the template
   * @returns the file, as the backend built it
   */
  downloadTemplate(format: QuestionImportTemplateFormat): Observable<Blob> {
    return this.http.getBlob(QUESTION_IMPORT_TEMPLATE_PATH, {
      params: { format },
      context: inlineErrors(),
    });
  }
}
