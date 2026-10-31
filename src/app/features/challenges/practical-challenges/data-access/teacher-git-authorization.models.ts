/** Contract returned when a teacher requests a one-use local Git bootstrap. */
export interface TeacherGitAuthorization {
  readonly bootstrap_code: string;
  readonly clone_url: string;
  readonly exchange_url: string;
  readonly expires_at: string;
  readonly command: string;
  readonly bash_command: string;
  readonly short_command?: string | null;
  readonly short_bash_command?: string | null;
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

/** Chooses a server-provided command and never derives a URL or script. */
export const commandForPlatform = (
  authorization: TeacherGitAuthorization,
  platform: TeacherGitCommandPlatform,
  preferShort = true,
): string => {
  if (platform === 'windows') {
    return preferShort && authorization.short_command?.trim()
      ? authorization.short_command
      : authorization.command;
  }
  return preferShort && authorization.short_bash_command?.trim()
    ? authorization.short_bash_command
    : authorization.bash_command;
};
