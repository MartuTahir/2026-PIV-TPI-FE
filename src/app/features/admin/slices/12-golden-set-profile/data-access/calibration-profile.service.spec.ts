import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import {
  CALIBRATION_PROFILE_ENDPOINT,
  CalibrationProfileService,
} from './calibration-profile.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('CalibrationProfileService', () => {
  let httpService: HttpGenericServiceStub;
  let service: CalibrationProfileService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(CalibrationProfileService);
  });

  it('queries the profile through the facade endpoint', () => {
    service.profileResource();

    const request = httpService.capturedRequestFns[0]() as HttpResourceRequest;

    expect(request.url).toBe(CALIBRATION_PROFILE_ENDPOINT);
    expect(CALIBRATION_PROFILE_ENDPOINT).toBe('/backoffice/llm/golden-set/profile');
  });

  it('skips the case converter, so the profile arrives exactly as T07 sent it', () => {
    service.profileResource();

    const request = httpService.capturedRequestFns[0]() as HttpResourceRequest;

    expect(request.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });
});
