import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { AdminTermsService } from './admin-terms.service';

describe('AdminTermsService', () => {
  let service: AdminTermsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      // The real case-converter interceptor is included on purpose: it is what
      // mangles Role-enum keys (STUDENT -> _s_t_u_d_e_n_t) unless create/update
      // opt out of it, and the tests below assert against that actual bug.
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AdminTermsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a draft with POST /admin/legal/terms-versions, sending version_code/change_summary and role keys untouched', () => {
    let created: unknown;
    service
      .create({
        versionCode: 'v2',
        sections: { STUDENT: { es: 'texto' }, PROFESSOR: {}, GESTOR: {}, ADMIN: {} },
        changeSummary: { es: 'resumen' },
      })
      .subscribe(result => (created = result));
    const req = http.expectOne('/api/users/admin/legal/terms-versions');
    expect(req.request.method).toBe('POST');
    // Regression: sections/change_summary must bypass the app's case-converter
    // interceptor (STUDENT/PROFESSOR/... are Role enum keys, not camelCase fields -
    // the interceptor's camelToSnake mangles all-caps keys into "_s_t_u_d_e_n_t").
    expect(req.request.body).toEqual({
      version_code: 'v2',
      sections: { STUDENT: { es: 'texto' }, PROFESSOR: {}, GESTOR: {}, ADMIN: {} },
      change_summary: { es: 'resumen' },
    });
    // Regression: the backend's create endpoint answers 201 with only `{ id }`, not the
    // full version - create() must not assume a full resource comes back.
    req.flush({ id: 'new1' }, { status: 201, statusText: 'Created' });
    expect(created).toEqual({ id: 'new1' });
  });

  it('updates a draft with PATCH /admin/legal/terms-versions/{id}, without version_code', () => {
    let completed = false;
    let errored: unknown;
    service
      .update('d1', {
        sections: { STUDENT: { es: 'texto' }, PROFESSOR: {}, GESTOR: {}, ADMIN: {} },
        changeSummary: { es: 'resumen' },
      })
      .subscribe({ next: () => (completed = true), error: (e: unknown) => (errored = e) });
    const req = http.expectOne('/api/users/admin/legal/terms-versions/d1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      sections: { STUDENT: { es: 'texto' }, PROFESSOR: {}, GESTOR: {}, ADMIN: {} },
      change_summary: { es: 'resumen' },
    });
    // Regression: the backend's edit endpoint answers 204 No Content with an empty body -
    // update() must not crash trying to parse a version out of it (that crash was the
    // "No pudimos guardar el borrador" bug reported when editing an existing draft).
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(errored).toBeUndefined();
    expect(completed).toBe(true);
  });

  it('schedules a version with POST .../{id}/schedule, whose 200 reply has no body', () => {
    let errored: unknown;
    service
      .schedule('d1', { effectiveFrom: '2026-01-01T00:00:00Z' })
      .subscribe({ error: (e: unknown) => (errored = e) });
    const req = http.expectOne('/api/users/admin/legal/terms-versions/d1/schedule');
    expect(req.request.method).toBe('POST');
    req.flush(null, { status: 200, statusText: 'OK' });
    expect(errored).toBeUndefined();
  });

  it('cancels a scheduled version with POST .../{id}/cancel, whose 200 reply has no body', () => {
    let errored: unknown;
    service.cancel('s1').subscribe({ error: (e: unknown) => (errored = e) });
    const req = http.expectOne('/api/users/admin/legal/terms-versions/s1/cancel');
    expect(req.request.method).toBe('POST');
    req.flush(null, { status: 200, statusText: 'OK' });
    expect(errored).toBeUndefined();
  });

  it('deletes a never-scheduled draft with DELETE', () => {
    service.deleteDraft('d1').subscribe();
    const req = http.expectOne('/api/users/admin/legal/terms-versions/d1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('patches the legal settings', () => {
    service.updateSettings({ minDaysBetweenVersions: 10 }).subscribe();
    const req = http.expectOne('/api/users/admin/legal/settings');
    expect(req.request.method).toBe('PATCH');
    // minDaysBetweenVersions is a plain camelCase field, so the app-wide
    // interceptor converts it the normal way (unlike sections/change_summary above).
    expect(req.request.body).toEqual({ min_days_between_versions: 10 });
    req.flush({});
  });
});
