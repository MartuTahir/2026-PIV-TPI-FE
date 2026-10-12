import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin } from 'rxjs';

import { AttemptResult, StudentContent } from './student-attempt.models';
import { StudentAttemptService } from './student-attempt.service';

/** What the review is built from: the questions with the saved answers, and the points. */
export interface AttemptReviewSource {
  view: StudentContent;
  result: AttemptResult;
}

/**
 * Loads what "Ver mis respuestas" shows. The backend has no endpoint of its own for it: the
 * answers come in the draft of `student-view` and the points per question in `result`, so
 * this reads both. The page builds the readable review from them (`buildAttemptReview`)
 * so it follows the language of the interface.
 */
@Injectable({ providedIn: 'root' })
export class AttemptReviewService {
  private readonly attempts = inject(StudentAttemptService);

  /**
   * The data of the review of one attempt.
   * @param attemptId the attempt
   * @returns both responses; it errors with the HTTP error of either call (403 not yours, 404 unknown)
   */
  load(attemptId: string): Observable<AttemptReviewSource> {
    return forkJoin({
      view: this.attempts.view(attemptId),
      result: this.attempts.result(attemptId),
    });
  }
}
