/**
 * A command published by the server for one platform.
 *
 * It is `null` when the deployment does not offer that platform, and `undefined`
 * when the payload predates the field (legacy six-field contract), so consumers
 * must narrow it instead of assuming text.
 */
export type TeacherGitCommand = string | null;

/**
 * Contract returned when a teacher requests a one-use local Git bootstrap.
 *
 * The server answers with the full eight-field contract: the four metadata fields
 * plus `command`/`bash_command` (full scripts) and `short_command`/`short_bash_command`
 * (one-line equivalents). Deployments that predate the short scripts answer with the
 * legacy six-field contract, where the short fields are simply absent; any command may
 * also arrive as `null` for a platform it does not support. Resolve them with
 * `commandForPlatform` instead of reading the fields directly.
 */
export interface TeacherGitAuthorization {
  readonly bootstrap_code: string;
  readonly clone_url: string;
  readonly exchange_url: string;
  readonly expires_at: string;
  readonly command: TeacherGitCommand;
  readonly bash_command: TeacherGitCommand;
  readonly short_command?: TeacherGitCommand;
  readonly short_bash_command?: TeacherGitCommand;
}

/** Metadata returned by the authorization listing endpoint. */
export interface TeacherGitAuthorizationSummary {
  readonly authorization_id: string;
  readonly device_label: string;
  readonly created_at: string;
  readonly last_used_at: string | null;
  readonly expires_at: string;
  readonly revoked_at: string | null;
}

export interface TeacherGitAuthorizationRequest {
  readonly device_label: string;
}

export type TeacherGitCommandPlatform = 'windows' | 'bash';

/** True only for a server-provided command that carries text (`null`, `undefined` and blanks do not). */
const hasText = (command: TeacherGitCommand | undefined): command is string =>
  typeof command === 'string' && command.trim().length > 0;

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
  const shortCommand =
    platform === 'windows' ? authorization.short_command : authorization.short_bash_command;
  const fullCommand = platform === 'windows' ? authorization.command : authorization.bash_command;

  const candidates = preferShort ? [shortCommand, fullCommand] : [fullCommand, shortCommand];

  for (const candidate of candidates) {
    if (hasText(candidate)) {
      return candidate;
    }
  }
  return null;
};
