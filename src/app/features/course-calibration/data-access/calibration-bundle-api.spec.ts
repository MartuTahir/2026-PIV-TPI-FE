import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CourseCalibrationBundleService } from './calibration-bundle-api';
import { bundleIssuesOf } from './calibration-bundle.models';

describe('calibration bundle (wire contract)', () => {
  let http: HttpTestingController;
  let service: CourseCalibrationBundleService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CourseCalibrationBundleService);
  });

  afterEach(() => http.verify());

  it('validates the bundle as the agent wrote it, without converting its keys', () => {
    const bundle = { schema_version: 2, golden_cases: [{ reference_scores: { claridad: 70 } }] };
    let result: unknown;
    service.validate('c1', bundle).subscribe(value => (result = value));

    const request = http.expectOne('/api/llm/courses/c1/calibration-bundles:validate');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(bundle);
    request.flush({
      valid: false,
      errors: [{ path: '/dimensions/0/weight', message: 'falta el peso' }],
      warnings: [],
    });
    expect(result).toEqual({
      valid: false,
      errors: [{ path: '/dimensions/0/weight', message: 'falta el peso' }],
      warnings: [],
    });
  });

  it('creates the draft with the idempotency key and a request id', () => {
    service.create('c1', { schema_version: 2 }, 'key-9').subscribe();

    const request = http.expectOne('/api/llm/courses/c1/calibration-bundles');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('key-9');
    expect(request.request.headers.get('X-Request-Id')).toEqual(expect.any(String));
    request.flush({});
  });

  it('downloads the package as a blob, scoped to a challenge when given', () => {
    service.downloadPackage('c1', 'ch-2').subscribe();

    const request = http.expectOne(req => req.url === '/api/llm/courses/c1/calibration-package');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('challengeId')).toBe('ch-2');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['zip']));
  });

  it('reads the errors of a 422 with their paths and ignores anything else', () => {
    expect(
      bundleIssuesOf({
        error: { errors: [{ path: '/golden_cases/2', message: 'rol faltante' }, { nope: 1 }] },
      }),
    ).toEqual([{ path: '/golden_cases/2', message: 'rol faltante' }]);
    expect(bundleIssuesOf({ error: { detail: 'x' } })).toEqual([]);
    expect(bundleIssuesOf(null)).toEqual([]);
  });
});
