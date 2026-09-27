import { ADMIN_API_PREFIX, REPORTS_API_PREFIX, isAdminApiRequest } from './admin-api-url';

describe('isAdminApiRequest', () => {
  it('uses the environment API base URL followed by the administration segment', () => {
    expect(ADMIN_API_PREFIX).toBe('/api/administration/');
  });

  it('uses the environment API base URL followed by the reports segment', () => {
    expect(REPORTS_API_PREFIX).toBe('/api/reports/');
  });

  it('returns true for Backoffice administration endpoints including root and query strings', () => {
    expect(isAdminApiRequest('/api/administration')).toBe(true);
    expect(isAdminApiRequest('/api/administration/parameters')).toBe(true);
    expect(isAdminApiRequest('/api/administration/parameters/PAR-01?version=2')).toBe(true);
    expect(isAdminApiRequest('/api/administration?verbose=true')).toBe(true);
  });

  it('returns true for Backoffice reports endpoints including root and query strings', () => {
    expect(isAdminApiRequest('/api/reports')).toBe(true);
    expect(isAdminApiRequest('/api/reports/dashboard')).toBe(true);
    expect(isAdminApiRequest('/api/reports/csat?courseId=42')).toBe(true);
    expect(isAdminApiRequest('/api/reports?page=1&limit=50')).toBe(true);
  });

  it('returns false for lookalike administration prefixes', () => {
    expect(isAdminApiRequest('/api/administrations')).toBe(false);
    expect(isAdminApiRequest('/api/administrations/parameters')).toBe(false);
    expect(isAdminApiRequest('/api/administration-legacy/parameters')).toBe(false);
  });

  it('returns false for lookalike reports prefixes', () => {
    expect(isAdminApiRequest('/api/reportsfoo')).toBe(false);
    expect(isAdminApiRequest('/api/reportsfoo/dashboard')).toBe(false);
    expect(isAdminApiRequest('/api/reports-legacy/dashboard')).toBe(false);
  });

  it('returns false when the Backoffice path appears outside the start of the URL', () => {
    expect(isAdminApiRequest('/api/courses?next=/api/administration/parameters')).toBe(false);
    expect(isAdminApiRequest('/api/v1/proxy/api/administration/parameters')).toBe(false);
    expect(isAdminApiRequest('/api/courses?next=/api/reports/dashboard')).toBe(false);
  });

  it('returns false for other microservice endpoints', () => {
    expect(isAdminApiRequest('/api/v1/admin')).toBe(false);
    expect(isAdminApiRequest('/api/courses/institution')).toBe(false);
  });
});
