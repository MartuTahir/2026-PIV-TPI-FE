import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { IaGovernanceService } from './ia-governance.service';

class HttpGenericServiceStub {
  lastRequest: string | HttpResourceRequest | undefined = undefined;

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

  it('leaves the calibration resource idle while there is no course', () => {
    service.calibrationResource(() => null);

    expect(httpStub.lastRequest).toBeUndefined();
  });

  it('reads the calibration status of the requested course', () => {
    service.calibrationResource(() => 'course-1');

    expect(httpStub.lastRequest).toBe('/notifications/admin/courses/course-1/calibration-status');
  });
});
