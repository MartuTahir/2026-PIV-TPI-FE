/**
 * One-time pairing code issued for an attempt (CON-205). The code is valid for a few minutes,
 * can be used once, and requesting another one invalidates it.
 */
export interface PairingCode {
  /** The code shown to the student, `XXXX-XXXX`. */
  readonly code: string;
  /** ISO-8601 instant after which the code no longer works. */
  readonly expiresAt: string;
  /** Ready-made `tpi-assessment://pair?code=...` link (installed apps; unused in container mode). */
  readonly launchUri: string;
  /**
   * Pinned image of the desktop app for the `docker run` of container mode; absent while the
   * backend has no image configured.
   */
  readonly desktopImageRef?: string;
}

/** Newest session of the attempt (SES-008). */
export type AssessmentSessionState = 'NONE' | 'ACTIVE' | 'ENDED' | 'REVOKED' | 'EXPIRED';

/** Connection flag of an active session: offline is never a penalty (SES-008). */
export type AssessmentConnection = 'ONLINE' | 'OFFLINE';

/** Why the attempt closed. */
export type AttemptCloseReason = 'SUBMIT' | 'EXPIRED';

/**
 * What the web shows about the desktop session of an attempt (SWF-005). Every field but
 * `session` is optional: the backend sends each one only when it applies.
 */
export interface AssessmentSessionStatus {
  readonly session: AssessmentSessionState;
  /** Only while the session is active. */
  readonly connection?: AssessmentConnection;
  /** Last signal received from the app, only while the session is active. */
  readonly lastSignalAt?: string;
  /** Deadline of the attempt, never moved by the connection (SES-009). */
  readonly deadline?: string;
  readonly closedAt?: string;
  readonly closeReason?: AttemptCloseReason;
  /** Until when pending activity is still accepted after the close. */
  readonly acceptingPendingActivityUntil?: string;
}
