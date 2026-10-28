import { environment } from '../../../../../environments/environment';

/** Path of the student scan page inside an organization: `/o/<slug>/attendance/scan`. */
export function attendanceScanPath(slug: string): string {
  return `/o/${encodeURIComponent(slug)}/attendance/scan`;
}

/**
 * The organization a scan belongs to: the one the page is opened under, else the session's, else
 * the default one. QRs printed before the slug was part of the URL open `/attendance/scan`, which
 * has no slug, and still reach the default organization's login.
 */
export function attendanceScanSlug(routeSlug: string | null, sessionSlug: string | null): string {
  return routeSlug ?? sessionSlug ?? environment.defaultOrganizationSlug;
}
