import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  concatMap,
  defer,
  from,
  last,
  map,
  of,
  switchMap,
  tap,
  throwError,
  timer,
  toArray,
} from 'rxjs';

import { I18nPort } from '../../../../core/i18n';
import { skipErrorToast } from '../../../../core/http';

import {
  AiQuizError,
  AiQuizProgress,
  AiQuizResult,
  approvedAfter,
  planDraftReview,
  uniqueByVersion,
} from './ai-quiz.rules';
import {
  DraftQuestion,
  DraftQuestionReviewStatus,
  DraftView,
  GenerationRequest,
  GenerationRequestPayload,
} from './question-generator.models';
import { nextPollDelay } from './question-generator.rules';
import { QuestionGeneratorService } from './question-generator.service';
import {
  ImportResult,
  QuestionImportService,
  importFailureReason,
  importableQuestions,
  toImportedItem,
} from './question-import';
import { TheoryItem } from './theory-bank.models';

/**
 * Builds the questions of a whole quiz from one request: asks the generator, follows the request,
 * reviews the draft without a person, imports the approved questions into the bank and hands them
 * back, so the composer can show the quiz ready to save.
 *
 * It calls the same endpoints, in the same order, as the generator and the draft review pages. It
 * does not create the quiz: that is left to the professor, who saves it from the composer's review.
 */
@Injectable({ providedIn: 'root' })
export class AiQuizService {
  private readonly generator = inject(QuestionGeneratorService);
  private readonly importer = inject(QuestionImportService);
  private readonly i18n = inject(I18nPort);

  /**
   * Runs the whole flow. Unsubscribing stops the checks and the calls still to come; the request
   * already made keeps going in llm-service, and asking again with the same key picks it up.
   * @param cohortId the course the questions are for, where they land in the bank
   * @param payload what to generate
   * @param idempotencyKey one key per submission: the same key again returns the same request
   * @param report called at each step with where the flow is
   * @returns the bank questions once the flow ends, or an error naming the step that failed
   */
  run(
    cohortId: string,
    payload: GenerationRequestPayload,
    idempotencyKey: string,
    report: (progress: AiQuizProgress) => void,
  ): Observable<AiQuizResult> {
    report({ stage: 'requesting', done: 0, total: 0 });
    return this.generator.createRequest(cohortId, payload, idempotencyKey).pipe(
      switchMap(created => this.follow(cohortId, created, report)),
      switchMap(request => this.review(cohortId, request.id, report)),
      switchMap(({ requestId, draft, skipped }) =>
        this.importApproved(cohortId, requestId, draft, skipped, report),
      ),
    );
  }

  /** Checks the request until it is ready; a failed one ends the flow with its failure code. */
  private follow(
    cohortId: string,
    created: GenerationRequest,
    report: (progress: AiQuizProgress) => void,
  ): Observable<GenerationRequest> {
    const startedAt = Date.now();
    const settle = (request: GenerationRequest): Observable<GenerationRequest> => {
      if (request.status === 'READY') {
        return of(request);
      }
      if (request.status === 'FAILED') {
        return throwError(() => new AiQuizError('generation', request.id, request.failureCode));
      }
      report({ stage: 'generating', done: 0, total: 0 });
      return timer(nextPollDelay(Date.now() - startedAt)).pipe(
        switchMap(() => this.generator.fetchRequest(cohortId, request.id)),
        switchMap(settle),
      );
    };
    return defer(() => settle(created));
  }

  /**
   * Reviews the draft one question at a time (E6), because llm-service does not approve a set with
   * pending questions, and then approves the set (E8).
   */
  private review(
    cohortId: string,
    requestId: string,
    report: (progress: AiQuizProgress) => void,
  ): Observable<{ requestId: string; draft: DraftView; skipped: number }> {
    return this.generator.fetchDraft(cohortId, requestId).pipe(
      switchMap(draft => {
        const plan = planDraftReview(draft);
        if (approvedAfter(draft, plan) === 0) {
          return throwError(() => new AiQuizError('nothing', requestId));
        }
        const steps: { question: DraftQuestion; status: DraftQuestionReviewStatus }[] = [
          ...plan.approve.map(question => ({ question, status: 'APPROVED' as const })),
          ...plan.discard.map(question => ({ question, status: 'DISCARDED' as const })),
        ];
        let done = 0;
        report({ stage: 'reviewing', done, total: steps.length });
        const reviewed$: Observable<unknown> = steps.length
          ? from(steps).pipe(
              concatMap(({ question, status }) =>
                this.generator.reviewQuestion(cohortId, requestId, question.id, status, {
                  context: skipErrorToast(),
                }),
              ),
              tap(() => report({ stage: 'reviewing', done: ++done, total: steps.length })),
              last(),
            )
          : of(undefined);
        const failedAs =
          (kind: 'review' | 'approval') =>
          (error: unknown): Observable<never> =>
            throwError(() => new AiQuizError(kind, requestId, undefined, error));
        return reviewed$.pipe(
          catchError(failedAs('review')),
          // A draft that an earlier run already approved is imported as it is.
          switchMap(() =>
            draft.status === 'IN_REVIEW'
              ? this.generator
                  .approveDraft(cohortId, requestId, {}, { context: skipErrorToast() })
                  .pipe(catchError(failedAs('approval')))
              : of(draft),
          ),
          map(approved => ({ requestId, draft: approved, skipped: plan.discard.length })),
        );
      }),
    );
  }

  /** Imports the approved questions (HU84: repeating it never duplicates) and collects the bank items. */
  private importApproved(
    cohortId: string,
    requestId: string,
    draft: DraftView,
    skipped: number,
    report: (progress: AiQuizProgress) => void,
  ): Observable<AiQuizResult> {
    const questions = importableQuestions(draft);
    const t = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t(key, params);
    let done = 0;
    report({ stage: 'importing', done, total: questions.length });
    return from(questions).pipe(
      concatMap(question => {
        const request = toImportedItem(question, requestId, { courseCohortId: cohortId });
        const outcome: Observable<{ result: ImportResult; item?: TheoryItem }> = request
          ? this.importer.importItem(request, cohortId, { context: skipErrorToast() }).pipe(
              map(({ item, created, outsideCourse }) => ({
                item,
                result: {
                  position: question.position,
                  outcome: created ? ('created' as const) : ('existing' as const),
                  outsideCourse,
                },
              })),
              catchError((error: unknown) =>
                of({
                  result: {
                    position: question.position,
                    outcome: 'failed' as const,
                    reason: importFailureReason(error, t),
                  },
                }),
              ),
            )
          : of({
              result: {
                position: question.position,
                outcome: 'unsupported' as const,
                reason: t('theoretical.draftReview.importErrors.unsupported'),
              },
            });
        return outcome.pipe(
          tap(() => report({ stage: 'importing', done: ++done, total: questions.length })),
        );
      }),
      toArray(),
      switchMap(lines => {
        const items = uniqueByVersion(lines.flatMap(line => (line.item ? [line.item] : [])));
        if (items.length === 0) {
          return throwError(() => new AiQuizError('importAll', requestId));
        }
        return of<AiQuizResult>({
          requestId,
          items,
          imports: lines.map(line => line.result),
          skipped,
        });
      }),
    );
  }
}
