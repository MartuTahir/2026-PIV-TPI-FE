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

const ADMIN_BASE = `${environment.apiUrl}/administration`;
const REPORTS_BASE = `${environment.apiUrl}/reports`;

const BACKOFFICE_BASES: readonly string[] = [ADMIN_BASE, REPORTS_BASE];

/**
 * Returns true when the request URL matches a Backoffice-owned endpoint
 * (`/api/administration` or `/api/reports`), either as an exact root path,
 * with sub-routes (`/api/administration/...`), or with query parameters (`/api/reports?...`).
 * Both are built from `environment.apiUrl`, matching relative or base-prefixed URLs,
 * while strictly rejecting lookalikes (e.g. `/api/administrations`, `/api/reportsfoo`)
 * and other teams' endpoints.
 */
export function isAdminApiRequest(url: string): boolean {
  return BACKOFFICE_BASES.some(base => {
    if (url === base) {
      return true;
    }
    return url.startsWith(`${base}/`) || url.startsWith(`${base}?`);
  });
}
