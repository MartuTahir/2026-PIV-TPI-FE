/**
 * Models of the theory question generator of llm-service (Tema 07), as the
 * professor uses it from the bank (HU85 to HU87).
 *
 * The wire is snake_case: the global case converter turns these camelCase
 * fields into snake_case on the way out and back into camelCase on the way in.
 * Each field notes its wire name so it can be found from the contract.
 */

/** Question types the generator writes. */
export type GeneratedQuestionType =
  'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'OPEN_ANSWER';

/** Difficulty of a generated question. */
export type GeneratedQuestionDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

/** Lifecycle of a generation request. */
export type GenerationRequestStatus = 'PENDING' | 'GENERATING' | 'READY' | 'FAILED';

/** Why a generation request ended in `FAILED`. Unknown codes are shown generically. */
export type GenerationFailureCode =
  | 'GENERATION_FAILED'
  | 'INSUFFICIENT_MATERIAL'
  | 'INVALID_REQUEST'
  | 'ATTEMPTS_EXHAUSTED'
  | 'AI_DISABLED';

/** Every generated question type, in the order the form shows them. */
export const GENERATED_QUESTION_TYPES: readonly GeneratedQuestionType[] = [
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'SHORT_ANSWER',
  'OPEN_ANSWER',
];

/** Every difficulty, from easiest to hardest. */
export const GENERATED_QUESTION_DIFFICULTIES: readonly GeneratedQuestionDifficulty[] = [
  'EASY',
  'MEDIUM',
  'HARD',
];

/** Translation key of each generated question type. */
export const GENERATED_QUESTION_TYPE_LABELS: Record<GeneratedQuestionType, string> = {
  MULTIPLE_CHOICE: 'theoretical.generator.types.MULTIPLE_CHOICE',
  TRUE_FALSE: 'theoretical.generator.types.TRUE_FALSE',
  SHORT_ANSWER: 'theoretical.generator.types.SHORT_ANSWER',
  OPEN_ANSWER: 'theoretical.generator.types.OPEN_ANSWER',
};

/** Translation key of each difficulty. */
export const GENERATED_QUESTION_DIFFICULTY_LABELS: Record<GeneratedQuestionDifficulty, string> = {
  EASY: 'theoretical.generator.difficulty.EASY',
  MEDIUM: 'theoretical.generator.difficulty.MEDIUM',
  HARD: 'theoretical.generator.difficulty.HARD',
};

/**
 * Share of questions per type, in whole percentages that add up to 100.
 * Wire: `type_percent` with `multiple_choice`, `true_false`, `short_answer`, `open_answer`.
 */
export interface TypePercent {
  multipleChoice: number;
  trueFalse: number;
  shortAnswer: number;
  openAnswer: number;
}

/**
 * Share of questions per difficulty, in whole percentages that add up to 100.
 * Wire: `difficulty_percent` with `easy`, `medium`, `hard`.
 */
export interface DifficultyPercent {
  easy: number;
  medium: number;
  hard: number;
}

/** Field of {@link TypePercent} that holds each question type. */
export const TYPE_PERCENT_FIELD: Record<GeneratedQuestionType, keyof TypePercent> = {
  MULTIPLE_CHOICE: 'multipleChoice',
  TRUE_FALSE: 'trueFalse',
  SHORT_ANSWER: 'shortAnswer',
  OPEN_ANSWER: 'openAnswer',
};

/** Field of {@link DifficultyPercent} that holds each difficulty. */
export const DIFFICULTY_PERCENT_FIELD: Record<
  GeneratedQuestionDifficulty,
  keyof DifficultyPercent
> = {
  EASY: 'easy',
  MEDIUM: 'medium',
  HARD: 'hard',
};

/** One document of the request, with an optional page range. */
export interface GenerationDocumentReference {
  /** Wire: `document_id`. The `id` of a document listed by the material endpoint. */
  documentId: string;
  /** Wire: `page_from`. First page to use, from 1. */
  pageFrom?: number;
  /** Wire: `page_to`. Last page to use, up to the document's page count. */
  pageTo?: number;
}

/** Body of `POST …/generation-requests` (E1). */
export interface GenerationRequestPayload {
  /** Tema 04 always asks for theory questions. */
  kind: 'THEORY';
  /** Wire: `total_questions`. 1 to 30. */
  totalQuestions: number;
  /** Wire: `type_percent`. */
  typePercent: TypePercent;
  /** Wire: `difficulty_percent`. */
  difficultyPercent: DifficultyPercent;
  /** 1 to 5 documents, without repeats. */
  documents: GenerationDocumentReference[];
  /** Wire: `focus_topic`. Optional, up to 200 characters. */
  focusTopic?: string;
  /** Optional, up to 1000 characters. */
  instructions?: string;
}

/**
 * What the professor asked for, as the service echoes it in `parameters`: the
 * body of E1 without `kind` and `total_questions`, which the request carries
 * itself. Optional fields that were not asked for are absent, never null.
 * Only the professor who made the request receives it.
 */
export type GenerationRequestParameters = Omit<GenerationRequestPayload, 'kind' | 'totalQuestions'>;

