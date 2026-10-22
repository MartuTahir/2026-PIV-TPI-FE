import type { I18nPort } from '../i18n/i18n.port';

/** application/problem+json shape returned by the API Gateway for every error. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId: string;
  retryAfterSeconds?: number;
  /** Stable backend business code, e.g. `PRACTICAL_STUDENT_GIT_NOT_CONFIGURED`. */
  code?: string;
  /** Role the account already has. Present on `already-registered-other-role`. */
  currentRole?: string;
  /** Roadmap gate reason the Motor forwards on `student-not-eligible` (e.g. `no_lives`). */
  reason?: string;
  /** Extra data some errors carry, e.g. `allowedDomains` on `email-not-whitelisted`. */
  params?: Record<string, unknown>;
}

/** The stable discriminator suffix of `type` (after the last `/`). */
export type ErrorTypeSlug =
  | 'unsupported-language'
  | 'workspace-not-configured'
  | 'validation'
  | 'duplicate-roster-entry'
  | 'whitelist-request-expired'
  | 'invalid-code'
  | 'invalid-link'
  | 'not-authenticated'
  | 'invalid-credentials'
  | 'session-closed'
  | 'session-superseded'
  | 'pending-account'
  | 'password-change-required'
  | 'onboarding-pending'
  | 'terms-pending'
  | 'email-not-whitelisted'
  | 'access-denied'
  | 'invalid-audience'
  | 'route-not-found'
  | 'duplicate-email'
  | 'already-registered'
  | 'already-registered-other-role'
  | 'last-admin'
  | 'last-org-admin'
  | 'permission-conflict'
  | 'permission-escalation'
  | 'permission-wrong-scope'
  | 'unknown-permission'
  | 'invalid-transition'
  | 'too-many-attempts'
  | 'duplicate-legajo'
  | 'invalid-invitation'
  | 'invitation-locked'
  | 'course-unavailable'
  | 'service-unavailable'
  | 'validation-failed'
  | 'edit-conflict'
  | 'conflict'
  | 'invalid-state-transition'
  | 'incomplete-challenge'
  | 'challenge-not-found'
  | 'challenge-unavailable'
  | 'challenge-version-unavailable'
  | 'course-not-assigned'
  | 'student-not-eligible'
  | 'practical-content-not-ready'
  | 'theoretical-content-not-ready'
  | 'resource-not-found'
  | 'attempt-not-found'
  | 'attempt-already-closed'
  | 'attempt-result-conflict'
  | 'attempt-ownership-forbidden'
  | 'attempts-exhausted'
  | 'attempt-cooldown-active'
  | 'attempt-type-not-allowed'
  | 'active-attempt-exists'
  | 'provider-not-supported'
  | 'invalid-link-state'
  | 'link-user-mismatch'
  | 'github-email-mismatch'
  | 'provider-already-linked'
  | 'provider-account-taken'
  | 'provider-not-linked'
  | 'provider-unavailable'
  | 'secondary-email-taken'
  | 'institutional-email'
  | 'secondary-already-verified'
  | 'secondary-not-found'
  | 'pending-mismatch'
  | 'secondary-not-verified'
  | 'replacement-required'
  | 'google-unlink-required'
  | 'google-already-linked'
  | 'google-subject-taken'
  | 'invalid-google-credential'
  | 'google-not-linked'
  | 'google-email-unusable'
  | 'google-unavailable'
  | 'provider-invalid-identity'
  | 'invalid-avatar'
  | 'avatar-not-uploaded'
  | 'storage-unavailable'
  | 'invalid-password'
  | 'totp-already-active'
  | 'totp-not-active'
  | 'totp-setup-required'
  | 'totp-setup-conflict'
  | 'trusted-device-not-found'
  | 'community-read-only'
  | 'not-found'
  | 'bad-request';

