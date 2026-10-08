import { ProblemDetails } from '../../../core/models/problem-details.model';

/**
 * Assumed U8 wire contract for the GitHub email mismatch. The backend answers
 * 409 `github-email-mismatch` with the GitHub username and both emails masked;
 * the case converter camelizes the keys before this module reads them.
 *
 * TODO(u8): confirm the slug and the field names against
 * `docs/invitaciones/workers/reports/u8-report.md` when it lands. This module
 * is the single place to update: the callback page, the providers list and
 * their specs import the copy from here.
 */
export const GITHUB_EMAIL_MISMATCH_SLUG = 'github-email-mismatch';

/** GitHub account and the two masked emails carried by the mismatch problem. */
export interface GithubEmailMismatch {
  githubUsername: string | null;
  githubEmail: string | null;
  accountEmail: string | null;
}

function asText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/**
 * Reads the mismatch extensions defensively: a missing field degrades to a
 * generic message instead of breaking the callback screen.
 */
export function githubEmailMismatchOf(
  problem: ProblemDetails | null | undefined,
): GithubEmailMismatch {
  const wire = (problem ?? {}) as unknown as Record<string, unknown>;
  return {
    githubUsername: asText(wire['githubUsername']) ?? asText(wire['username']),
    githubEmail: asText(wire['githubEmail']),
    accountEmail: asText(wire['accountEmail']) ?? asText(wire['email']),
  };
}

/**
 * "El GitHub @usuario tiene el mail X, pero tu cuenta usa Y. Cambiá el mail
 * principal verificado de tu GitHub (o usá otra cuenta de GitHub) y reintentá".
 */
export function githubEmailMismatchMessage(details: GithubEmailMismatch): string {
  const advice =
    'Cambiá el mail principal verificado de tu GitHub (o usá otra cuenta de GitHub) y reintentá.';
  if (!details.githubUsername || !details.githubEmail || !details.accountEmail) {
    return `El mail de tu GitHub no coincide con el de tu cuenta. ${advice}`;
  }
  return `El GitHub @${details.githubUsername} tiene el mail ${details.githubEmail}, pero tu cuenta usa ${details.accountEmail}. ${advice}`;
}

/**
 * U8: `provider-already-linked` now means "that GitHub account is already used
 * by another account", not "this user already linked that provider".
 */
export function providerAlreadyLinkedMessage(providerLabel: string): string {
  return `Este ${providerLabel} ya está usado por otra cuenta.`;
}
