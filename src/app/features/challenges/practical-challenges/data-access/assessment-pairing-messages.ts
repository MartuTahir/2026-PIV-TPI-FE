import { AssessmentSessionStatus } from './assessment-pairing.models';
import { AssessmentPairingError } from './assessment-pairing.service';

/** What the launch page shows when a pairing call failed. */
export interface PairingFailureView {
  /** Text for the student, in plain Spanish, chosen by the problem `type`. */
  readonly message: string;
  /** False when asking for another code cannot help (the attempt is not theirs, closed or unsafe). */
  readonly canRequestCode: boolean;
  /** Seconds to wait before asking again, when the backend said so. */
  readonly retryAfterSeconds?: number;
}

const GENERIC_FAILURE: PairingFailureView = {
  message: 'No se pudo pedir el código. Revisá tu conexión y probá de nuevo.',
  canRequestCode: true,
};

/**
 * Explains a failed pairing call by its problem `type` (CON-600), never by the backend message.
 * @param error rejection of {@link AssessmentPairingService}
 * @returns the text and whether another code can be requested
 */
export function describePairingFailure(error: unknown): PairingFailureView {
  if (!(error instanceof AssessmentPairingError)) {
    return GENERIC_FAILURE;
  }
  switch (error.type?.split('/').pop()) {
    case 'access-denied':
      return {
        message: 'No encontramos este intento entre los tuyos. Volvé al desafío y abrilo de nuevo.',
        canRequestCode: false,
      };
    case 'attempt-not-active':
      return {
        message: 'Este intento ya no está en curso: fue entregado o venció su plazo.',
        canRequestCode: false,
      };
    case 'environment-not-eligible':
      return {
        message:
          'El proyecto de este desafío todavía no está habilitado para el entorno de evaluación: hay que regenerarlo. Avisale a tu docente.',
        canRequestCode: false,
      };
    case 'rate-limited':
      return rateLimited(error);
    case 'assessment-disabled':
      return {
        message: 'El entorno de evaluación no está habilitado en este momento. Probá más tarde.',
        canRequestCode: true,
      };
    case 'assessment-not-configured':
      return {
        message:
          'El entorno de evaluación todavía no está disponible. Probá de nuevo en unos minutos.',
        canRequestCode: true,
      };
    case 'pairing-code-conflict':
      return { message: 'No se pudo generar el código. Pedí otro.', canRequestCode: true };
    default:
      return GENERIC_FAILURE;
  }
}

function rateLimited(error: AssessmentPairingError): PairingFailureView {
  const seconds = Number(error.retryAfter);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return {
      message: 'Pediste demasiados códigos seguidos. Esperá un momento y pedí otro.',
      canRequestCode: true,
    };
  }
  const wait = Math.ceil(seconds);
  return {
    message: `Pediste demasiados códigos seguidos. Esperá ${formatWait(wait)} y pedí otro.`,
    canRequestCode: true,
    retryAfterSeconds: wait,
  };
}

function formatWait(seconds: number): string {
  if (seconds < 60) {
    return seconds === 1 ? '1 segundo' : `${seconds} segundos`;
  }
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? '1 minuto' : `${minutes} minutos`;
}

/** What the launch page shows about the desktop session (SWF-005). */
export interface SessionStatusView {
  readonly label: string;
  readonly tone: 'neutral' | 'green' | 'gold' | 'red';
  /** True when the attempt is closed and the app cannot be opened for it anymore. */
  readonly closed: boolean;
}

/**
 * Describes the desktop session of the attempt. Offline is shown plainly: it is never a penalty
 * and the deadline keeps running (SES-008, SES-009).
 * @param status the status read from the backend
 * @returns label, tone and whether the attempt is closed
 */
export function describeSessionStatus(status: AssessmentSessionStatus): SessionStatusView {
  if (status.closedAt) {
    return {
      label:
        status.closeReason === 'EXPIRED'
          ? 'El intento cerró porque venció el plazo.'
          : 'El intento fue entregado desde la app.',
      tone: 'neutral',
      closed: true,
    };
  }
  switch (status.session) {
    case 'ACTIVE':
      return describeConnection(status.connection);
    case 'REVOKED':
      return {
        label: 'La sesión de la app se cerró. Pedí un código nuevo para volver a vincularla.',
        tone: 'neutral',
        closed: false,
      };
    case 'ENDED':
    case 'EXPIRED':
      return {
        label: 'La sesión de la app terminó. Pedí un código nuevo para seguir.',
        tone: 'neutral',
        closed: false,
      };
    default:
      return {
        label: 'Todavía no vinculaste la app con este intento.',
        tone: 'neutral',
        closed: false,
      };
  }
}

/** Only a reported `ONLINE` is shown as connected; a missing flag is not a connection. */
function describeConnection(connection: AssessmentSessionStatus['connection']): SessionStatusView {
  switch (connection) {
    case 'ONLINE':
      return { label: 'La app está vinculada y conectada.', tone: 'green', closed: false };
    case 'OFFLINE':
      return {
        label: 'La app está vinculada pero sin conexión. El plazo sigue corriendo.',
        tone: 'gold',
        closed: false,
      };
    default:
      return {
        label: 'La app está vinculada. Todavía no se sabe si está conectada.',
        tone: 'neutral',
        closed: false,
      };
  }
}
