import { TestBed } from '@angular/core/testing';
import {
  HttpErrorResponse,
  HttpResourceRef,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../../../core/http';
import {
  caseConverterInterceptor,
  SKIP_CASE_CONVERSION,
} from '../../../../../core/interceptors/case-converter.interceptor';
import { ParameterToEdit, UpdateParameterPayload } from './parameter-mutation.models';
import { ParameterMutationService } from './parameter-mutation.service';

/**
 * Minimal shape of the backend's ErrorApi body, just for these assertions.
 * Replace with Luciano's canonical model (Slice 8) once it merges here.
 */
interface ErrorApiBody {
  message: string;
}

class HttpGenericServiceStub {
  putEndpoint = '';
  putBody: UpdateParameterPayload | undefined;
  putOptions: RequestOptions | undefined;
  putResponse: Observable<ParameterToEdit> = of({ key: 'PAR-13', value: 5, version: 2 });

  resource<T>(): HttpResourceRef<T | undefined> {
    return {} as HttpResourceRef<T | undefined>;
  }

  put<T>(endpoint: string, body: UpdateParameterPayload, options?: RequestOptions): Observable<T> {
    this.putEndpoint = endpoint;
    this.putBody = body;
    this.putOptions = options;
    return this.putResponse as unknown as Observable<T>;
  }
}

describe('ParameterMutationService', () => {
  let service: ParameterMutationService;
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(ParameterMutationService);
  });

  it('sends the PUT to /administration/parameters/{key}, not /v1/parameters', () => {
    service.update('PAR-13', { value: 5, reason: 'Ajuste de sprint' }).subscribe();

    expect(httpService.putEndpoint).toBe('/backoffice/parameters/PAR-13');
  });

  it('URL-encodes the parameter key', () => {
    service.update('PAR/13', { value: 5, reason: 'Ajuste de sprint' }).subscribe();

    expect(httpService.putEndpoint).toBe('/backoffice/parameters/PAR%2F13');
  });

  it('sends the value and reason as the request body, unchanged', () => {
    const payload: UpdateParameterPayload = { value: { easy: 100 }, reason: 'Ajuste de sprint' };

    service.update('PAR-01', payload).subscribe();

    expect(httpService.putBody).toEqual(payload);
  });

  it('skips the case converter so the keys inside the JSON value are stored as typed', () => {
    service
      .update('PAR-09', { value: { levelCurve: [100, 250] }, reason: 'Ajuste de sprint' })
      .subscribe();

    expect(httpService.putOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    // The edit drawer and the settings field explain a failure themselves.
    expect(httpService.putOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends a well-formed Idempotency-Key header by default', () => {
    service.update('PAR-13', { value: 5, reason: 'Ajuste de sprint' }).subscribe();

    const header = httpService.putOptions?.headers as Record<string, string>;
    expect(header['Idempotency-Key']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it('generates a different Idempotency-Key for two independent calls', () => {
    service.update('PAR-13', { value: 5, reason: 'Ajuste de sprint' }).subscribe();
    const firstKey = (httpService.putOptions?.headers as Record<string, string>)['Idempotency-Key'];

    service.update('PAR-13', { value: 6, reason: 'Otro ajuste de sprint' }).subscribe();
    const secondKey = (httpService.putOptions?.headers as Record<string, string>)[
      'Idempotency-Key'
    ];

    expect(secondKey).not.toBe(firstKey);
  });

  it('reuses the same Idempotency-Key when the caller passes one in (CA2 replay)', () => {
    const retryKey = 'retry-key-fixed-uuid';

    service.update('PAR-13', { value: 5, reason: 'Ajuste de sprint' }, retryKey).subscribe();
    const firstHeader = (httpService.putOptions?.headers as Record<string, string>)[
      'Idempotency-Key'
    ];

    service.update('PAR-13', { value: 5, reason: 'Ajuste de sprint' }, retryKey).subscribe();
    const secondHeader = (httpService.putOptions?.headers as Record<string, string>)[
      'Idempotency-Key'
    ];

    expect(firstHeader).toBe(retryKey);
    expect(secondHeader).toBe(retryKey);
  });

  it('propagates a 403 (PROFESOR role) without swallowing it', () => {
    httpService.putResponse = throwError(
      () =>
        new HttpErrorResponse({
          status: 403,
          error: {
            timestamp: '2026-09-23T00:00:00Z',
            status: 403,
            error: 'Forbidden',
            message: 'Solo ADMIN',
          },
        }),
    );
    let caught: HttpErrorResponse | undefined;

    service.update('PAR-13', { value: 5, reason: 'Ajuste de sprint' }).subscribe({
      error: err => (caught = err as HttpErrorResponse),
    });

    expect(caught?.status).toBe(403);
    expect((caught?.error as ErrorApiBody).message).toBe('Solo ADMIN');
  });

  it('propagates a 422 (out-of-range value) without swallowing it', () => {
    httpService.putResponse = throwError(
      () =>
        new HttpErrorResponse({
          status: 422,
          error: {
            timestamp: '2026-09-23T00:00:00Z',
            status: 422,
            error: 'Unprocessable Entity',
            message: 'El valor para PAR-04 debe ser un porcentaje entre 0 y 100.',
          },
        }),
    );
    let caught: HttpErrorResponse | undefined;

    service.update('PAR-04', { value: 150, reason: 'Ajuste de sprint' }).subscribe({
      error: err => (caught = err as HttpErrorResponse),
    });

    expect(caught?.status).toBe(422);
  });
});

describe('ParameterMutationService wire contract', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('update_valueWithCamelCaseKeys_sendsThemVerbatimAndReadsTheResponseUntouched', () => {
    // GIVEN
    const service = TestBed.inject(ParameterMutationService);
    const value = { levelCurve: [100, 250], maxLives: 3 };
    let result: ParameterToEdit | undefined;

    // WHEN
    service.update('PAR-09', { value, reason: 'Balance adjustment' }, 'key-1').subscribe(r => {
      result = r;
    });
    const request = httpTesting.expectOne('/api/backoffice/parameters/PAR-09');
    request.flush({ key: 'PAR-09', value, version: 3 });

    // THEN
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ value, reason: 'Balance adjustment' });
    expect(result).toEqual({ key: 'PAR-09', value, version: 3 });
  });
});
