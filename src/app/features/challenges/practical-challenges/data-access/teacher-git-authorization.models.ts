/**
 * A command published by the server for one platform.
 *
 * It is `null` when the deployment does not offer that platform, and `undefined`
 * when the payload predates the field (legacy six-field contract), so consumers
 * must narrow it instead of assuming text.
 */
export type TeacherGitCommand = string | null;

/** Maximum length the backend accepts for the device label of an authorization. */
export const TEACHER_GIT_DEVICE_LABEL_MAX_LENGTH = 255;

/**
 * Contract returned when a teacher requests a one-use local Git bootstrap.
 *
 * The wire payload is snake_case (`bootstrap_code`, `clone_url`, `expires_at`,
 * `short_command`, ...). `caseConverterInterceptor` converts it to the camelCase
 * shape this code uses. The server answers with the full eight-field contract:
 * the four metadata fields plus `command`/`bashCommand` (full scripts) and
 * `shortCommand`/`shortBashCommand` (one-line equivalents). Deployments that
 * predate the short scripts answer with the legacy six-field contract, where the
 * short fields are simply absent; any command may also arrive as `null` for a
 * platform it does not support. Resolve them with `commandForPlatform` instead
 * of reading the fields directly.
 */
export interface TeacherGitAuthorization {
  readonly bootstrapCode: string;
  readonly cloneUrl: string;
  readonly exchangeUrl: string;
  readonly expiresAt: string;
  readonly command: TeacherGitCommand;
  readonly bashCommand: TeacherGitCommand;
  readonly shortCommand?: TeacherGitCommand;
  readonly shortBashCommand?: TeacherGitCommand;
}

/** Metadata returned by the authorization listing endpoint (snake_case on the wire). */
export interface TeacherGitAuthorizationSummary {
  readonly authorizationId: string;
  readonly deviceLabel: string;
  readonly createdAt: string;
  readonly lastUsedAt: string | null;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
}

/** Request body of a new authorization; the interceptor writes `device_label` on the wire. */
export interface TeacherGitAuthorizationRequest {
  readonly deviceLabel: string;
}

export type TeacherGitCommandPlatform = 'windows' | 'bash';

/** True only for a server-provided command that carries text (`null`, `undefined` and blanks do not). */
const hasText = (command: TeacherGitCommand | undefined): command is string =>
  typeof command === 'string' && command.trim().length > 0;

const platformCommand = (
  authorization: TeacherGitAuthorization,
  platform: TeacherGitCommandPlatform,
  short: boolean,
): TeacherGitCommand | undefined =>
  platform === 'windows'
    ? short
      ? authorization.shortCommand
      : authorization.command
    : short
      ? authorization.shortBashCommand
      : authorization.bashCommand;

/**
 * Whether the server published the short command for a platform. When it did not
 * (legacy six-field payload or a `null`/blank short field), the UI shows the full
 * command and a localized note explaining the fallback.
 */
export const hasShortCommandForPlatform = (
  authorization: TeacherGitAuthorization,
  platform: TeacherGitCommandPlatform,
): boolean => hasText(platformCommand(authorization, platform, true));

/**
 * Chooses a server-provided command for a platform. It never derives a URL or a script.
 *
 * The eight-field contract is preferred (short command first, full script as fallback)
 * and the six-field contract still works: a missing, `null` or blank short command falls
 * back to the full script, and when only the short command carries text it is used even
 * with `preferShort` disabled. Both candidates are platform-specific, so a Windows command
 * is never returned for `bash` or the other way around. Returns `null` when the server
 * published no usable command for the platform, so callers must handle the empty case
 * instead of rendering an empty command.
 */
export const commandForPlatform = (
  authorization: TeacherGitAuthorization,
  platform: TeacherGitCommandPlatform,
  preferShort = true,
): string | null => {
  const shortCommand = platformCommand(authorization, platform, true);
  const fullCommand = platformCommand(authorization, platform, false);

  const candidates = preferShort ? [shortCommand, fullCommand] : [fullCommand, shortCommand];

  for (const candidate of candidates) {
    if (hasText(candidate)) {
      return candidate;
    }
  }
  return null;
};
