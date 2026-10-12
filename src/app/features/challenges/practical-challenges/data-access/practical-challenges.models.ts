/**
 * Domain models for the practical-challenge attempt workspace (G05).
 *
 * These types mirror the raw camelCase DTOs returned by the
 * `tpi-practical-challenge` microservice. They are intentionally NOT wrapped
 * in the standard `ApiResponse`/`PaginatedResponse` envelopes because the
 * microservice returns bare objects and arrays.
 */

/**
 * Programming languages supported to solve a practical challenge.
 */
export enum ProgrammingLanguage {
  Java = 'JAVA',
}

/**
 * Difficulty level of a practical challenge, reported by the Engine.
 */
export enum Difficulty {
  Basic = 'BASIC',
  Medium = 'MEDIUM',
  Advanced = 'ADVANCED',
}

/**
 * Type (modality) of practical challenge supported by the domain. It mirrors
 * the `ChallengeType` enum of the microservice, so every modality the API can
 * return is representable on the client.
 */
export enum ChallengeType {
  AlgorithmsWithAutomaticTests = 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
  Refactoring = 'REFACTORING',
  TimedHackathon = 'TIMED_HACKATHON',
  ArchitectureAndMicroservicesModeling = 'ARCHITECTURE_AND_MICROSERVICES_MODELING',
  CodeCompletion = 'CODE_COMPLETION',
  BugHunting = 'BUG_HUNTING',
  VirtualPeerCodeReview = 'VIRTUAL_PEER_CODE_REVIEW',
}

/**
 * Status of a student's attempt.
 */
export enum AttemptStatus {
  Started = 'STARTED',
  Submitted = 'SUBMITTED',
}

/**
 * Full detail of an attempt, matching `AttemptDetailResponse`.
 *
 * Only student-visible fields are modelled: correction-reserved content is not
 * part of this contract and MUST NOT be requested or rendered.
 */
export interface AttemptDetail {
  readonly id: string;
  readonly practicalChallengeId: string;
  readonly challengeTitle: string;
  readonly statement: string;
  readonly challengeRepositoryUrl: string | null;
  readonly challengeVersionCommitSha: string | null;
  readonly status: AttemptStatus;
  readonly creationDatetime: string;
}

/**
 * Full detail of a practical challenge, matching `PracticalChallengeResponse`.
 */
export interface PracticalChallengeDetail {
  /** Stored authoring destination, absent on legacy challenges. */
  readonly courseCohortId?: string | null;
  readonly id: string;
  readonly title: string;
  readonly statement: string;
  readonly difficulty: Difficulty;
  readonly type: ChallengeType;
  readonly language: ProgrammingLanguage;
  readonly repositoryUrl: string;
  readonly versionCommitSha: string;
}

/**
 * The three identifiers carried by a valid opening notice for a practical
 * attempt. They correspond to `desafioId` (challenge), `alumnoId` (student) and
 * `intentoId` (attempt).
 */
export interface AttemptOpenContext {
  readonly intentoId: string;
  readonly desafioId: string;
  readonly alumnoId: string;
}

/**
 * A file exposed by the Git workspace of an attempt, matching
 * `WorkspaceFileResponse`. It is projected to the editor root and never
 * carries the repository url or identifier.
 */
export interface WorkspaceFileDto {
  readonly path: string;
  readonly content: string;
}

/**
 * Body of a manual save or a submit, matching `WorkspaceSyncRequest`.
 */
export interface WorkspaceSyncRequest {
  readonly files: readonly WorkspaceFileDto[];
}

/**
 * Result of a manual save, matching `WorkspaceSyncResponse`.
 */
export interface WorkspaceSyncResult {
  readonly commitSha: string;
  readonly branch: string;
  readonly timestamp: string;
}

/**
 * Metadata for a saved workspace version. The API intentionally omits file
 * contents so history can be inspected without exposing reserved resources.
 */
export interface WorkspaceVersion {
  readonly commitSha: string;
  readonly message: string | null;
  readonly author: string | null;
  readonly committedAt: string | null;
}

/**
 * Lifecycle status of the evaluation of a submitted attempt. It mirrors the
 * evaluation status reported by the `tpi-practical-challenge` microservice:
 * `PARTIAL_PENDING` while the runner has not answered yet, and a final status
 * once the correction is stored.
 */
export enum EvaluationStatus {
  PartialPending = 'PARTIAL_PENDING',
  Completed = 'COMPLETED',
  NoCompile = 'NO_COMPILE',
  Error = 'ERROR',
}

/**
 * Outcome of a completed evaluation.
 */
export enum EvaluationVerdict {
  Passed = 'PASSED',
  NotPassed = 'NOT_PASSED',
}

/**
 * Why a correction ended in a status that is not a plain success. It mirrors
 * the `CorrectionReason` enum of the microservice, reported next to the
 * feedback so the cause can be told apart from the outcome.
 */
export enum CorrectionReason {
  StudentNoCompile = 'STUDENT_NO_COMPILE',
  EnvironmentCompileError = 'ENVIRONMENT_COMPILE_ERROR',
  StudentJvmExit = 'STUDENT_JVM_EXIT',
  EnvironmentUnexpectedExit = 'ENVIRONMENT_UNEXPECTED_EXIT',
  RetryExhausted = 'RETRY_EXHAUSTED',
}

/**
 * Evaluation result of a submitted attempt, matching `CorrectionResponse` of
 * the microservice. The quality is null while the evaluation is still pending;
 * the feedback is only revealed once the correction is final.
 */
export interface EvaluationResult {
  readonly attemptId: string;
  readonly status: EvaluationStatus;
  readonly verdict: EvaluationVerdict | null;
  readonly quality: number | null;
  readonly reason: CorrectionReason | null;
  readonly feedback: readonly string[] | null;
  readonly evaluatedAt: string | null;
}

