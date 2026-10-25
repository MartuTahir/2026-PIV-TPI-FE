/**
 * Wire types of the practical review screen, as they arrive once the shared case-converter
 * interceptor has turned snake_case into camelCase. Practical types come from
 * `docs/app_doc/student-feedback-contract.md` and its DTOs; Motor types from its attempt DTOs.
 */

export const DIMENSION_TYPES = ['CORRECTNESS', 'PERFORMANCE', 'COMPLEXITY', 'STYLE'] as const;
export type DimensionType = (typeof DIMENSION_TYPES)[number];

export const FEEDBACK_SEVERITIES = ['ERROR', 'WARNING', 'INFO'] as const;
export type FeedbackSeverity = (typeof FEEDBACK_SEVERITIES)[number];

/**
 * Statuses of a correction. `COMPLETED` is not `PASSED`: it only says the engine finished
 * grading. The wire field stays a plain string so a new status never breaks the screen.
 */
export const ENGINE_STATUSES = ['COMPLETED', 'NO_COMPILE', 'PARTIAL_PENDING', 'ERROR'] as const;

/** One finding. Branch on `code`/`params` when present, never on `message`. */
export interface FeedbackItem {
  source?: string | null;
  category?: string | null;
  severity?: string | null;
  dimension?: string | null;
  file?: string | null;
  method?: string | null;
  line?: number | null;
  column?: number | null;
  caseName?: string | null;
  /** Localized by the back with `Accept-Language`; legacy items keep their stored language. */
  message?: string | null;
  messageKey?: string | null;
  messageArgs?: unknown[] | null;
  /** Stable code, derived by the back from the message key. Absent on unmapped items. */
  code?: string | null;
  params?: Record<string, unknown> | null;
}

export interface DimensionEvidence {
  issues?: FeedbackItem[] | null;
  testsPassed?: number | null;
  testsTotal?: number | null;
  failedCases?: string[] | null;
  avgExecutionTimeMs?: number | string | null;
  avgRamKb?: number | string | null;
  timedOutCount?: number | null;
}

export interface DimensionResult {
  dimension: string;
  source?: string | null;
  state: string;
  /** 0-100. */
  subScore: number | string | null;
  /** Percentage the dimension weighed with; `contribution = subScore * weight / 100`. */
  weight: number | string | null;
  contribution: number | string | null;
  evidence?: DimensionEvidence | null;
}

/**
 * Deterministic maintainability metrics of a refactoring attempt, as the correction reports them.
 * Scores are 0-100 (higher is better); the counts explain them.
 */
export interface RefactoringMetricsSnapshot {
  complexityScore?: number | string | null;
  styleScore?: number | string | null;
  cyclomaticComplexity?: number | string | null;
  maxNestingDepth?: number | string | null;
}

/** Behavior gate of a refactoring correction: every hidden regression test must pass. */
export interface RefactoringBehavior {
  preserved?: boolean | null;
  testsPassed?: number | string | null;
  testsTotal?: number | string | null;
}

/** Percentage comparison of the submitted metrics against the frozen baseline. */
export interface RefactoringDelta {
  complexityImprovementPct?: number | string | null;
  styleRegressionPct?: number | string | null;
}

/** Policy thresholds the submitted refactoring solution must meet. */
export interface RefactoringThresholds {
  minComplexityImprovementPct?: number | string | null;
  maxStyleRegressionPct?: number | string | null;
}

/** Maintainability gate of a refactoring correction, compared with the pinned baseline. */
export interface RefactoringMaintainability {
  baseline?: RefactoringMetricsSnapshot | null;
  submitted?: RefactoringMetricsSnapshot | null;
  delta?: RefactoringDelta | null;
  thresholds?: RefactoringThresholds | null;
  improved?: boolean | null;
}

/**
 * Deterministic refactoring evidence carried by the correction, absent for other modalities.
 * The block never exposes hidden test code, inputs or expected outputs.
 */
export interface RefactoringEvidence {
  behavior?: RefactoringBehavior | null;
  maintainability?: RefactoringMaintainability | null;
  policyVersion?: number | string | null;
  testsSha?: string | null;
}

