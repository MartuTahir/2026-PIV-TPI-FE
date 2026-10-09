/** application/problem+json shape returned by the API Gateway for every error. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId: string;
  retryAfterSeconds?: number;
}

/** The stable discriminator suffix of `type` (after the last `/`). */
export type ErrorTypeSlug =
  | 'validation'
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
  | 'email-not-whitelisted'
  | 'access-denied'
  | 'invalid-audience'
  | 'route-not-found'
  | 'duplicate-email'
  | 'last-admin'
  | 'invalid-transition'
  | 'too-many-attempts'
  | 'duplicate-legajo'
  | 'invalid-invitation'
  | 'invitation-locked'
  | 'course-unavailable'
  | 'service-unavailable'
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
  | 'google-unavailable';

export function problemTypeSlug(problem: ProblemDetails | null | undefined): ErrorTypeSlug | null {
  if (!problem?.type) return null;
  const slug = problem.type.split('/').pop();
  return (slug as ErrorTypeSlug) ?? null;
}

/**
 * Agreed user-facing message per error type (T-4223). Replaces the backend's
 * technical title/detail. `validation` is left out on purpose: its `detail`
 * names the offending field, which is more useful than a generic text.
 */
export const ERROR_MESSAGES: Partial<Record<ErrorTypeSlug, string>> = {
  'invalid-code': 'El código es incorrecto o venció.',
  'invalid-link': 'El enlace no es válido o ya venció.',
  'not-authenticated': 'Tu sesión expiró. Iniciá sesión de nuevo.',
  'invalid-credentials': 'Email o contraseña incorrectos.',
  'session-closed': 'Tu sesión se cerró. Iniciá sesión de nuevo.',
  'session-superseded': 'Iniciaste sesión en otro dispositivo, así que cerramos esta sesión.',
  'pending-account': 'Tu cuenta todavía está pendiente de aprobación.',
  'password-change-required': 'Tenés que cambiar tu contraseña antes de continuar.',
  'onboarding-pending': 'Completá tu perfil antes de continuar.',
  'email-not-whitelisted': 'Tu email no está habilitado. Contactá a un administrador.',
  'access-denied': 'No tenés permisos para realizar esta acción.',
  'invalid-audience': 'No tenés acceso a esta sección.',
  'route-not-found': 'No encontramos lo que buscabas.',
  'duplicate-email': 'Ya existe una cuenta con ese email.',
  'last-admin': 'Tiene que quedar al menos un administrador.',
  'invalid-transition': 'Ese cambio no está permitido en el estado actual.',
  'too-many-attempts': 'Demasiados intentos. Esperá un momento y probá de nuevo.',
  'duplicate-legajo': 'Ya existe una cuenta con ese legajo. Revisá el número ingresado.',
  'invalid-invitation': 'La invitación no es válida o ya venció. Pedí un enlace nuevo.',
  'invitation-locked':
    'Se agotaron los intentos. Pedí una invitación nueva para volver a intentar.',
  'course-unavailable':
    'El servicio de cursos no está disponible. Esperá un momento y volvé a intentar: no se consume ningún intento.',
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
};

/** Error thrown/propagated by the auth interceptor, wrapping the parsed ProblemDetails. */
export class ApiError extends Error {
  constructor(
    public readonly problem: ProblemDetails,
    public readonly slug: ErrorTypeSlug | null,
  ) {
    super((slug ? ERROR_MESSAGES[slug] : undefined) ?? (problem.detail || problem.title));
  }
}
