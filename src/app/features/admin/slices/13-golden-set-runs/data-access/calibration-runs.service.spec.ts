import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { EMPTY, Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import { CreateCalibrationRunRequest } from './calibration-run.models';
import {
  CALIBRATION_RUNS_ENDPOINT,
  CalibrationRunsService,
  GOLDEN_SET_CASES_ENDPOINT,
} from './calibration-runs.service';

interface PostCall {
  url: string;
  body: unknown;
  options?: { context?: HttpContext };
}

interface GetCall {
  url: string;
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

  get<T>(url: string): Observable<T> {
    this.getCalls.push({ url });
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

  it('queries the runs through the Backoffice facade endpoint', () => {
    service.runsResource();

    expect(httpService.capturedRequestFns[0]()).toBe(CALIBRATION_RUNS_ENDPOINT);
    expect(CALIBRATION_RUNS_ENDPOINT).toBe('/backoffice/llm/golden-set/runs');
  });

  it('queries the golden set cases for the run form', () => {
    service.goldenSetCasesResource();

    expect(httpService.capturedRequestFns[0]()).toBe(GOLDEN_SET_CASES_ENDPOINT);
    expect(GOLDEN_SET_CASES_ENDPOINT).toBe('/backoffice/llm/golden-set/cases');
  });

  it('creates a run through POST with the model and its scores, skipping case conversion', () => {
    const request: CreateCalibrationRunRequest = {
      modelId: 'model-001',
      scores: [{ goldenSetCaseId: 'case-1', modelScore: 5 }],
    };

    service.create(request).subscribe();

    expect(httpService.postCalls[0].url).toBe(CALIBRATION_RUNS_ENDPOINT);
    expect(httpService.postCalls[0].body).toBe(request);
    expect(httpService.postCalls[0].options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('loads one run detail with its per-case results', () => {
    service.getRun('run-9').subscribe();

    expect(httpService.getCalls[0].url).toBe('/backoffice/llm/golden-set/runs/run-9');
  });

  it('encodes the run id in the detail URL', () => {
    service.getRun('run 9/x').subscribe();

    expect(httpService.getCalls[0].url).toBe('/backoffice/llm/golden-set/runs/run%209%2Fx');
  });
});