/** Rubric snapshot of a correction. Absent (`null`) on corrections made before it existed. */
export interface CorrectionRubric {
  /** `preset` or `custom`. */
  mode: string;
  presetName?: string | null;
  presetVersion?: number | null;
  profileName?: string | null;
  profileVersion?: number | null;
  correctnessThreshold?: number | string | null;
  weights?: {
    correctness: number;
    performance: number;
    complexity: number;
    style: number;
  } | null;
  styleChecks?: string[] | null;
}

/** `GET /attempts/{attemptId}/correction` of Practical. */
export interface Correction {
  correctionId?: string | null;
  challengeId?: string | null;
  attemptId: string;
  status: string;
  verdict?: string | null;
  /** Technical quality 0-100. It is NOT the academic grade. */
  quality: number | string | null;
  reason?: string | null;
  feedback?: string[] | null;
  feedbackItems?: FeedbackItem[] | null;
  dimensions?: DimensionResult[] | null;
  /** Deterministic refactoring evidence, absent for other modalities. */
  refactoring?: RefactoringEvidence | null;
  /** Published LLM feedback; present when the final grade is the LLM one. */
  gradingFeedback?: unknown;
  /** Grading plan pinned to the attempt, also part of the LLM path. */
  gradingPlan?: unknown;
  profileVersion?: number | null;
  rubric?: CorrectionRubric | null;
  engineVersion?: string | null;
  submittedSha?: string | null;
  challengeVersionSha?: string | null;
  evaluatedAt?: string | null;
}

/** `GET /attempts/{attemptId}/submission`. */
export interface SubmissionMetadata {
  attemptId: string;
  challengeId?: string | null;
  submittedSha?: string | null;
  createdAt?: string | null;
  submittedAt?: string | null;
  /** Time between attempt creation and submission, in ms. It is not active time. */
  elapsedToSubmissionMs?: number | null;
  filesAvailable: boolean;
}

export interface SubmissionFile {
  path: string;
  content: string;
}

/** `GET /attempts/{attemptId}/submission/files`. */
export interface SubmissionFiles {
  attemptId: string;
  submittedSha?: string | null;
  files: SubmissionFile[];
}

/** Status of a file in the submission diff, as Practical reports it. */
export type DiffFileStatus = 'ADDED' | 'MODIFIED' | 'REMOVED' | 'RENAMED';

/** One changed file of the diff. `patch` is GitHub's unified patch, or `null` when not shown. */
export interface SubmissionDiffFile {
  path: string;
  /** Only for `RENAMED`. */
  previousPath: string | null;
  status: DiffFileStatus;
  additions: number;
  deletions: number;
  /** `null` for binary files and for patches that are too large. */
  patch: string | null;
}

/**
 * `GET /attempts/{attemptId}/submission/diff`: the changes between the starting template and the
 * frozen submission. `truncated` means not every changed file is in `files`.
 */
export interface SubmissionDiff {
  attemptId: string;
  baseSha: string;
  submittedSha: string;
  truncated: boolean;
  files: SubmissionDiffFile[];
}

/** `GET /challenges/{challengeId}/intentos/{attemptId}` of Motor. */
export interface MotorAttemptResult {
  attemptId: string;
  challengeId: string;
  /** Course of the attempt; the history and the progress are read for this course only. */
  courseId: string | null;
  /** Student who owns the attempt. The teacher route reads the history and progress of this student. */
  studentId: string | null;
  attemptNumber: number | null;
  status: string;
  startedAt: string | null;
  submittedAt: string | null;
  completedAt: string | null;
  resolutionDurationSeconds: number | null;
  /** Raw score. Motor masks it (null) while the visibility policy hides it. */
  score: number | null;
  verdict: string | null;
  closureReason: string | null;
  /** Score after the retry penalty; masked together with `score`. */
  countedScore?: number | null;
  /** Practical correction that set the grade; masked together with `score`. */
  correctionId?: string | null;
  /** Roadmap node the attempt was opened from; null for attempts opened without one. */
  nodeId?: string | null;
}

