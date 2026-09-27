/**
 * One question of the student's attempt, without its correction key
 * (`StudentContentResponse.Question`). `type` stays a plain string: the
 * backend may know types this front cannot answer yet (e.g. `CLOZE`).
 */
export interface StudentQuestion {
  itemVersionId: number;
  statement: string;
  type: string;
  points: number;
  payload: unknown;
}

/** One saved answer: the question version and the student's free JSON response. */
export interface StudentAnswer {
  itemVersionId: number;
  response: unknown;
}

/** The last saved draft of the attempt. */
export interface StudentDraft {
  answers: StudentAnswer[];
  savedAt: string;
}

/**
 * What `GET /attempts/{attemptId}/student-view` returns (`StudentContentResponse`):
 * the questions in this student's own order, plus the draft if there is one.
 */
export interface StudentContent {
  contenidoId: string;
  questions: StudentQuestion[];
  draft: StudentDraft | null;
}

/** Body of `PUT /attempts/{attemptId}/draft` (`SaveDraftRequest`). */
export interface SaveDraftRequest {
  answers: StudentAnswer[];
}

/** What a draft save returns (`DraftSavedResponse`). */
export interface DraftSaved {
  savedAt: string;
}

/**
 * The state of the student's attempt (`AttemptResultResponse`), from
 * `POST /submit` or `GET /result`. There is no pass/fail: the engine owns the
 * threshold, this service only grades.
 */
export interface AttemptResult {
  attemptId: string;
  submitted: boolean;
  correction: 'INMEDIATA' | 'DIFERIDA' | null;
  grade: number | null;
  submittedAt: string | null;
}
