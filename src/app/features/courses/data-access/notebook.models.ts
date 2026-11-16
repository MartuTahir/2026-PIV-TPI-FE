/** Most own sources a student can keep in one notebook (the default until `GET /` answers). */
export const NOTEBOOK_MAX_OWN_SOURCES = 10;

/** Biggest file a student can add as a source, in bytes (the default until `GET /` answers). */
export const NOTEBOOK_MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Most own sources a single question can be asked from; the backend answers 400 over it. */
export const NOTEBOOK_MAX_QUESTION_OWN_SOURCES = 10;

/** Where a source comes from: the course material, or something the student added. */
export type NotebookSourceOrigin = 'course' | 'own';

/** What a source is. Course sources report `file`, `link` or `video` too; `other` is the rest. */
export type NotebookSourceKind = 'file' | 'link' | 'video' | 'other';

/** Where an own source stands: only `ready` ones can be asked from. */
export type NotebookSourceState = 'queued' | 'running' | 'ready' | 'failed';

/** Why an own source failed, already in plain language, and whether trying again can help. */
export interface NotebookSourceFailure {
  readonly message: string;
  readonly retryable: boolean;
}

/** A label the student put on their own sources to organise them. */
export interface NotebookLabel {
  readonly id: string;
  readonly name: string;
  readonly color: string | null;
}

/** One source of the notebook, from the course or the student's own. */
export interface NotebookSource {
  readonly id: string;
  readonly name: string;
  readonly origin: NotebookSourceOrigin;
  readonly kind: NotebookSourceKind;
  /** Title of the unit of a course source; `null` for the ones without a unit and the own ones. */
  readonly unit: string | null;
  /** Always `ready` for course sources. */
  readonly state: NotebookSourceState;
  readonly labels: readonly string[];
  /** Only set when `state` is `failed`. */
  readonly failure: NotebookSourceFailure | null;
}

/** `GET /llm/courses/{cohortId}/agent/notebook/sources`. */
export interface NotebookSources {
  readonly items: readonly NotebookSource[];
  readonly labels: readonly NotebookLabel[];
}

/** The limits the backend applies to the notebook of a course. */
export interface NotebookLimits {
  readonly maxOwnSources: number;
  readonly maxFileBytes: number;
  readonly acceptedTypes: readonly string[];
}

/** `GET /llm/courses/{cohortId}/agent/notebook`. */
export interface NotebookInfo {
  /** `false` when the course has no AI or the agent is off: the notebook is not offered. */
  readonly available: boolean;
  readonly remainingQuestions: number;
  readonly dailyQuota: number;
  readonly limits: NotebookLimits;
}

/** The limits to apply while `GET /` has not answered. */
export const DEFAULT_NOTEBOOK_LIMITS: NotebookLimits = {
  maxOwnSources: NOTEBOOK_MAX_OWN_SOURCES,
  maxFileBytes: NOTEBOOK_MAX_FILE_BYTES,
  acceptedTypes: [],
};

/** Whether a source can be asked from now. */
export function isAskable(source: NotebookSource): boolean {
  return source.state === 'ready';
}

/** Whether a source is still being read, so the list is worth asking for again soon. */
export function isProcessing(source: NotebookSource): boolean {
  return source.state === 'queued' || source.state === 'running';
}

/** A conversation of the notebook besides the default one, which is implicit and not listed. */
export interface NotebookConversation {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Longest title of a conversation, in characters. */
export const NOTEBOOK_CONVERSATION_TITLE_MAX = 120;
