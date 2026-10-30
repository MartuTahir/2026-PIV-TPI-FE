/**
 * Copy flow types of the professors' marketplace (G09-HU46, slice F3).
 * The case-converter interceptor maps the snake_case wire fields to these names.
 */

/** Lifecycle of one copy operation as the engine reports it. */
export type CopyOperationStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

/** Operation state returned by POST copy and GET copy-operations. */
export interface CopyOperation {
  /** Operation identity, stable across retries of the same key. */
  operationId: string;
  /** Reserved destination draft; visible once the operation completes. */
  challengeId: string;
  status: CopyOperationStatus;
  /** Origin challenge the copy was taken from. */
  sourceChallengeId: string;
  /** Origin academic version frozen by the publication. */
  sourceVersion: number | null;
  /** Sanitized failure code; null unless the operation failed. */
  errorCode: string | null;
}

/** Visible phases of one card's copy flow. */
export type CopyFlowPhase = 'idle' | 'requesting' | 'pending' | 'completed' | 'failed';

/** State of the copy flow for the challenge the professor is copying. */
export interface CopyFlowState {
  /** Challenge whose copy button drives this state. */
  challengeId: string;
  phase: CopyFlowPhase;
  /** Operation identity once the engine accepted the request. */
  operationId?: string;
  /** Destination draft to open when the copy completes. */
  copyChallengeId?: string;
  /** Engine failure code, or a functional copy-failure reason when the error carries none. */
  errorCode?: string;
}
