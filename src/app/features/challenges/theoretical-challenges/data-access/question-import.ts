import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../../../environments/environment';

import { TheoryTranslate } from './theory-translate';
import { DraftQuestion, DraftView } from './question-generator.models';
import { TheoryItem, TheoryItemRequest, TheoryItemType } from './theory-bank.models';
import { COHORT_PARAM } from './course-bank';
import { ITEMS_PATH } from './theory-bank.service';

/**
 * Which generated question an imported item comes from (HU84). The request and
 * the position identify it across draft versions; the question id does not.
 * Wire: `origin` with `generation_request_id` and `position`.
 */
export interface ItemOrigin {
  generationRequestId: string;
  position: number;
  /** Cohort of the request. Optional for the bank, but without it the open answers get no correction suggestion (HU91). */
  courseCohortId?: string;
}

/** Body of `POST /items` for an imported question: the item plus its origin. */
export interface ImportedItemRequest extends TheoryItemRequest {
  origin: ItemOrigin;
}

/** What the bank answered for one imported question. */
export interface ImportedItem {
  item: TheoryItem;
  /** `true` with 201 (created now); `false` with 200 (it was already imported). */
  created: boolean;
}

/**
 * Converts a generated question into an item of the bank (contract with Tema
 * 07, section 9). The answer goes only in the `criterion`, which students never
 * see; the difficulty and the source fragment are not imported.
 * @param question an approved question of an approved draft
 * @param generationRequestId the request the draft belongs to
 * @param courseCohortId the cohort the request belongs to (HU91)
 * @returns the body of `POST /items`, or undefined for a type the bank cannot hold
 */
export const toImportedItem = (
  question: DraftQuestion,
  generationRequestId: string,
  courseCohortId?: string,
): ImportedItemRequest | undefined => {
  const origin: ItemOrigin = { generationRequestId, position: question.position, courseCohortId };
  const item = (
    type: TheoryItemType,
    payload: unknown,
    criterion: unknown,
  ): ImportedItemRequest => ({
    statement: question.statement,
    type,
    payload,
    criterion,
    origin,
  });
  switch (question.type) {
    case 'MULTIPLE_CHOICE':
      return item(
        'MULTIPLE_CHOICE',
        { options: [...(question.options ?? [])] },
        { correctIndex: question.correctOptionIndex },
      );
    case 'TRUE_FALSE':
      return item('TRUE_FALSE', {}, { correctValue: question.correctAnswer });
    case 'SHORT_ANSWER':
      // Without an answer the list is empty, so the bank rejects it with its own message (answers_min_size).
      return item(
        'SHORT_ANSWER',
        {},
        { answers: question.expectedAnswer ? [question.expectedAnswer] : [] },
      );
    case 'OPEN_ANSWER':
      // OPEN_ANSWER needs a prompt: the generator only writes the statement, so it is also the
      // prompt, and the guide answer stays as the professor's rubric.
      return item(
        'OPEN_ANSWER',
        { instructions: question.statement },
        { rubric: question.expectedAnswer },
      );
    default:
      return undefined;
  }
};

/**
 * The questions an import takes: only the approved ones of an approved draft,
 * in position order (HU87 CA5, CA6).
 * @param draft the draft shown
 * @returns the questions to import, or none while the draft is in review
 */
export const importableQuestions = (draft: DraftView): DraftQuestion[] =>
  draft.status === 'APPROVED'
    ? draft.questions
        .filter(question => question.reviewStatus === 'APPROVED')
        .sort((a, b) => a.position - b.position)
    : [];

/** How one question of an import ended. */
export type ImportOutcome = 'created' | 'existing' | 'failed' | 'unsupported';

/** One line of the import summary. */
export interface ImportResult {
  position: number;
  outcome: ImportOutcome;
  /** Why it failed, for `failed` and `unsupported`. */
  reason?: string;
}

/**
 * Explains why the bank rejected an imported question, in words.
 * @param error what `POST /items` failed with
 * @returns the reason shown in the summary
 */
export const importFailureReason = (error: unknown, t: TheoryTranslate = key => key): string => {
  if (!(error instanceof HttpErrorResponse)) {
    return t('theoretical.draftReview.importErrors.unexpected');
  }
  const body = error.error as { message?: unknown } | null;
  if (error.status === 400 && typeof body?.message === 'string' && body.message.trim() !== '') {
    return t('theoretical.draftReview.importErrors.rejected', { message: body.message });
  }
  if (error.status === 0) {
    return t('theoretical.draftReview.importErrors.offline');
  }
  if (error.status === 403) {
    return t('theoretical.draftReview.importErrors.forbidden');
  }
  return t('theoretical.draftReview.importErrors.failed');
};

/** Summary counts of an import. */
export interface ImportSummary {
  created: number;
  existing: number;
  failed: ImportResult[];
}

/**
 * Adds up an import.
 * @param results one line per question
 * @returns how many were created, how many were already there and which failed
 */
export const summarizeImport = (results: ImportResult[]): ImportSummary => ({
  created: results.filter(result => result.outcome === 'created').length,
  existing: results.filter(result => result.outcome === 'existing').length,
  failed: results.filter(result => result.outcome === 'failed' || result.outcome === 'unsupported'),
});

/**
 * Imports generated questions into the professor's bank (HU87). It reads the
 * status of `POST /items`: with an `origin`, the bank answers 201 when it
 * creates the item and 200 when that question was already imported (HU84), so
 * repeating an import never duplicates questions.
 */
@Injectable({ providedIn: 'root' })
export class QuestionImportService {
  private readonly http = inject(HttpClient);

  /**
   * Imports one question.
   * @param request the converted question with its origin
   * @param cohortId HU111: the course of the generation request, where the question lands
   * @returns the item and whether it was created now
   */
  importItem(request: ImportedItemRequest, cohortId: string): Observable<ImportedItem> {
    return this.http
      .post<TheoryItem>(`${environment.apiUrl}${ITEMS_PATH}`, request, {
        observe: 'response',
        params: { [COHORT_PARAM]: cohortId },
      })
      .pipe(map(response => ({ item: response.body!, created: response.status === 201 })));
  }
}