export function problemTypeSlug(problem: ProblemDetails | null | undefined): ErrorTypeSlug | null {
  if (!problem?.type) return null;
  const slug = problem.type.split('/').pop();
  return (slug as ErrorTypeSlug) ?? null;
}

/** i18n key holding the agreed user-facing message for `slug`. */
export function errorMessageKey(slug: ErrorTypeSlug): string {
  return `errors.byType.${slug}`;
}

/**
 * Agreed user-facing message per error type (T-4223). Replaces the backend's
 * technical title/detail. `validation` is left out on purpose: its `detail`
 * names the offending field, which is more useful than a generic text.
 * The dictionaries translate each one under `errors.byType.<slug>`; this Spanish copy is
 * only the fallback for an `ApiError` built without the i18n layer.
 */
export const ERROR_MESSAGES: Partial<Record<ErrorTypeSlug, string>> = {
  'unsupported-language':
    'El lenguaje de este desafío no está habilitado. Consultá al equipo docente para continuar.',
  'workspace-not-configured':
    'El entorno de este lenguaje todavía no está configurado. Consultá al equipo docente antes de volver a intentar.',
  'invalid-code': 'El código es incorrecto o venció.',
  'invalid-link': 'El enlace no es válido o ya venció.',
  'not-authenticated': 'Tu sesión expiró. Iniciá sesión de nuevo.',
  'invalid-credentials': 'Email o contraseña incorrectos.',
  'session-closed': 'Tu sesión se cerró. Iniciá sesión de nuevo.',
  'session-superseded': 'Iniciaste sesión en otro dispositivo, así que cerramos esta sesión.',
  'pending-account': 'Tu cuenta todavía está pendiente de aprobación.',
  'password-change-required': 'Tenés que cambiar tu contraseña antes de continuar.',
  'onboarding-pending': 'Completá tu perfil antes de continuar.',
  'terms-pending': 'Tenés que aceptar los términos y condiciones vigentes antes de continuar.',
  'email-not-whitelisted': 'Tu email no está habilitado. Contactá a un administrador.',
  'access-denied': 'No tenés permisos para realizar esta acción.',
  'invalid-audience': 'No tenés acceso a esta sección.',
  'route-not-found': 'No encontramos lo que buscabas.',
  'duplicate-email': 'Ya existe una cuenta con ese email.',
  'already-registered': 'Ese correo ya está registrado.',
  'already-registered-other-role':
    'Ese correo ya está registrado con otro rol. Si querés que tenga otro rol, podés manejarlo desde el panel de administración de usuarios.',
  'last-admin': 'Tiene que quedar al menos un administrador.',
  'last-org-admin': 'Tiene que quedar al menos un administrador de la organización.',
  'permission-conflict': 'No se puede eliminar este pack mientras tenga cuentas asignadas.',
  'permission-escalation': 'No podés otorgar permisos que no tenés habilitados.',
  'permission-wrong-scope': 'El permiso no corresponde a este tipo de cuenta.',
  'unknown-permission':
    'Ese permiso ya no está disponible. Actualizá la pantalla e intentá de nuevo.',
  'invalid-transition': 'Ese cambio no está permitido en el estado actual.',
  'too-many-attempts': 'Demasiados intentos. Esperá un momento y probá de nuevo.',
  'duplicate-roster-entry': 'Ese mail ya está en el padrón del curso.',
  'duplicate-legajo': 'Ya existe una cuenta con ese legajo. Revisá el número ingresado.',
  'invalid-invitation': 'La invitación no es válida o ya venció. Pedí un enlace nuevo.',
  'invitation-locked':
    'Se agotaron los intentos. Pedí una invitación nueva para volver a intentar.',
  'course-unavailable':
    'El servicio de cursos no está disponible. Esperá un momento y volvé a intentar: no se consume ningún intento.',
  'edit-conflict': 'Otro cambio modificó el desafío. Recargá la página y volvé a intentar.',
  conflict: 'Otra persona cambió esto al mismo tiempo. Recargá y volvé a intentar.',
  'validation-failed': 'Revisá los datos ingresados.',
  'invalid-state-transition': 'Ese cambio de estado no está permitido.',
  'incomplete-challenge': 'El desafío todavía no tiene el contenido confirmado.',
  'challenge-not-found': 'No encontramos el desafío.',
  'challenge-unavailable': 'El desafío no está disponible para rendir.',
  'challenge-version-unavailable': 'El desafío no tiene una versión disponible.',
  'course-not-assigned': 'El desafío no está asignado a este curso.',
  'student-not-eligible': 'Todavía no cumplís los requisitos para rendir este desafío.',
  'practical-content-not-ready': 'El contenido del desafío todavía no está confirmado.',
  'theoretical-content-not-ready': 'El contenido del desafío todavía no está confirmado.',
  'resource-not-found': 'No encontramos lo que buscabas.',
  'attempt-not-found': 'No encontramos el intento.',
  'attempt-already-closed': 'El intento ya está cerrado.',
  'attempt-result-conflict': 'El intento ya tiene un resultado registrado.',
  'attempt-ownership-forbidden': 'Ese intento no te pertenece.',
  'attempts-exhausted': 'No te quedan intentos disponibles para este desafío.',
  'attempt-cooldown-active': 'Todavía no podés abrir otro intento. Esperá unos minutos.',
  'attempt-type-not-allowed': 'Este desafío no admite ese tipo de intento.',
  'active-attempt-exists': 'Ya tenés un intento pendiente de corrección en este desafío.',
  'service-unavailable':
    'El servicio no está disponible en este momento. Probá de nuevo en unos minutos.',
  'provider-not-supported': 'Ese proveedor no está soportado.',
  'invalid-link-state': 'La vinculación expiró. Empezá de nuevo.',
  'link-user-mismatch': 'La cuenta vinculada no coincide con tu usuario.',
  'github-email-mismatch':
    'El mail de tu GitHub no coincide con el de tu cuenta. Cambiá tu mail de GitHub y reintentá.',
  'provider-already-linked': 'Ya tenés una cuenta de ese proveedor vinculada a esta cuenta.',
  'provider-account-taken': 'Ese proveedor ya está usado por otra cuenta.',
  'provider-not-linked': 'No tenés una cuenta vinculada con ese proveedor.',
  'provider-unavailable': 'El proveedor no responde. Probá de nuevo más tarde.',
  'community-read-only': 'Esta comunidad está archivada y se encuentra en modo solo lectura.',
  'not-found': 'No encontramos lo que buscabas.',
  'bad-request': 'No pudimos procesar la solicitud. Revisá los datos e intentá de nuevo.',
};

/** Whether an error type has an agreed message, and so a translation under `errors.byType`. */
export function hasAgreedMessage(slug: ErrorTypeSlug | null): slug is ErrorTypeSlug {
  return slug !== null && slug in ERROR_MESSAGES;
}

/**
 * Agreed message of an error type in the language the user picked, or `undefined` when the
 * type has none or the dictionary is not loaded yet (then `ApiError` falls back to Spanish).
 */
export function translatedAgreedMessage(
  i18n: I18nPort | null,
  slug: ErrorTypeSlug | null,
): string | undefined {
  if (!i18n || !hasAgreedMessage(slug)) return undefined;
  const key = errorMessageKey(slug);
  return i18n.has(key) ? i18n.t(key) : undefined;
}

/** Error thrown/propagated by the auth interceptor, wrapping the parsed ProblemDetails. */
export class ApiError extends Error {
  /** `message`: the agreed message already translated; the Spanish one when left out. */
  constructor(
    public readonly problem: ProblemDetails,
    public readonly slug: ErrorTypeSlug | null,
    message?: string,
  ) {
    super(
      message ?? (slug ? ERROR_MESSAGES[slug] : undefined) ?? (problem.detail || problem.title),
    );
  }
}
