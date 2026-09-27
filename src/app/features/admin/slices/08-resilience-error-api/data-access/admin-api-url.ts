import { environment } from '../../../../../../environments/environment';

/**
 * URL prefix of the Backoffice service's administration context (parameters and governance).
 * The trailing slash keeps lookalike paths such as `/api/administrations` out of scope.
 */
export const ADMIN_API_PREFIX = `${environment.apiUrl}/administration/`;

/**
 * URL prefix of the Backoffice service's reporting context (metrics, analytics, panels).
 * The trailing slash keeps lookalike paths such as `/api/reportsfoo` out of scope.
 */
export const REPORTS_API_PREFIX = `${environment.apiUrl}/reports/`;

/**
 * Every URL prefix owned by the Backoffice, in the order they should be checked.
 */
const BACKOFFICE_API_PREFIXES: readonly string[] = [ADMIN_API_PREFIX, REPORTS_API_PREFIX];

/**
 * Returns true only when the request URL starts with a Backoffice-owned prefix
 * (`/api/administration/` or `/api/reports/`). Both are built from `environment.apiUrl`,
 * so this matches relative URLs (`/api/...`) as well as URLs prefixed by the configured
 * API base, and rejects other teams' endpoints and near-miss paths.
 */
export function isAdminApiRequest(url: string): boolean {
  return BACKOFFICE_API_PREFIXES.some(prefix => url.startsWith(prefix));
}
