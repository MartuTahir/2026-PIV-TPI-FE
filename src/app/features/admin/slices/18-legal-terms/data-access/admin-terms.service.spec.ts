import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AdminTermsService } from './admin-terms.service';

describe('AdminTermsService', () => {
  let service: AdminTermsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminTermsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a draft with POST /admin/legal/terms-versions', () => {
    service
      .create({
        sections: { STUDENT: {}, PROFESSOR: {}, GESTOR: {}, ADMIN: {} },
        changeSummary: {},
      })
      .subscribe();
    const req = http.expectOne('/api/users/admin/legal/terms-versions');
    expect(req.request.method).toBe('POST');
    req.flush({});
  });

  it('updates a draft with PATCH /admin/legal/terms-versions/{id}', () => {
    service
      .update('d1', {
        sections: { STUDENT: {}, PROFESSOR: {}, GESTOR: {}, ADMIN: {} },
        changeSummary: {},
      })
      .subscribe();
    const req = http.expectOne('/api/users/admin/legal/terms-versions/d1');
    expect(req.request.method).toBe('PATCH');
    req.flush({});
  });

  it('schedules a version with POST .../{id}/schedule', () => {
    service.schedule('d1', { effectiveFrom: '2026-01-01T00:00:00Z' }).subscribe();
    const req = http.expectOne('/api/users/admin/legal/terms-versions/d1/schedule');
    expect(req.request.method).toBe('POST');
    req.flush({});
  });

  it('cancels a scheduled version with POST .../{id}/cancel', () => {
    service.cancel('s1').subscribe();
    const req = http.expectOne('/api/users/admin/legal/terms-versions/s1/cancel');
    expect(req.request.method).toBe('POST');
    req.flush({});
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
    expect(req.request.body).toEqual({ minDaysBetweenVersions: 10 });
    req.flush({});
  });
});
