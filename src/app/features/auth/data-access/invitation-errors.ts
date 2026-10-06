import { ApiError } from '../../../core/models/problem-details.model';

/** Per-slug copy of the invitation flow errors that users-service can answer. */
const INVITATION_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'invalid-invitation': 'La invitación no es válida o ya venció. Pedí un enlace nuevo.',
  'invitation-locked':
    'Se agotaron los intentos para ingresar el código. Pedí una invitación nueva.',
  'course-unavailable':
    'El servicio de cursos no está disponible. Volvé a intentar en unos minutos: esto no consume intentos.',
  'invalid-code': 'El código es incorrecto o venció.',
  'too-many-attempts': 'Demasiados intentos seguidos. Esperá un momento y probá de nuevo.',
  'duplicate-legajo': 'Ya existe una cuenta con ese legajo. Revisá el número ingresado.',
  'duplicate-email': 'Ya existe una cuenta con ese email.',
  'email-not-whitelisted': 'Ese email no está habilitado. Contactá a un administrador.',
  validation: 'Revisá los datos ingresados: alguno no cumple el formato esperado.',
};

/** User-facing message for a failed invitation request, with a per-screen fallback. */
export function invitationErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.slug && INVITATION_ERROR_MESSAGES[error.slug]) {
    return INVITATION_ERROR_MESSAGES[error.slug];
  }
  return fallback;
}
