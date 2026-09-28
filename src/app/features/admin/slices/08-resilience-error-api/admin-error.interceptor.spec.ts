import {
  HttpClient,
  HttpErrorResponse,
  HttpInterceptorFn,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { catchError, throwError } from 'rxjs';

import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { AdminErrorNotificationService } from './data-access/admin-error-notification.service';
import { ERROR_API_FIXTURES } from './data-access/error-api.fixtures';
import { adminErrorInterceptor } from './admin-error.interceptor';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

describe('adminErrorInterceptor', () => {
  let httpClient: HttpClient;
  let httpTestingController: HttpTestingController;
  let notificationService: AdminErrorNotificationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([adminErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    httpClient = TestBed.inject(HttpClient);
    httpTestingController = TestBed.inject(HttpTestingController);
    notificationService = TestBed.inject(AdminErrorNotificationService);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  function requestAndCaptureError(method: HttpMethod, url: string): { error: unknown } {
    const captured: { error: unknown } = { error: undefined };

    httpClient.request(method, url, { body: method === 'GET' ? null : { value: '10' } }).subscribe({
      next: () => {
        throw new Error('Expected request to fail');
      },
      error: (err: unknown) => {
        captured.error = err;
      },
    });

    return captured;
  }

  it('notifies a failed Backoffice mutation and rethrows the original HttpErrorResponse', () => {
    const captured = requestAndCaptureError('PUT', '/api/administration/parameters/PAR-01');

    httpTestingController
      .expectOne('/api/administration/parameters/PAR-01')
      .flush(ERROR_API_FIXTURES.conflict, { status: 409, statusText: 'Conflict' });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    const httpError = captured.error as HttpErrorResponse;
    expect(httpError.status).toBe(409);
    expect(httpError.error).toEqual(ERROR_API_FIXTURES.conflict);

    const notifications = notificationService.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('error');
    expect(notifications[0]?.title).toBe('Conflict');
    expect(notifications[0]?.message).toBe(ERROR_API_FIXTURES.conflict.message);
    expect(notifications[0]?.status).toBe(409);
    expect(notificationService.activeError()).toBe(notifications[0] ?? null);
  });

  for (const method of ['POST', 'PATCH', 'DELETE'] as const) {
    it(`notifies a failed Backoffice ${method} mutation`, () => {
      const captured = requestAndCaptureError(method, '/api/administration/llm/providers');

      httpTestingController
        .expectOne('/api/administration/llm/providers')
        .flush(ERROR_API_FIXTURES.badRequest, { status: 400, statusText: 'Bad Request' });

      expect(captured.error instanceof HttpErrorResponse).toBe(true);
      expect(notificationService.notifications().length).toBe(1);
      expect(notificationService.notifications()[0]?.status).toBe(400);
    });
  }

  it('notifies a failed Backoffice reports mutation', () => {
    const captured = requestAndCaptureError('POST', '/api/reports/exports');

    httpTestingController
      .expectOne('/api/reports/exports')
      .flush(ERROR_API_FIXTURES.serviceUnavailable, {
        status: 503,
        statusText: 'Service Unavailable',
      });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    expect(notificationService.notifications().length).toBe(1);
    expect(notificationService.notifications()[0]?.title).toBe('Service Unavailable');
  });

  it('does not notify a failed Backoffice administration read, leaving it to the screen', () => {
    const captured = requestAndCaptureError('GET', '/api/administration/parameters');

    httpTestingController
      .expectOne('/api/administration/parameters')
      .flush(ERROR_API_FIXTURES.badRequest, { status: 400, statusText: 'Bad Request' });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    expect((captured.error as HttpErrorResponse).error).toEqual(ERROR_API_FIXTURES.badRequest);
    expect(notificationService.notifications().length).toBe(0);
  });

  it('does not notify a failed Backoffice reports read, leaving it to the screen', () => {
    const captured = requestAndCaptureError('GET', '/api/reports/health/freshness');

    httpTestingController
      .expectOne('/api/reports/health/freshness')
      .flush(ERROR_API_FIXTURES.serviceUnavailable, {
        status: 503,
        statusText: 'Service Unavailable',
      });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    expect(notificationService.notifications().length).toBe(0);
  });

  it('bypasses failed mutations to other teams endpoints without notification', () => {
    const captured = requestAndCaptureError('PUT', '/api/courses/institution');

    httpTestingController
      .expectOne('/api/courses/institution')
      .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    expect(notificationService.notifications().length).toBe(0);
    expect(notificationService.activeError()).toBeNull();
  });

  it('bypasses failed mutations to lookalike administration URLs without notification', () => {
    const captured = requestAndCaptureError('PUT', '/api/administrations/parameters');

    httpTestingController
      .expectOne('/api/administrations/parameters')
      .flush(ERROR_API_FIXTURES.conflict, { status: 409, statusText: 'Conflict' });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    expect(notificationService.notifications().length).toBe(0);
  });

  it('bypasses failed mutations to lookalike reports URLs without notification', () => {
    const captured = requestAndCaptureError('POST', '/api/reportsfoo/dashboard');

    httpTestingController
      .expectOne('/api/reportsfoo/dashboard')
      .flush(ERROR_API_FIXTURES.conflict, { status: 409, statusText: 'Conflict' });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    expect(notificationService.notifications().length).toBe(0);
  });

  it('notifies a safe generic message for a malformed Backoffice mutation error body', () => {
    const captured = requestAndCaptureError('PUT', '/api/administration/parameters/PAR-01');

    httpTestingController
      .expectOne('/api/administration/parameters/PAR-01')
      .flush({ unexpected: 'shape' }, { status: 500, statusText: 'Internal Server Error' });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);

    const notifications = notificationService.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.status).toBe(500);
    expect(notifications[0]?.message.length).toBeGreaterThan(0);
    expect(notifications[0]?.message).not.toContain('/api/administration');
  });

  it('passes Backoffice successful responses transparently', () => {
    let capturedData: unknown;

    httpClient.get('/api/administration/llm-providers').subscribe({
      next: data => {
        capturedData = data;
      },
    });

    const samplePayload = { providers: ['openai', 'anthropic'] };
    httpTestingController.expectOne('/api/administration/llm-providers').flush(samplePayload);

    expect(capturedData).toEqual(samplePayload);
    expect(notificationService.notifications().length).toBe(0);
  });

  it('passes non-Backoffice successful responses transparently', () => {
    let capturedData: unknown;

    httpClient.get('/api/auth/me').subscribe({
      next: data => {
        capturedData = data;
      },
    });

    const sampleUser = { id: 'u1', username: 'admin' };
    httpTestingController.expectOne('/api/auth/me').flush(sampleUser);

    expect(capturedData).toEqual(sampleUser);
    expect(notificationService.notifications().length).toBe(0);
  });
});

describe('adminErrorInterceptor with an upstream ApiError (API Gateway problem+json)', () => {
  /**
   * Stands in for the core `authInterceptor`: it runs "inside" `adminErrorInterceptor` in the
   * interceptor chain (registered after it) and, like the real one, converts a Gateway
   * `application/problem+json` failure into an `ApiError` before `adminErrorInterceptor` ever
   * sees it. This reproduces the real ordering in `app.config.ts`
   * (`adminErrorInterceptor, loggingInterceptor, authInterceptor, caseConverterInterceptor`),
   * where `adminErrorInterceptor` is outermost and receives errors only after this transformation.
   */
  const fakeGatewayProblemInterceptor: HttpInterceptorFn = (req, next) =>
    next(req).pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && isProblemDetails(error.error)) {
          return throwError(() => new ApiError(error.error as ProblemDetails, null));
        }
        return throwError(() => error);
      }),
    );

  function isProblemDetails(value: unknown): value is ProblemDetails {
    return (
      typeof value === 'object' &&
      value !== null &&
      typeof (value as Record<string, unknown>)['title'] === 'string' &&
      typeof (value as Record<string, unknown>)['status'] === 'number'
    );
  }

  let httpClient: HttpClient;
  let httpTestingController: HttpTestingController;
  let notificationService: AdminErrorNotificationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([adminErrorInterceptor, fakeGatewayProblemInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    httpClient = TestBed.inject(HttpClient);
    httpTestingController = TestBed.inject(HttpTestingController);
    notificationService = TestBed.inject(AdminErrorNotificationService);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('notifies a failed Backoffice mutation that surfaced as an ApiError with the Gateway status and title', () => {
    const problem: ProblemDetails = {
      type: 'https://api.example.com/errors/service-unavailable',
      title: 'Service Unavailable',
      status: 503,
      detail: 'The administration service is temporarily unavailable.',
      instance: '/api/administration/parameters/PAR-01',
      requestId: 'req-503-interceptor',
    };

    const captured: { error: unknown } = { error: undefined };
    httpClient.put('/api/administration/parameters/PAR-01', { value: '10' }).subscribe({
      next: () => {
        throw new Error('Expected request to fail');
      },
      error: (err: unknown) => {
        captured.error = err;
      },
    });

    httpTestingController
      .expectOne('/api/administration/parameters/PAR-01')
      .flush(problem, { status: 503, statusText: 'Service Unavailable' });

    expect(captured.error instanceof ApiError).toBe(true);

    const notifications = notificationService.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('error');
    expect(notifications[0]?.title).toBe('Service Unavailable');
    expect(notifications[0]?.message).toBe(
      'The administration service is temporarily unavailable.',
    );
    expect(notifications[0]?.status).toBe(503);
  });
});
