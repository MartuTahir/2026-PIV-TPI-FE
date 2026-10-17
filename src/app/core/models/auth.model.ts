export type Role = 'STUDENT' | 'PROFESSOR' | 'GESTOR' | 'ADMIN';
export type AccountStatus =
  'PENDING_EMAIL' | 'PENDING_COURSE' | 'ACTIVE' | 'DEACTIVATED' | (string & {});

/**
 * Estado de sesión derivado de GET /api/users/me, no de un JWT decodificado.
 * Con el access token en una cookie HttpOnly (fu_at) ya no hay nada que el
 * JS pueda leer ni decodificar — esto reemplaza a los claims del token como
 * la fuente de roles/gates en memoria.
 */
export interface SessionClaims {
  sub: string;
  roles: Role[];
  est: AccountStatus;
  pwd: boolean;
  onb: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

/** How the second step of the login is answered. */
export type SecondFactorMethod = 'EMAIL' | 'TOTP';

export interface LoginChallengeResponse {
  challengeId: string;
  message: string;
  /** Where the code was mailed, masked. Null with an authenticator app: nothing is mailed. */
  maskedEmail: string | null;
  channel: 'INSTITUTIONAL' | 'SECONDARY' | null;
  alternateAvailable: boolean;
  /** Absent in answers from a backend that predates TOTP, which means e-mail. */
  secondFactor?: SecondFactorMethod;
}

export interface AlternateCodeRequest {
  challengeId: string;
  channel: 'INSTITUTIONAL' | 'SECONDARY';
}

export interface AlternateCodeResponse {
  maskedEmail: string;
  channel: 'INSTITUTIONAL' | 'SECONDARY';
  alternateAvailable: boolean;
}

export interface SecondaryResetResponse {
  sent: boolean;
  maskedEmail?: string | null;
}

export interface Verify2faRequest {
  challengeId: string;
  code: string;
}

/**
 * Lo que recibe el cliente tras login/refresh. Nunca los tokens: viajan en
 * las cookies HttpOnly fu_at/fu_rt, que el navegador adjunta solo.
 */
export interface SessionResponse {
  expiresIn: number;
}

export interface StudentRegistrationRequest {
  firstNames: string;
  lastNames: string;
  legajo: string;
  email: string;
  password: string;
  invitationCode: string;
  termsVersion: string;
}

export interface ProfessorRegistrationRequest {
  firstNames: string;
  lastNames: string;
  email: string;
  password: string;
  termsVersion: string;
}

export interface GestorRegistrationRequest {
  firstNames: string;
  lastNames: string;
  email: string;
  password: string;
  termsVersion: string;
}

export interface ActivateAccountRequest {
  token: string;
}

export interface ResendActivationRequest {
  email: string;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetConfirmRequest {
  token: string;
  newPassword: string;
}

export interface PasswordChangeRequest {
  currentPassword: string;
  newPassword: string;
}

/** DEC-GL-11: the tour flag only. Usernames/avatars are never typed by hand. */
export interface OnboardingRequest {
  tourOk: boolean;
}

export interface TermsOfService {
  version: string;
  texto?: string;
}

export interface MeResponse {
  id: string;
  firstNames: string;
  lastNames: string;
  legajo?: string;
  email: string;
  role: Role;
  accountStatus: AccountStatus;
  mustChangePassword: boolean;
  firstLogin: boolean;
  guidedTourCompleted: boolean;
  githubUsername?: string;
  avatarRef?: string | null;
  /** Presigned GET url (valid ~1h), or null when the user has no photo. */
  avatarUrl?: string | null;
  bannerRef?: string | null;
  /** Presigned GET url (valid ~1h), or null when the user has no banner. */
  bannerUrl?: string | null;
  emailVerified: boolean;
  secondaryEmail?: string | null;
  secondaryEmailVerified?: boolean;
  /** True while a Google account is linked. The Google account id is never returned. */
  googleLinked?: boolean;
  /** The address Google reported. While linked it is also the backup address. */
  googleEmail?: string | null;
  createdAt?: string;
  termsAcceptedAt?: string;
  termsVersion?: string;
}

/**
 * Another user's profile, from GET /api/users/profile/{id}.
 *
 * `email`, `legajo` and `accountStatus` are populated only when the caller
 * is ADMIN — `null` for anyone else, never omitted (Task #3485).
 */
export interface PublicProfile {
  id: string;
  firstNames: string;
  lastNames: string;
  githubUsername?: string;
  avatarRef?: string | null;
  avatarUrl?: string | null;
  /** Presigned GET url (valid ~1h), or null when the user has no banner. */
  bannerUrl?: string | null;
  email: string | null;
  legajo: string | null;
  accountStatus: AccountStatus | null;
  role?: Role | null;
  emailVerified?: boolean | null;
  description?: string | null;
  createdAt?: string | null;
  country?: string | null;
  city?: string | null;
  timeZone?: string | null;
  emailVisibleToCourse?: boolean | null;
  firstAccessAt?: string | null;
  lastAccessAt?: string | null;
}
