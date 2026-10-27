import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { IaGovernanceService } from './ia-governance.service';

class HttpGenericServiceStub {
  lastRequest: string | HttpResourceRequest | undefined = undefined;
  patchEndpoint = '';
  patchBody: unknown = null;
  patchOptions: { context?: HttpContext } | undefined = undefined;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.lastRequest = urlOrRequestFn();

    return {
      value: signal<T | undefined>(undefined),
      isLoading: signal(false),
      error: signal(undefined),
      status: signal('idle'),
      reload: () => true,
      destroy: () => void 0,
      set: () => void 0,
      update: () => void 0,
    } as unknown as HttpResourceRef<T | undefined>;
  }

  patch<T>(endpoint: string, body: unknown, options?: { context?: HttpContext }): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    this.patchOptions = options;
    return of(undefined as T);
  }
}

describe('IaGovernanceService', () => {
  let service: IaGovernanceService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [IaGovernanceService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = TestBed.inject(IaGovernanceService);
  });

  it('hangs the alerts query off the gateway prefix of notifications-service', () => {
    service.alertsResource(() => ({ page: 0, size: 10, courseId: null }));

    const request = httpStub.lastRequest as HttpResourceRequest;
    expect(request.url).toBe('/notifications/ia-governance/alerts');
    // The alerts page shows a failed read in its own callout.
    expect(request.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends page and size, and omits the course filter when none is applied', () => {
    service.alertsResource(() => ({ page: 2, size: 25, courseId: null }));

    const request = httpStub.lastRequest as HttpResourceRequest;
    expect(request.params).toEqual({ page: 2, size: 25 });
  });

  /**
   * Pins the casing of the filter on the wire. The case-converting interceptor
   * rewrites bodies only, so a camelCase parameter name would reach a
   * snake_case API verbatim and be ignored, widening the request to every
   * course instead of failing.
   */
  it('sends the course filter in snake case, as the wire contract has it', () => {
    service.alertsResource(() => ({ page: 0, size: 10, courseId: 'course-1' }));

    const request = httpStub.lastRequest as HttpResourceRequest;
    expect(request.params).toEqual({ page: 0, size: 10, course_id: 'course-1' });
  });

  it('leaves the calibration resource idle while there is no course', () => {
    service.calibrationResource(() => null);

    expect(httpStub.lastRequest).toBeUndefined();
  });

  it('reads the calibration status of the requested course', () => {
    service.calibrationResource(() => 'course-1');

    const request = httpStub.lastRequest as HttpResourceRequest;
    expect(request.url).toBe('/notifications/admin/courses/course-1/calibration-status');
    // The page explains every failure itself, the expected 404 included.
    expect(request.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('marks one alert as read on its own sub-resource', () => {
    service.markAlertAsRead('alert-1').subscribe();

    expect(httpStub.patchEndpoint).toBe('/notifications/ia-governance/alerts/alert-1/read');
  });

  it('skips the global toast on a failed mark, since the page shows its own error', () => {
    service.markAlertAsRead('alert-1').subscribe();

    expect(httpStub.patchOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});