/** A generation request as E1, E2 and E3 return it. */
export interface GenerationRequest {
  id: string;
  kind: 'THEORY';
  status: GenerationRequestStatus;
  /** Wire: `total_questions`. */
  totalQuestions: number;
  /** Wire: `created_at`. */
  createdAt: string;
  /** Wire: `started_at`. */
  startedAt?: string;
  /** Wire: `finished_at`. */
  finishedAt?: string;
  attempts?: number;
  /** Wire: `failure_code`. Only meaningful once the status is `FAILED`. */
  failureCode?: string;
  /** Wire: `failure_detail`. Informative only; never shown as the cause. */
  failureDetail?: string;
  /**
   * What was asked for, so the request can be sent again. Absent while llm-service
   * does not return it yet; then the request cannot be repeated from the front.
   */
  parameters?: GenerationRequestParameters;
}

/** Body of `GET …/generation-requests` (E2): the professor's own requests, newest first. */
export interface GenerationRequestList {
  items: GenerationRequest[];
}

/** One document of the course material the professor can pick (E10). */
export interface GenerationMaterialDocument {
  id: string;
  name: string;
  /** Wire: `page_count`. */
  pageCount: number;
}

/** Body of `GET …/generation-material/documents` (E10). */
export interface GenerationMaterialList {
  items: GenerationMaterialDocument[];
}

/** A cohort the professor can generate questions for. */
export interface GeneratorCohort {
  id: string;
  /** Wire: `course_base_name`. */
  courseBaseName: string;
  /** Wire: `start_date`. */
  startDate: string;
}

/**
 * Error body of llm-service (`application/problem+json`), after the case
 * converter. The app decides by `status` and `error`, never by `detail`.
 */
export interface GeneratorProblem {
  status?: number;
  title?: string;
  detail?: string;
  error?: string;
  /** Wire: `request_id`. */
  requestId?: string;
  /** Messages of a `400 validation_error`. */
  violations?: string[];
  /** Wire: `retry_after`. Seconds to wait after `429 quota_exceeded`. */
  retryAfter?: number;
  /** Regeneration limit of `409 regeneration_limit_reached`. */
  limit?: number;
  /** Wire: `pending_question_ids`. */
  pendingQuestionIds?: string[];
  /** Wire: `affected_question_ids`. */
  affectedQuestionIds?: string[];
}

/** Status of a request after which polling stops. */
export const isFinishedGeneration = (status: GenerationRequestStatus): boolean =>
  status === 'READY' || status === 'FAILED';

/** Review state of a generated question. */
export type DraftQuestionReviewStatus = 'PENDING' | 'APPROVED' | 'DISCARDED';

/** State of a draft version: editable while in review, frozen once approved. */
export type DraftStatus = 'IN_REVIEW' | 'APPROVED';

/** Fragment of the course material a question was written from. */
export interface DraftQuestionSource {
  /** Wire: `document_id`. */
  documentId: string;
  /** Wire: `document_name`. */
  documentName: string;
  /** Wire: `page_number`. */
  pageNumber: number;
  text: string;
  /** Wire: `instruction_suspect`. The fragment seems to carry embedded instructions. */
  instructionSuspect?: boolean;
}

/** One generated question of the draft (E4), also the answer of E5, E6 and E7. */
export interface DraftQuestion {
  id: string;
  /** Position in the draft, from 1; it does not change between versions. */
  position: number;
  type: GeneratedQuestionType;
  difficulty: GeneratedQuestionDifficulty;
  statement: string;
  /** `MULTIPLE_CHOICE`: four options. */
  options?: string[];
  /** Wire: `correct_option_index`. `MULTIPLE_CHOICE`: index from 0. */
  correctOptionIndex?: number;
  /** Wire: `correct_answer`. `TRUE_FALSE`. */
  correctAnswer?: boolean;
  /** Wire: `expected_answer`. `SHORT_ANSWER` (one word) and `OPEN_ANSWER` (guide answer). */
  expectedAnswer?: string;
  /** Wire: `review_status`. */
  reviewStatus: DraftQuestionReviewStatus;
  edited?: boolean;
  /** Wire: `regenerations_used`. */
  regenerationsUsed: number;
  /** Wire: `regenerations_left`. */
  regenerationsLeft: number;
  /** Wire: `generation_failed`. The question could not be written: regenerate or discard it. */
  generationFailed?: boolean;
  /** Wire: `failure_reasons`. */
  failureReasons?: string[];
  source?: DraftQuestionSource;
}

/** How many questions are in each review state. */
export interface DraftCounts {
  pending: number;
  approved: number;
  discarded: number;
}

/** A version of the draft of a generation request (E4, E8, E9). */
export interface DraftView {
  /** Wire: `generation_request_id`. */
  generationRequestId: string;
  version: number;
  status: DraftStatus;
  counts: DraftCounts;
  /** Wire: `created_at`. */
  createdAt?: string;
  /** Wire: `approved_by`. */
  approvedBy?: string;
  /** Wire: `approved_at`. */
  approvedAt?: string;
  questions: DraftQuestion[];
}

/** Body of `PATCH …/draft/questions/{id}` (E5): the statement and the answer fields of its type. */
export interface DraftQuestionEdit {
  statement: string;
  options?: string[];
  /** Wire: `correct_option_index`. */
  correctOptionIndex?: number;
  /** Wire: `correct_answer`. */
  correctAnswer?: boolean;
  /** Wire: `expected_answer`. */
  expectedAnswer?: string;
}

/** Body of `POST …/draft/approval` (E8). */
export interface DraftApproval {
  /** Wire: `acknowledge_retired_sources`. The professor accepts questions from retired material. */
  acknowledgeRetiredSources?: boolean;
}
