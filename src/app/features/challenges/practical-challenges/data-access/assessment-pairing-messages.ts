import { I18nPort } from '../../../../core/i18n';

import { AssessmentSessionStatus } from './assessment-pairing.models';
import { AssessmentPairingError } from './assessment-pairing.service';
import { languageFailureKey } from './write-http-error';

/** What the launch page shows when a pairing call failed. */
export interface PairingFailureView {
  /** Text for the student, in the active language, chosen by the problem `type`. */
  readonly message: string;
  /** False when asking for another code cannot help (the attempt is not theirs, closed or unsafe). */
  readonly canRequestCode: boolean;
  /** Seconds to wait before asking again, when the backend said so. */
  readonly retryAfterSeconds?: number;
}

const KEY = 'attemptLaunch.failure';

/**
 * Explains a failed pairing call by its problem `type` (CON-600), never by the backend message.
 * @param i18n translation port, read in the active language
 * @param error rejection of {@link AssessmentPairingService}
 * @returns the text and whether another code can be requested
 */
export function describePairingFailure(i18n: I18nPort, error: unknown): PairingFailureView {
  const generic: PairingFailureView = { message: i18n.t(`${KEY}.generic`), canRequestCode: true };
  if (!(error instanceof AssessmentPairingError)) {
    return generic;
  }
  const language_message = languageFailureKey(error.code ?? error.type);
  if (language_message) return { message: i18n.t(language_message), canRequestCode: false };
  switch (error.type?.split('/').pop()) {
    case 'access-denied':
      return { message: i18n.t(`${KEY}.accessDenied`), canRequestCode: false };
    case 'attempt-not-active':
      return { message: i18n.t(`${KEY}.attemptNotActive`), canRequestCode: false };
    case 'environment-not-eligible':
      return { message: i18n.t(`${KEY}.environmentNotEligible`), canRequestCode: false };
    case 'rate-limited':
      return rateLimited(i18n, error);
    case 'assessment-disabled':
      return { message: i18n.t(`${KEY}.assessmentDisabled`), canRequestCode: true };
    case 'assessment-not-configured':
      return { message: i18n.t(`${KEY}.assessmentNotConfigured`), canRequestCode: true };
    case 'pairing-code-conflict':
      return { message: i18n.t(`${KEY}.pairingCodeConflict`), canRequestCode: true };
    default:
      return generic;
  }
}

function rateLimited(i18n: I18nPort, error: AssessmentPairingError): PairingFailureView {
  const seconds = Number(error.retryAfter);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return { message: i18n.t(`${KEY}.rateLimited`), canRequestCode: true };
  }
  const wait = Math.ceil(seconds);
  return {
    message: i18n.t(`${KEY}.rateLimitedWait`, { wait: formatWait(i18n, wait) }),
    canRequestCode: true,
    retryAfterSeconds: wait,
  };
}

function formatWait(i18n: I18nPort, seconds: number): string {
  if (seconds < 60) {
    return seconds === 1
      ? i18n.t(`${KEY}.oneSecond`)
      : i18n.t(`${KEY}.seconds`, { count: seconds });
  }
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? i18n.t(`${KEY}.oneMinute`) : i18n.t(`${KEY}.minutes`, { count: minutes });
}

/** What the launch page shows about the desktop session (SWF-005). */
export interface SessionStatusView {
  /** Sentence that explains the status and what to do. */
  readonly label: string;
  /** Two or three words for the badge, which does not wrap. */
  readonly badge: string;
  readonly tone: 'neutral' | 'success' | 'gold' | 'danger';
  /** True when the attempt is closed and the app cannot be opened for it anymore. */
  readonly closed: boolean;
}

/**
 * Describes the desktop session of the attempt. Offline is shown plainly: it is never a penalty
 * and the deadline keeps running (SES-008, SES-009).
 * @param i18n translation port, read in the active language
 * @param status the status read from the backend
 * @returns label, tone and whether the attempt is closed
 */
export function describeSessionStatus(
  i18n: I18nPort,
  status: AssessmentSessionStatus,
): SessionStatusView {
  const view = (
    key: string,
    tone: SessionStatusView['tone'],
    closed = false,
  ): SessionStatusView => ({
    label: i18n.t(`attemptLaunch.status.${key}`),
    badge: i18n.t(`attemptLaunch.statusBadge.${key}`),
    tone,
    closed,
  });
  if (status.closedAt) {
    return view(status.closeReason === 'EXPIRED' ? 'expired' : 'submitted', 'neutral', true);
  }
  switch (status.session) {
    case 'ACTIVE':
      return describeConnection(view, status.connection);
    case 'REVOKED':
      return view('revoked', 'neutral');
    case 'ENDED':
    case 'EXPIRED':
      return view('ended', 'neutral');
    default:
      return view('none', 'neutral');
  }
}

/** Only a reported `ONLINE` is shown as connected; a missing flag is not a connection. */
function describeConnection(
  view: (key: string, tone: SessionStatusView['tone']) => SessionStatusView,
  connection: AssessmentSessionStatus['connection'],
): SessionStatusView {
  switch (connection) {
    case 'ONLINE':
      return view('online', 'success');
    case 'OFFLINE':
      return view('offline', 'gold');
    default:
      return view('unknown', 'neutral');
  }
}
