import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { EMPTY, Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import { CALIBRATION_RUNS_ENDPOINT, CalibrationRunsService } from './calibration-runs.service';

interface PostCall {
  url: string;
  body: unknown;
  options?: { context?: HttpContext };
}

interface GetCall {
  url: string;
  options?: { context?: HttpContext };
}

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  readonly postCalls: PostCall[] = [];
  readonly getCalls: GetCall[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  post<T, B>(url: string, body: B, options?: { context?: HttpContext }): Observable<T> {
    this.postCalls.push({ url, body, options });
    return EMPTY;
  }

  get<T>(url: string, options?: { context?: HttpContext }): Observable<T> {
    this.getCalls.push({ url, options });
    return EMPTY;
  }
}

describe('CalibrationRunsService', () => {
  let httpService: HttpGenericServiceStub;
  let service: CalibrationRunsService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(CalibrationRunsService);
  });

  it('queries the runs through the facade endpoint, skipping the case converter', () => {
    service.runsResource();

    const request = httpService.capturedRequestFns[0]() as HttpResourceRequest;

    expect(request.url).toBe(CALIBRATION_RUNS_ENDPOINT);
    expect(CALIBRATION_RUNS_ENDPOINT).toBe('/backoffice/llm/golden-set/runs');
    expect(request.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('starts a run with POST, no body and no case conversion', () => {
    service.startRun().subscribe();

    expect(httpService.postCalls[0].url).toBe(CALIBRATION_RUNS_ENDPOINT);
    expect(httpService.postCalls[0].body).toBeUndefined();
    expect(httpService.postCalls[0].options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('loads one run detail by id, skipping the case converter', () => {
    service.getRun('run-9').subscribe();

    expect(httpService.getCalls[0].url).toBe('/backoffice/llm/golden-set/runs/run-9');
    expect(httpService.getCalls[0].options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('encodes the run id in the detail URL', () => {
    service.getRun('run 9/x').subscribe();

    expect(httpService.getCalls[0].url).toBe('/backoffice/llm/golden-set/runs/run%209%2Fx');
  });
});
