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
  readonly desktopImageRef?: string | null;
  /**
   * One-line PowerShell command that pulls the pinned image and starts the app detached; absent
   * unless the backend has a launch script base URL configured.
   */
  readonly windowsLaunchCommand?: string | null;
  /** One-line `curl | sh` equivalent for Linux; absent under the same condition. */
  readonly unixLaunchCommand?: string | null;
}

/** Newest session of the attempt (SES-008). */
export type AssessmentSessionState = 'NONE' | 'ACTIVE' | 'ENDED' | 'REVOKED' | 'EXPIRED';

/** Connection flag of an active session: offline is never a penalty (SES-008). */
export type AssessmentConnection = 'ONLINE' | 'OFFLINE';

/** Why the attempt closed. */
export type AttemptCloseReason = 'SUBMIT' | 'EXPIRED';

/**
 * State of the student repository while it is created in the background. A missing value means the
 * repository is ready (legacy attempts or a backend that does not report it).
 */
export type WorkspaceStatus = 'PROVISIONING' | 'READY' | 'FAILED';

/**
 * What the web shows about the desktop session of an attempt (SWF-005). Every field but
 * `session` may be absent or `null`: the backend sends `null` for the ones that do not apply, so
 * callers check them by value, never against `undefined` alone.
 */
export interface AssessmentSessionStatus {
  readonly session: AssessmentSessionState;
  /** Only while the session is active. */
  readonly connection?: AssessmentConnection | null;
  /** Last signal received from the app, only while the session is active. */
  readonly lastSignalAt?: string | null;
  /** Deadline of the attempt, never moved by the connection (SES-009). */
  readonly deadline?: string | null;
  readonly closedAt?: string | null;
  readonly closeReason?: AttemptCloseReason | null;
  /** Until when pending activity is still accepted after the close. */
  readonly acceptingPendingActivityUntil?: string | null;
  /** Repository state; absent or `null` when the backend does not report it (no chip then). */
  readonly workspaceStatus?: WorkspaceStatus | null;
}

/** Kind of Mac an install command is for: each kind has its own app and its own command. */
export type MacChip = 'apple' | 'intel';

/** Install command of each kind of Mac; null when the app is not published for it. */
export interface VmInstallCommands {
  readonly apple: string | null;
  readonly intel: string | null;
}