/**
 * Why Motor does or does not include the technical feedback. Kept as a plain string on the wire
 * so a new state never breaks the screen.
 */
export const FEEDBACK_STATES = [
  'AVAILABLE',
  'WITHHELD_BY_POLICY',
  'NOT_CORRECTED',
  'NO_HISTORICAL_REFERENCE',
  'TEMPORARILY_UNAVAILABLE',
  'NOT_PRACTICAL',
] as const;
export type FeedbackState = (typeof FEEDBACK_STATES)[number];

/** Technical detail of the correction that set the grade, as Motor composes it. */
export interface MotorReviewCorrection {
  status: string;
  technicalVerdict?: string | null;
  /** Practical's technical quality 0-100. It is NOT the academic grade. */
  technicalQuality: number | string | null;
  scoreMax?: number | null;
  reason?: string | null;
  feedback?: string[] | null;
  feedbackItems?: FeedbackItem[] | null;
  dimensions?: DimensionResult[] | null;
  rubric?: CorrectionRubric | null;
  submittedSha?: string | null;
  evaluatedAt?: string | null;
}

/**
 * `GET /engine-challenge/attempts/{attemptId}/review` of Motor: the academic result and the
 * technical detail of the same correction that set it, read by its `correction_id`.
 */
export interface MotorAttemptReview {
  attemptId: string;
  challengeId: string;
  correctionId?: string | null;
  feedbackState: string;
  result: MotorAttemptResult;
  /** Present only when `feedbackState` is `AVAILABLE`. */
  correction?: MotorReviewCorrection | null;
}

/** States of the counted attempt of a roadmap node. */
export const NODE_ATTEMPT_STATES = [
  'COUNTED',
  'IN_PROGRESS',
  'PENDING_CORRECTION',
  'NO_RESULT',
  'NO_ATTEMPTS',
] as const;

/**
 * `GET /engine-challenge/courses/{courseId}/students/me/nodes/{nodeId}/challenges/{challengeId}/counted-attempt`
 * of Motor: which attempt counts for the node, by the challenge rule, and the attempts left.
 */
export interface NodeCountedAttempt {
  state: string;
  countedAttemptId?: string | null;
  countedScore?: number | string | null;
  verdict?: string | null;
  /** `BEST`, `LAST` or `FIRST_PASSED`. */
  countedAttemptRule?: string | null;
  attemptsUsed: number | null;
  attemptsLeft: number | null;
}

/** Where the counted attempt of the reviewed attempt is read from. */
export interface CountedAttemptRef {
  courseId: string;
  nodeId: string;
  challengeId: string;
  /** The reviewed student, for a teacher review; absent reads the caller's own (`students/me`). */
  studentId?: string;
}

/** One attempt of the challenge, taken from the student's own attempt list. */
export interface ChallengeAttempt {
  attemptId: string;
  attemptNumber: number | null;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  score: number | null;
  /** Score after the retry penalty, as computed by Motor. */
  effectiveScore: number | null;
  verdict: string | null;
  closureReason: string | null;
  late: boolean;
}

/**
 * One row of Motor's attempt history of a challenge for one student (`AttemptDetailResponse`).
 * Motor sends no title and no course id in it: the list takes them from the request.
 */
export interface AttemptHistoryRow {
  attemptId: string;
  attemptNumber: number | null;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  score: number | null;
  effectiveScore: number | null;
  verdict: string | null;
  closureReason: string | null;
  late: boolean | null;
}

export interface ChallengeAttemptList {
  courseId: string;
  title: string | null;
  attempts: ChallengeAttempt[];
}

/** Challenge progress of the student, from Motor's course progress (existing endpoint). */
export interface ChallengeProgress {
  attemptsUsed: number | null;
  attemptsLeft: number | null;
  /** Score Motor counts for the challenge. Which attempt produced it is not exposed. */
  countedScore: number | null;
}

/** Motor's course progress page (`GET /courses/{courseId}/progress`). */
export interface CourseProgressWirePage {
  content: {
    challengeId: string;
    attemptsUsed: number | null;
    attemptsLeft: number | null;
    countedScore?: number | null;
  }[];
  page: number;
  totalPages: number;
}
