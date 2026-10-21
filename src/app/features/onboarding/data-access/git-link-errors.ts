import { ProblemDetails } from '../../../core/models/problem-details.model';

/**
 * U8 wire contract for the provider email mismatch (GitHub, Bitbucket and GitLab) (see
 * `docs/invitaciones/workers/reports/u8-report.md`, "Contrato exacto del error
 * para el front"): the backend answers 409 `github-email-mismatch` with the
 * provider, the GitHub username and both emails already masked. The case
 * converter camelizes the keys before this module reads them, and this module
 * is the single place the callback page, the providers list and their specs
 * import the copy from.
 */
export const GITHUB_EMAIL_MISMATCH_SLUG = 'github-email-mismatch';

/** Provider account and the two masked emails carried by the mismatch problem. */
export interface GithubEmailMismatch {
  provider: string | null;
  providerUsername: string | null;
  providerEmail: string | null;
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
    provider: asText(wire['provider']),
    providerUsername: asText(wire['providerUsername']),
    providerEmail: asText(wire['providerEmail']),
    accountEmail: asText(wire['accountEmail']),
  };
}

/**
 * "El GitHub @usuario tiene el mail X, pero tu cuenta usa Y. Cambiá el mail
 * principal verificado de tu GitHub (o usá otra cuenta de GitHub) y reintentá".
 * The same copy serves Bitbucket and GitLab through `providerLabel`.
 */
export function githubEmailMismatchMessage(
  details: GithubEmailMismatch,
  providerLabel = 'GitHub',
): string {
  const advice = `Cambiá el mail principal verificado de tu ${providerLabel} (o usá otra cuenta de ${providerLabel}) y reintentá.`;
  if (!details.providerUsername || !details.providerEmail || !details.accountEmail) {
    return `El mail de tu ${providerLabel} no coincide con el de tu cuenta. ${advice}`;
  }
  return `El ${providerLabel} @${details.providerUsername} tiene el mail ${details.providerEmail}, pero tu cuenta usa ${details.accountEmail}. ${advice}`;
}

/** U8: this account already has an active link for that provider. */
export function providerAlreadyLinkedMessage(providerLabel: string): string {
  return `Ya tenés una cuenta de ${providerLabel} vinculada a esta cuenta.`;
}

/** U8: that provider account is already linked to another account. */
export function providerAccountTakenMessage(providerLabel: string): string {
  return `Este ${providerLabel} ya está usado por otra cuenta.`;
}
