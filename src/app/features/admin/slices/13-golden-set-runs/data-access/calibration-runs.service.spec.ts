import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { EMPTY, Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';

import { CALIBRATION_RUNS_ENDPOINT, CalibrationRunsService } from './calibration-runs.service';

interface PostCall {
  url: string;
  body: unknown;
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

  post<T, B>(url: string, body: B): Observable<T> {
    this.postCalls.push({ url, body });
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

  it('starts a run with POST and no body, because T07 selects the target', () => {
    service.startRun().subscribe();

    expect(httpService.postCalls[0].url).toBe(CALIBRATION_RUNS_ENDPOINT);
    expect(httpService.postCalls[0].body).toBeUndefined();
  });

  it('loads one run detail by id', () => {
    service.getRun('run-9').subscribe();

    expect(httpService.getCalls[0].url).toBe('/backoffice/llm/golden-set/runs/run-9');
  });

  it('encodes the run id in the detail URL', () => {
    service.getRun('run 9/x').subscribe();

    expect(httpService.getCalls[0].url).toBe('/backoffice/llm/golden-set/runs/run%209%2Fx');
  });
});