/**
 * End-user labels for the evaluation statuses.
 */
export const EVALUATION_STATUS_LABELS: Record<EvaluationStatus, string> = {
  [EvaluationStatus.PartialPending]: 'Evaluando tu entrega...',
  [EvaluationStatus.Completed]: 'Evaluación completada',
  [EvaluationStatus.NoCompile]: 'La entrega no compila',
  [EvaluationStatus.Error]: 'No se pudo evaluar la entrega',
};

/**
 * End-user labels for the evaluation verdicts.
 */
export const EVALUATION_VERDICT_LABELS: Record<EvaluationVerdict, string> = {
  [EvaluationVerdict.Passed]: 'Aprobado',
  [EvaluationVerdict.NotPassed]: 'No aprobado',
};

/**
 * End-user labels for the correction reasons, shown when the evaluation could
 * not end as a plain success.
 */
export const CORRECTION_REASON_LABELS: Record<CorrectionReason, string> = {
  [CorrectionReason.StudentNoCompile]: 'Tu código no compila.',
  [CorrectionReason.EnvironmentCompileError]:
    'Las pruebas del desafío no compilan por un problema del entorno.',
  [CorrectionReason.StudentJvmExit]:
    'Tu código terminó la máquina virtual antes de correr las pruebas.',
  [CorrectionReason.EnvironmentUnexpectedExit]:
    'El entorno de ejecución terminó de forma inesperada.',
  [CorrectionReason.RetryExhausted]:
    'El entorno no devolvió resultados a tiempo. Quedó pendiente de revisión.',
};

/**
 * Body used to send a student's question to the tutor associated with the
 * selected attempt.
 */
export interface TutorMessageRequest {
  readonly content: string;
  readonly currentCode?: string;
}

/**
 * Outcome returned by the tutor interaction contract.
 */
export type TutorState = 'completed' | 'blocked' | 'unavailable';

/**
 * Roles exposed by the tutor message contract.
 */
export enum TutorRole {
  Student = 'STUDENT',
  Tutor = 'TUTOR',
}

/**
 * Tutor message returned after a question is accepted by the backend.
 */
export interface TutorMessageResponse {
  readonly message?: string;
  readonly state?: TutorState;
  readonly conversationId?: string;
  readonly messageId?: string;
  readonly sessionId?: string;
  readonly role?: TutorRole;
  readonly content?: string;
  readonly createdAt?: string;
}

/**
 * Tutor conversation session associated with an attempt.
 */
export interface TutorSessionResponse {
  readonly attemptId: string;
  readonly sessionId: string;
}

/**
 * Result of a submission, matching `SubmitResponse`. Unlike a manual save, the
 * submit response also carries the evaluation status the backend triggered and
 * names the frozen instant `submissionDatetime`, leaving `timestamp` only to
 * the save response.
 */
export interface SubmitResult {
  readonly attemptId: string;
  readonly status: EvaluationStatus;
  readonly commitSha: string;
  readonly branch: string;
  readonly submissionDatetime: string;
}

/**
 * End-user labels for every supported practical modality.
 */
export const PRACTICAL_MODALITY_LABELS: Record<ChallengeType, string> = {
  [ChallengeType.AlgorithmsWithAutomaticTests]: 'Algoritmo con pruebas automáticas',
  [ChallengeType.Refactoring]: 'Refactorización',
  [ChallengeType.TimedHackathon]: 'Hackathon con límite de tiempo',
  [ChallengeType.ArchitectureAndMicroservicesModeling]: 'Modelado de arquitectura o microservicios',
  [ChallengeType.CodeCompletion]: 'Completado de bloques de código',
  [ChallengeType.BugHunting]: 'Encontrá el bug',
  [ChallengeType.VirtualPeerCodeReview]: 'Simulación de code review',
};

/**
 * Modalities the attempt workspace can currently host. Every other modality of
 * the domain is modelled and labelled, but the resolution space does not
 * support its workflow yet, so the workspace must reject it explicitly instead
 * of rendering a partial one.
 */
export const SUPPORTED_PRACTICAL_MODALITIES: readonly ChallengeType[] = [
  ChallengeType.AlgorithmsWithAutomaticTests,
];

/**
 * Indicates whether a challenge type is one the attempt workspace can host.
 * @param value challenge type received from the API
 * @returns whether the modality is supported by the workspace
 */
export const isSupportedModality = (value: string | null | undefined): value is ChallengeType =>
  typeof value === 'string' &&
  (SUPPORTED_PRACTICAL_MODALITIES as readonly string[]).includes(value);

/**
 * End-user labels for every supported programming language.
 */
export const PROGRAMMING_LANGUAGE_LABELS: Record<ProgrammingLanguage, string> = {
  [ProgrammingLanguage.Java]: 'Java',
};

/**
 * Monaco language identifiers used to configure the embedded IDE for every
 * supported practical programming language.
 */
export const PROGRAMMING_LANGUAGE_MONACO_IDS: Record<ProgrammingLanguage, string> = {
  [ProgrammingLanguage.Java]: 'java',
};

/**
 * End-user labels for attempt statuses.
 */
export const ATTEMPT_STATUS_LABELS: Record<AttemptStatus, string> = {
  [AttemptStatus.Started]: 'En curso',
  [AttemptStatus.Submitted]: 'Entregado',
};

/**
 * End-user labels for challenge difficulties.
 */
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  [Difficulty.Basic]: 'Básica',
  [Difficulty.Medium]: 'Media',
  [Difficulty.Advanced]: 'Avanzada',
};
